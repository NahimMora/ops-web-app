// Grupos y conjuntos de WhatsApp tal como llegan de los snapshots.
import type { ContentItem } from "../ui";

export function normalizeGroups(payload: unknown): ContentItem[] {
  if (Array.isArray(payload)) return payload.filter(isObject);
  if (!isObject(payload)) return [];
  for (const key of ["grupos", "groups", "items"]) if (Array.isArray(payload[key])) return payload[key].filter(isObject);
  return [];
}

export function normalizeSets(payload: unknown): ContentItem[] {
  if (Array.isArray(payload)) return payload.filter(isObject);
  if (!isObject(payload)) return [];
  for (const key of ["sets", "items", "group_sets"]) if (Array.isArray(payload[key])) return payload[key].filter(isObject);
  return [];
}

function isDefaultGroupSet(set: ContentItem) {
  if (set.default === true || set.predeterminado === true) return true;
  return /(^|[-_\s])(predeterminado|default)([-_\s]|$)/i.test(`${String(set.id ?? "")} ${String(set.nombre ?? "")}`);
}

export function pickDefaultGroupSet(sets: ContentItem[]) {
  return sets.find(isDefaultGroupSet) ?? sets[0] ?? null;
}

export function resolveSelectedGroups(groups: ContentItem[], selectedIds: string[], selectedSet: ContentItem | null) {
  const setGroups = normalizeGroups(selectedSet);
  return setGroups.length ? setGroups : groups.filter((group) => selectedIds.includes(String(group.id)));
}

function isObject(value: unknown): value is ContentItem {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
