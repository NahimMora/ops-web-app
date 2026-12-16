import { describe, expect, it } from "vitest";
import { filterOf, videoNextLabel, videoStep } from "../apps/web/src/features/videos/video-list.js";

describe("pasos de un video y qué falta hacer", () => {
  it("ubica cada estado en su paso", () => {
    expect(videoStep({ status: "queued" })).toEqual({ step: "download", failed: false, done: false });
    expect(videoStep({ status: "processing", render_progress_percent: 40 }).step).toBe("render");
    expect(videoStep({ status: "ready" })).toEqual({ step: "review", failed: false, done: false });
    expect(videoStep({ status: "ready", rerender_pending: true }).step).toBe("render");
    expect(videoStep({ status: "publishing" }).step).toBe("publish");
    expect(videoStep({ status: "completed" })).toEqual({ step: "publish", failed: false, done: true });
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
});
