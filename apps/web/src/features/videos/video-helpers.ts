// Rough client-side heuristic for whether a title is likely to fail the
// server's overlay fit check (processor.py raises instead of clipping words,
// so a title that doesn't fit fails the whole render, not just the caption).
// Not pixel-exact — it's a soft warning to catch the failure before a wasted
// render, not a hard limit; the backend remains the source of truth.
const TITLE_OVERLAY_SOFT_LIMIT = 170;

export function titleOverlayWarning(title: string): string | null {
  const trimmed = title.trim();
  if (!trimmed) return null;
  if (trimmed.length > TITLE_OVERLAY_SOFT_LIMIT) {
    return `El título tiene ${trimmed.length} caracteres — es posible que no entre en el video (máx. 6 líneas) y el renderizado falle. Achicalo si podés.`;
  }
  const longestWord = Math.max(...trimmed.split(/\s+/).map((word) => word.length));
  if (longestWord > 28) {
    return "Hay una palabra muy larga sin espacios — puede no entrar en el ancho del video.";
  }
  return null;
}

// preview_upload_status sits in "pending"/"uploading" while the PC's agent
// hasn't finished (or hasn't started) uploading the preview clip to R2. If
// the agent was offline or the attempt got lost, this used to hang forever
// with no visible signal. preview_status_at (set by the backend whenever the
// status changes) lets the UI tell "still working" apart from "stuck."
const PREVIEW_STALE_MS = 3 * 60_000;

export function isPreviewStale(job: Record<string, any>): boolean {
  const status = String(job.preview_upload_status ?? "");
  if (!["pending", "uploading"].includes(status)) return false;
  const statusAt = job.preview_status_at ? Date.parse(String(job.preview_status_at)) : NaN;
  if (Number.isNaN(statusAt)) return false;
  return Date.now() - statusAt > PREVIEW_STALE_MS;
}

const VIDEO_ERROR_MESSAGES: Record<string, string> = {
  download_timeout: "La descarga del video de origen superó el tiempo límite. Probá de nuevo — si la URL es muy pesada o la red está lenta puede volver a pasar.",
  download_tool_missing: "Falta una herramienta en la PC para descargar el video (yt-dlp). Avisá para revisar la instalación.",
  download_blocked: "La red de origen bloqueó la descarga (suele pedir iniciar sesión). Hay que renovar las cookies de descarga en la PC; avisá para revisarlo y después volvé a cargar el enlace.",
  download_failed: "No se pudo descargar el video de origen. Revisá que la URL sea válida y pública, y probá de nuevo.",
  title_too_long: "El título no entra en el video ni con la fuente más chica. Achicalo y volvé a guardar los cambios.",
  render_timeout: "El armado del video superó el tiempo límite en la PC. Probá de nuevo; si se repite, puede ser un video muy pesado.",
  render_tool_missing: "Falta una herramienta en la PC para armar el video (ffmpeg/ffprobe). Avisá para revisar la instalación.",
  render_failed: "Falló el armado del video en la PC. Podés reintentar; si persiste, revisá el detalle técnico abajo.",
  publish_failed: "Falló la publicación. El video sigue listo — podés reintentar la publicación cuando quieras.",
  processing_failed: "Algo falló procesando este video. Podés reintentar; si persiste, revisá el detalle técnico abajo.",
};

export function videoErrorMessage(job: Record<string, any>): string | null {
  if (String(job.status) !== "failed") return null;
  const code = String(job.error_code ?? "");
  const friendly = VIDEO_ERROR_MESSAGES[code];
  const raw = String(job.error ?? "").trim();
  if (friendly) return raw && raw !== code ? `${friendly} (${raw})` : friendly;
  return raw || "Este video quedó en estado fallido.";
}


export function videoMime(file: File): "video/mp4" | "video/quicktime" | "video/x-m4v" | "video/webm" | null {
  const declared = file.type.split(";")[0]!.trim().toLowerCase();
  if (["video/mp4", "video/quicktime", "video/x-m4v", "video/webm"].includes(declared)) {
    return declared as "video/mp4" | "video/quicktime" | "video/x-m4v" | "video/webm";
  }
  const extension = file.name.toLowerCase().split(".").pop();
  return extension === "webm" ? "video/webm" : extension === "mov" ? "video/quicktime" : extension === "m4v" ? "video/x-m4v" : extension === "mp4" ? "video/mp4" : null;
}

/** Estado visible del texto de un video (etapa 1). */
export type SaveState = "clean" | "dirty" | "saving" | "saved" | "rendering" | "ready" | "error";
export const SAVE_TEXT: Record<SaveState, string> = {
  clean: "Sin cambios", dirty: "Cambios sin guardar", saving: "Guardando", saved: "Guardado",
  rendering: "Preparando nueva versión", ready: "Listo para publicar", error: "Error",
};

export type JobStateInput = { status: string; dirty: boolean; saving: boolean; rerenderPending: boolean };
/** Estado de edición que ve la persona. Sin guardar manda sobre todo lo demás. */
export function saveStateOf({ status, dirty, saving, rerenderPending }: JobStateInput): SaveState {
  if (dirty) return saving ? "saving" : "dirty";
  if (saving) return "saving";
  if (status === "failed") return "error";
  if (rerenderPending || ["queued", "processing", "rendering", "enhancing"].includes(status)) return "rendering";
  if (status === "ready") return "ready";
  return "clean";
}


/** Estado del guardado según el comando real (no según que el pedido se haya aceptado). */
export type EditorState = "dirty" | "sending" | "accepted" | "rendering" | "saved" | "error" | "conflict" | "clean";
export const EDITOR_TEXT: Record<EditorState, string> = {
  dirty: "Cambios sin guardar", sending: "Guardando…", accepted: "Pedido aceptado: la PC lo está aplicando",
  rendering: "Preparando la nueva versión del video", saved: "Guardado", error: "No se pudo guardar", conflict: "El texto cambió en el servidor mientras editabas",
  clean: "",
};
export function editorStateOf(input: { dirty: boolean; sending: boolean; conflict: boolean; commandStatus?: string | null; rerenderPending: boolean; jobStatus: string; savedNow: boolean }): EditorState {
  if (input.sending) return "sending";
  if (input.commandStatus === "failed" || input.commandStatus === "cancelled") return "error";
  if (input.conflict && input.dirty) return "conflict";
  if (input.commandStatus && ["queued", "claimed", "running"].includes(input.commandStatus)) return "accepted";
  if (input.dirty) return "dirty";
  if (input.rerenderPending || (input.savedNow && ["queued", "processing", "enhancing"].includes(input.jobStatus))) return "rendering";
  if (input.savedNow) return "saved";
  return "clean";
}
