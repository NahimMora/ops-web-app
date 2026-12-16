// Lista de videos: filtros, búsqueda y carga progresiva (sin librerías de virtualización).
import { overallOutcome, videoDestinations, type Outcome } from "../../lib/results";
export type VideoFilter = "all" | "working" | "ready" | "published" | "error";
export const VIDEO_FILTERS: ReadonlyArray<{ id: VideoFilter; label: string }> = [
  { id: "all", label: "Todos" }, { id: "ready", label: "Para publicar" }, { id: "working", label: "En proceso" },
  { id: "published", label: "Publicados" }, { id: "error", label: "Con error" },
];
export const PAGE_SIZE = 20;

export function filterOf(job: Record<string, any>): Exclude<VideoFilter, "all"> {
  const status = String(job.status ?? "");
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
  const counts: Record<VideoFilter, number> = { all: jobs.length, working: 0, ready: 0, published: 0, error: 0 };
  for (const job of jobs) counts[filterOf(job)] += 1;
  return counts;
}

export const jobId = (job: Record<string, any>, index = 0) => String(job.job_id ?? job.id ?? index);

// Pasos del flujo de un video, en el orden en que pasan: sirven para mostrar dónde está y qué sigue.
export type VideoStep = "download" | "render" | "review" | "publish";
export const VIDEO_STEPS: ReadonlyArray<{ id: VideoStep; label: string }> = [
  { id: "download", label: "Descarga" }, { id: "render", label: "Armado" }, { id: "review", label: "Revisión" }, { id: "publish", label: "Publicación" },
];
export type StepState = { step: VideoStep; failed: boolean; done: boolean };

/** Si ya salió en algún destino (todo, en parte o sin confirmar), el resultado; si no salió en ninguno, null. */
export function publishedOutcome(job: Record<string, any>): Outcome | null {
  if (!job.platform_results) return null;
  const outcome = overallOutcome(videoDestinations(job));
  return ["confirmed", "partial", "uncertain"].includes(outcome) ? outcome : null;
}

/** En qué paso está el video. "done" = ya salió (todo o en parte); "failed" marca el paso que falló. */
export function videoStep(job: Record<string, any>): StepState {
  const status = String(job.status ?? "");
  const code = String(job.error_code ?? "");
  const hasResults = Boolean(publishedOutcome(job)) || status === "completed";
  if (status === "failed") {
    const step: VideoStep = code.startsWith("download") ? "download" : code.startsWith("publish") ? "publish" : "render";
    return { step, failed: true, done: false };
  }
  if (status === "publishing" || ["queued", "publishing"].includes(String(job.publish_status ?? ""))) return { step: "publish", failed: false, done: false };
  if (status === "completed") return { step: "publish", failed: false, done: true };
  if (status === "ready") return job.rerender_pending ? { step: "render", failed: false, done: false } : { step: hasResults ? "publish" : "review", failed: false, done: hasResults };
  if (status === "processing" || status === "enhancing" || Number(job.render_progress_percent ?? 0) > 0) return { step: "render", failed: false, done: false };
  return { step: "download", failed: false, done: false };
}

/** Lo que la fila de la lista le dice al operador: qué pasa o qué tiene que hacer, no el estado técnico. */
export function videoNextLabel(job: Record<string, any>): { text: string; tone: "brand" | "progress" | "ok" | "warn" | "bad" | "neutral" } {
  const { step, failed, done } = videoStep(job);
  const progress = Number(job.render_progress_percent ?? 0);
  if (failed) return { text: step === "download" ? "Falló la descarga" : step === "publish" ? "Falló la publicación" : "Falló el armado", tone: "bad" };
  if (done) {
    const outcome = publishedOutcome(job);
    return outcome === "partial" ? { text: "Publicado en parte", tone: "warn" } : outcome === "uncertain" ? { text: "Publicado sin confirmar", tone: "warn" } : { text: "Publicado", tone: "ok" };
  }
  if (step === "review") return { text: "Listo para publicar", tone: "brand" };
  if (step === "publish") return { text: "Publicando…", tone: "progress" };
  if (step === "render") return { text: job.rerender_pending ? "Rearmando con el título nuevo" : progress > 0 ? `Armando ${progress}%` : "Armando", tone: "progress" };
  return { text: String(job.status) === "queued" ? "En cola" : "Descargando", tone: "neutral" };
}
