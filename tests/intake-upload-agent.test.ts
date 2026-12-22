import { describe, expect, it, vi } from "vitest";

vi.mock("../apps/agent/src/config.js", () => ({ agentConfig: { r2: {} } }));
const { executeCommand } = await import("../apps/agent/src/executors.js");

describe("agente: alta de archivo propio (21/12)", () => {
  it("con título y texto propios y destinos, se arma y se publica sin volver a entrar", async () => {
    vi.stubGlobal("fetch", async () => new Response(new Blob(["demo"], { type: "video/mp4" })));
    try {
      const upload = { fileName: "demo.mp4", contentType: "video/mp4", sizeBytes: 4, title: "Portada", caption: "Texto final", textMode: "manual", quality: "normal" };
      let publishing = false;
      const post = vi.fn(async () => { publishing = true; return {}; });
      const get = vi.fn(async () => ({ job_id: "j1", status: "ready", render_revision: 1, publish_status: publishing ? "success" : "idle" }));
      const sideEffect = vi.fn(async () => undefined);
      const result = await executeCommand({ type: "xvideo.create_upload", payload: { uploadId: "u1", platforms: ["instagram"], whatsappGroups: [] } } as any,
        { form: vi.fn(async () => ({ job_id: "j1" })), get, post } as any,
        { progress: async () => undefined, traceId: "t", sideEffect, getTemporaryMediaUpload: async () => ({ upload, downloadUrl: "https://example.test/demo" }), completeTemporaryMediaUpload: async () => ({}) } as any);
      expect(post).toHaveBeenCalledWith("/api/x-video/jobs/j1/publish", expect.objectContaining({ platforms: ["instagram"] }), expect.any(Number));
      expect(sideEffect).toHaveBeenCalled();
      expect(result.status).toBe("completed");
    } finally { vi.unstubAllGlobals(); }
  });

  it("agente: un video propio que espera el título termina enseguida, no queda 4 h en curso", async () => {
    vi.stubGlobal("fetch", async () => new Response(new Blob(["demo"], { type: "video/mp4" })));
    try {
      const upload = { fileName: "demo.mp4", contentType: "video/mp4", sizeBytes: 4, title: "", caption: "", textMode: "auto", quality: "normal" };
      const result = await executeCommand({ type: "xvideo.create_upload", payload: { uploadId: "u1", platforms: [] } } as any,
        { form: vi.fn(async () => ({ job_id: "j1" })), get: vi.fn(async () => ({ job_id: "j1", status: "created", error_code: "title_required", title: "" })) } as any,
        { progress: async () => undefined, traceId: "t", sideEffect: async () => undefined, getTemporaryMediaUpload: async () => ({ upload, downloadUrl: "https://example.test/demo" }), completeTemporaryMediaUpload: async () => ({}) } as any);
      expect(result.status).toBe("completed");
    } finally { vi.unstubAllGlobals(); }
  });});