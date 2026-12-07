import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { enrichJobsFromItems, toJobRecord, toXEngine } from "../apps/monitor/src/collect.js";
import { emptyState, evaluate, jobFailure, type MonitorState, statusBlock, type Snapshot } from "../apps/monitor/src/evaluate.js";
import { computeOpsAlerts } from "../apps/web/src/ui.js";
import { XEnginePanel } from "../apps/web/src/x-engine.js";
import { postIdFrom } from "../apps/web/src/x-post-id.js";
import { parseCommandPayload } from "../packages/contracts/src/index.js";

const START = Date.parse("2026-12-07T12:00:00Z");
const at = (minutes: number) => new Date(START + minutes * 60_000);
// Same shape as XEngine.status() in the backend.
const engine = (overrides: Record<string, unknown> = {}) => ({ state: "idle", transport: "http", session: { state: "valid", validated_at: "2026-12-07T11:00:00+00:00" }, pending: 0, uncertain: 0, wrong_account: 0, limits: [], incidents: [], ...overrides });
const incident = (cause: string, count: number, code = "c", id = "xinc_1") => ({ id, cause, code, message: "detalle", count, opened_at: at(0).toISOString() });
const snap = (raw: Record<string, unknown>, minutes: number): Snapshot => ({
  at: at(minutes).toISOString(), panel: { ok: true }, agentRunning: true, supervisorTask: "Running", diskFreeGb: 100,
  backend: { ok: true, status: "running", platforms: { x: { workerStatus: "running", browserConnected: null, needsAuth: raw.state === "auth_required", engine: toXEngine(raw) } } },
});
const pass = (state: MonitorState, raw: Record<string, unknown>, minutes: number, extra = {}) =>
  evaluate({ state, snapshot: snap(raw, minutes), now: at(minutes), newJobs: [], newEvents: [], newSupervisorLines: [], baseline: false, ...extra });
/** Pasadas cada 5 minutos; devuelve los mails. */
const watch = (raw: Record<string, unknown>, from: number, to: number, state = emptyState()) => {
  const mails: string[] = [];
  for (let m = from; m <= to; m += 5) { const r = pass(state, raw, m); state = r.state; if (r.alert) mails.push(r.alert.text); }
  return { state, mails };
};

describe("monitor of the X engine", () => {
  it("never mails for a normal engine, whatever it is doing", () => {
    for (const state of ["idle", "working", "unverified"]) expect(watch(engine({ state }), 0, 60).mails).toEqual([]);
  });

  it("sends one mail with a counter for a lost session, reminds daily, reports recovery, and opens a new one later", () => {
    const broken = engine({ state: "auth_required", session: { state: "expired" }, incidents: [incident("auth", 20)] });
    const day = watch(broken, 0, 23 * 60);
    expect(day.mails).toHaveLength(1);
    expect(day.mails[0]).toContain("20 trabajo(s)");
    const next = watch(broken, 23 * 60 + 5, 25 * 60, day.state);
    expect(next.mails).toHaveLength(1);
    expect(next.mails[0]).toContain("SIGUE ABIERTO");
    const back = watch(engine(), 25 * 60 + 5, 26 * 60, next.state);
    expect(back.mails).toHaveLength(1);
    expect(back.mails[0]).toContain("RECUPERADOS");
    expect(watch(broken, 27 * 60, 28 * 60, back.state).mails).toHaveLength(1);
  });

  it("mails an uncertain or wrong-account post at once", () => {
    expect(watch(engine({ uncertain: 2, incidents: [incident("uncertain", 2)] }), 0, 60).mails).toHaveLength(1);
    expect(watch(engine({ state: "auth_required", wrong_account: 1, incidents: [incident("account", 1)] }), 0, 60).mails).toHaveLength(1);
  });

  it("ignores temporary errors that recover and mails the ones that do not", () => {
    const network = engine({ state: "degraded", incidents: [incident("network", 3)] });
    const short = watch(network, 0, 20);
    expect(short.mails).toEqual([]);
    expect(watch(engine(), 25, 40, short.state).mails).toEqual([]);
    expect(watch(network, 0, 120).mails).toHaveLength(1);
  });

  it("does not mail an expected quota but does when it lasts more than a day", () => {
    const quota = engine({ state: "limited", incidents: [incident("quota", 9)], limits: [{ scope: "post", until: at(120).toISOString(), source: "local_pause" }] });
    expect(watch(quota, 0, 24 * 60).mails).toEqual([]);
    expect(watch(quota, 37 * 60, 38 * 60).mails).toHaveLength(1);
    expect(statusBlock(snap(quota, 0))).toContain("pausa propia");
  });

  it("does not call X recovered while the backend is down", () => {
    const { state } = watch(engine({ uncertain: 1 }), 0, 5);
    const down = evaluate({ state, snapshot: { ...snap(engine(), 10), backend: { ok: false, platforms: {} } }, now: at(10), newJobs: [], newEvents: [], newSupervisorLines: [], baseline: false });
    expect(down.alert).toBeNull();
    expect(watch(engine({ uncertain: 1 }), 15, 30, down.state).mails.filter((m) => m.includes("sin confirmar: no"))).toEqual([]);
  });

  it("leaves incident events and the jobs they affected to the incident mail, and nothing else", async () => {
    const event = (incidentId?: string) => ({ id: "e", ts: at(0).toISOString(), source: "x_engine", level: "error", message: "x incident opened: auth", incidentId });
    expect(pass(emptyState(), engine(), 0, { newEvents: [event("xinc_1")] }).alert).toBeNull();
    expect(pass(emptyState(), engine(), 0, { newEvents: [event()] }).alert).not.toBeNull();

    const dir = await mkdtemp(join(tmpdir(), "x-engine-"));
    try {
      const failed = (id: string | null, code = "session_not_authenticated") => ({ platform_results: { x: { status: "failed", error_code: code, error_message: "m", incident_id: id } } });
      const jobs = ["covered", "own"].map((id) => toJobRecord({ job_id: id, type: "news_publish", status: "partial_success", platform_results: { web: { items_success: 2 }, x: { items_failed: 2 } } })!);
      await writeFile(join(dir, "automation_jobs.json"), JSON.stringify({ jobs: [{ job_id: "covered", items: [failed("xinc_1"), failed(null)] }, { job_id: "own", items: [failed("xinc_1"), failed(null, "x_text_too_long")] }] }));
      await enrichJobsFromItems(jobs, dir);
      expect(jobFailure(jobs[0]!)).toBeNull();
      expect(jobFailure(jobs[1]!)?.text).toContain("x_text_too_long");
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});

describe("resolving X posts from Ops", () => {
  it("accepts an id only together with published", () => {
    expect(() => parseCommandPayload("x.resolve", { key: "k", published: true, note: "esta" })).toThrow();
    expect(() => parseCommandPayload("x.resolve", { key: "k", published: false, postId: "1", note: "esta" })).toThrow();
    expect(parseCommandPayload("x.resolve", { key: "k", published: true, postId: "12", note: "esta" })).toMatchObject({ postId: "12" });
  });

  it("goes through the local agent and leaves the command id in the audit note", async () => {
    for (const [name, value] of [["OPS_AGENT_SERVER_URL", "https://ops.test"], ["OPS_AGENT_ID", "test"], ["OPS_AGENT_TOKEN", "t".repeat(64)]] as const) vi.stubEnv(name, value);
    const { executeCommand } = await import("../apps/agent/src/executors.js");
    const post = vi.fn(async () => ({ state: "published" }));
    const command = { type: "x.resolve", payload: { key: "news:link-1", published: true, postId: "12", note: "esta" } };
    await executeCommand(command as any, { post } as any, { traceId: "cmd-1", progress: async () => {} } as any);
    expect(post).toHaveBeenCalledWith("/api/x-engine/posts/news%3Alink-1/resolve", { published: true, post_id: "12", note: "esta [Ops cmd-1]" }, expect.any(Number));
  });

  it("reads the id from a link and refuses anything else", () => {
    expect(postIdFrom("https://x.com/holasalta/status/1999?s=20")).toBe("1999");
    expect(postIdFrom(" 1999 ")).toBe("1999");
    for (const bad of ["", "hola", "https://x.com/holasalta", "https://otro.com/a/status/1"]) expect(postIdFrom(bad)).toBeNull();
  });

  it("shows state, links and the posts to resolve", () => {
    const posts = [{ key: "a", text: "Nota", state: "published", url: "https://x.com/i/web/status/1", updated_at: at(0).toISOString() }];
    const html = renderToStaticMarkup(createElement(XEnginePanel, {
      engine: engine({ uncertain: 1, incidents: [incident("uncertain", 1, "x_timeout_after_send")] }), run: async () => {},
      snapshots: { "x.posts": { payload: posts }, "x.unresolved": { payload: [{ key: "b", text: "Duda", state: "uncertain" }] } },
    }));
    for (const text of ["HTTP (sin navegador)", "Válida", "Ver en X", "Duda", "No salió", "x_timeout_after_send"]) expect(html).toContain(text);
    const alerts = computeOpsAlerts({ agent: { online: true } }, { "automation.status": { payload: { status: "running", platforms: { x: { worker_status: "running", engine: engine({ uncertain: 1 }) } } } } });
    expect(alerts.map((a) => a.id)).toEqual(["x-unresolved"]);
  });
});
