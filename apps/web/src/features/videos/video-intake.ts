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
// manual y disabled NO usan IA y parten del texto de la fuente (hoy se comportan igual).
export const TEXT_MODES: ReadonlyArray<{ value: TextMode; label: string; help: string }> = [
  { value: "auto", label: "Generar automáticamente", help: "El sistema redacta título y texto para redes. Lo que escribas vos se respeta y solo completa lo que falte." },
  { value: "manual", label: "Escribir manualmente", help: "No se usa IA. Se parte del texto de la fuente y lo corregís después en el detalle." },
  { value: "disabled", label: "Sin generación automática", help: "No se usa IA ni se redacta nada: queda el texto original de la fuente." },
];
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

export type ParsedUrls = { urls: string[]; invalid: string[]; duplicates: number };

/** Acepta una URL, varias por línea o separadas por espacios/comas. Sin esquema, completa https:// para dominios conocidos. */
export function parseSourceUrls(text: string): ParsedUrls {
  const urls: string[] = []; const invalid: string[] = []; let duplicates = 0;
  for (const raw of text.split(/[\s,;]+/)) {
    const token = raw.trim().replace(/[)\]>"'.,;]+$/, "").replace(/^[<("']+/, "");
    if (!token) continue;
    const candidate = /^https?:\/\//i.test(token) ? token : KNOWN_HOSTS.test(token) ? `https://${token}` : "";
    let valid = "";
    if (candidate) { try { valid = new URL(candidate).toString(); } catch { valid = ""; } }
    if (!valid) { invalid.push(token); continue; }
    if (urls.includes(valid)) { duplicates += 1; continue; }
    urls.push(valid);
  }
  return { urls, invalid, duplicates };
}

export type IntakeInput = {
  text: string;
  title: string;
  caption: string;
  quality: Quality;
  textMode: TextMode;
  action: IntakeAction;
  platforms: readonly string[];
  whatsappGroups: Array<Record<string, any>>;
  whatsappGroupSet: Record<string, any> | null;
};

export type IntakeBuild =
  | { ok: true; type: CommandType; payload: Record<string, unknown>; count: number; publishes: boolean; warnings: string[] }
  | { ok: false; error: string };

export function buildIntake(input: IntakeInput): IntakeBuild {
  const parsed = parseSourceUrls(input.text);
  if (!parsed.urls.length) return { ok: false, error: parsed.invalid.length ? "No reconocí ningún enlace válido. Pegá enlaces de X o YouTube." : "Pegá al menos un enlace." };
  if (parsed.urls.length > MAX_BATCH_URLS) return { ok: false, error: `Podés preparar hasta ${MAX_BATCH_URLS} videos por vez.` };
  const title = input.title.trim(); const caption = input.caption.trim();
  const warnings: string[] = [];
  if (parsed.invalid.length) warnings.push(`Se ignoraron ${parsed.invalid.length} texto(s) que no son enlaces.`);
  if (parsed.duplicates) warnings.push(`Se descartaron ${parsed.duplicates} enlace(s) repetido(s).`);
  const hasOwnText = Boolean(title || caption);
  if (hasOwnText && parsed.urls.length > 1) return { ok: false, error: "El título y el texto propios se aplican a un solo video. Dejalos vacíos o pegá un solo enlace." };
  if (hasOwnText) {
    if (input.action !== "process") return { ok: false, error: "Con título o texto propio, preparalo para revisión y publicalo desde el detalle." };
    // Solo se envían los campos que el operador completó: vacío = "no tocar", nunca una edición.
    return { ok: true, type: "xvideo.create_url", count: 1, publishes: false, warnings,
      payload: { sourceUrl: parsed.urls[0], quality: input.quality, textMode: input.textMode, ...(title ? { title } : {}), ...(caption ? { caption } : {}) } };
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
