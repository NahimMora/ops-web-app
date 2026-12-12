export type ListItem = Record<string, any>;
export function isObject(value: unknown): value is ListItem {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}
export function normalizeItems(value: unknown): ListItem[] {
  if (Array.isArray(value)) return value.filter(isObject);
  if (!isObject(value)) return [];
  for (const key of ["items", "jobs", "pending", "articles"]) if (Array.isArray(value[key])) return value[key].filter(isObject);
  return [];
}
