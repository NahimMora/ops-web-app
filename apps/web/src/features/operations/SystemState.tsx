import { Badge, Card, Empty, ReadableData, type RunCommand, TechnicalDetails, shortDate, stageLabel, statusLabel } from "../../ui";
import { confirmed } from "../../lib/format";
import { normalizeItems } from "../../lists";

export function SystemState({ snapshots, run }: { snapshots: Record<string, any>; run: RunCommand }) {
  const status = snapshots["automation.status"]?.payload ?? {};
  const jobs = normalizeItems(snapshots["automation.jobs"]?.payload);
  const platforms = status?.platforms ?? {};
  const queues = { whatsapp: status?.wpp_queues ?? {}, x: status?.x_queues ?? {} };
  const runtimeStatus = String(status?.status ?? "unknown");
  const runtimeRunning = ["running", "healthy"].includes(runtimeStatus);

  return (
    <div className="flow-page">
      <section className="grid two">
        <Card
          title="Runtime local"
          eyebrow="Control"
          actions={
            <>
              <button onClick={() => void run("automation.start", {})}>Iniciar</button>
              <button onClick={() => void run("automation.restart", {})}>Reiniciar</button>
              <button className="danger-ghost" onClick={() => confirmed("¿Detener la automatización local?") && void run("automation.stop", {})}>Detener</button>
            </>
          }
        >
          <div className={`runtime-callout ${runtimeRunning ? "good" : "warn"}`}>
            <strong>{runtimeRunning ? "Automatización en ejecución" : "Automatización detenida"}</strong>
            <span>{runtimeRunning ? "Los workers locales están disponibles para WhatsApp y X." : "El agente sigue conectado, pero los workers de navegador no están iniciados. Use Iniciar para habilitar WhatsApp y X."}</span>
          </div>
          <div className="data-grid runtime-grid">
            <div className="data-row"><span>Estado</span><strong>{runtimeRunning ? "En ejecución" : runtimeStatus === "stopped" ? "Detenido" : statusLabel(runtimeStatus)}</strong></div>
            <div className="data-row"><span>Modo</span><strong>{status?.mode === "local" ? "En esta PC" : String(status?.mode ?? "—")}</strong></div>
            <div className="data-row"><span>Runtime iniciado</span><strong>{status?.runtime_started ? "Sí" : "No"}</strong></div>
            <div className="data-row"><span>Última señal</span><strong>{shortDate(status?.runtime_heartbeat)}</strong></div>
            <div className="data-row"><span>Estado actualizado</span><strong>{shortDate(status?.updated_at)}</strong></div>
            <div className="data-row"><span>Eventos recientes</span><strong>{Array.isArray(status?.recent_events) ? status.recent_events.length : 0}</strong></div>
          </div>
          <TechnicalDetails value={status} label="Ver diagnóstico técnico del runtime" />
        </Card>
        <Card title="Sesiones y colas" eyebrow="Plataformas">
          <h3 className="subheading">Sesiones</h3>
          <ReadableData value={platforms} empty="Sin sesiones informadas." />
          <h3 className="subheading">Colas</h3>
          <ReadableData value={queues} empty="Sin métricas de colas." />
          <TechnicalDetails value={{ platforms, queues }} />
        </Card>
      </section>

      <Card
        title="Trabajos locales"
        eyebrow="Automatización"
        actions={<button className="danger-ghost" onClick={() => confirmed("¿Limpiar los trabajos locales finalizados?") && void run("automation.jobs.clear", {})}>Limpiar finalizados</button>}
      >
        <div className="table-wrap">
          <table>
            <thead><tr><th>Trabajo</th><th>Estado</th><th>Etapa</th><th>Progreso</th><th>Actualizado</th><th /></tr></thead>
            <tbody>
              {jobs.map((job) => {
                const id = String(job.job_id ?? job.id ?? "");
                const active = ["queued", "claimed", "running", "processing"].includes(String(job.status));
                return (
                  <tr key={id}>
                    <td><strong>{String(job.title ?? job.type ?? "Trabajo local")}</strong><small className="command-code">{id.slice(0, 12)}</small></td>
                    <td><Badge status={String(job.status ?? "unknown")} /></td>
                    <td>{stageLabel(String(job.current_stage ?? "")) || "—"}</td>
                    <td><div className="progress-cell"><div><span style={{ width: `${Math.max(0, Math.min(100, Number(job.progress_percent ?? 0)))}%` }} /></div><small>{Number(job.progress_percent ?? 0)}%</small></div></td>
                    <td>{shortDate(job.updated_at)}</td>
                    <td>{active && <button onClick={() => confirmed("¿Cancelar este trabajo local?") && void run("automation.job.cancel", { jobId: id })}>Cancelar</button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!jobs.length && <Empty text="No hay trabajos locales sincronizados" />}
      </Card>

    </div>
  );
}
