// Lista de videos: filtros, búsqueda y carga progresiva (sin librerías de virtualización).
import { overallOutcome, videoDestinations, type Outcome } from "../../lib/results";
export type VideoFilter = "all" | "review" | "ready" | "working" | "published" | "error";
export const VIDEO_FILTERS: ReadonlyArray<{ id: VideoFilter; label: string }> = [
  { id: "all", label: "Todos" }, { id: "review", label: "Revisar texto" }, { id: "ready", label: "Para publicar" },
  { id: "working", label: "En proceso" }, { id: "published", label: "Publicados" }, { id: "error", label: "Con problemas" },
];
export const PAGE_SIZE = 20;

/** Un video que figura en cola pero no cambió en 6 horas quedó trabado: su pedido se perdió (mismo criterio que el agente). */
export const STALE_MS = 6 * 60 * 60_000;
export function isStale(job: Record<string, any>, now = Date.now()): boolean {
  const updated = Date.parse(String(job.updated_at ?? job.created_at ?? ""));
  return String(job.status ?? "") === "queued" && Number.isFinite(updated) && now - updated > STALE_MS;
}

/** Espera que una persona revise el título y el texto (o escriba el título) antes de armarse. */
export function awaitsText(job: Record<string, any>): boolean {
  return String(job.status ?? "") === "created" && ["text_review", "title_required"].includes(String(job.error_code ?? ""));
}

export function filterOf(job: Record<string, any>, now = Date.now()): Exclude<VideoFilter, "all"> {
  const status = String(job.status ?? "");
  if (awaitsText(job)) return "review";
  if (isStale(job, now)) return "error";
  if (status === "ready") return publishedOutcome(job) ? "published" : "ready";
  if (status === "completed") return "published";
  if (status === "failed") return "error";
  return "working";
}

export function filterJobs(jobs: Array<Record<string, any>>, filter: VideoFilter, query: string): Array<Record<string, any>> {
  const needle = query.trim().toLowerCase();
  return jobs.filter((job) => (filter === "all" || filterOf(job) === filter)
    && (!needle || [job.title, job.caption, job.source_url, job.job_id].some((value) => String(value ?? "").toLowerCase().includes(needle))));
}

export function filterCounts(jobs: Array<Record<string, any>>): Record<VideoFilter, number> {
  const counts: Record<VideoFilter, number> = { all: jobs.length, review: 0, ready: 0, working: 0, published: 0, error: 0 };
  for (const job of jobs) counts[filterOf(job)] += 1;
  return counts;
}

/** Más nuevo arriba: por fecha de alta (la del último cambio movería un video viejo al tope al editarlo). */
export function newestFirst(jobs: Array<Record<string, any>>): Array<Record<string, any>> {
  const at = (job: Record<string, any>) => Date.parse(String(job.created_at ?? job.updated_at ?? "")) || 0;
  return [...jobs].sort((a, b) => at(b) - at(a));
}

export const jobId = (job: Record<string, any>, index = 0) => String(job.job_id ?? job.id ?? index);

// Pasos del flujo de un video, en el orden en que pasan: descarga, texto (lo revisa una persona), armado y publicación.
export type VideoStep = "download" | "text" | "render" | "publish";
export const VIDEO_STEPS: ReadonlyArray<{ id: VideoStep; label: string }> = [
  { id: "download", label: "Descarga" }, { id: "text", label: "Texto" }, { id: "render", label: "Armado" }, { id: "publish", label: "Publicación" },
];
/** `waiting`: el paso espera a una persona (revisar el texto, publicar). `done`: ya salió (todo o en parte). */
export type StepState = { step: VideoStep; failed: boolean; done: boolean; waiting: boolean };

/** Si ya salió en algún destino (todo, en parte o sin confirmar), el resultado; si no salió en ninguno, null. */
export function publishedOutcome(job: Record<string, any>): Outcome | null {
  if (!job.platform_results) return null;
  const outcome = overallOutcome(videoDestinations(job));
  return ["confirmed", "partial", "uncertain"].includes(outcome) ? outcome : null;
}

export function videoStep(job: Record<string, any>): StepState {
  const status = String(job.status ?? "");
  const code = String(job.error_code ?? "");
  const state = (step: VideoStep, extra: Partial<StepState> = {}): StepState => ({ step, failed: false, done: false, waiting: false, ...extra });
  const hasResults = Boolean(publishedOutcome(job)) || status === "completed";
  if (status === "failed") return state(code.startsWith("download") || code === "source_no_video" ? "download" : code.startsWith("publish") ? "publish" : "render", { failed: true });
  if (awaitsText(job)) return state("text", { waiting: true });
  if (status === "publishing" || ["queued", "publishing"].includes(String(job.publish_status ?? ""))) {
    return job.files?.output || status === "publishing" || Number(job.render_revision) > 0 ? state("publish") : state("render");
  }
  if (status === "completed") return state("publish", { done: true });
  if (status === "ready") return job.rerender_pending ? state("render") : hasResults ? state("publish", { done: true }) : state("publish", { waiting: true });
  if (status === "enhancing") return state("text");
  if (status === "processing" || Number(job.render_progress_percent ?? 0) > 0) return state("render");
  if (status === "queued" && job.text_review === "confirmed") return state("render");
  return state("download");
}

const dayMonth = (value: unknown) => {
  const date = new Date(String(value ?? ""));
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("es-AR", { day: "numeric", month: "numeric", timeZone: "America/Argentina/Salta" });
};

/** Lo que la fila de la lista le dice al operador: qué pasa o qué tiene que hacer, no el estado técnico. */
export function videoNextLabel(job: Record<string, any>, now = Date.now()): { text: string; tone: "brand" | "progress" | "ok" | "warn" | "bad" | "neutral" } {
  if (isStale(job, now)) return { text: `Trabado desde el ${dayMonth(job.updated_at ?? job.created_at)}`, tone: "bad" };
  const { step, failed, done, waiting } = videoStep(job);
  const progress = Number(job.render_progress_percent ?? 0);
  if (failed) return { text: step === "download" ? "Falló la descarga" : step === "publish" ? "Falló la publicación" : "Falló el armado", tone: "bad" };
  if (done) {
    const outcome = publishedOutcome(job);
    return outcome === "partial" ? { text: "Publicado en parte", tone: "warn" } : outcome === "uncertain" ? { text: "Publicado sin confirmar", tone: "warn" } : { text: "Publicado", tone: "ok" };
  }
  if (step === "text") return waiting ? (String(job.error_code) === "title_required" ? { text: "Falta el título", tone: "warn" } : { text: "Revisá el texto", tone: "brand" }) : { text: "Redactando el texto", tone: "progress" };
  if (step === "publish") return waiting ? { text: "Listo para publicar", tone: "brand" } : { text: "Publicando…", tone: "progress" };
  if (step === "render") return { text: job.rerender_pending ? "Rearmando con el título nuevo" : progress > 0 ? `Armando ${progress}%` : "Por armar", tone: "progress" };
  return { text: String(job.status) === "queued" ? "En cola" : "Descargando", tone: "neutral" };
}
