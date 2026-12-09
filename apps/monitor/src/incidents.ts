// Notification centre: groups what the monitor finds into incidents that are
// updated in place and recover on their own. Pure, like evaluate.ts.
import { createHash } from "node:crypto";
import type { IncidentRow, Severity } from "../../../packages/contracts/src/index.js";
import { type EvaluateInput, type Failure, formatDuration, isQuotaOnly, type MonitorState } from "./evaluate.js";

export interface IncidentState {
  version: 1;
  items: Record<string, IncidentRow>;
  // Rows the server has not confirmed yet. Kept apart from the mail state,
  // which is deliberately not saved when a mail fails.
  pending: string[];
  syncFailures: number;
}
export interface Observation { key: string; severity: Severity; title: string; detail: string; ts: string }
export const emptyIncidents = (): IncidentState => ({ version: 1, items: {}, pending: [], syncFailures: 0 });

const HOUR = 3_600_000;
// A failure has no "it works now" signal: it is over after a day without repeating.
const QUIET_MS = 24 * HOUR;
const REOPEN_MS = HOUR;
const RETENTION_MS = 30 * 24 * HOUR;
const RANK: Record<Severity, number> = { info: 0, warning: 1, error: 2, critical: 3 };
const PREVIEW_STREAK = 10;
const NEWS_SILENT_MS = 30 * 60_000;

// Error texts can carry request URLs or headers.
export const redact = (text: string) => text
  .replace(/(bearer|basic)\s+[\w.~+/=-]{8,}/gi, "$1 ***")
  .replace(/((?:token|secret|password|api_?key|signature|credential|appsecret_proof)["']?\s*[=:]\s*["']?)[^\s"'&,]+/gi, "$1***")
  .replace(/\b(?:EAA\w{20,}|sk-[\w-]{20,}|AIza[\w-]{20,})/g, "***");

export interface IncidentInput {
  now: Date; conditions: Observation[]; occurrences: Observation[];
  // Conditions that could not be checked this pass keep their state.
  unknown: (key: string) => boolean;
}

export function updateIncidents(previous: IncidentState, input: IncidentInput): IncidentState {
  const state = structuredClone(previous);
  const now = input.now.toISOString();
  const pending = new Set(state.pending);
  const latest = new Map<string, IncidentRow>();
  for (const row of Object.values(state.items)) if ((latest.get(row.key)?.firstAt ?? "") <= row.firstAt) latest.set(row.key, row);

  const apply = (o: Observation, kind: IncidentRow["kind"]) => {
    const key = o.key.slice(0, 300);
    const ts = new Date(o.ts).toISOString();
    const text = { title: redact(o.title).slice(0, 300), detail: redact(o.detail).slice(0, 6000) };
    let row = latest.get(key);
    // A failed mail makes the monitor see the same failure again.
    if (row && kind === "event" && ts <= row.lastAt) return;
    const lastAt = kind === "condition" ? now : ts;
    const gap = row ? Date.parse(lastAt) - Date.parse(row.resolvedAt ?? row.lastAt) : 0;
    if (row && (row.status === "open" || gap < (o.severity === "info" ? QUIET_MS : REOPEN_MS))) {
      if (kind === "event" || row.status === "resolved") row.count += 1;
      Object.assign(row, text, { lastAt, severity: RANK[o.severity] > RANK[row.severity] ? o.severity : row.severity });
    } else {
      // A condition that comes back keeps its own start, never the old one's id.
      const id = createHash("sha256").update(`${key}|${lastAt}`).digest("hex").slice(0, 32);
      row = { id, key, kind, severity: o.severity, ...text, status: "open", count: 1, firstAt: ts, lastAt, resolvedAt: null };
      state.items[id] = row;
      latest.set(key, row);
    }
    // Informative notices have nothing to recover from.
    row.status = row.severity === "info" ? "resolved" : "open";
    row.resolvedAt = row.severity === "info" ? row.lastAt : null;
    pending.add(row.id);
  };
  for (const o of input.conditions) apply(o, "condition");
  for (const o of [...input.occurrences].sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts))) apply(o, "event");

  const active = new Set(input.conditions.map((c) => c.key.slice(0, 300)));
  for (const row of Object.values(state.items)) {
    if (row.status === "open") {
      const over = row.kind === "condition" ? !active.has(row.key) && !input.unknown(row.key) : input.now.getTime() - Date.parse(row.lastAt) >= QUIET_MS;
      if (!over) continue;
      row.status = "resolved";
      row.resolvedAt = now;
      pending.add(row.id);
    } else if (!pending.has(row.id) && input.now.getTime() - Date.parse(row.resolvedAt ?? row.lastAt) > RETENTION_MS) delete state.items[row.id];
  }
  state.pending = [...pending];
  return state;
}

const CONDITION: Record<string, { severity: Severity; title: string }> = {
  backend: { severity: "critical", title: "Backend local sin respuesta" },
  agent: { severity: "critical", title: "Agente de Ops detenido" },
  supervisor: { severity: "critical", title: "Supervisor detenido" },
  panel: { severity: "critical", title: "Panel de Ops sin respuesta" },
  ops_sync: { severity: "critical", title: "El panel no recibía notificaciones" },
  disk: { severity: "warning", title: "Poco espacio en disco" },
  "platform:whatsapp": { severity: "critical", title: "WhatsApp no puede publicar" },
  "platform:x": { severity: "warning", title: "X no puede publicar" },
};
const SUPERVISOR: Record<string, Severity> = { "sup:ports_exhausted": "critical", "sup:supervisor_error": "error" };

function failureObservation(f: Failure): Observation {
  const severity: Severity = f.signature.startsWith("sup:") ? SUPERVISOR[f.signature] ?? "warning"
    : f.level === "warning" || /^job:[^:]+:partial:/.test(f.signature) ? "warning" : "error";
  const [title = f.text, ...rest] = (f.headline ?? f.text).split(" - ");
  return { key: f.signature, severity, title, detail: [...rest, ...(f.details ?? [])].join("\n"), ts: f.ts };
}

export interface Probes {
  // undefined = not configured or not reachable.
  previewStreak?: number;
  news?: { at: number; active: { key: string; severity: string; title: string; detail: string }[] };
}

export function observe(input: { state: MonitorState; fresh: Failure[]; run: EvaluateInput; probes: Probes }): IncidentInput {
  const { run, probes } = input;
  const now = run.now.toISOString();
  const conditions: Observation[] = Object.entries(input.state.conditions).filter(([, c]) => c.notified).map(([key, c]) => ({
    key, ...(CONDITION[key] ?? { severity: "error" as const, title: key.replace(/^platform:/, "Problema en ") }), detail: c.detail, ts: c.since,
  }));

  const streak = probes.previewStreak;
  if (streak !== undefined && streak >= PREVIEW_STREAK) {
    conditions.push({ key: "whatsapp:preview", severity: "warning", title: "WhatsApp: noticias sin vista previa", detail: `${streak} noticias seguidas salieron con texto y enlace, sin imagen. No se reenvían.`, ts: now });
  }

  const newsAge = probes.news ? run.now.getTime() - probes.news.at * 1000 : 0;
  const newsSilent = newsAge > NEWS_SILENT_MS;
  if (newsSilent) conditions.push({ key: "news:silent", severity: "critical", title: "News sin señal", detail: `No informa su estado hace ${formatDuration(newsAge)}.`, ts: now });
  else for (const n of probes.news?.active ?? []) conditions.push({ key: `news:${n.key}`, severity: n.severity in RANK ? n.severity as Severity : "warning", title: n.title, detail: n.detail, ts: now });

  const occurrences: Observation[] = [];
  if (!run.baseline) {
    occurrences.push(...input.fresh.map(failureObservation));
    for (const line of run.newSupervisorLines) {
      if (line.kind === "planned_restart") occurrences.push({ key: "info:deploy", severity: "info", title: "Reinicio por deploy", detail: line.text, ts: line.ts });
      if (line.kind === "supervisor_started") occurrences.push({ key: "info:supervisor", severity: "info", title: "Supervisor iniciado", detail: line.text, ts: line.ts });
    }
    for (const job of run.newJobs) {
      if (!Object.entries(job.platforms).some(([name, o]) => o.failed > 0 && isQuotaOnly(name, o))) continue;
      occurrences.push({ key: "info:quota:x", severity: "info", title: "X llegó a su cupo diario", detail: "Es el funcionamiento normal: vuelve a publicar cuando se renueva.", ts: job.finishedAt });
    }
  }

  const { snapshot } = run;
  const unknown = (key: string) =>
    key in input.state.conditions // failing again, not yet for enough checks
    || (key.startsWith("platform:") && !snapshot.backend.ok)
    || (key === "agent" && snapshot.agentRunning === null)
    || (key === "supervisor" && snapshot.supervisorTask === null)
    || (key === "disk" && snapshot.diskFreeGb === null)
    || (key === "whatsapp:preview" && streak === undefined)
    || (key.startsWith("news:") && (!probes.news || newsSilent));
  return { now: run.now, conditions, occurrences, unknown };
}
