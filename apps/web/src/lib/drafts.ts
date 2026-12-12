// Borradores locales: sobreviven al cambio de sección y a una recarga en el mismo navegador.
// Aislados por cuenta, tipo de pieza e id. Solo texto editable: nunca tokens, credenciales ni URLs firmadas.
export type FieldState = { base: string; draft: string | null };
export type Reconciled = { state: FieldState; conflict: boolean };

export const fieldValue = (field: FieldState) => field.draft ?? field.base;
export const isDirty = (field: FieldState) => field.draft !== null && field.draft !== field.base;

/** Edición del operador. Volver al valor base deja de ser borrador. */
export function editField(field: FieldState, value: string): FieldState {
  return { base: field.base, draft: value === field.base ? null : value };
}

/**
 * Llega un valor del servidor (polling). Sin edición local se muestra el nuevo; con edición local se protege y,
 * si el servidor cambió por su lado, se avisa el conflicto. Si coincide con lo escrito, el borrador queda saldado.
 */
export function reconcileField(field: FieldState, server: string): Reconciled {
  if (!isDirty(field)) return { state: { base: server, draft: null }, conflict: false };
  if (server === field.draft) return { state: { base: server, draft: null }, conflict: false };
  return { state: { base: field.base, draft: field.draft }, conflict: server !== field.base };
}

/** El guardado salió bien: lo guardado pasa a ser la base. Lo escrito después se conserva como borrador. */
export function markSaved(field: FieldState, saved: string): FieldState {
  return { base: saved, draft: field.draft === saved ? null : field.draft };
}

export type StoredDraft = { base: Record<string, string>; values: Record<string, string>; at: number };

const PREFIX = "ops.draft.v1:";
const storageOf = (storage?: Storage): Storage | null => {
  if (storage) return storage;
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
};
const keyOf = (userId: string, kind: string, id: string) => `${PREFIX}${userId}:${kind}:${id}`;

export function saveDraft(userId: string, kind: string, id: string, draft: StoredDraft, storage?: Storage) {
  const store = storageOf(storage); if (!store || !userId || !id) return;
  try { store.setItem(keyOf(userId, kind, id), JSON.stringify(draft)); } catch { /* cuota llena: el borrador queda solo en memoria */ }
}
export function loadDraft(userId: string, kind: string, id: string, storage?: Storage): StoredDraft | null {
  const store = storageOf(storage); if (!store || !userId || !id) return null;
  try {
    const parsed = JSON.parse(store.getItem(keyOf(userId, kind, id)) ?? "null");
    if (!parsed || typeof parsed !== "object" || typeof parsed.values !== "object") return null;
    return { base: parsed.base ?? {}, values: parsed.values, at: Number(parsed.at) || 0 };
  } catch { return null; }
}
export function clearDraft(userId: string, kind: string, id: string, storage?: Storage) {
  const store = storageOf(storage); if (!store) return;
  try { store.removeItem(keyOf(userId, kind, id)); } catch { /* sin acceso */ }
}
function userKeys(userId: string, store: Storage): string[] {
  const prefix = `${PREFIX}${userId}:`;
  return Array.from({ length: store.length }, (_, index) => store.key(index) ?? "").filter((key) => key.startsWith(prefix));
}
export function countUserDrafts(userId: string, storage?: Storage): number {
  const store = storageOf(storage); return store && userId ? userKeys(userId, store).length : 0;
}
/** Al cerrar sesión: se borran los borradores de esa cuenta (la pantalla avisa antes si había pendientes). */
export function clearUserDrafts(userId: string, storage?: Storage) {
  const store = storageOf(storage); if (!store || !userId) return;
  for (const key of userKeys(userId, store)) store.removeItem(key);
}

/** Valores a mostrar para un campo cuando hay borrador guardado en el navegador y el servidor no cambió. */
export function restoreField(base: string, stored: StoredDraft | null, name: string): FieldState {
  const draft = stored?.values[name];
  if (draft === undefined || draft === base) return { base, draft: null };
  return { base, draft };
}
