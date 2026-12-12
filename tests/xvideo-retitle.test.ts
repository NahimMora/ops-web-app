import { describe, expect, it, vi } from "vitest";

vi.mock("../apps/agent/src/config.js", () => ({ agentConfig: { r2: {} } }));
const { executeCommand } = await import("../apps/agent/src/executors.js");

const ctx = { progress: async () => undefined, traceId: "t1", sideEffect: async () => undefined } as any;
const command = { type: "xvideo.update", payload: { jobId: "j1", title: "Titulo nuevo", caption: "Texto" } } as any;

describe("agent: cambio de titulo de un video (12/12, se cortaba a los 300 s)", () => {
  it("con el render en cola espera el resultado consultando el trabajo, no la peticion", async () => {
    vi.useFakeTimers();
    const patch = vi.fn(async () => ({ job_id: "j1", status: "queued" }));
    const states = [{ status: "processing" }, { status: "failed", error: "Remotion no devolvio el video." }];
    const get = vi.fn(async () => ({ job_id: "j1", ...states.shift() }));
    const running = executeCommand(command, { patch, get } as any, ctx);
    await vi.runAllTimersAsync();
    const result = await running;
    vi.useRealTimers();
    expect(patch).toHaveBeenCalledWith("/api/x-video/jobs/j1", { title: "Titulo nuevo", caption: "Texto" }, 120000);
    expect(get).toHaveBeenCalledTimes(2);
    expect(result.status).toBe("failed");
  });
  it("si solo cambia el texto no hay render y no consulta nada", async () => {
    const patch = vi.fn(async () => ({ job_id: "j1", status: "failed" }));
    const get = vi.fn();
    const result = await executeCommand(command, { patch, get } as any, ctx);
    expect(get).not.toHaveBeenCalled();
    expect(result.status).toBe("failed");
  });
});
