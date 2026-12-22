import { z } from "zod";

export const commandStatuses = [
  "queued", "claimed", "running", "completed", "partial_success",
  "completed_unverified", "waiting_manual_retry", "requires_attention", "failed", "cancelled",
] as const;
export const commandStatusSchema = z.enum(commandStatuses);
export type CommandStatus = z.infer<typeof commandStatusSchema>;

export const scraperSources = [
  "minutouno", "tn", "na", "ambito", "aries", "justicia", "fiscales", "gendarmeria",
  "nuevodiario", "elonce", "eloncesalta", "eltribuno", "infobae", "quepasasalta", "informatesalta",
] as const;
export const scraperSourceSchema = z.enum(scraperSources);

const whatsappGroupSchema = z.object({
  id: z.string().min(1).max(300),
  nombre: z.string().min(1).max(300),
  group_query_hint: z.string().max(300).nullish(),
  imagen: z.string().url().nullish(),
});
const publishPlatforms = z.enum(["web", "instagram", "facebook", "whatsapp", "x"]);
const videoPlatforms = z.enum(["facebook", "instagram", "x", "whatsapp"]);
const jsonObject = z.record(z.string(), z.unknown());
// Destinos para publicar apenas el video quede armado: solo con titulo y texto definitivos de una persona.
const publishAfterIntake = {
  platforms: z.array(videoPlatforms).max(4).default([]),
  whatsappGroups: z.array(whatsappGroupSchema).max(100).default([]), whatsappGroupSet: jsonObject.nullish(),
};

export const commandPayloadSchemas = {
  "snapshot.refresh": z.object({ keys: z.array(z.string().min(1).max(100)).max(20).optional() }).strict(),
  "scraper.titles": z.object({ source: scraperSourceSchema, maxArticles: z.number().int().min(1).max(100).default(20) }).strict(),
  "scraper.details": z.object({ source: scraperSourceSchema, urls: z.array(z.string().url()).min(1).max(100) }).strict(),
  "scraper.clear": z.object({ source: z.union([z.literal("all"), scraperSourceSchema]) }).strict(),
  "scraper.all.titles": z.object({ maxArticlesPerSource: z.number().int().min(1).max(50).default(10) }).strict(),
  "scraper.all.details": z.object({ items: z.array(z.object({ source: z.string().min(1).max(50), url: z.string().url() })).min(1).max(300) }).strict(),
  "news.load_wordpress": z.object({ perPage: z.number().int().min(1).max(100).default(100) }).strict(),
  "news.save": z.object({ items: z.array(jsonObject).max(1000) }).strict(),
  "news.clear_cache": z.object({}).strict(),
  "news.publish": z.object({
    selectedIndices: z.array(z.number().int().min(0)).max(1000).default([]),
    directNewsItems: z.array(jsonObject).max(100).optional(),
    platforms: z.array(publishPlatforms).min(1),
    whatsappGroups: z.array(whatsappGroupSchema).max(100).default([]),
    whatsappGroupSet: jsonObject.nullish(),
    // A person asked to repeat something already published. Never set by a retry.
    forceResend: z.boolean().default(false),
    instagramEmojis: z.boolean().optional(), // unused; tabs opened before refactor-v2 still send it
  }).strict(),
  "publish.clear": z.object({}).strict(),
  "automation.start": z.object({}).strict(),
  "automation.stop": z.object({}).strict(),
  "automation.restart": z.object({}).strict(),
  "automation.job.cancel": z.object({ jobId: z.string().min(1).max(128) }).strict(),
  "automation.jobs.clear": z.object({}).strict(),
  // A person publishes one queued Instagram post by hand: take it, confirm it, or give it back.
  "instagram.manual": z.object({ origin: z.enum(["news", "manager"]), id: z.string().regex(/^[\w-]{1,128}$/), action: z.enum(["tomar", "publicada", "devolver"]) }).strict(),
  "instagram.pending.retry": z.object({ pendingId: z.string().min(1).max(256) }).strict(),
  "instagram.pending.delete": z.object({ pendingId: z.string().min(1).max(256) }).strict(),
  "whatsapp.groups.extract": z.object({}).strict(),
  "whatsapp.group_set.save": z.object({ id: z.string().max(128).optional(), nombre: z.string().min(1).max(200), grupos: z.array(whatsappGroupSchema).max(100) }).strict(),
  "xvideo.create_url": z.object({
    sourceUrl: z.string().url(), title: z.string().max(180).default(""), caption: z.string().max(2200).default(""),
    quality: z.enum(["borrador", "rapido", "normal"]).default("normal"),
    textMode: z.enum(["auto", "manual", "disabled"]).default("auto"),
    // Lo que el operador cuenta del video (hechos, lugar, qué importa). Solo lo lee el redactor; no se publica.
    editorialContext: z.string().max(2000).default(""),
    // Revisar el título y el texto antes de armar el video (16/12): el video espera la confirmación (xvideo.confirm_text).
    reviewText: z.boolean().default(false),
    // Con titulo y texto definitivos de una persona (21/12): se publica al terminar de armarse, sin volver a entrar.
    ...publishAfterIntake,
  }).strict(),
  "xvideo.create_upload": z.object({
    uploadId: z.string().uuid(),
    ...publishAfterIntake,
  }).strict(),
  "xvideo.update": z.object({ jobId: z.string().min(1).max(128), title: z.string().max(180).optional(), caption: z.string().max(2200).optional() }).strict(),
  "xvideo.share_test": z.object({ jobId: z.string().min(1).max(128) }).strict(),
  "xvideo.publish": z.object({
    jobId: z.string().min(1).max(128), platforms: z.array(videoPlatforms).min(1),
    title: z.string().max(180).optional(), caption: z.string().max(2200).optional(),
    whatsappGroups: z.array(whatsappGroupSchema).max(100).default([]), whatsappGroupSet: jsonObject.nullish(),
  }).strict(),
  "xvideo.batch.create": z.object({
    sourceUrls: z.array(z.string().url()).min(1).max(100),
    quality: z.enum(["borrador", "rapido", "normal"]).default("normal"),
    textMode: z.enum(["auto", "manual", "disabled"]).default("auto"),
    action: z.enum(["process", "publish", "download"]).default("process"),
    platforms: z.array(videoPlatforms).default([]),
    whatsappGroups: z.array(whatsappGroupSchema).max(100).default([]), whatsappGroupSet: jsonObject.nullish(),
    reviewText: z.boolean().default(false),
  }).strict(),
  // Confirma el texto revisado de un video que espera revisión: se arma una vez y, con destinos, se publica al terminar.
  "xvideo.confirm_text": z.object({
    jobId: z.string().min(1).max(128), title: z.string().max(180).optional(), caption: z.string().max(2200).optional(),
    platforms: z.array(videoPlatforms).default([]),
    whatsappGroups: z.array(whatsappGroupSchema).max(100).default([]), whatsappGroupSet: jsonObject.nullish(),
  }).strict(),
  // Instagram > Videos (21/12): un video que quedó sin cupo y una persona subió a mano o decidió no publicar ahí. No publica
  // nada; para volver a intentarlo por la API se usa xvideo.publish con Instagram.
  "xvideo.instagram": z.object({
    jobId: z.string().min(1).max(128), action: z.enum(["publicada", "descartar"]),
    link: z.string().regex(/^https:\/\/(www\.)?instagram\.com\/(reel|p|tv)\/[\w-]+\/?(\?.*)?$/).max(300).optional(),
  }).strict(),
  // Borra videos de la lista (y su vista previa). Los que están trabajando no se tocan, salvo los trabados (sin cambios en horas).
  "xvideo.delete": z.object({ jobIds: z.array(z.string().min(1).max(128)).min(1).max(100) }).strict(),
  "xvideo.batch.publish": z.object({ jobIds: z.array(z.string().min(1).max(128)).min(1).max(100), platforms: z.array(videoPlatforms).min(1), whatsappGroups: z.array(whatsappGroupSchema).max(100).default([]), whatsappGroupSet: jsonObject.nullish() }).strict(),
  "xvideo.clear_cache": z.object({}).strict(),
  "xvideo.clear_jobs": z.object({}).strict(),
  "xvideo.export_r2": z.object({ jobId: z.string().min(1).max(128), filename: z.string().max(200).optional() }).strict(),
  "wordpress.share": z.object({ post: jsonObject, platforms: z.array(publishPlatforms).min(1), whatsappGroups: z.array(whatsappGroupSchema).max(100).default([]), whatsappGroupSet: jsonObject.nullish(), forceResend: z.boolean().default(false), instagramEmojis: z.boolean().optional() }).strict(),
} as const;

export const commandTypes = Object.keys(commandPayloadSchemas) as Array<keyof typeof commandPayloadSchemas>;
export type CommandType = keyof typeof commandPayloadSchemas;

export function isCommandType(value: string): value is CommandType {
  return Object.hasOwn(commandPayloadSchemas, value);
}

export function parseCommandPayload(type: CommandType, payload: unknown): Record<string, unknown> {
  return commandPayloadSchemas[type].parse(payload) as Record<string, unknown>;
}

export const commandCreateSchema = z.object({ type: z.string().refine(isCommandType), payload: jsonObject.default({}), priority: z.number().int().min(-10).max(10).default(0) }).strict();
export const agentHeartbeatSchema = z.object({
  agentId: z.string().min(1).max(100), version: z.string().min(1).max(50),
  capabilities: z.array(z.string().min(1).max(100)).max(100),
  localHealth: z.enum(["healthy", "degraded", "offline"]), metadata: jsonObject.default({}),
}).strict();
export const agentUpdateSchema = z.object({
  leaseToken: z.string().min(32).max(512), currentStage: z.string().min(1).max(100).optional(),
  progressPercent: z.number().int().min(0).max(100).optional(), result: z.unknown().optional(),
  errorCode: z.string().max(100).optional(), errorMessage: z.string().max(2000).optional(),
  retryable: z.boolean().optional(), localJobId: z.string().max(200).optional(),
}).strict();

export interface CommandRecord {
  id: string; type: CommandType; status: CommandStatus; payload: Record<string, unknown>; priority: number;
  requiredCapability: string; resourceKey: string | null; currentStage: string | null; progressPercent: number;
  localJobId: string | null; result: unknown; errorCode: string | null; errorMessage: string | null;
  retryable: boolean; attemptCount: number; maxAttempts: number; createdAt: string; updatedAt: string; completedAt: string | null;
}
export interface SnapshotInput {
  key: string; revision: number; schemaVersion: number; payload: unknown; contentHash: string;
  capturedAt: string;
}
export interface SnapshotRecord extends SnapshotInput {
  updatedAt: string; fresh?: boolean;
}

export function requiredCapability(type: CommandType): string {
  if (type.startsWith("scraper.")) return "scraping";
  if (type.startsWith("xvideo.")) return type === "xvideo.export_r2" ? "r2-video" : "video";
  if (type.startsWith("automation.") || type.startsWith("instagram.") || type.startsWith("whatsapp.")) return "automation";
  if (type.startsWith("wordpress.")) return "wordpress";
  if (type.startsWith("news.") || type.startsWith("publish.")) return "publishing";
  return "core";
}
export function resourceKeyFor(type: CommandType, payload: Record<string, unknown>): string | null {
  if (type.startsWith("whatsapp.")) return "whatsapp:profile_default";
  if (["automation.start", "automation.stop", "automation.restart"].includes(type)) return "automation:runtime";
  if (type === "xvideo.create_upload") return `video-upload:${String(payload.uploadId)}`;
  if (type.startsWith("xvideo.")) return `video:${String(payload.jobId ?? "pipeline")}`;
  if (type === "news.publish" || type === "wordpress.share") {
    // Was a single "publishing:global" key for every command of these two
    // types, so the local backend's own concurrency (up to 3 parallel
    // news_publish jobs, WhatsApp/X already serialized in their own
    // single-consumer queues, see WebApp_HolaSalta/CLAUDE.md) never got
    // used — one command claimed here always blocked every other queued
    // one, whatever platforms it touched (see the concurrency audit,
    // Hallazgo 02). Keying by the *set* of platforms instead means two
    // commands publishing to the exact same platforms still serialize
    // (the common case: same behavior as before), but a command that
    // doesn't share any platform combination with another can now be
    // claimed and run at the same time.
    const platforms = Array.isArray((payload as { platforms?: unknown }).platforms)
      ? ((payload as { platforms: unknown[] }).platforms as unknown[]).map((p) => String(p))
      : [];
    const uniqueSorted = [...new Set(platforms)].sort();
    return uniqueSorted.length ? `publishing:${uniqueSorted.join("+")}` : "publishing:global";
  }
  // Own key: a long retry must not delay pausing another post. The backend decides who gets each one.
  if (type === "instagram.manual") return `instagram:${String(payload.id)}`;
  if (type.startsWith("instagram.")) return "instagram:default";
  return null;
}
export function hasExternalSideEffect(type: CommandType): boolean {
  return ["news.publish", "wordpress.share", "xvideo.publish", "xvideo.confirm_text", "xvideo.batch.publish", "xvideo.share_test", "instagram.pending.retry", "whatsapp.group_set.save"].includes(type);
}

export const severities = ["info", "warning", "error", "critical"] as const;
export type Severity = typeof severities[number];
// The monitor owns incidents and sends whole rows; the server upserts by id.
export const incidentRowSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{32}$/),
  key: z.string().min(1).max(300),
  kind: z.enum(["condition", "event"]),
  severity: z.enum(severities),
  title: z.string().min(1).max(300),
  detail: z.string().max(6000),
  status: z.enum(["open", "resolved"]),
  count: z.number().int().min(1),
  firstAt: z.string().datetime(),
  lastAt: z.string().datetime(),
  resolvedAt: z.string().datetime().nullable(),
}).strict();
export type IncidentRow = z.infer<typeof incidentRowSchema>;
export type NotificationRecord = IncidentRow & { read: boolean };
