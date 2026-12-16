// Destinos por defecto de un video: los últimos que eligió esta cuenta en este navegador, o Instagram y Facebook.
const KEY = "ops.video.destinations.v1";
export const DEFAULT_VIDEO_DESTINATIONS = ["instagram", "facebook"] as const;

export function rememberedVideoDestinations(userId: string): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(`${KEY}:${userId}`) ?? "null");
    if (Array.isArray(raw) && raw.length && raw.every((item) => typeof item === "string")) return raw.filter((item) => item !== "whatsapp");
  } catch { /* sin almacenamiento: los de siempre */ }
  return [...DEFAULT_VIDEO_DESTINATIONS];
}

export function rememberVideoDestinations(userId: string, platforms: readonly string[]): void {
  // WhatsApp necesita elegir grupos cada vez: no se recuerda como destino automático.
  const kept = platforms.filter((item) => item !== "whatsapp");
  if (!kept.length) return;
  try { window.localStorage.setItem(`${KEY}:${userId}`, JSON.stringify(kept)); } catch { /* sin almacenamiento */ }
}
