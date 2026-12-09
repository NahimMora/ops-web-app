import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { syncIncidents } from "../apps/monitor/src/collect.js";
import { emptyState, type EvaluateInput, evaluate, type JobRecord, type Snapshot } from "../apps/monitor/src/evaluate.js";
import { emptyIncidents, type IncidentState, observe, type Probes, redact, updateIncidents } from "../apps/monitor/src/incidents.js";
import { createApp } from "../apps/server/src/app.js";
import { MemoryRepository } from "../apps/server/src/repository.js";
import { hashPassword, tokenHash } from "../apps/server/src/security.js";
import { incidentRowSchema, type IncidentRow } from "../packages/contracts/src/index.js";

const START = Date.parse("2026-12-08T12:00:00.000Z");
const at = (minutes: number) => new Date(START + minutes * 60_000);
const snapshot = (patch: Partial<Snapshot> = {}): Snapshot => ({ at: at(0).toISOString(), backend: { ok: true, platforms: {} }, panel: { ok: true }, agentRunning: true, supervisorTask: "Running", diskFreeGb: 100, ...patch });
const platform = (needsAuth: boolean) => snapshot({ backend: { ok: true, platforms: { whatsapp: { workerStatus: "running", browserConnected: null, needsAuth } } } });
const backendDown = snapshot({ backend: { ok: false, platforms: {} } });

function monitor(emailMode: "all" | "ops_only" = "all") {
  let mail = emptyState();
  let incidents: IncidentState = emptyIncidents();
  const pass = (minutes: number, options: Partial<EvaluateInput> & { probes?: Probes; mailFails?: boolean } = {}) => {
    const { probes = {}, mailFails, ...extra } = options;
    const run: EvaluateInput = { state: mail, snapshot: snapshot(), now: at(minutes), newJobs: [], newEvents: [], newSupervisorLines: [], baseline: false, emailMode, ...extra };
    const result = evaluate(run);
    incidents = updateIncidents(incidents, observe({ state: result.state, fresh: result.fresh, run, probes }));
    if (!mailFails) mail = result.state;
    return result.alert;
  };
  return { pass, rows: () => Object.values(incidents.items), row: (key: string) => Object.values(incidents.items).filter((r) => r.key === key).at(-1) };
}
const event = (id: string, minutes: number) => ({ id, ts: at(minutes).toISOString(), source: "worker", level: "error", message: "boom" });

describe("incident grouping", () => {
  it("updates one critical incident while it lasts and keeps its recovery", () => {
    const m = monitor();
    for (let i = 0; i < 12; i++) m.pass(i * 5, { snapshot: backendDown });
    expect(m.rows()).toHaveLength(1);
    expect(m.row("backend")).toMatchObject({ severity: "critical", status: "open", count: 1, firstAt: at(0).toISOString(), lastAt: at(55).toISOString() });
    m.pass(60);
    expect(m.row("backend")).toMatchObject({ status: "resolved", resolvedAt: at(60).toISOString() });
  });

  it("reopens the same incident within an hour and starts a new one later", () => {
    const m = monitor();
    for (const t of [0, 5]) m.pass(t, { snapshot: backendDown });
    m.pass(10);
    for (const t of [15, 20]) m.pass(t, { snapshot: backendDown });
    expect(m.rows()).toHaveLength(1);
    expect(m.row("backend")).toMatchObject({ status: "open", count: 2 });
    m.pass(25);
    for (const t of [200, 205]) m.pass(t, { snapshot: backendDown });
    expect(m.rows().map((r) => r.status).sort()).toEqual(["open", "resolved"]);
    expect(new Set(m.rows().map((r) => r.id)).size).toBe(2);
  });

  it("does not call WhatsApp recovered just because the backend went down", () => {
    const m = monitor();
    for (const t of [0, 5]) m.pass(t, { snapshot: platform(true) });
    for (const t of [10, 15]) m.pass(t, { snapshot: backendDown });
    expect(m.row("platform:whatsapp")).toMatchObject({ severity: "critical", status: "open" });
    m.pass(20, { snapshot: platform(false) });
    expect(m.row("platform:whatsapp")?.status).toBe("resolved");
  });

  it("counts a recurring failure once per occurrence, even when the mail failed and the pass repeats", () => {
    const m = monitor();
    m.pass(5, { newEvents: [event("a", 1)], mailFails: true });
    m.pass(10, { newEvents: [event("a", 1), event("b", 7)] });
    expect(m.rows()).toHaveLength(1);
    expect(m.rows()[0]).toMatchObject({ severity: "error", count: 2, status: "open" });
    m.pass(24 * 60 + 8);
    expect(m.rows()[0]?.status).toBe("resolved");
  });

  it("warns once after 10 news without preview, without mail, and recovers by itself", () => {
    const m = monitor();
    m.pass(0, { probes: { previewStreak: 9 } });
    expect(m.rows()).toHaveLength(0);
    for (const [t, streak] of [[5, 10], [10, 14]] as const) expect(m.pass(t, { probes: { previewStreak: streak } })).toBeNull();
    m.pass(15); // service unreachable: unknown, not recovered
    expect(m.rows()).toHaveLength(1);
    expect(m.row("whatsapp:preview")).toMatchObject({ severity: "warning", status: "open", count: 1 });
    expect(m.row("whatsapp:preview")?.detail).toContain("14");
    m.pass(20, { probes: { previewStreak: 0 } });
    expect(m.row("whatsapp:preview")?.status).toBe("resolved");
  });

  it("mirrors News' active notices and reports when News goes silent", () => {
    const m = monitor();
    const news = (minutes: number, active: NonNullable<Probes["news"]>["active"]) => ({ news: { at: at(minutes).getTime() / 1000, active } });
    const failing = [{ key: "etapa:fb", severity: "error", title: "Facebook viene fallando", detail: "" }];
    m.pass(0, { probes: news(0, failing) });
    m.pass(40, { probes: news(0, failing) });
    expect(m.row("news:etapa:fb")?.status).toBe("open");
    expect(m.row("news:silent")).toMatchObject({ severity: "critical", status: "open" });
    m.pass(45, { probes: news(44, []) });
    expect(m.rows().every((r) => r.status === "resolved")).toBe(true);
  });

  it("treats an exhausted quota as information, never as an error", () => {
    const m = monitor();
    const ts = at(1).toISOString();
    const job: JobRecord = { id: "q", type: "news_publish", status: "completed", createdAt: ts, finishedAt: ts, platforms: { x: { success: 0, partial: 0, failed: 3, errorCode: "x_rate_limited" } } };
    expect(m.pass(5, { newJobs: [job] })).toBeNull();
    expect(m.rows()).toHaveLength(1);
    expect(m.rows()[0]).toMatchObject({ severity: "info", status: "resolved" });
  });

  it("ops_only mails only about Ops itself; the rest is still registered", () => {
    const m = monitor("ops_only");
    expect(m.pass(0, { newEvents: [event("a", 0)] })).toBeNull();
    for (const t of [5, 10, 15]) expect(m.pass(t, { snapshot: backendDown })).toBeNull();
    expect(m.rows()).toHaveLength(2);
    expect(m.pass(20, { snapshot: snapshot({ supervisorTask: "Ready" }) })?.subject).toContain("CAIDO");
    m.pass(25, { syncFailures: 3 });
    expect(m.pass(30, { syncFailures: 4 })?.text).toContain("no esta recibiendo las notificaciones");
  });

  it("hides credentials that come inside error texts", () => {
    const text = redact(`GET /x?access_token=abc123&y=1 Authorization: Bearer abcdefghijkl "client_secret": "zzz" EAA${"b".repeat(30)}`);
    expect(text).not.toMatch(/abc123|abcdefghijkl|zzz|bbbb/);
    expect(text).toContain("y=1");
  });

  it("only produces rows the server accepts", () => {
    const m = monitor();
    m.pass(5, { snapshot: snapshot({ supervisorTask: "Ready" }), newEvents: [{ ...event("a", 1), ts: "2026-12-08T09:01:00.123456-03:00", detail: "x".repeat(9000) }], probes: { previewStreak: 12 } });
    expect(m.rows()).toHaveLength(3);
    for (const row of m.rows()) expect(incidentRowSchema.safeParse(row).error).toBeUndefined();
  });
});

let app: FastifyInstance | null = null;
afterEach(async () => { await app?.close(); app = null; });

describe("notifications API", () => {
  const token = "test-agent-token-with-at-least-thirty-two-bytes";
  const password = "Valid-Test-Password-99!";
  const row = (patch: Partial<IncidentRow> = {}): IncidentRow => ({ id: "a".repeat(32), key: "disk", kind: "condition", severity: "warning", title: "Disco", detail: "", status: "open", count: 1, firstAt: at(0).toISOString(), lastAt: at(0).toISOString(), resolvedAt: null, ...patch });

  it("receives them from the monitor and keeps read state until severity grows", async () => {
    const repository = new MemoryRepository();
    const email = "admin@example.com";
    await repository.initialize({ adminEmail: email, passwordHash: await hashPassword(password), agentId: "pc-holasalta-01", agentName: "PC", agentTokenHash: tokenHash(token, "development-token-pepper-change-me") });
    app = await createApp(repository);
    const url = await app.listen({ host: "127.0.0.1", port: 0 });
    const send = (r: IncidentRow, agentToken = token) => syncIncidents(url, { id: "pc-holasalta-01", token: agentToken }, { ...emptyIncidents(), items: { [r.id]: r }, pending: [r.id] });

    expect(await send(row(), "wrong-token-wrong-token-wrong-token")).toMatchObject({ pending: [row().id], error: "HTTP 401" });
    expect(await send(row())).toEqual({ pending: [] });
    expect((await app.inject({ url: "/api/notifications" })).statusCode).toBe(401);

    const login = await app.inject({ method: "POST", url: "/api/auth/login", payload: { email, password } });
    const cookie = String(login.headers["set-cookie"]).split(";")[0]!;
    const feed = async () => (await app!.inject({ url: "/api/notifications", headers: { cookie } })).json();
    expect(await feed()).toMatchObject({ unread: 1, items: [{ read: false }], monitor: { silent: false } });

    const read = (headers: Record<string, string>) => app!.inject({ method: "POST", url: "/api/notifications/read", headers: { cookie, ...headers }, payload: { ids: [row().id] } });
    expect((await read({})).statusCode).toBe(403);
    expect((await read({ "x-csrf-token": login.json().csrfToken })).json()).toEqual({ unread: 0 });
    await send(row({ count: 5 }));
    expect(await feed()).toMatchObject({ unread: 0, items: [{ read: true, count: 5 }] });
    await send(row({ severity: "critical" }));
    expect(await feed()).toMatchObject({ unread: 1, items: [{ read: false }] });
  });

  it("keeps everything pending while the panel is down", async () => {
    const r = row();
    const result = await syncIncidents("http://127.0.0.1:1", { id: "x", token }, { ...emptyIncidents(), items: { [r.id]: r }, pending: [r.id] });
    expect(result.pending).toEqual([r.id]);
    expect(result.error).toBeTruthy();
  });
});
