import { describe, expect, it, vi } from "vitest";

vi.mock("../apps/agent/src/config.js", () => ({ agentConfig: { r2: {} } }));
const { failureOf } = await import("../apps/agent/src/executors.js");

describe("agent: resultado local fallido (incidente 2026-12-10)", () => {
  it("un lote de video fallido se cierra como fallo con el codigo y el motivo del Manager", () => {
    const failure = failureOf({ status: "failed", localJobId: "b1", result: { batch: { job_id: "b1" }, final: { status: "failed", current_stage: "batch_finished", error_code: "download_timeout", error_message: "yt-dlp supero el tiempo limite de 30 segundos." }, previews: [] } });
    expect(failure).toEqual({ status: "failed", errorCode: "download_timeout", errorMessage: "yt-dlp supero el tiempo limite de 30 segundos." });
  });
  it("un video suelto fallido usa su campo error", () => {
    expect(failureOf({ status: "failed", result: { status: "failed", error_code: "render_failed", error: "Remotion no devolvio el video." } }))
      .toEqual({ status: "failed", errorCode: "render_failed", errorMessage: "Remotion no devolvio el video." });
  });
  it("sin datos del Manager igual explica que fallo", () => {
    expect(failureOf({ status: "failed", result: { status: "failed" } })).toEqual({ status: "failed", errorCode: "local_job_failed", errorMessage: "El trabajo local termino con error." });
  });
  it("los exitos y los parciales se siguen cerrando con complete", () => {
    for (const status of ["completed", "partial_success", "completed_unverified"] as const) expect(failureOf({ status, result: {} })).toBeNull();
  });
});
