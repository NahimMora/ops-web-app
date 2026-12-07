// Pure alerting/reporting logic for the health monitor: everything here takes
// already-collected data plus the previous persisted state and returns the
// next state and what (if anything) should be mailed. No I/O, so the rules
// can be tested without a backend, a Gmail account, or Windows.

export interface PlatformHealth { workerStatus: string; browserConnected: boolean | null; needsAuth: boolean; engine?: XEngine }
// What the backend's X engine says about itself (/health platforms.x.engine).
// It already groups failures into incidents, so X alerts come from here and
// not from every job or event a single problem produces.
export interface XIncident { id: string; cause: string; code: string; message: string; count: number; openedAt: string }
export interface XEngine {
  state: string; transport: string; session: string; pending: number; uncertain: number; wrongAccount: number;
  limits: { scope: string; until: string; source: string }[]; incidents: XIncident[];
}
export interface Snapshot {
  at: string;
  backend: { ok: boolean; status?: string; queueDepth?: number; platforms: Record<string, PlatformHealth>; error?: string };
  panel: { ok: boolean; error?: string };
  // null = couldn't be determined this run (the probe itself failed) - never
  // treated as "down", so a flaky probe can't page anyone.
  agentRunning: boolean | null;
  supervisorTask: string | null;
  diskFreeGb: number | null;
}
export interface BackendEvent { id: string; ts: string; source: string; level: string; message: string; jobId?: string; errorCode?: string; detail?: string; incidentId?: string }
export interface PlatformOutcome { success: number; partial: number; failed: number; errorCode?: string; errorMessage?: string; engineIncident?: boolean }
export interface JobRecord {
  id: string; type: string; status: string; createdAt: string; finishedAt: string;
  errorCode?: string; errorMessage?: string; title?: string; platforms: Record<string, PlatformOutcome>;
  fatalError?: string;
}
export type SupervisorKind = "supervisor_started" | "planned_restart" | "backend_started" | "backend_hung_restart" | "backend_unresponsive" | "agent_started" | "baileys_recovery" | "supervisor_error" | "ports_exhausted" | "other";
export interface SupervisorLine { ts: string; kind: SupervisorKind; text: string }
// `text` is the one-line form (report, recurrence); a job failure's mail
// shows `headline` plus one indented line per entry in `details` instead.
export interface Failure { ts: string; signature: string; text: string; category: string; headline?: string; details?: string[] }

export interface MonitorState {
  version: 1;
  conditions: Record<string, { since: string; consecutive: number; notified: boolean; detail: string; mailedAt?: string }>;
  lastEventTs?: string;
  supervisorLogOffset?: number;
  jobs: Record<string, JobRecord>;
  failures: Failure[];
  supervisor: { ts: string; kind: SupervisorKind }[];
  samples: { at: string; backend: boolean; agent: boolean | null; panel: boolean; supervisor: boolean | null; platforms: Record<string, boolean> }[];
  lastAlertBySignature: Record<string, string>;
  lastReportAt?: string;
}

export interface Mail { subject: string; text: string }

export const emptyState = (): MonitorState => ({ version: 1, conditions: {}, jobs: {}, failures: [], supervisor: [], samples: [], lastAlertBySignature: {} });

const HOUR = 3_600_000;
const RETENTION_MS = 10 * 24 * HOUR;
const RECURRING_WINDOW_MS = 24 * HOUR;
const RECURRING_THRESHOLD = 3;
const DISK_LOW_GB = 10;
// Supervisor restarts are rarer and each one matters more than, say, the
// 20th failed video of the day - so they're re-mailed sooner.
const suppressionMs = (signature: string) => (signature.startsWith("sup:") ? HOUR : 6 * HOUR);
// How many consecutive monitor runs (5 min apart) a condition must persist
// before it pages. The backend's /health routinely misses a 4s probe for a
// few seconds (see supervisor.log), and a deploy restarts things on purpose;
// neither should send a "service down" mail.
const REQUIRED_CONSECUTIVE: Record<string, number> = { backend: 2, agent: 2, panel: 3, supervisor: 1, disk: 1 };
const requiredFor = (key: string) => (key.startsWith("x:temporary:") ? 6 : key.startsWith("x:") ? 1 : REQUIRED_CONSECUTIVE[key] ?? 2);
// X problems wait for a person, so they are repeated once a day until solved.
const X_REMINDER_MS = 24 * HOUR;
// After a PC reboot (supervisor task starts again) or a deploy.ps1 restart,
// the supervisor brings backend/agent/Baileys back up in sequence, and the
// backend's WhatsApp worker logs "baileys service unreachable" every ~4s until
// Baileys finishes starting (observed 2026-10-20: 9 times in 36s). That's the
// recovery working, not a failure - so within this window those lines are
// kept out of mails and recurrence counts. If something really doesn't come
// back, the service conditions above still page after 2 checks.
const STARTUP_GRACE_MS = 10 * 60_000;
const STARTUP_ANCHORS = new Set<SupervisorKind>(["supervisor_started", "planned_restart"]);
const STARTUP_NOISE = /^sup:(backend_started|agent_started|baileys_recovery)$|^event:whatsapp_worker:whatsapp baileys service unreachable$/;
function isStartupNoise(failure: Failure, supervisor: MonitorState["supervisor"]): boolean {
  if (!STARTUP_NOISE.test(failure.signature)) return false;
  const at = Date.parse(failure.ts);
  return supervisor.some((s) => STARTUP_ANCHORS.has(s.kind) && at >= Date.parse(s.ts) && at - Date.parse(s.ts) <= STARTUP_GRACE_MS);
}

const PLATFORM_LABEL: Record<string, string> = { whatsapp: "WhatsApp", x: "X", web: "Web (WordPress)", instagram: "Instagram", facebook: "Facebook", whatsapp_test: "WhatsApp (grupo de prueba)" };
const JOB_LABEL: Record<string, string> = { news_publish: "Publicacion de noticias", x_video_publish: "Publicacion de video", x_video_batch: "Lote de videos", x_video_process: "Descarga y render de video" };
export const platformLabel = (name: string) => PLATFORM_LABEL[name] ?? name;
export const jobLabel = (type: string) => JOB_LABEL[type] ?? type;
const TERMINAL = new Set(["completed", "failed", "partial_success", "cancelled"]);
export const isTerminal = (status: string) => TERMINAL.has(status);

// Where a terminal job goes in state.jobs, or null if it's already there.
// Publishing a video from the panel requeues the job that downloaded and
// rendered it under the SAME id (routes/x_video.py, requeue_existing), so
// "already seen this id" used to swallow every video publish result: the
// monitor kept the "render completed" record and never saw the publish
// succeed or fail (found 2026-11-07). A job that finishes again (new
// finishedAt/status/type) is a new outcome, stored as "<id>@<finishedAt>".
export function jobStateKey(jobs: Record<string, JobRecord>, job: JobRecord): string | null {
  const first = jobs[job.id];
  if (!first) return job.id;
  if (first.finishedAt === job.finishedAt && first.status === job.status && first.type === job.type) return null;
  const key = `${job.id}@${job.finishedAt}`;
  return jobs[key] ? null : key;
}

// Collapses ids, counts and timestamps so "the same error" on different jobs
// shares one signature (and one mail per suppression window).
export function normalizeMessage(text: string): string {
  // Any token with a digit in it is an id/count/video id ("[youtube] F54AwRuivWo:").
  return text.toLowerCase().replace(/[^\s:]*\d[^\s:]*/g, "#").replace(/\s+/g, " ").trim().slice(0, 140);
}

const X_SESSION: Record<string, string> = {
  missing: "no hay una sesion guardada (tools/x_smoke.py --sesion)",
  unreadable: "la sesion guardada no se puede descifrar con este usuario de Windows",
  expired: "la sesion vencio: guardarla de nuevo",
  restricted: "X restringio la cuenta: revisarla a mano",
  wrong_account: "la sesion es de otra cuenta",
};
// The network or X's servers: usually fixes itself, so it only pages after 30
// minutes open. The daily quota never pages unless it outlasts a whole day.
const X_TEMPORARY = new Set(["network", "provider", "endpoint_limit", "media_limit"]);
const X_QUOTA_EXPECTED_MS = 36 * HOUR;

function xProblems(p: XEngine, at: string): Record<string, string> {
  const problems: Record<string, string> = {};
  const account = p.incidents.filter((i) => i.cause === "auth" || i.cause === "account");
  const affected = (count: number) => `${count} trabajo(s) afectado(s)`;
  if (p.state === "auth_required" && !p.wrongAccount) {
    const why = X_SESSION[p.session] ?? account[0]?.message ?? "la cuenta necesita atencion";
    problems["x:session"] = `X: no se publica, ${why}${account.length ? ` - ${affected(account.reduce((n, i) => n + i.count, 0))}` : ""}.`;
  }
  if (p.wrongAccount) problems["x:wrong_account"] = `X: ${p.wrongAccount} post(s) salieron en OTRA cuenta. No se publica nada mas hasta resolverlo en Ops > Automatizacion.`;
  if (p.uncertain) problems["x:uncertain"] = `X: ${p.uncertain} post(s) sin confirmar: no se reintentan. Mirar la cuenta y resolverlos en Ops > Automatizacion.`;
  for (const i of p.incidents) {
    if (i.cause === "uncertain" || account.includes(i)) continue;
    if (i.cause === "quota" && Date.parse(at) - Date.parse(i.openedAt) < X_QUOTA_EXPECTED_MS) continue;
    const kind = X_TEMPORARY.has(i.cause) ? "temporary" : "incident";
    problems[`x:${kind}:${i.id}`] = `X: ${i.cause === "quota" ? "el cupo sigue agotado despues de mas de un dia" : `${i.code} - ${i.message}`} - ${affected(i.count)}.`;
  }
  return problems;
}

function problemsFor(snap: Snapshot): Record<string, string> {
  const problems: Record<string, string> = {};
  if (!snap.backend.ok) {
    problems.backend = `El backend local (127.0.0.1:8000) no responde${snap.backend.error ? `: ${snap.backend.error}` : ""}.`;
  } else {
    for (const [name, p] of Object.entries(snap.backend.platforms)) {
      const label = platformLabel(name);
      // No browser behind the HTTP transport: the engine itself says what's wrong.
      if (p.engine?.transport === "http" && p.workerStatus === "running") { Object.assign(problems, xProblems(p.engine, snap.at)); continue; }
      if (p.engine) Object.assign(problems, xProblems({ ...p.engine, state: "" }, snap.at));
      if (p.needsAuth) problems[`platform:${name}`] = `${label}: la sesion necesita login/QR.`;
      else if (p.workerStatus === "needs_intervention") problems[`platform:${name}`] = `${label}: worker en needs_intervention (circuit breaker abierto) - reiniciar el runtime desde Ops.`;
      else if (p.workerStatus !== "running") problems[`platform:${name}`] = `${label}: runtime en estado "${p.workerStatus}" - no se publica hasta iniciarlo desde Ops.`;
      else if (p.browserConnected === false) problems[`platform:${name}`] = `${label}: el navegador no esta conectado.`;
    }
  }
  if (snap.agentRunning === false) problems.agent = "El agente de Ops (dist/agent/main.js) no esta corriendo - el panel no puede ejecutar comandos.";
  if (snap.supervisorTask !== null && snap.supervisorTask !== "Running") problems.supervisor = `La tarea "HolaSalta Ops Local Agent" esta en estado "${snap.supervisorTask}" - nadie reinicia backend/agente si se caen.`;
  if (!snap.panel.ok) problems.panel = `El panel ops.holasalta.com no responde${snap.panel.error ? `: ${snap.panel.error}` : ""}.`;
  if (snap.diskFreeGb !== null && snap.diskFreeGb < DISK_LOW_GB) problems.disk = `Queda poco disco: ${snap.diskFreeGb.toFixed(1)} GB libres.`;
  return problems;
}

// X's daily post limit is expected and already planned around (the backend
// stops posting to X for the day) - it's not something anyone needs to be
// mailed about. errorCode can hold several codes ("a,b") when the platform's
// items failed for different reasons; only an all-quota failure is ignored.
// Same when every failed item belongs to an open X incident: that one mails.
const isQuotaOnly = (name: string, o: PlatformOutcome) => name === "x" && (o.engineIncident === true || (!!o.errorCode && o.errorCode.split(",").every((c) => c === "x_rate_limited")));

// The source post simply has no video (deleted, private, not a video): the
// backend skips it and nothing on our side can change that.
const EXPECTED_JOB_ERRORS = new Set(["source_no_video"]);
const ERROR_HINTS: Record<string, string> = {
  download_blocked: "el sitio bloquea la descarga (YouTube pide login): configurar X_VIDEO_COOKIES_PATH o X_VIDEO_COOKIES_FROM_BROWSER en backend/.env",
};

// "Skipped because Web/WordPress gave the post no URL" - a consequence of the
// web failure, not a failure of that platform; shown as such.
const DEPENDENCY_CODE = "web_url_required";
const isDependencyOnly = (o: PlatformOutcome) => !!o.errorCode && o.errorCode.split(",").every((c) => c === DEPENDENCY_CODE);
const totalOf = (o: PlatformOutcome) => o.success + o.partial + o.failed;
const shorten = (text: string, max = 300) => (text.length > max ? `${text.slice(0, max - 3)}...` : text);
// Plain-language reading of the raw errors that show up most.
function explain(name: string, o: PlatformOutcome): string | undefined {
  const message = o.errorMessage ?? "";
  if (name === "web" && /timed out|timeout/i.test(message)) return "WordPress no respondio a tiempo";
  if (/did not execute/i.test(message)) return "la plataforma no llego a ejecutarse (el trabajo se corto antes; ver error general)";
  return undefined;
}

export function jobFailure(job: JobRecord): Failure | null {
  // A batch's status is just derived from its children, and each failed child
  // already produces its own entry (with the actual reason).
  if (job.type === "x_video_batch" && !job.errorCode) return null;
  if (job.errorCode && EXPECTED_JOB_ERRORS.has(job.errorCode)) return null;
  const allFailed = Object.entries(job.platforms).filter(([, o]) => o.failed > 0);
  const failedPlatforms = allFailed.filter(([name, o]) => !isQuotaOnly(name, o));
  if (allFailed.length > 0 && failedPlatforms.length === 0) return null;
  // The backend marks a news job "completed" when only X hit its daily quota
  // (other platforms published) - still a platform failure worth reporting.
  if (job.status === "cancelled" || (job.status !== "failed" && failedPlatforms.length === 0)) return null;
  const signature = `job:${job.type}:${job.status === "failed" ? "failed" : "partial"}:${job.errorCode ?? ""}:${failedPlatforms.map(([n, o]) => `${n}=${o.errorCode ?? ""}`).sort().join(",")}`;

  // Older backends put the bare job id in error_message (2026-11-06,
  // FileNotFoundError(job_id)) - that says nothing, so it's not shown.
  const message = job.errorMessage && job.errorMessage !== job.id ? job.errorMessage : undefined;
  const headlineParts = [`${jobLabel(job.type)} ${job.status === "failed" ? "fallo" : "con fallas parciales"}${job.errorCode && !failedPlatforms.length ? ` (${job.errorCode})` : ""}`];
  if (job.errorCode && ERROR_HINTS[job.errorCode]) headlineParts.push(ERROR_HINTS[job.errorCode]!);
  if (message) headlineParts.push(shorten(message));
  if (job.title) headlineParts.push(`"${job.title}"`);

  const details: string[] = [];
  const broken = failedPlatforms.filter(([, o]) => !isDependencyOnly(o));
  for (const [name, o] of broken) {
    const why = [o.errorCode, explain(name, o), o.errorMessage ? shorten(o.errorMessage) : undefined].filter(Boolean).join(" - ");
    details.push(`${platformLabel(name)}: ${o.failed} de ${totalOf(o)} fallaron${why ? ` (${why})` : ""}`);
  }
  const skippedByCount = new Map<string, string[]>();
  for (const [name, o] of failedPlatforms.filter(([, o]) => isDependencyOnly(o))) {
    const key = `${o.failed} de ${totalOf(o)}`;
    skippedByCount.set(key, [...(skippedByCount.get(key) ?? []), platformLabel(name)]);
  }
  for (const [count, names] of skippedByCount) {
    details.push(`${names.join(", ")}: ${count} no se publicaron porque la Web no devolvio el link de la nota (web_url_required) - es consecuencia de la falla de la Web, no de ${names.length > 1 ? "esas plataformas" : "esa plataforma"}`);
  }
  if (job.fatalError) details.push(`Error general del trabajo: ${shorten(job.fatalError)}`);

  const compact = failedPlatforms.map(([name, o]) => `${platformLabel(name)} ${o.failed}/${totalOf(o)}${o.errorCode ? ` (${o.errorCode})` : ""}`);
  const textParts = [...headlineParts];
  if (compact.length) textParts.splice(1, 0, `plataformas: ${compact.join(", ")}`);
  return {
    ts: job.finishedAt, signature, text: textParts.join(" - "), category: job.type.startsWith("x_video") ? "video" : "job",
    headline: headlineParts.join(" - "), details,
  };
}

const ALERT_WARNING = /watchdog|needs_intervention|interrupted|stale jobs/i;
export function eventFailure(event: BackendEvent): Failure | null {
  if (event.source === "x_engine" && event.incidentId) return null; // see xProblems
  if (event.level !== "error" && !(event.level === "warning" && ALERT_WARNING.test(event.message))) return null;
  const text = [`${event.source}: ${event.message}`, event.errorCode, event.detail].filter(Boolean).join(" - ").slice(0, 400);
  return { ts: event.ts, signature: `event:${event.source}:${normalizeMessage(event.message)}`, text, category: "event" };
}

const SUPERVISOR_ALERT: Partial<Record<SupervisorKind, string>> = {
  backend_hung_restart: "El backend estaba colgado y el supervisor lo reinicio a la fuerza",
  backend_started: "El backend estaba caido (sin proceso) y el supervisor lo volvio a levantar",
  agent_started: "El agente de Ops se habia caido y el supervisor lo volvio a levantar",
  baileys_recovery: "El servicio Baileys (WhatsApp) no respondia y el supervisor intento recuperarlo",
  supervisor_error: "El supervisor tuvo un error interno",
  // Without ephemeral ports there's no DNS/new sockets: WhatsApp, X and the
  // health checks all fail at once until a reboot. The line carries the top
  // port owners at that moment - the only chance to see what leaks them.
  ports_exhausted: "Windows se esta quedando sin puertos de red (WhatsApp/X/DNS fallan hasta reiniciar la PC)",
};
export function supervisorFailure(line: SupervisorLine): Failure | null {
  const label = SUPERVISOR_ALERT[line.kind];
  return label ? { ts: line.ts, signature: `sup:${line.kind}`, text: `${label} (${line.text})`, category: "supervisor" } : null;
}

export interface EvaluateInput {
  state: MonitorState; snapshot: Snapshot; now: Date;
  newJobs: JobRecord[]; newEvents: BackendEvent[]; newSupervisorLines: SupervisorLine[];
  // First run: everything already on disk is history, not news - it's
  // recorded for the stats but never mailed.
  baseline: boolean;
}

export function evaluate(input: EvaluateInput): { state: MonitorState; alert: Mail | null } {
  const { snapshot: snap, now, baseline } = input;
  const nowIso = now.toISOString();
  const state: MonitorState = structuredClone(input.state);
  const cutoff = now.getTime() - RETENTION_MS;

  // --- service conditions -------------------------------------------------
  const problems = problemsFor(snap);
  const down: string[] = []; const recovered: string[] = [];
  for (const [key, detail] of Object.entries(problems)) {
    const cond = state.conditions[key] ?? { since: nowIso, consecutive: 0, notified: false, detail };
    cond.consecutive += 1; cond.detail = detail;
    const remind = cond.notified && key.startsWith("x:") && now.getTime() - Date.parse(cond.mailedAt ?? cond.since) >= X_REMINDER_MS;
    if ((!cond.notified && cond.consecutive >= requiredFor(key)) || remind) {
      down.push(`${remind ? "[SIGUE ABIERTO] " : ""}${detail} (desde ${formatLocal(cond.since)})`);
      cond.notified = true; cond.mailedAt = nowIso;
    }
    state.conditions[key] = cond;
  }
  for (const [key, cond] of Object.entries(state.conditions)) {
    if (problems[key]) continue;
    // Backend down = X unknown, not recovered.
    if (key.startsWith("x:") && !snap.backend.ok) continue;
    if (cond.notified) recovered.push(`${cond.detail.replace(/\.$/, "")} -> se recupero (estuvo mal ${formatDuration(now.getTime() - Date.parse(cond.since))}).`);
    delete state.conditions[key];
  }

  state.samples.push({
    at: nowIso, backend: snap.backend.ok, agent: snap.agentRunning, panel: snap.panel.ok,
    supervisor: snap.supervisorTask === null ? null : snap.supervisorTask === "Running",
    platforms: Object.fromEntries(Object.entries(snap.backend.platforms).map(([n, p]) => [n, p.workerStatus === "running" && !p.needsAuth && p.browserConnected !== false])),
  });

  // --- failures -----------------------------------------------------------
  const knownJobIds = new Set([...Object.values(state.jobs).map((j) => j.id), ...input.newJobs.map((j) => j.id)]);
  // Supervisor history goes in first: a reboot's "Supervisor iniciado" and the
  // events it causes can land in the same run or in consecutive ones.
  for (const line of input.newSupervisorLines) state.supervisor.push({ ts: line.ts, kind: line.kind });
  const candidates: Failure[] = [];
  for (const job of input.newJobs) {
    const key = jobStateKey(state.jobs, job);
    if (!key) continue;
    state.jobs[key] = job;
    const f = jobFailure(job); if (f) candidates.push(f);
  }
  for (const event of input.newEvents) {
    // A failed job already produces its own (richer) failure entry above.
    if (event.jobId && knownJobIds.has(event.jobId) && event.level === "error" && event.message.startsWith("job failed")) continue;
    const f = eventFailure(event); if (f) candidates.push(f);
  }
  for (const line of input.newSupervisorLines) { const f = supervisorFailure(line); if (f) candidates.push(f); }
  const fresh = candidates.filter((f) => !isStartupNoise(f, state.supervisor));
  state.failures.push(...fresh);

  const failureLines: string[] = [];
  if (!baseline) {
    const bySignature = new Map<string, Failure[]>();
    for (const f of fresh) bySignature.set(f.signature, [...(bySignature.get(f.signature) ?? []), f]);
    for (const [signature, group] of bySignature) {
      const recent = state.failures.filter((f) => f.signature === signature && now.getTime() - Date.parse(f.ts) <= RECURRING_WINDOW_MS).length;
      const last = state.lastAlertBySignature[signature];
      if (last && now.getTime() - Date.parse(last) < suppressionMs(signature)) continue;
      state.lastAlertBySignature[signature] = nowIso;
      const latest = group[group.length - 1]!;
      const tag = recent >= RECURRING_THRESHOLD ? `[VIENE FALLANDO: ${recent} veces en 24h] ` : group.length > 1 ? `[x${group.length}] ` : "";
      const details = latest.details ?? [];
      const head = details.length ? latest.headline ?? latest.text : latest.text;
      failureLines.push(`${tag}${head} (${formatLocal(latest.ts)})${details.map((d) => `\n      ${d}`).join("")}`);
    }
  }

  // --- retention ----------------------------------------------------------
  for (const [id, job] of Object.entries(state.jobs)) if (Date.parse(job.finishedAt) < cutoff) delete state.jobs[id];
  state.failures = state.failures.filter((f) => Date.parse(f.ts) >= cutoff);
  state.supervisor = state.supervisor.filter((s) => Date.parse(s.ts) >= cutoff);
  state.samples = state.samples.filter((s) => Date.parse(s.at) >= cutoff);
  for (const [sig, ts] of Object.entries(state.lastAlertBySignature)) if (Date.parse(ts) < cutoff) delete state.lastAlertBySignature[sig];

  if (!down.length && !recovered.length && !failureLines.length) return { state, alert: null };
  const sections: string[] = [];
  if (down.length) sections.push(`SERVICIOS CAIDOS / CON PROBLEMAS\n${down.map((l) => `  - ${l}`).join("\n")}`);
  if (failureLines.length) sections.push(`FALLAS\n${failureLines.map((l) => `  - ${l}`).join("\n")}`);
  if (recovered.length) sections.push(`RECUPERADOS\n${recovered.map((l) => `  - ${l}`).join("\n")}`);
  const subject = down.length ? `[HolaSalta] CAIDO: ${down.length} servicio(s) con problemas`
    : failureLines.length ? `[HolaSalta] ${failureLines.length} falla(s) nueva(s)${failureLines.some((l) => l.startsWith("[VIENE FALLANDO")) ? " - algo viene fallando" : ""}`
      : `[HolaSalta] Servicio recuperado`;
  return { state, alert: { subject, text: `${sections.join("\n\n")}\n\n${statusBlock(snap)}\n\n-- Monitor de salud HolaSalta (PC ${hostLabel()}), ${formatLocal(nowIso)}` } };
}

export function reportDue(state: MonitorState, now: Date, intervalHours: number): boolean {
  return !state.lastReportAt || now.getTime() - Date.parse(state.lastReportAt) >= intervalHours * HOUR;
}

// --- report ---------------------------------------------------------------

const pct = (ok: number, total: number) => (total ? `${((ok / total) * 100).toFixed(1)}%` : "sin datos");

export function buildReport(state: MonitorState, snap: Snapshot, since: Date, now: Date): Mail {
  const from = since.getTime();
  const inWindow = (ts: string) => Date.parse(ts) >= from;
  const lines: string[] = [];
  const out = (s = "") => lines.push(s);

  out(`Periodo: ${formatLocal(since.toISOString())} -> ${formatLocal(now.toISOString())}`);
  out(); out(statusBlock(snap));

  const samples = state.samples.filter((s) => inWindow(s.at));
  out(); out("DISPONIBILIDAD (chequeos cada 5 min)");
  out(`  Backend local:      ${pct(samples.filter((s) => s.backend).length, samples.length)}`);
  const agentSamples = samples.filter((s) => s.agent !== null);
  out(`  Agente Ops:         ${pct(agentSamples.filter((s) => s.agent).length, agentSamples.length)}`);
  out(`  Panel Hostinger:    ${pct(samples.filter((s) => s.panel).length, samples.length)}`);
  const supSamples = samples.filter((s) => s.supervisor !== null);
  out(`  Supervisor:         ${pct(supSamples.filter((s) => s.supervisor).length, supSamples.length)}`);
  const platformNames = [...new Set(samples.flatMap((s) => Object.keys(s.platforms)))];
  for (const name of platformNames) {
    const withData = samples.filter((s) => name in s.platforms);
    out(`  Runtime ${platformLabel(name).padEnd(11)} ${pct(withData.filter((s) => s.platforms[name]).length, withData.length)}`);
  }

  const sup = state.supervisor.filter((s) => inWindow(s.ts));
  const supCount = (k: SupervisorKind) => sup.filter((s) => s.kind === k).length;
  out(); out("SUPERVISOR");
  out(`  Backend reiniciado por cuelgue:    ${supCount("backend_hung_restart")}`);
  out(`  Backend levantado (estaba caido):  ${supCount("backend_started")}`);
  out(`  Backend lento (no respondio /health a tiempo): ${supCount("backend_unresponsive")}`);
  out(`  Agente relanzado:                  ${supCount("agent_started")}`);
  out(`  Supervisor reiniciado:             ${supCount("supervisor_started")}`);
  if (supCount("planned_restart")) out(`  Reinicios por deploy:              ${supCount("planned_restart")}`);
  if (supCount("baileys_recovery")) out(`  Recuperaciones de Baileys:         ${supCount("baileys_recovery")}`);

  const jobs = Object.values(state.jobs).filter((j) => inWindow(j.finishedAt));
  out(); out(`TRABAJOS (${jobs.length} terminados)`);
  const types = [...new Set(jobs.map((j) => j.type))].sort();
  if (!types.length) out("  Ninguno en el periodo.");
  for (const type of types) {
    const ofType = jobs.filter((j) => j.type === type);
    const c = (s: string) => ofType.filter((j) => j.status === s).length;
    out(`  ${jobLabel(type)}: ${ofType.length} total - ${c("completed")} ok, ${c("partial_success")} parcial, ${c("failed")} fallidos${c("cancelled") ? `, ${c("cancelled")} cancelados` : ""}`);
  }

  const platformTotals = (subset: JobRecord[]) => {
    const totals: Record<string, PlatformOutcome & { codes: Record<string, number> }> = {};
    for (const job of subset) for (const [name, o] of Object.entries(job.platforms)) {
      const t = (totals[name] ??= { success: 0, partial: 0, failed: 0, codes: {} });
      t.success += o.success; t.partial += o.partial; t.failed += o.failed;
      if (o.failed && o.errorCode) t.codes[o.errorCode] = (t.codes[o.errorCode] ?? 0) + o.failed;
    }
    return totals;
  };
  const printTotals = (totals: ReturnType<typeof platformTotals>) => {
    const names = Object.keys(totals).sort();
    if (!names.length) { out("  Sin datos en el periodo."); return; }
    for (const name of names) {
      const t = totals[name]!; const total = t.success + t.partial + t.failed;
      const codes = Object.entries(t.codes).map(([c, n]) => `${c} x${n}`).join(", ");
      out(`  ${platformLabel(name).padEnd(27)} ${t.success} ok, ${t.partial} parcial, ${t.failed} fallidos (exito ${pct(t.success, total)})${codes ? ` - ${codes}` : ""}`);
    }
  };
  out(); out("NOTICIAS POR PLATAFORMA");
  printTotals(platformTotals(jobs.filter((j) => j.type === "news_publish")));

  const videoJobs = jobs.filter((j) => j.type.startsWith("x_video"));
  const videoFailures = state.failures.filter((f) => f.category === "video" || (f.category === "event" && /yt-dlp|youtube|twitter|video/i.test(f.text))).filter((f) => inWindow(f.ts));
  out(); out("VIDEOS X (descarga, render y publicacion)");
  const processed = videoJobs.filter((j) => j.type === "x_video_process");
  out(`  Descargas + render: ${processed.length} - ${processed.filter((j) => j.status === "completed").length} ok, ${processed.filter((j) => j.status === "failed").length} fallidas`);
  const publishes = videoJobs.filter((j) => j.type === "x_video_publish");
  out(`  Publicaciones de video: ${publishes.length} - ${publishes.filter((j) => j.status === "completed").length} ok, ${publishes.filter((j) => j.status === "failed").length} fallidas`);
  printTotals(platformTotals(publishes));
  const downloadErrors = videoFailures.filter((f) => /yt-dlp|download|descarg|no video|403|sign in|bot/i.test(f.text));
  out(`  Errores de descarga/procesamiento: ${downloadErrors.length}`);

  const grouped = new Map<string, { count: number; text: string }>();
  for (const f of state.failures.filter((f) => inWindow(f.ts))) {
    const g = grouped.get(f.signature) ?? { count: 0, text: f.text }; g.count += 1; g.text = f.text; grouped.set(f.signature, g);
  }
  const top = [...grouped.values()].sort((a, b) => b.count - a.count).slice(0, 12);
  out(); out("ERRORES MAS FRECUENTES");
  if (!top.length) out("  Ninguno.");
  for (const g of top) out(`  ${String(g.count).padStart(4)}x  ${g.text.slice(0, 220)}`);

  const failedJobs = jobs.filter((j) => j.status === "failed").length;
  const subject = `[HolaSalta] Reporte de salud - ${jobs.length} trabajos, ${failedJobs} fallidos, backend ${pct(samples.filter((s) => s.backend).length, samples.length)} arriba`;
  out(); out(`-- Monitor de salud HolaSalta (PC ${hostLabel()})`);
  return { subject, text: lines.join("\n") };
}

const X_STATE: Record<string, string> = { idle: "sin trabajos", working: "publicando", unverified: "sesion sin validar", limited: "con limite", degraded: "con fallas", auth_required: "sin autenticacion" };
function xStatus(e: XEngine): string {
  const limit = e.limits.find((l) => l.scope === "post") ?? e.limits[0];
  const until = limit ? `, ${limit.source === "provider" ? "X informo un limite" : "pausa propia"} hasta ${formatLocal(limit.until)}` : "";
  return `, motor ${e.transport}: ${X_STATE[e.state] ?? e.state}${until}${e.pending ? `, ${e.pending} en curso` : ""}${e.uncertain ? `, ${e.uncertain} sin confirmar` : ""}`;
}

export function statusBlock(snap: Snapshot): string {
  const yesNo = (v: boolean | null) => (v === null ? "desconocido" : v ? "OK" : "CAIDO");
  const lines = ["ESTADO ACTUAL",
    `  Backend local:   ${snap.backend.ok ? `OK (${snap.backend.status ?? "?"}, cola ${snap.backend.queueDepth ?? "?"})` : "CAIDO"}`];
  for (const [name, p] of Object.entries(snap.backend.platforms)) lines.push(`  ${platformLabel(name).padEnd(16)} ${p.workerStatus}${p.needsAuth ? ", necesita login" : ""}${p.browserConnected === false ? ", navegador desconectado" : ""}${p.engine ? xStatus(p.engine) : ""}`);
  lines.push(`  Agente Ops:      ${yesNo(snap.agentRunning)}`, `  Supervisor:      ${snap.supervisorTask ?? "desconocido"}`, `  Panel Hostinger: ${yesNo(snap.panel.ok)}`);
  if (snap.diskFreeGb !== null) lines.push(`  Disco libre:     ${snap.diskFreeGb.toFixed(1)} GB`);
  return lines.join("\n");
}

const hostLabel = () => (typeof process !== "undefined" && process.env.COMPUTERNAME) || "?";

export function formatLocal(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("es-AR", { timeZone: "America/Argentina/Salta", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export function formatDuration(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  return minutes < 60 ? `${minutes} min` : `${(minutes / 60).toFixed(1)} h`;
}
