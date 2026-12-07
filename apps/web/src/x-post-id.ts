/** El id de un post a partir del número o del enlace (…/status/123). */
export function postIdFrom(value: string): string | null {
  return /^(?:https?:\/\/(?:www\.)?(?:x|twitter)\.com\/\S*\/status\/)?([0-9]{1,19})(?:[/?#]\S*)?$/.exec(value.trim())?.[1] ?? null;
}
