import { describe, expect, it } from "vitest";
import { fitSize, jpegName, looksLikeImage, needsConversion } from "../apps/web/src/lib/image-prepare";

const MB = 1024 * 1024;

describe("fotos para nota manual", () => {
  it("sube tal cual lo que el servidor ya acepta", () => {
    expect(needsConversion({ type: "image/jpeg", size: 2 * MB })).toBe(false);
    expect(needsConversion({ type: "image/png", size: 3 * MB })).toBe(false);
  });

  it("convierte las fotos del iPhone: HEIC o más de 3 MB", () => {
    expect(needsConversion({ type: "image/heic", size: 1 * MB })).toBe(true);
    expect(needsConversion({ type: "", size: 1 * MB })).toBe(true);
    expect(needsConversion({ type: "image/jpeg", size: 6 * MB })).toBe(true);
  });

  it("reconoce una foto aunque el navegador no diga el tipo", () => {
    expect(looksLikeImage({ type: "", name: "IMG_1234.HEIC" })).toBe(true);
    expect(looksLikeImage({ type: "image/heif", name: "x" })).toBe(true);
    expect(looksLikeImage({ type: "application/pdf", name: "nota.pdf" })).toBe(false);
  });

  it("achica por el lado más largo sin deformar", () => {
    expect(fitSize(4032, 3024, 2048)).toEqual({ width: 2048, height: 1536 });
    expect(fitSize(3024, 4032, 2048)).toEqual({ width: 1536, height: 2048 });
    expect(fitSize(1200, 800, 2048)).toEqual({ width: 1200, height: 800 });
  });

  it("nombra el resultado como JPG", () => {
    expect(jpegName("IMG_1234.HEIC")).toBe("IMG_1234.jpg");
    expect(jpegName("foto")).toBe("foto.jpg");
  });
});
