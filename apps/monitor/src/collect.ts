import { execFile } from "node:child_process";
import { open, readFile, stat, statfs } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import type { BackendEvent, JobRecord, PlatformHealth, PlatformOutcome, Snapshot, SupervisorKind, SupervisorLine, XEngine } from "./evaluate.js";
import { isTerminal } from "./evaluate.js";

const run = promisify(execFile);
const BOM = new RegExp(`^${String.fromCharCode(0xfeff)}`);
const asRecord = (v: unknown): Record<string, any> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, any>) : {});
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

async function getJson(url: string, timeoutMs: number): Promise<{ ok: boolean; body?: any; error?: string }> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    const body = await res.json().catch(() => undefined);
    return res.ok ? { ok: true, body } : { ok: false, error: `HTTP ${res.status}` };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? (error.name === "TimeoutError" ? `sin respuesta en ${timeoutMs / 1000}s` : error.message) : String(error) };
  }
}

// One PowerShell call for the two things Node can't see on its own: whether
// the agent process exists, and the supervisor scheduled task's state.
async function windowsProbe(agentEntry: string): Promise<{ agentRunning: boolean | null; supervisorTask: string | null }> {
  if (process.platform !== "win32") return { agentRunning: null, supervisorTask: null };
  const script = [
    `$entry = '${agentEntry.replace(/'/g, "''")}'`,
    "$agent = @(Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($entry) }).Count",
    "$task = Get-ScheduledTask -TaskName 'HolaSalta Ops Local Agent' -ErrorAction SilentlyContinue",
    "@{ agent = $agent; task = $(if ($task) { [string]$task.State } else { 'NoInstalada' }) } | ConvertTo-Json -Compress",
  ].join("; ");
  try {
    const { stdout } = await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { timeout: 60_000, windowsHide: true });
    const parsed = JSON.parse(stdout.trim());
    return { agentRunning: Number(parsed.agent) > 0, supervisorTask: String(parsed.task) };
  } catch {
    return { agentRunning: null, supervisorTask: null };
  }
}

export function toXEngine(raw: unknown): XEngine | undefined {
  const e = asRecord(raw);
  if (!str(e.state)) return undefined;
  return {
    state: String(e.state), transport: String(e.transport), session: str(asRecord(e.session).state) ?? "unknown",
    pending: num(e.pending), uncertain: num(e.uncertain), wrongAccount: num(e.wrong_account),
    limits: listOf(e.limits, "limits").map((l) => ({ scope: String(l.scope), until: String(l.until), source: String(l.source) })),
    incidents: listOf(e.incidents, "incidents").map((i) => ({ id: String(i.id), cause: String(i.cause), code: String(i.code), message: String(i.message ?? ""), count: num(i.count), openedAt: String(i.opened_at) })),
  };
}

export async function collectSnapshot(opts: { localApiUrl: string; serverUrl: string; agentEntry: string; diskPath: string }): Promise<Snapshot> {
  const [health, panel, probe, disk] = await Promise.all([
    getJson(`${opts.localApiUrl}/health`, 15_000),
    getJson(`${opts.serverUrl}/api/health`, 20_000),
    windowsProbe(opts.agentEntry),
    statfs(opts.diskPath).then((s) => (s.bavail * s.bsize) / 1024 ** 3).catch(() => null),
  ]);
  const body = asRecord(health.body);
  const platforms: Record<string, PlatformHealth> = {};
  for (const [name, raw] of Object.entries(asRecord(body.platforms))) {
    const p = asRecord(raw);
    if (p.enabled === false) continue;
    platforms[name] = { workerStatus: String(p.worker_status ?? "unknown"), browserConnected: typeof p.browser_connected === "boolean" ? p.browser_connected : null, needsAuth: p.needs_auth === true, engine: toXEngine(p.engine) };
  }
  return {
    at: new Date().toISOString(),
    backend: { ok: health.ok, status: str(body.status), queueDepth: typeof body.common_queue_depth === "number" ? body.common_queue_depth : undefined, platforms, error: health.error },
    panel: { ok: panel.ok, error: panel.error },
    agentRunning: probe.agentRunning,
    supervisorTask: probe.supervisorTask,
    diskFreeGb: disk,
  };
}

async function readJsonFile(path: string): Promise<any> {
  try { return JSON.parse((await readFile(path, "utf8")).replace(BOM, "")); } catch { return undefined; }
}
const listOf = (raw: any, key: string): any[] => {
  const inner = Array.isArray(raw) ? raw : asRecord(raw)[key];
  return Array.isArray(inner) ? inner : inner && typeof inner === "object" ? Object.values(inner) : [];
};

// X did not even try because of something that has its own alert.
const X_COVERED = new Set(["x_rate_limited", "x_endpoint_limited", "x_media_limited", "x_duplicate_of_unresolved"]);

export function toJobRecord(raw: any): JobRecord | null {
  const job = asRecord(raw);
  const id = str(job.job_id); const status = str(job.status);
  if (!id || !status || !isTerminal(status)) return null;
  const platforms: Record<string, PlatformOutcome> = {};
  for (const [name, value] of Object.entries(asRecord(job.platform_results))) {
    if (name === "global") continue;
    const v = asRecord(value);
    if ("items_success" in v || "items_failed" in v) {
      platforms[name] = { success: num(v.items_success), partial: num(v.items_partial_success), failed: num(v.items_failed), errorCode: str(v.error_code), errorMessage: str(v.error_message) };
    } else if (str(v.status)) {
      const s = String(v.status);
      platforms[name] = { success: ["success", "completed", "posted"].includes(s) ? 1 : 0, partial: s === "partial_success" ? 1 : 0, failed: s === "failed" ? 1 : 0, errorCode: str(v.error_code), errorMessage: str(v.error_message), ...(str(v.incident_id) || X_COVERED.has(String(v.error_code)) ? { engineIncident: true } : {}) };
    }
  }
  const global = asRecord(asRecord(job.platform_results).global);
  const summary = asRecord(job.payload_summary);
  // The backend runs both "download + render" and "publish" for a video as
  // job type x_video_publish; only the latter carries a real publish_status.
  const type = str(job.type) === "x_video_publish" && str(summary.publish_status) === "idle" ? "x_video_process" : str(job.type) ?? "unknown";
  return {
    id, type, status,
    createdAt: str(job.created_at) ?? new Date().toISOString(),
    // Never "now": jobStateKey treats a changed finishedAt as a new outcome,
    // so a moving fallback would re-report the same job every pass.
    finishedAt: str(job.completed_at) ?? str(job.updated_at) ?? str(job.created_at) ?? "1970-01-01T00:00:00.000Z",
    errorCode: str(job.error_code), errorMessage: str(job.error_message), title: str(summary.title), platforms,
    fatalError: str(global.fatal_error),
  };
}

export async function readTerminalJobs(dataDir: string): Promise<JobRecord[]> {
  return listOf(await readJsonFile(join(dataDir, "automation_common_jobs.json")), "jobs").map(toJobRecord).filter((j): j is JobRecord => j !== null);
}

export async function readEventsSince(dataDir: string, sinceTs: string | undefined): Promise<BackendEvent[]> {
  const files = ["automation_common_events.json", "automation_events.json"];
  const events: BackendEvent[] = [];
  for (const file of files) {
    for (const raw of listOf(await readJsonFile(join(dataDir, file)), "events")) {
      const e = asRecord(raw); const ts = str(e.ts);
      if (!ts || (sinceTs && ts <= sinceTs)) continue;
      events.push({ id: str(e.event_id) ?? ts, ts, source: str(e.source) ?? "?", level: str(e.level) ?? "info", message: str(e.message) ?? "", jobId: str(e.job_id), errorCode: str(e.error_code), detail: str(e.error) ?? str(e.detail) ?? str(e.reason), incidentId: str(e.incident_id) });
    }
  }
  return events.sort((a, b) => a.ts.localeCompare(b.ts));
}

// Platform results often only say "failed" (news X: items_failed 1); the
// reason (x_rate_limited, ...) is on the worker's event for that job.
export function enrichJobsFromEvents(jobs: JobRecord[], events: BackendEvent[]): void {
  const byId = new Map(jobs.map((j) => [j.id, j]));
  for (const event of events) {
    const outcome = event.jobId ? byId.get(event.jobId)?.platforms[event.source.replace(/_worker$/, "")] : undefined;
    if (outcome && outcome.failed > 0 && !outcome.errorCode && event.errorCode) outcome.errorCode = event.errorCode;
  }
}

// News jobs: the common-queue record only counts X failures, and the worker
// event that names the reason rotates out of automation_events.json quickly
// (two partial jobs on 2026-10-21 reached the monitor as a bare "X failed").
// The publish job in automation_jobs.json keeps every item's own result, so
// the codes come from there: all distinct ones, joined with ",". So does the
// actual error text (a WordPress timeout, "Platform x did not execute") and
// the job's fatal error - captured now, because the backend only keeps the
// last ~20 jobs: by the time anyone reads the mail, the detail is gone
// (2026-11-04/05: X+WhatsApp "runtime_not_ready" with no way to tell why).
const DEPENDENCY_CODE = "web_url_required";
export async function enrichJobsFromItems(jobs: JobRecord[], dataDir: string): Promise<void> {
  const needsDetail = (j: JobRecord) => j.status === "failed" || j.status === "partial_success" || Object.values(j.platforms).some((o) => o.failed > 0 && (!o.errorCode || !o.errorMessage));
  const pending = new Map(jobs.filter(needsDetail).map((j) => [j.id, j]));
  if (!pending.size) return;
  for (const raw of listOf(await readJsonFile(join(dataDir, "automation_jobs.json")), "jobs")) {
    const record = asRecord(raw);
    const job = pending.get(str(record.job_id) ?? "");
    if (!job) continue;
    job.fatalError ??= str(asRecord(asRecord(record.summary).global).fatal_error) ?? str(record.error);
    // First message seen per platform and code, so a real failure's text wins
    // over the "skipped because Web had no URL" one when a platform has both.
    const messages: Record<string, Map<string, string>> = {};
    // A code with an incident covers the rest of the batch, skipped for the same reason.
    const covered = new Set(X_COVERED);
    for (const item of Array.isArray(record.items) ? record.items : []) {
      for (const [name, result] of Object.entries(asRecord(asRecord(item).platform_results))) {
        const r = asRecord(result);
        if (r.status !== "failed") continue;
        if (name === "x" && str(r.incident_id)) covered.add(str(r.error_code) ?? "");
        const byCode = (messages[name] ??= new Map());
        const code = str(r.error_code) ?? "";
        if (!byCode.has(code) || !byCode.get(code)) byCode.set(code, str(r.error_message) ?? "");
      }
    }
    for (const [name, outcome] of Object.entries(job.platforms)) {
      const byCode = messages[name];
      if (outcome.failed <= 0 || !byCode?.size) continue;
      const codes = [...byCode.keys()].filter(Boolean).sort();
      if (name === "x" && codes.length && codes.every((code) => covered.has(code))) outcome.engineIncident = true;
      if (!outcome.errorCode && codes.length) outcome.errorCode = codes.join(",");
      if (!outcome.errorMessage) {
        const preferred = [...byCode.entries()].find(([code, message]) => code !== DEPENDENCY_CODE && message) ?? [...byCode.entries()].find(([, message]) => message);
        if (preferred) outcome.errorMessage = preferred[1];
      }
    }
  }
}

const SUPERVISOR_PATTERNS: [RegExp, SupervisorKind][] = [
  [/^Supervisor iniciado/, "supervisor_started"],
  [/^Reinicio planificado/, "planned_restart"],
  [/colgado.*forzando reinicio/, "backend_hung_restart"],
  [/Backend local no disponible y sin proceso/, "backend_started"],
  [/Backend local sin respuesta/, "backend_unresponsive"],
  [/^Agente no disponible; iniciando/, "agent_started"],
  [/Baileys.*no responde|Fallo al recuperar el servicio Baileys/, "baileys_recovery"],
  [/^Error de supervision/, "supervisor_error"],
  [/^Puertos efimeros (agotados|en riesgo)/, "ports_exhausted"],
];

export function parseSupervisorLine(line: string): SupervisorLine | null {
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}) (.*)$/.exec(line.trim());
  if (!match) return null;
  const text = match[2]!;
  const kind = SUPERVISOR_PATTERNS.find(([re]) => re.test(text))?.[1] ?? "other";
  return { ts: new Date(match[1]!).toISOString(), kind, text };
}

// Reads only what was appended since the last run. supervisor.ps1 rotates
// the log at 5MB (moves it to .1 and starts fresh), which shows up here as
// the file being shorter than the saved offset - then start from 0.
export async function readSupervisorLog(path: string, offset: number | undefined): Promise<{ lines: SupervisorLine[]; offset: number }> {
  let size: number;
  try { size = (await stat(path)).size; } catch { return { lines: [], offset: 0 }; }
  if (offset === undefined) return { lines: [], offset: size };
  const start = size < offset ? 0 : offset;
  if (size === start) return { lines: [], offset: start };
  const handle = await open(path, "r");
  try {
    const buffer = Buffer.alloc(size - start);
    await handle.read(buffer, 0, buffer.length, start);
    const lastNewline = buffer.lastIndexOf(0x0a);
    if (lastNewline < 0) return { lines: [], offset: start };
    const text = buffer.subarray(0, lastNewline + 1).toString("utf8").replace(BOM, "");
    return { lines: text.split(/\r?\n/).map(parseSupervisorLine).filter((l): l is SupervisorLine => l !== null && l.kind !== "other"), offset: start + lastNewline + 1 };
  } finally {
    await handle.close();
  }
}
