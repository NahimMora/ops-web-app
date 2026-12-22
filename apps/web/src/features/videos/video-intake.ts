// Alta de videos: un solo campo para una o varias URLs (o un archivo). El operador no elige entre "individual" y
// "lote": acá se decide el comando. Sin texto propio, siempre el lote (el camino que ya se usa y funciona);
// una URL con título o texto propio, el comando individual, que es el que acepta esos campos.
import type { CommandType } from "../../../../../packages/contracts/src/index";
import { sendablePlatforms } from "../../lib/platforms";

export const MAX_BATCH_URLS = 100;

export type TextMode = "auto" | "manual" | "disabled";
export type Quality = "borrador" | "rapido" | "normal";
export type IntakeAction = "process" | "download" | "publish";

// Semántica real del motor (x_video_pipeline/service.py): auto redacta con IA y respeta lo que escribas;
// manual y disabled NO usan IA (el motor los trata igual: parte del texto de la fuente). Los valores son los históricos.
export const TEXT_MODES: ReadonlyArray<{ value: TextMode; label: string; help: string }> = [
  { value: "auto", label: "Redactar con IA", help: "La IA redacta título y texto con tu contexto y el material del video. Lo que escribas como definitivo se respeta tal cual." },
  { value: "manual", label: "Usar texto definitivo propio", help: "Sin IA: se publica el título y el texto que escribas acá." },
  { value: "disabled", label: "Conservar texto de origen", help: "Sin IA: queda el texto de la publicación original. Lo podés corregir después en el detalle." },
];

export const CONTEXT_HELP = "Contanos qué sucede en el video, dónde ocurrió y qué información es importante. La IA utilizará estos datos para redactar el título y el texto para redes.";
export const CONTEXT_EXAMPLE = "Vecinos del barrio San Benito reclaman por la falta de agua desde el lunes.";
export const EDITORIAL_CONTEXT_MAX = 2000;
export const QUALITIES: ReadonlyArray<{ value: Quality; label: string }> = [
  { value: "borrador", label: "Borrador" },
  { value: "rapido", label: "Rápido" },
  { value: "normal", label: "Normal" },
];
export const ACTIONS: ReadonlyArray<{ value: IntakeAction; label: string }> = [
  { value: "process", label: "Preparar para revisión" },
  { value: "download", label: "Preparar descarga" },
  { value: "publish", label: "Procesar y publicar" },
];

const KNOWN_HOSTS = /^(?:www\.|m\.|mobile\.)?(?:x\.com|twitter\.com|youtube\.com|youtu\.be)(?:[/?#]|$)/i;

export type ParsedUrls = { urls: string[]; invalid: string[]; duplicates: number; duplicateUrls: string[] };

/** Acepta una URL, varias por línea o separadas por espacios/comas. Sin esquema, completa https:// para dominios conocidos. */
export function parseSourceUrls(text: string): ParsedUrls {
  const urls: string[] = []; const invalid: string[] = []; const duplicateUrls: string[] = []; let duplicates = 0;
  for (const raw of text.split(/[\s,;]+/)) {
    const token = raw.trim().replace(/[)\]>"'.,;]+$/, "").replace(/^[<("']+/, "");
    if (!token) continue;
    const candidate = /^https?:\/\//i.test(token) ? token : KNOWN_HOSTS.test(token) ? `https://${token}` : "";
    let valid = "";
    if (candidate) { try { valid = new URL(candidate).toString(); } catch { valid = ""; } }
    if (!valid) { invalid.push(token); continue; }
    if (urls.includes(valid)) { duplicates += 1; duplicateUrls.push(valid); continue; }
    urls.push(valid);
  }
  return { urls, invalid, duplicates, duplicateUrls };
}

export type IntakeInput = {
  text: string;
  title: string;
  caption: string;
  /** Lo que el operador cuenta del video para el redactor. Nunca se publica. */
  editorialContext?: string;
  quality: Quality;
  textMode: TextMode;
  action: IntakeAction;
  platforms: readonly string[];
  whatsappGroups: Array<Record<string, any>>;
  whatsappGroupSet: Record<string, any> | null;
  /** Revisar el título y el texto antes de armar (por defecto en el panel): el video espera la confirmación. */
  reviewText?: boolean;
};

export type IntakeBuild =
  | { ok: true; type: CommandType; payload: Record<string, unknown>; count: number; publishes: boolean; warnings: string[] }
  | { ok: false; error: string };

export function buildIntake(input: IntakeInput): IntakeBuild {
  const parsed = parseSourceUrls(input.text);
  if (!parsed.urls.length) return { ok: false, error: parsed.invalid.length ? "No reconocí ningún enlace válido. Pegá enlaces de X o YouTube." : "Pegá al menos un enlace." };
  if (parsed.urls.length > MAX_BATCH_URLS) return { ok: false, error: `Podés preparar hasta ${MAX_BATCH_URLS} videos por vez.` };
  const title = input.title.trim(); const caption = input.caption.trim();
  const context = input.textMode === "auto" ? (input.editorialContext ?? "").trim().slice(0, EDITORIAL_CONTEXT_MAX) : "";
  if (input.textMode === "manual" && !title && !caption) return { ok: false, error: "Con \"Usar texto definitivo propio\" escribí al menos el título o el texto para redes." };
  const warnings: string[] = [];
  if (parsed.invalid.length) warnings.push(`Se ignoraron ${parsed.invalid.length} texto(s) que no son enlaces.`);
  if (parsed.duplicates) warnings.push(`Se descartaron ${parsed.duplicates} enlace(s) repetido(s).`);
  const hasOwnText = Boolean(title || caption || context);
  // Con título y texto definitivos no hay nada que revisar; si no, el video espera la confirmación antes de armarse.
  const review = Boolean(input.reviewText) && !(title && caption);
  if (review) {
    if (hasOwnText && parsed.urls.length > 1) return { ok: false, error: "El contexto, el título y el texto se aplican a un solo video. Dejalos vacíos o pegá un solo enlace." };
    if (hasOwnText) return { ok: true, type: "xvideo.create_url", count: 1, publishes: false, warnings,
      payload: { sourceUrl: parsed.urls[0], quality: input.quality, textMode: input.textMode, reviewText: true, ...(title ? { title } : {}), ...(caption ? { caption } : {}), ...(context ? { editorialContext: context } : {}) } };
    return { ok: true, type: "xvideo.batch.create", count: parsed.urls.length, publishes: false, warnings,
      payload: { sourceUrls: parsed.urls, quality: input.quality, textMode: input.textMode, action: "process", platforms: [], whatsappGroups: [], whatsappGroupSet: null, reviewText: true } };
  }
  if (hasOwnText && parsed.urls.length > 1) return { ok: false, error: "El contexto, el título y el texto se aplican a un solo video. Dejalos vacíos o pegá un solo enlace." };
  if (hasOwnText) {
    // Publicar al terminar solo con título y texto definitivos de la persona (21/12): no hay texto de la IA que revisar.
    if (input.action === "publish" && !(title && caption)) return { ok: false, error: "Para publicarlo al terminar, completá el título y el texto. Si no, preparalo para revisión." };
    const own = input.action === "publish" ? sendablePlatforms(input.platforms) : [];
    if (input.action === "publish" && !own.length) return { ok: false, error: "Elegí al menos un destino para publicar." };
    if (own.includes("whatsapp") && !input.whatsappGroups.length) return { ok: false, error: "Elegí los grupos de WhatsApp o sacá WhatsApp de los destinos." };
    // Solo se envían los campos que el operador completó: vacío = "no tocar", nunca una edición.
    return { ok: true, type: "xvideo.create_url", count: 1, publishes: own.length > 0, warnings,
      payload: { sourceUrl: parsed.urls[0], quality: input.quality, textMode: input.textMode, ...(title ? { title } : {}), ...(caption ? { caption } : {}), ...(context ? { editorialContext: context } : {}),
        ...(own.length ? { platforms: own, whatsappGroups: own.includes("whatsapp") ? input.whatsappGroups : [], whatsappGroupSet: own.includes("whatsapp") ? input.whatsappGroupSet : null } : {}) } };
  }
  const platforms = input.action === "publish" ? sendablePlatforms(input.platforms) : [];
  if (input.action === "publish" && !platforms.length) return { ok: false, error: "Elegí al menos un destino para publicar." };
  if (platforms.includes("whatsapp") && !input.whatsappGroups.length) return { ok: false, error: "Elegí los grupos de WhatsApp o sacá WhatsApp de los destinos." };
  return { ok: true, type: "xvideo.batch.create", count: parsed.urls.length, publishes: input.action === "publish", warnings,
    payload: { sourceUrls: parsed.urls, quality: input.quality, textMode: input.textMode, action: input.action, platforms,
      whatsappGroups: input.action === "publish" ? input.whatsappGroups : [], whatsappGroupSet: input.action === "publish" ? input.whatsappGroupSet : null } };
}

const INTAKE_TYPES = new Set<string>(["xvideo.create_url", "xvideo.batch.create", "xvideo.create_upload"]);
const ACTIVE = new Set(["queued", "claimed", "running"]);

export type PendingIntake = { id: string; type: string; count: number; status: string; stage: string | null; progress: number; createdAt: string; waiting: boolean };

/**
 * Pedidos de alta ya aceptados que todavía no tienen su trabajo en la lista (el servidor los atiende de a uno: un
 * pedido nuevo espera a que termine el anterior). Se muestran en la lista para que nadie crea que se perdieron.
 */
export function pendingIntakes(commands: ReadonlyArray<{ id: string; type: string; status: string; payload?: any; currentStage?: string | null; progressPercent?: number; createdAt: string }>): PendingIntake[] {
  return commands
    .filter((command) => INTAKE_TYPES.has(command.type) && ACTIVE.has(command.status))
    .map((command) => ({
      id: command.id, type: command.type, status: command.status, stage: command.currentStage ?? null,
      progress: command.progressPercent ?? 0, createdAt: command.createdAt,
      count: Array.isArray(command.payload?.sourceUrls) ? command.payload.sourceUrls.length : 1,
      waiting: command.status === "queued",
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Enlaces que ya tienen un trabajo en la lista (mismo origen): se avisan antes de enviar; el servidor igual deduplica. */
export function alreadyListed(urls: readonly string[], jobs: ReadonlyArray<Record<string, any>>): string[] {
  const norm = (value: string) => value.replace(/^https?:\/\/(www\.|mobile\.|m\.)?/i, "").replace(/twitter\.com/i, "x.com").replace(/[?#].*$/, "").replace(/\/(video|photo)\/\d+$/, "").replace(/\/$/, "").toLowerCase();
  const known = new Set(jobs.map((job) => norm(String(job.source_url ?? ""))).filter(Boolean));
  return urls.filter((url) => known.has(norm(url)));
}

type IntakeCommand = { id: string; type: string; status: string; result?: unknown; localJobId?: string | null };
/** Los videos que salieron de los pedidos de esta hoja, en el orden en que se mandaron. */
export function intakeJobs<C extends IntakeCommand>(sent: readonly string[], commands: readonly C[], jobs: readonly Record<string, any>[]) {
  return sent.map((commandId) => {
    const command = commands.find((item) => item.id === commandId) ?? null;
    const result = (command?.result ?? {}) as Record<string, any>;
    let found: Record<string, any>[] = [];
    if (command?.type === "xvideo.batch.create") {
      const batchId = String(command.localJobId ?? result.batch?.job_id ?? "");
      found = batchId ? jobs.filter((job) => String(job.parent_batch_id ?? "") === batchId) : [];
    } else {
      const id = String(command?.localJobId ?? result.job_id ?? "");
      const job = id ? jobs.find((item) => String(item.job_id ?? item.id ?? "") === id) ?? (result.job_id ? result : null) : null;
      found = job ? [job] : [];
    }
    return { commandId, command, jobs: found };
  });
}
