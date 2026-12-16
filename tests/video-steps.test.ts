import { describe, expect, it } from "vitest";
import { filterOf, isStale, videoNextLabel, videoStep } from "../apps/web/src/features/videos/video-list.js";

describe("pasos de un video y qué falta hacer", () => {
  it("ubica cada estado en su paso", () => {
    expect(videoStep({ status: "queued" })).toEqual({ step: "download", failed: false, done: false, waiting: false });
    expect(videoStep({ status: "processing", render_progress_percent: 40 }).step).toBe("render");
    expect(videoStep({ status: "ready" })).toEqual({ step: "publish", failed: false, done: false, waiting: true });
    expect(videoStep({ status: "created", error_code: "text_review" })).toEqual({ step: "text", failed: false, done: false, waiting: true });
    expect(videoStep({ status: "queued", text_review: "confirmed" }).step).toBe("render");
    expect(videoStep({ status: "ready", rerender_pending: true }).step).toBe("render");
    expect(videoStep({ status: "publishing" }).step).toBe("publish");
    expect(videoStep({ status: "completed" })).toEqual({ step: "publish", failed: false, done: true, waiting: false });
  });

  it("marca el paso que falló según el código", () => {
    expect(videoStep({ status: "failed", error_code: "download_blocked" })).toMatchObject({ step: "download", failed: true });
    expect(videoStep({ status: "failed", error_code: "render_timeout" })).toMatchObject({ step: "render", failed: true });
    expect(videoStep({ status: "failed", error_code: "publish_failed" })).toMatchObject({ step: "publish", failed: true });
    expect(videoNextLabel({ status: "failed", error_code: "download_failed" })).toEqual({ text: "Falló la descarga", tone: "bad" });
  });

  it("un video listo que ya salió no figura como pendiente de publicar; uno que falló en todos sí", () => {
    const partial = { status: "ready", platform_results: { instagram: { status: "completed", post_id: "1" }, facebook: { status: "failed", error: "x" } } };
    expect(filterOf(partial)).toBe("published");
    expect(videoNextLabel(partial).tone).toBe("warn");
    const allFailed = { status: "ready", platform_results: { instagram: { status: "failed", error: "x" } } };
    expect(filterOf(allFailed)).toBe("ready");
    expect(videoNextLabel(allFailed)).toEqual({ text: "Listo para publicar", tone: "brand" });
  });

  it("revisión del texto y videos trabados", () => {
    const now = Date.parse("2026-12-16T12:00:00Z");
    expect(videoNextLabel({ status: "created", error_code: "text_review" }, now)).toEqual({ text: "Revisá el texto", tone: "brand" });
    expect(videoNextLabel({ status: "created", error_code: "title_required" }, now)).toEqual({ text: "Falta el título", tone: "warn" });
    expect(filterOf({ status: "created", error_code: "text_review" }, now)).toBe("review");
    const zombie = { status: "queued", updated_at: "2026-11-26T10:00:00Z" };
    expect(isStale(zombie, now)).toBe(true);
    expect(filterOf(zombie, now)).toBe("error");
    expect(videoNextLabel(zombie, now).tone).toBe("bad");
    expect(isStale({ status: "queued", updated_at: "2026-12-16T10:00:00Z" }, now)).toBe(false);
    expect(isStale({ status: "ready", updated_at: "2026-11-26T10:00:00Z" }, now)).toBe(false);
  });
});
