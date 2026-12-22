import type { CommandRecord, CommandType, NotificationRecord } from "../../../packages/contracts/src/index";

let csrfToken = "";
const inflight = new Map<string, Promise<any>>();

export type NotificationFeed = { items: NotificationRecord[]; unread: number; monitor: { lastSyncAt: string | null; silent: boolean } };

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, { ...init, credentials: "same-origin", headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), ...(csrfToken && init.method && init.method !== "GET" ? { "X-CSRF-Token": csrfToken } : {}), ...(init.headers ?? {}) } });
  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) { const error = new Error(body?.message || body?.error || `HTTP ${response.status}`) as Error & { code?: string; status?: number }; error.code = body?.error; error.status = response.status; throw error; }
  return body as T;
}

export async function login(email: string, password: string, totpCode?: string) {
  const result = await request<{ user: any; csrfToken: string }>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password, totpCode: totpCode || undefined }) }); csrfToken = result.csrfToken; return result.user;
}
export async function bootstrapAuth() { const me = await request<{ user: any }>("/api/auth/me"); const csrf = await request<{ csrfToken: string }>("/api/auth/csrf"); csrfToken = csrf.csrfToken; return me.user; }
export async function logout() { await request("/api/auth/logout", { method: "POST", body: "{}" }); csrfToken = ""; }
export const getDashboard = () => request<any>("/api/dashboard");
export const getCommands = (limit = 200) => request<{ items: CommandRecord[] }>(`/api/commands?limit=${limit}`);
export const getMyCommands = (type?: CommandType, limit = 30) => request<{ items: CommandRecord[] }>(`/api/commands/mine?limit=${limit}${type ? `&type=${encodeURIComponent(type)}` : ""}`);
export const getCommand = (id: string) => request<{ command: CommandRecord }>(`/api/commands/${encodeURIComponent(id)}`).then((data) => data.command);
export const getCommandEvents = (id: string) => request<any>(`/api/commands/${encodeURIComponent(id)}/events`);
export const getNotifications = () => request<NotificationFeed>("/api/notifications");
export const markNotificationsRead = (ids: string[]) => request<{ unread: number }>("/api/notifications/read", { method: "POST", body: JSON.stringify({ ids }) });
export const getAudit = () => request<any>("/api/audit");
export const cancelCommand = (id: string) => request<any>(`/api/commands/${encodeURIComponent(id)}/cancel`, { method: "POST", body: "{}" });
export const retryCommand = (id: string) => request<any>(`/api/commands/${encodeURIComponent(id)}/retry`, { method: "POST", body: "{}" });
export const clearFailedCommands = () => request<{ deleted: number }>("/api/commands/clear-failed", { method: "POST", body: "{}" });
export const setupTotp = () => request<{ secret: string; uri: string }>("/api/auth/totp/setup", { method: "POST", body: "{}" });
export const enableTotp = (code: string) => request("/api/auth/totp/enable", { method: "POST", body: JSON.stringify({ code }) });
export const uploadManualNewsImage = (dataUrl: string, fileName: string) => request<{ id: string; url: string; mimeType: string; sizeBytes: number }>("/api/manual-news/images", { method: "POST", body: JSON.stringify({ dataUrl, fileName }) });
export type TemporaryVideoUploadRequest = {
  fileName: string;
  contentType: "video/mp4" | "video/quicktime" | "video/x-m4v" | "video/webm";
  sizeBytes: number;
  title: string;
  caption: string;
  quality: "borrador" | "rapido" | "normal";
  textMode: "auto" | "manual" | "disabled";
  editorialContext?: string;
};
export type TemporaryVideoUploadTicket = {
  uploadId: string;
  uploadUrl: string;
  method: "PUT";
  headers: Record<string, string>;
  expiresAt: string;
  retentionExpiresAt: string;
  maxSizeBytes: number;
};
export const createTemporaryVideoUpload = (payload: TemporaryVideoUploadRequest) =>
  request<TemporaryVideoUploadTicket>("/api/xvideo/uploads", { method: "POST", body: JSON.stringify(payload) });
export type IntakeDestinations = { platforms: string[]; whatsappGroups: Array<Record<string, any>>; whatsappGroupSet: Record<string, any> | null };
/** `destinations`: publicar al terminar de armarse (solo con título y texto definitivos). Sin destinos, solo se arma. */
export const finalizeTemporaryVideoUpload = (uploadId: string, destinations?: IntakeDestinations | null) =>
  request<any>(`/api/xvideo/uploads/${encodeURIComponent(uploadId)}/finalize`, { method: "POST", body: JSON.stringify(destinations?.platforms.length ? destinations : {}) });
export function putTemporaryVideo(
  ticket: TemporaryVideoUploadTicket,
  file: File,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open(ticket.method, ticket.uploadUrl);
    for (const [name, value] of Object.entries(ticket.headers)) request.setRequestHeader(name, value);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.max(1, Math.min(99, Math.round((event.loaded / event.total) * 100))));
    };
    request.onerror = () => reject(new Error("No se pudo cargar el video a R2."));
    request.onabort = () => reject(new Error("La carga del video fue cancelada."));
    request.onload = () => request.status >= 200 && request.status < 300
      ? resolve()
      : reject(new Error(`R2 rechazó la carga (HTTP ${request.status}).`));
    request.send(file);
  });
}

/**
 * `submissionKey` identifica UN envío de la persona: si la respuesta se pierde y se reintenta con la misma clave, el
 * servidor devuelve el pedido ya creado en vez de crear otro (idempotencia). Sin clave, cada llamada es un pedido nuevo.
 */
export function createCommand(type: CommandType, payload: Record<string, unknown>, priority = 0, submissionKey?: string): Promise<any> {
  const signature = `${type}:${JSON.stringify(payload)}:${submissionKey ?? ""}`; const existing = inflight.get(signature); if (existing) return existing;
  const keyPromise = submissionKey ? Promise.resolve(`${type}:${submissionKey}`) : commandKey(type, signature);
  const promise = keyPromise.then((key) => request("/api/commands", { method: "POST", headers: { "Idempotency-Key": key }, body: JSON.stringify({ type, payload, priority }) })).finally(() => inflight.delete(signature));
  inflight.set(signature, promise); return promise;
}

async function commandKey(type: CommandType, signature: string): Promise<string> {
  const nonce = crypto.randomUUID();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${nonce}:${signature}`));
  const hash = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${type}:${hash}`;
}
