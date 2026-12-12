// Destinos de publicación en un solo lugar. X sigue existiendo en los contratos y en los resultados históricos,
// pero está suspendido: no se ofrece para pedidos nuevos (reactivarlo = quitarlo de SUSPENDED_PLATFORMS).
export type PlatformKey = "web" | "instagram" | "facebook" | "whatsapp" | "x";

export const PLATFORMS: ReadonlyArray<{ key: PlatformKey; label: string }> = [
  { key: "web", label: "WordPress" },
  { key: "instagram", label: "Instagram" },
  { key: "facebook", label: "Facebook" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "x", label: "X" },
];

export const SUSPENDED_PLATFORMS: Readonly<Record<string, string>> = {
  x: "X está suspendido por decisión operativa. Se conservan sus resultados anteriores.",
};

export const NEWS_PLATFORM_KEYS: PlatformKey[] = ["web", "instagram", "facebook", "whatsapp", "x"];
export const VIDEO_PLATFORM_KEYS: PlatformKey[] = ["instagram", "facebook", "whatsapp", "x"];

export function platformLabel(key: string): string {
  return PLATFORMS.find((platform) => platform.key === key)?.label ?? key;
}
export function suspendedReason(key: string): string | null {
  return SUSPENDED_PLATFORMS[key] ?? null;
}
export function isSuspended(key: string): boolean {
  return key in SUSPENDED_PLATFORMS;
}
/** Selección inicial: todo lo permitido menos lo suspendido. */
export function defaultPlatforms(keys: readonly PlatformKey[]): PlatformKey[] {
  return keys.filter((key) => !isSuspended(key));
}
/** Nunca se envía un destino suspendido en un pedido nuevo, aunque la selección lo contenga. */
export function sendablePlatforms(selected: readonly string[]): string[] {
  return selected.filter((key) => !isSuspended(key));
}
