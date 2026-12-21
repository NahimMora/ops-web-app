// Un trabajo del panel contado en castellano: qué fue, sobre qué, cómo terminó y, si falló, por qué en palabras simples.
// Funciones puras (sin React), probadas en tests/command-explain.test.ts.
type Command = { type: string; status: string; payload?: unknown; result?: unknown; errorCode?: string | null; errorMessage?: string | null };
type Item = Record<string, any>;

export type Tone = "ok" | "warn" | "bad" | "progress" | "neutral" | "info";
export type Outcome = { label: string; tone: Tone; reason: string; protective: boolean };

const ACTIVE = new Set(["queued", "claimed", "running"]);

/** Errores conocidos → explicación. `protective`: el sistema evitó a propósito algo repetido; no es una falla. */
const KNOWN: Array<{ test: RegExp; label: string; reason: string; protective?: boolean }> = [
  { test: /ya est[aá] en el feed/i, label: "Ya estaba publicada", reason: "Esa nota ya estaba en Instagram: el sistema no la repitió.", protective: true },
  { test: /ya sali[oó] como reel/i, label: "Ya había salido", reason: "Esa nota ya había salido como reel: no se repitió.", protective: true },
  { test: /ya no est[aá] en la cola/i, label: "Ya no estaba en la cola", reason: "La nota ya se había publicado o cancelado cuando llegó el pedido.", protective: true },
  { test: /ya hay una (operaci[oó]n|publicaci[oó]n)[^.]*en curso/i, label: "Ya había otro pedido en curso", reason: "Se esperaba que terminara el anterior. No hizo falta repetirlo.", protective: true },
  { test: /pausa(da)? de publicaci[oó]n|publication.?pause|\b423\b/i, label: "Publicación en pausa", reason: "La publicación estaba pausada. No salió nada." },
  { test: /no encontrad|not found|\b404\b/i, label: "Ya no existía", reason: "Lo que se pidió ya se había borrado o limpiado. Refrescá la lista." },
  { test: /la url debe apuntar|no reconoc[ií] ning[uú]n enlace/i, label: "Enlace no válido", reason: "El enlace no es de un post de X o de YouTube." },
  { test: /fetch failed|ECONNRESET|ETIMEDOUT|socket hang up/i, label: "Se cortó la conexión", reason: "La PC no respondió a tiempo. Revisá en la lista si el pedido terminó igual antes de repetirlo." },
  { test: /timeout|tard[oó] demasiado|venci[oó]/i, label: "Tardó demasiado", reason: "El trabajo superó el tiempo máximo. Revisá si terminó antes de repetirlo." },
  { test: /source_no_video|no tiene video/i, label: "El post no tiene video", reason: "El enlace no trae un video para descargar." },
  { test: /download_blocked|\b403\b/i, label: "Descarga bloqueada", reason: "La red social bloqueó la descarga." },
  { test: /falta el t[ií]tulo/i, label: "Falta el título", reason: "Escribí el título del video y volvé a confirmar." },
];

/** Saca prefijos técnicos ("Local API 409:", JSON) y deja la frase legible. */
export function cleanError(text: string): string {
  let out = String(text ?? "").trim();
  out = out.replace(/^(Error:\s*)?(Local API|API local)\s*\d{3}\s*[:-]?\s*/i, "");
  const json = out.match(/"(detail|message|error)"\s*:\s*"([^"]+)"/);
  if (json) out = json[2];
  out = out.replace(/https?:\/\/\S+/g, (url) => url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 40));
  return out.length > 220 ? `${out.slice(0, 217)}…` : out;
}

export function commandOutcome(command: Command): Outcome {
  if (ACTIVE.has(command.status)) return { label: command.status === "queued" ? "Esperando a la PC" : "En curso", tone: "progress", reason: "", protective: false };
  if (command.status === "completed") return { label: "Hecho", tone: "ok", reason: "", protective: false };
  if (command.status === "cancelled") return { label: "Cancelado", tone: "neutral", reason: "", protective: false };
  const raw = `${command.errorCode ?? ""} ${command.errorMessage ?? ""}`;
  const known = KNOWN.find((entry) => entry.test.test(raw));
  if (known) return { label: known.label, tone: known.protective ? "info" : "bad", reason: known.reason, protective: Boolean(known.protective) };
  if (command.status === "partial_success") return { label: "Hecho en parte", tone: "warn", reason: cleanError(command.errorMessage ?? "") || "Algunos destinos no salieron.", protective: false };
  if (["completed_unverified", "requires_attention", "waiting_manual_retry"].includes(command.status)) return { label: "Sin confirmar", tone: "warn", reason: cleanError(command.errorMessage ?? "") || "No se pudo confirmar el resultado. No se reintenta solo.", protective: false };
  return { label: "Falló", tone: "bad", reason: cleanError(command.errorMessage ?? "") || "Terminó con error y sin detalle.", protective: false };
}

const titleOf = (value: unknown) => {
  if (!value || typeof value !== "object") return "";
  const item = value as Item;
  return String(item.titulo ?? item.title?.rendered ?? item.title ?? "").replace(/<[^>]+>/g, "").trim();
};
const count = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : "");

/** Sobre qué actuó el trabajo, en una línea ("2 noticias: …", "3 enlaces", "Instagram · Ya la publiqué"). */
export function commandSubject(command: Command): string {
  const p = (command.payload ?? {}) as Item;
  const platforms = Array.isArray(p.platforms) && p.platforms.length ? ` → ${p.platforms.join(", ")}` : "";
  switch (command.type) {
    case "news.publish": {
      const items = Array.isArray(p.directNewsItems) ? p.directNewsItems : [];
      const many = count(items.length || (p.selectedIndices?.length ?? 0), "noticia", "noticias");
      return items.length === 1 ? `${titleOf(items[0])}${platforms}` : many ? `${many}${platforms}` : platforms.replace(/^ → /, "A ");
    }
    case "wordpress.share": return `${titleOf(p.post)}${platforms}`;
    case "instagram.manual": return `${titleOf(p) || `Nota ${String(p.id ?? "").slice(0, 10)}`} · ${({ tomar: "Publicar a mano", publicada: "Ya la publiqué", devolver: "Devolver al automático" } as Item)[p.action] ?? p.action}`;
    case "xvideo.instagram": return `Video ${String(p.jobId ?? "").slice(0, 8)} · ${({ publicada: "Ya lo publiqué en Instagram", descartar: "No publicar en Instagram" } as Item)[p.action] ?? p.action}`;
    case "xvideo.create_url": return String(p.sourceUrl ?? "").replace(/^https?:\/\/(www\.)?/, "");
    case "xvideo.batch.create": return count(Array.isArray(p.sourceUrls) ? p.sourceUrls.length : 0, "enlace", "enlaces");
    case "xvideo.batch.publish": case "xvideo.delete": return count(Array.isArray(p.jobIds) ? p.jobIds.length : 0, "video", "videos") + platforms;
    case "xvideo.publish": case "xvideo.confirm_text": case "xvideo.update": return `${String(p.title ?? "").trim() || `Video ${String(p.jobId ?? "").slice(0, 8)}`}${platforms}`;
    case "news.save": return count(Array.isArray(p.items) ? p.items.length : 0, "noticia guardada", "noticias guardadas");
    case "scraper.titles": case "scraper.details": case "scraper.all.details": return String(p.source ?? (Array.isArray(p.sources) ? p.sources.join(", ") : "")) || "";
    default: return "";
  }
}

export type JobFilter = "all" | "active" | "problems" | "done";
export function jobFilterOf(command: Command): Exclude<JobFilter, "all"> {
  if (ACTIVE.has(command.status)) return "active";
  const outcome = commandOutcome(command);
  return outcome.tone === "bad" || outcome.tone === "warn" ? "problems" : "done";
}

/** Trabajos de la cola de la PC (`automation.jobs`): su tipo en castellano. */
const LOCAL_JOBS: Record<string, string> = {
  news_publish: "Publicar noticias", x_video_publish: "Video (armado o publicación)", x_video_batch: "Lote de videos",
  wordpress_share: "Compartir nota de la web", instagram_manual: "Instagram a mano",
};
export function localJobLabel(job: Item): string {
  const type = String(job.type ?? "");
  return String(job.title ?? "").trim() || LOCAL_JOBS[type] || type.replace(/_/g, " ") || "Trabajo";
}
