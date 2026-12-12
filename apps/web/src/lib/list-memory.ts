import { useCallback, useEffect, useState } from "react";

// Estado de una lista (filtros, búsqueda, pieza abierta) que sobrevive a cambiar de sección y volver, en esta pestaña.
const PREFIX = "ops.list.v1:";

export function readListMemory<T extends Record<string, unknown>>(key: string, defaults: T, storage?: Storage | null): T {
  try {
    const store = storage ?? (typeof sessionStorage === "undefined" ? null : sessionStorage);
    const parsed = JSON.parse(store?.getItem(PREFIX + key) ?? "null");
    if (!parsed || typeof parsed !== "object") return defaults;
    const next = { ...defaults };
    for (const name of Object.keys(defaults)) if (typeof parsed[name] === typeof defaults[name]) (next as Record<string, unknown>)[name] = parsed[name];
    return next;
  } catch {
    return defaults;
  }
}

export function useListMemory<T extends Record<string, unknown>>(key: string, defaults: T) {
  const [state, setState] = useState<T>(() => readListMemory(key, defaults));
  useEffect(() => {
    try { sessionStorage.setItem(PREFIX + key, JSON.stringify(state)); } catch { /* almacenamiento bloqueado */ }
  }, [key, state]);
  const set = useCallback((patch: Partial<T> | ((current: T) => Partial<T>)) => setState((current) => ({ ...current, ...(typeof patch === "function" ? patch(current) : patch) })), []);
  return { state, set };
}

/** Cambia el estado guardado de otra lista (p. ej. abrir Preparadas ya filtrada en la tanda recién preparada). */
export function patchListMemory(key: string, patch: Record<string, unknown>, storage?: Storage | null) {
  try {
    const store = storage ?? sessionStorage;
    const current = JSON.parse(store.getItem(PREFIX + key) ?? "{}");
    store.setItem(PREFIX + key, JSON.stringify({ ...(current && typeof current === "object" ? current : {}), ...patch }));
  } catch { /* almacenamiento bloqueado */ }
}
