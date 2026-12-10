import type { CommandType } from "../../../packages/contracts/src/index.js";
import { agentConfig, capabilities } from "./config.js";
import { executeCommand, failureOf } from "./executors.js";
import { LocalApi, LocalApiError } from "./local-api.js";
import { OpsClient } from "./ops-client.js";
import { syncSnapshots } from "./snapshots.js";

// Prefix every stdout/stderr line with a local timestamp in the same format
// supervisor.log uses (2026-10-07T13:07:51-03:00), so agent errors (Hostinger
// 504s, lease losses) can be lined up against supervisor/backend incidents.
function localTimestamp(date = new Date()): string {
  const pad = (n: number) => String(Math.trunc(Math.abs(n))).padStart(2, "0");
  const offset = -date.getTimezoneOffset();
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${offset >= 0 ? "+" : "-"}${pad(offset / 60)}:${pad(offset % 60)}`;
}
for (const method of ["log", "error", "warn"] as const) {
  const original = console[method].bind(console);
  console[method] = (...args: unknown[]) => original(localTimestamp(), ...args);
}

const local = new LocalApi(); const ops = new OpsClient(); let stopping = false;
// Up to `concurrency` commands run concurrently (see dispatchLoop), so
// "is the agent busy" can no longer be a single boolean — one loop finishing
// would wrongly clear it while another is still mid-command. A count of
// currently-executing commands is the equivalent, race-free signal.
let activeCount = 0;
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// "running"/"stopped"/"needs_auth" are normal operational states from the
// local backend's real /health (automation intentionally off, or waiting on
// a QR/login) - only "degraded" (a platform worker actually broken) and
// anything unrecognized should count as degraded here.
const LOCAL_HEALTHY_STATUSES = new Set(["healthy", "running", "stopped", "needs_auth"]);
async function localHealth(): Promise<"healthy" | "degraded" | "offline"> { try { const result = await local.get("/health", 5000); return LOCAL_HEALTHY_STATUSES.has(String(result?.status ?? "")) ? "healthy" : "degraded"; } catch { return "offline"; } }
async function heartbeatLoop() { while (!stopping) { try { await ops.heartbeat(await localHealth(), capabilities, { active: activeCount > 0, activeCount }); } catch (error) { console.error(`[agent] heartbeat failed: ${safeError(error)}`); } await delay(agentConfig.heartbeatMs); } }
// While a command runs, the full snapshot sync is skipped to keep load off
// the backend - but Instagram pending posts must still reach the panel right
// away: a rate limit mid-way through a big news.publish leaves the rest of
// the posts there for manual retry, and waiting for the whole job to finish
// before showing them is exactly what the operator can't afford
// (HS-BUG-0005). The endpoint just reads a small local JSON file.
const BUSY_SNAPSHOT_KEYS = ["instagram.pending"];
async function snapshotLoop() { while (!stopping) { try { if ((await localHealth()) !== "offline") await syncSnapshots(local, ops, activeCount === 0 ? undefined : BUSY_SNAPSHOT_KEYS); } catch (error) { console.error(`[agent] snapshot sync failed: ${safeError(error)}`); } await delay(activeCount > 0 ? 10_000 : 20_000); } }

// One claim long-poll for the whole agent, handing commands to up to
// `concurrency` slots. Each of the old N loops kept its own request open on
// Hostinger at all times (3 permanent long-polls on top of heartbeats and
// snapshot syncs - HS-INCIDENT-0003); now only one is open, and only while a
// slot is free. It is also what makes the reusable claim token in OpsClient
// safe: there is never more than one claim in flight.
const freeSlots = Array.from({ length: agentConfig.concurrency }, (_, index) => index + 1);
let slotFreed: (() => void) | null = null;
async function dispatchLoop() {
  while (!stopping) {
    if (!freeSlots.length) { await new Promise<void>((resolve) => { slotFreed = resolve; }); continue; }
    let claim: Awaited<ReturnType<typeof ops.claim>>;
    try {
      claim = await ops.claim(capabilities, agentConfig.pollMs);
    } catch (error) {
      console.error(`[agent] polling error: ${safeError(error)}`);
      await delay(10_000);
      continue;
    }
    if (!claim) {
      // Floor delay even though the server is expected to hold the
      // request open for ~pollMs on an empty queue: if it ever responds
      // instantly with 204 (an older deployed server that doesn't
      // understand waitMs yet, a bug, a fast network hiccup), this stops
      // the loop from turning into an unthrottled request storm.
      await delay(250);
      continue;
    }
    const slot = freeSlots.sort((a, b) => a - b).shift()!;
    // activeCount is bumped before runCommand's first await so the
    // heartbeat/snapshot loops see the agent as busy right away.
    activeCount++;
    void runCommand(slot, claim).finally(() => {
      activeCount--;
      freeSlots.push(slot);
      const wake = slotFreed; slotFreed = null; wake?.();
    });
  }
}

async function runCommand(workerId: number, claim: NonNullable<Awaited<ReturnType<typeof ops.claim>>>) {
  try {
    const { command, leaseToken } = claim; let stage = "starting"; let progress = 1; let localJobId: string | undefined; let sideEffect = false;
    console.log(`[agent#${workerId}] claimed ${command.id} (${command.type})`); await ops.start(command.id, leaseToken);
    // Chained timeouts instead of setInterval: a lease heartbeat that's slow
    // (retries against a sluggish Hostinger) must not overlap the next one.
    let leaseDone = false; let leaseTimer: NodeJS.Timeout | undefined;
    const scheduleLeaseBeat = () => {
      leaseTimer = setTimeout(() => {
        void ops.commandHeartbeat(command.id, leaseToken, stage, progress, localJobId)
          .catch((error) => console.error(`[agent#${workerId}] lease heartbeat failed for ${command.id}: ${safeError(error)}`))
          .finally(() => { if (!leaseDone) scheduleLeaseBeat(); });
      }, 20_000);
      leaseTimer.unref();
    };
    scheduleLeaseBeat();
    try {
      const result = await executeCommand(command, local, {
        progress: async (nextStage, nextProgress, nextLocalJobId) => { stage = nextStage; progress = nextProgress; localJobId = nextLocalJobId ?? localJobId; await ops.commandHeartbeat(command.id, leaseToken, stage, progress, localJobId); },
        sideEffect: async () => { if (!sideEffect) { await ops.sideEffect(command.id, leaseToken); sideEffect = true; } },
        refreshSnapshots: (keys, onProgress) => syncSnapshots(local, ops, keys, onProgress, true),
        getTemporaryMediaUpload: (id) => ops.temporaryMediaUpload(id),
        completeTemporaryMediaUpload: (id, received, errorMessage) => ops.completeTemporaryMediaUpload(id, received, errorMessage),
        // Reused as the end-to-end trace_id (see ExecutionContext.traceId
        // in executors.ts) - command.id was already unique per job.
        traceId: command.id,
      });
      const refreshKeys = snapshotKeysAfter(command.type);
      if (refreshKeys.length) {
        await syncSnapshots(local, ops, refreshKeys, async (key, current, total) => {
          stage = `syncing:${key}`;
          progress = Math.min(99, 92 + Math.round((current / total) * 7));
          await ops.commandHeartbeat(command.id, leaseToken, stage, progress, result.localJobId ?? localJobId);
        }, true);
      }
      const failure = failureOf(result);
      if (failure) {
        await ops.fail(command.id, leaseToken, failure.status, failure.errorCode, failure.errorMessage, false, result.localJobId ?? localJobId, result.result);
        console.error(`[agent#${workerId}] failed ${command.id}: ${failure.errorCode}`);
      } else {
        await ops.complete(command.id, leaseToken, result.status, result.result, result.localJobId ?? localJobId);
        console.log(`[agent#${workerId}] completed ${command.id} (${result.status})`);
      }
    } catch (error) {
      const message = safeError(error); const retryable = !sideEffect && (!(error instanceof LocalApiError) || error.status >= 500 || error.status === 429); const status = sideEffect ? "requires_attention" : "failed";
      await ops.fail(command.id, leaseToken, status, sideEffect ? "external_result_unknown" : "execution_failed", message, retryable, localJobId).catch((reportError) => console.error(`[agent#${workerId}] could not report failure for ${command.id}: ${safeError(reportError)}`)); console.error(`[agent#${workerId}] failed ${command.id}: ${message}`);
    } finally { leaseDone = true; clearTimeout(leaseTimer); }
  } catch (error) {
    console.error(`[agent#${workerId}] command error: ${safeError(error)}`);
  }
}

function snapshotKeysAfter(type: CommandType): string[] {
  if (type === "news.load_wordpress") return ["news.current", "wordpress.posts"];
  if (["news.save", "news.clear_cache"].includes(type)) return ["news.current"];
  if (type === "news.publish") return ["news.current", "wordpress.posts", "automation.jobs", "instagram.pending"];
  if (type === "publish.clear") return ["automation.jobs"];
  if (type === "wordpress.share") return ["automation.jobs", "instagram.pending"];
  if (type === "whatsapp.groups.extract") return ["whatsapp.groups"];
  if (type === "whatsapp.group_set.save") return ["whatsapp.group_sets"];
  if (["automation.start", "automation.stop", "automation.restart"].includes(type)) return ["automation.status", "automation.jobs"];
  if (["automation.job.cancel", "automation.jobs.clear"].includes(type)) return ["automation.jobs"];
  if (type.startsWith("instagram.")) return ["instagram.queue", "instagram.pending", "automation.jobs"];
  if (type.startsWith("xvideo.")) return ["xvideo.jobs", "automation.jobs"];
  return [];
}

function safeError(error: unknown): string { return (error instanceof Error ? error.message : String(error)).replace(/(Bearer|token|secret|password)[^\s,;]*/gi, "$1=[REDACTED]").slice(0, 1000); }
process.on("SIGINT", () => { stopping = true; }); process.on("SIGTERM", () => { stopping = true; });
console.log(`[agent] HolaSalta Ops Agent 1.0.0 starting (concurrency=${agentConfig.concurrency})`);
await Promise.all([
  heartbeatLoop(),
  snapshotLoop(),
  dispatchLoop(),
]);
