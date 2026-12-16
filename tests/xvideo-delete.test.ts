import { describe, expect, it, vi } from "vitest";
vi.mock("../apps/agent/src/config.js", () => ({ agentConfig: { r2: {} } }));
import { isStaleVideoJob, STALE_VIDEO_MS } from "../apps/agent/src/executors.js";
import { parseCommandPayload, resourceKeyFor } from "../packages/contracts/src/index.js";

describe("eliminar videos", () => {
  it("solo un video en cola sin cambios hace más de 6 h cuenta como trabado", () => {
    const old = new Date(Date.now() - STALE_VIDEO_MS - 60_000).toISOString();
    expect(isStaleVideoJob({ status: "queued", updated_at: old })).toBe(true);
    expect(isStaleVideoJob({ status: "queued", updated_at: new Date().toISOString() })).toBe(false);
    expect(isStaleVideoJob({ status: "processing", updated_at: old })).toBe(false);
  });
  it("el pedido exige ids y la confirmación del texto nunca fuerza destinos", () => {
    expect(() => parseCommandPayload("xvideo.delete", { jobIds: [] })).toThrow();
    expect(parseCommandPayload("xvideo.confirm_text", { jobId: "abc", title: "Hola" })).toMatchObject({ platforms: [] });
    expect(resourceKeyFor("xvideo.confirm_text", { jobId: "abc" })).toBe("video:abc");
  });
});
