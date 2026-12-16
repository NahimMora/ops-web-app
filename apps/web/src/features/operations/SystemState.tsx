import { Icon } from "../../components/Icon";
import { Empty, type RunCommand, TechnicalDetails, shortDate, stageLabel } from "../../ui";
import { confirmed } from "../../lib/format";
import { normalizeItems } from "../../lists";
import { localJobLabel } from "../../lib/command-explain";

type Tone = "ok" | "warn" | "bad" | "neutral";
type Row = { id: string; label: string; value: string; detail?: string; tone: Tone };

const SESSION: Record<string, string> = { ready: "Conectado", connected: "Conectado", open: "Conectado", needs_auth: "Hay que volver a vincular", connecting: "Conectando", disconnected: "Desconectado", error: "Con error", logged_out: "Sesión cerrada" };
const n = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);

function platformRow(key: string, label: string, data: any): Row {
  if (!data || typeof data !== "object") return { id: key, label, value: "Sin datos", tone: "neutral" };
  if (data.enabled === false) return { id: key, label, value: "Suspendido", detail: key === "x" ? "Por decisión operativa." : "Apagado en la configuración.", tone: "neutral" };
  const queue = data.queue ?? {};
  const waiting = n(queue.pending) + n(queue.processing);
  const dead = n(queue.dead);
  const session = String(data.session_status ?? data.worker_status ?? "");
  const blocked = data.worker_status === "needs_intervention" || ["needs_auth", "logged_out", "error"].includes(session);
  const parts = [waiting ? `${waiting} en cola` : "Cola vacía", dead ? `${dead} sin poder enviar` : ""].filter(Boolean);
  if (data.quota_exhausted_until) parts.push(`cupo agotado hasta ${shortDate(data.quota_exhausted_until)}`);
  if (data.last_error && blocked) parts.push(String(data.last_error).slice(0, 120));
  return { id: key, label, value: blocked ? SESSION[session] ?? "Necesita atención" : SESSION[session] ?? "Funcionando", detail: parts.join(" · "), tone: blocked ? "bad" : dead ? "warn" : "ok" };
}

/**
 * Estado del sistema en una sola lista, de arriba hacia abajo: la PC, el backend, cada canal y lo que está corriendo.
 * Cada fila: qué es, cómo está y un detalle corto. Lo técnico queda plegado al final.
 */
export function SystemState({ agent, snapshots, run }: { agent: { online?: boolean; lastSeenAt?: string } | null; snapshots: Record<string, any>; run: RunCommand }) {
  const snap = snapshots["automation.status"];
  const status = snap?.payload ?? {};
  const jobs = normalizeItems(snapshots["automation.jobs"]?.payload);
  const platforms = status?.platforms ?? {};
  const runtime = String(status?.status ?? "unknown");
  const running = ["running", "healthy"].includes(runtime);
  const active = jobs.filter((job) => ["queued", "claimed", "running", "processing"].includes(String(job.status)));
  const failedRecent = jobs.filter((job) => String(job.status) === "failed").slice(0, 5);

  const rows: Row[] = [
    { id: "pc", label: "PC de producción", value: agent?.online ? "Conectada" : "Sin conexión", detail: agent?.lastSeenAt ? `Última señal ${shortDate(agent.lastSeenAt)}` : undefined, tone: agent?.online ? "ok" : "bad" },
    { id: "runtime", label: "Automatización", value: running ? "En marcha" : runtime === "stopped" ? "Detenida" : runtime === "degraded" ? "Con problemas" : "Sin datos",
      detail: running ? `Activa desde el último reinicio${status?.runtime_heartbeat ? ` · señal ${shortDate(status.runtime_heartbeat)}` : ""}` : runtime === "stopped" ? "WhatsApp no envía hasta iniciarla." : undefined,
      tone: running ? "ok" : runtime === "stopped" ? "warn" : runtime === "degraded" ? "bad" : "neutral" },
    platformRow("whatsapp", "WhatsApp", platforms.whatsapp),
    platformRow("x", "X", platforms.x),
    { id: "jobs", label: "Trabajos en la PC", value: active.length ? `${active.length} en curso` : "Ninguno en curso", detail: failedRecent.length ? `${failedRecent.length} fallaron hace poco (abajo)` : undefined, tone: failedRecent.length ? "warn" : "ok" },
  ];

  return (
    <div className="flow-page state-page">
      <p className="page-intro">Cómo está cada parte, en una lista. Datos de {snap?.capturedAt ? shortDate(snap.capturedAt) : "—"}.</p>
      <ul className="status-list">
        {rows.map((row) => (
          <li key={row.id} className={`tone-line-${row.tone}`}>
            <span className={`status-dot ${row.tone}`} aria-hidden="true" />
            <span className="status-text"><strong>{row.label}</strong>{row.detail && <small>{row.detail}</small>}</span>
            <span className={`status-value tone-text-${row.tone}`}>{row.value}</span>
          </li>
        ))}
      </ul>

      <section className="state-block">
        <h2 className="block-title">Automatización</h2>
        <div className="state-actions">
          {!running && <button type="button" className="btn primary" onClick={() => void run("automation.start", {}, "Inicio pedido")}><Icon name="play" size={18} />Iniciar</button>}
          <button type="button" className="btn" onClick={() => confirmed("¿Reiniciar la automatización? Los envíos en curso terminan primero.") && void run("automation.restart", {}, "Reinicio pedido")}><Icon name="refresh" size={18} />Reiniciar</button>
          {running && <button type="button" className="btn ghost danger-text" onClick={() => confirmed("¿Detener la automatización? WhatsApp deja de enviar hasta iniciarla de nuevo.") && void run("automation.stop", {}, "Detención pedida")}>Detener</button>}
        </div>
      </section>

      {(active.length > 0 || failedRecent.length > 0) && (
        <section className="state-block">
          <h2 className="block-title">Trabajos en la PC</h2>
          <ul className="row-list">
            {[...active, ...failedRecent].map((job) => {
              const id = String(job.job_id ?? job.id ?? "");
              const isActive = active.includes(job);
              return (
                <li key={id} className="state-job">
                  <span className="status-text">
                    <strong>{localJobLabel(job)}</strong>
                    <small>{isActive ? `${stageLabel(String(job.current_stage ?? "")) || "En cola"} · ${n(job.progress_percent)}%` : String(job.error_message ?? job.error_code ?? "Falló sin detalle").slice(0, 160)} · {shortDate(job.updated_at)}</small>
                  </span>
                  {isActive ? <button type="button" className="btn ghost small" onClick={() => confirmed("¿Cancelar este trabajo?") && void run("automation.job.cancel", { jobId: id }, "Cancelación pedida")}>Cancelar</button>
                    : <span className="chip tone-bad">Falló</span>}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {!jobs.length && <Empty text="No hay trabajos recientes en la PC" />}
      <TechnicalDetails value={status} label="Detalle técnico" />
    </div>
  );
}
