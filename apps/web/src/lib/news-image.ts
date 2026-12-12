// Imagen mostrable de una noticia, sin dependencias (la usan ui.tsx y features/news).
type Item = Record<string, any>;

const HTTP = /^https?:\/\//i;
const URL_IN_TEXT = /https?:\/\/[^'"\s,\]]+/i;

function firstHttp(value: unknown): string {
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = firstHttp(entry);
      if (found) return found;
    }
    return "";
  }
  if (value && typeof value === "object") return firstHttp((value as Item).url ?? (value as Item).original ?? (value as Item).src);
  const text = String(value ?? "").trim();
  if (!text) return "";
  if (HTTP.test(text)) return text;
  // `imagenes_url` llega a veces como texto con formato de lista de Python: "['https://…', '…']".
  return text.match(URL_IN_TEXT)?.[0] ?? "";
}

/**
 * Imagen mostrable en el navegador. `imagen`/`imagen_optimizada` de las editoriales son rutas locales de Windows: nunca se usan.
 * Orden: vista previa en R2 → primera URL de `imagenes_url` → campos sueltos solo si son http(s).
 */
export function newsImage(item: Item): string {
  for (const candidate of [item.preview_image_url, item.imagenes_url, item.imagen_optimizada, item.imagen, item.image, item.thumbnail, item.imagen_url]) {
    const found = firstHttp(candidate);
    if (found) return found;
  }
  return "";
}

