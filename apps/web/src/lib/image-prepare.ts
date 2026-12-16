// Prepara una foto para subirla como imagen de una nota manual.
// Las fotos del iPhone pesan 3-8 MB y muchas vienen en HEIC: el servidor acepta JPG, PNG o WebP de hasta 3 MB.
// Lo que ya entra se sube tal cual; lo demás se redibuja en el teléfono como JPG de hasta 2048 px.

export const UPLOAD_MAX_BYTES = 3 * 1024 * 1024;
const TARGET_BYTES = Math.floor(2.6 * 1024 * 1024);
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const ATTEMPTS: Array<{ side: number; quality: number }> = [
  { side: 2048, quality: 0.86 },
  { side: 1800, quality: 0.8 },
  { side: 1440, quality: 0.75 },
  { side: 1080, quality: 0.7 },
];

export type PreparedImage = { blob: Blob; name: string; converted: boolean };

export function needsConversion(file: { type: string; size: number }): boolean {
  return !ACCEPTED.includes(file.type) || file.size > UPLOAD_MAX_BYTES;
}

export function looksLikeImage(file: { type: string; name: string }): boolean {
  return file.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif|gif|bmp|tiff?)$/i.test(file.name);
}

export function jpegName(name: string): string {
  const base = name.replace(/\.[^./\\]+$/, "") || "foto";
  return `${base}.jpg`;
}

export function fitSize(width: number, height: number, maxSide: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxSide) return { width, height };
  const scale = maxSide / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export async function prepareImage(file: File): Promise<PreparedImage> {
  if (!needsConversion(file)) return { blob: file, name: file.name, converted: false };
  const image = await loadImage(file);
  try {
    let last: Blob | null = null;
    for (const attempt of ATTEMPTS) {
      const { width, height } = fitSize(image.width, image.height, attempt.side);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Este navegador no pudo preparar la foto.");
      context.fillStyle = "#fff"; // un PNG con transparencia no queda negro en JPG
      context.fillRect(0, 0, width, height);
      context.drawImage(image.source, 0, 0, width, height);
      last = await canvasBlob(canvas, attempt.quality);
      canvas.width = 0; canvas.height = 0; // libera memoria en Safari
      if (last.size <= TARGET_BYTES) break;
    }
    if (!last || last.size > UPLOAD_MAX_BYTES) throw new Error("La foto sigue pesando más de 3 MB después de achicarla.");
    return { blob: last, name: jpegName(file.name), converted: true };
  } finally {
    image.release();
  }
}

type LoadedImage = { source: CanvasImageSource; width: number; height: number; release: () => void };

async function loadImage(file: File): Promise<LoadedImage> {
  // <img> respeta la orientación de la cámara (EXIF) y en Safari abre HEIC.
  // Va como data: y no como blob:, porque la política de seguridad del panel (img-src) no permite blob: (16/12).
  const url = await readAsDataUrl(file);
  const img = new Image();
  img.decoding = "async";
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("No se pudo abrir la foto. Probá con otra o exportala como JPG."));
    img.src = url;
  });
  const width = img.naturalWidth, height = img.naturalHeight;
  if (!width || !height) throw new Error("No se pudo abrir la foto. Probá con otra o exportala como JPG.");
  return { source: img, width, height, release: () => { img.src = ""; } };
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("No se pudo leer la foto."));
    reader.onerror = () => reject(new Error("No se pudo leer la foto."));
    reader.readAsDataURL(file);
  });
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Este navegador no pudo preparar la foto.")), "image/jpeg", quality);
  });
}
