// Prepara una foto para subirla como imagen de una nota manual.
// Las fotos del iPhone pesan 3-8 MB y muchas vienen en HEIC: el servidor acepta JPG, PNG o WebP de hasta 3 MB.
// Lo que ya entra se sube tal cual; lo demás se redibuja en el teléfono como JPG de hasta 2048 px.
// Máxima compatibilidad (16/12): el selector pide JPG/PNG/WebP para que iOS convierta el HEIC al elegirla; la foto se
// abre primero con createImageBitmap y, si el navegador no puede, con <img> por data: (la CSP del panel no admite
// blob:); si no se puede abrir pero ya entra, se sube igual. Cada error dice en qué paso falló.

export const UPLOAD_MAX_BYTES = 3 * 1024 * 1024;
const TARGET_BYTES = Math.floor(2.6 * 1024 * 1024);
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
/** Para el <input type=file>: sin HEIC a propósito, así iOS entrega JPG. */
export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";
const ATTEMPTS: Array<{ side: number; quality: number }> = [
  { side: 2048, quality: 0.86 },
  { side: 1800, quality: 0.8 },
  { side: 1440, quality: 0.75 },
  { side: 1080, quality: 0.7 },
];

export type PreparedImage = { blob: Blob; name: string; converted: boolean };

export class ImageStepError extends Error {
  constructor(public step: "abrir" | "convertir", message: string, public detail = "") {
    super(detail ? `${message} (${step}: ${detail})` : `${message} (${step})`);
  }
}

export function isAcceptedType(type: string): boolean {
  return ACCEPTED.includes(type);
}

export function needsConversion(file: { type: string; size: number }): boolean {
  return !isAcceptedType(file.type) || file.size > UPLOAD_MAX_BYTES;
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
  if (!needsConversion(file)) return { blob: file, name: safeName(file.name, file.type), converted: false };
  const image = await loadImage(file);
  try {
    let last: Blob | null = null;
    for (const attempt of ATTEMPTS) {
      const { width, height } = fitSize(image.width, image.height, attempt.side);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new ImageStepError("convertir", "Este navegador no pudo preparar la foto.", "sin canvas");
      context.fillStyle = "#fff"; // un PNG con transparencia no queda negro en JPG
      context.fillRect(0, 0, width, height);
      context.drawImage(image.source, 0, 0, width, height);
      last = await canvasJpeg(canvas, attempt.quality);
      canvas.width = 0; canvas.height = 0; // libera memoria en Safari
      if (last.size <= TARGET_BYTES) break;
    }
    if (!last || last.size > UPLOAD_MAX_BYTES) throw new ImageStepError("convertir", "La foto sigue pesando más de 3 MB después de achicarla.");
    return { blob: last, name: jpegName(file.name), converted: true };
  } finally {
    image.release();
  }
}

function safeName(name: string, type: string): string {
  if (name && name.length <= 150) return name;
  return `foto.${type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg"}`;
}

type LoadedImage = { source: CanvasImageSource; width: number; height: number; release: () => void };

async function loadImage(file: File): Promise<LoadedImage> {
  const reasons: string[] = [];
  if (typeof createImageBitmap === "function") {
    try {
      // "from-image" respeta la orientación de la cámara (EXIF).
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
      if (bitmap.width && bitmap.height) return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
      bitmap.close();
      reasons.push("bitmap vacío");
    } catch (cause) {
      reasons.push(`bitmap: ${errorName(cause)}`);
    }
  }
  try {
    const url = await readAsDataUrl(file);
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("img"));
      img.src = url;
    });
    if (img.naturalWidth && img.naturalHeight) return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => { img.src = ""; } };
    reasons.push("img vacía");
  } catch (cause) {
    reasons.push(`img: ${errorName(cause)}`);
  }
  const kind = file.type || file.name.split(".").pop() || "?";
  throw new ImageStepError("abrir", "No se pudo abrir la foto. Probá con otra o exportala como JPG.", `${kind}, ${(file.size / 1048576).toFixed(1)} MB, ${reasons.join("; ")}`);
}

function errorName(cause: unknown): string {
  return cause instanceof Error ? (cause.name !== "Error" ? cause.name : cause.message).slice(0, 40) : "error";
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("lectura"));
    reader.onerror = () => reject(new Error("lectura"));
    reader.readAsDataURL(file);
  });
}

async function canvasJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  const blob = await new Promise<Blob | null>((resolve) => {
    try { canvas.toBlob(resolve, "image/jpeg", quality); } catch { resolve(null); }
  });
  if (blob && blob.size) return blob;
  // Algunos Safari viejos devuelven null en toBlob con lienzos grandes.
  const dataUrl = canvas.toDataURL("image/jpeg", quality);
  const comma = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:image/jpeg") || comma < 0) throw new ImageStepError("convertir", "Este navegador no pudo preparar la foto.", "sin jpeg");
  const binary = atob(dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: "image/jpeg" });
}
