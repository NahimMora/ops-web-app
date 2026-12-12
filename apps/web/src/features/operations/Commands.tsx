import { useState } from "react";
import type { CommandRecord } from "../../../../../packages/contracts/src/index";
import { Badge, Card, Empty, Progress, PublishPlatformSummary, ResultSummary, Stat, TechnicalDetails, articleTitle, commandLabel, shortDate, stageLabel } from "../../ui";
import { cancelCommand, clearFailedCommands, getCommandEvents, retryCommand } from "../../api";
import { confirmed, message } from "../../lib/format";

export function Commands({ items, refresh }: { items: CommandRecord[]; refresh(): Promise<void> }) {
  const [selected, setSelected] = useState<CommandRecord | null>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [filter, setFilter] = useState("all");
  const [clearing, setClearing] = useState(false);
  const filtered = filter === "all" ? items : items.filter((item) => item.status === filter);
  const active = items.filter((item) => ["queued", "claimed", "running"].includes(item.status)).length;
  const failed = items.filter((item) => ["failed", "requires_attention", "waiting_manual_retry"].includes(item.status)).length;
  const clearableCount = items.filter((item) => ["failed", "requires_attention"].includes(item.status)).length;

  async function open(item: CommandRecord) {
    setSelected(item);
    try {
      setEvents((await getCommandEvents(item.id)).items);
    } catch {
      setEvents([]);
    }
  }

  async function clearFailed() {
    if (!clearableCount || !confirmed(`¿Borrar ${clearableCount} trabajo(s) fallido(s) o que requieren atención? Esta acción no se puede deshacer.`)) return;
    setClearing(true);
    try {
      await clearFailedCommands();
      await refresh();
    } finally {
      setClearing(false);
    }
  }

  return (
    <>
      <section className="queue-summary">
        <Stat label="Total visible" value={items.length} />
        <Stat label="En ejecución" value={active} tone={active ? "neutral" : "good"} />
        <Stat label="Con error o atención" value={failed} tone={failed ? "bad" : "good"} />
      </section>
      <Card title="Cola e historial" eyebrow="Agente local">
        <div className="section-heading">
          <p>Las tareas pesadas se reclaman y ejecutan en la PC operativa.</p>
          <div className="queue-controls">
            <select value={filter} onChange={(event) => setFilter(event.target.value)}>
              <option value="all">Todos los estados</option>
              <option value="queued">En cola</option>
              <option value="running">Ejecutando</option>
              <option value="completed">Completados</option>
              <option value="failed">Fallidos</option>
              <option value="requires_attention">Requieren atención</option>
            </select>
            <button className="danger-ghost" disabled={!clearableCount || clearing} onClick={() => void clearFailed()}>{clearing ? "Borrando…" : `Limpiar fallidos${clearableCount ? ` (${clearableCount})` : ""}`}</button>
          </div>
        </div>
        {filtered.length ? <CommandTable items={filtered} onOpen={open} /> : <Empty text="No hay trabajos para este filtro" />}
      </Card>
      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <section className="modal command-modal" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" onClick={() => setSelected(null)}>×</button>
            <p className="eyebrow">Detalle del trabajo</p>
            <h2>{commandLabel(selected.type)}</h2>
            <div className="modal-meta"><Badge status={selected.status} /><span>{shortDate(selected.createdAt)}</span><code>{selected.id.slice(0, 8)}</code></div>
            {publishItemsSummary(selected) && <p className="card-intro">{publishItemsSummary(selected)}</p>}
            <Progress command={selected} />
            {selected.errorMessage && <div className="command-error"><strong>{selected.errorCode ?? "Error de ejecución"}</strong><p>{selected.errorMessage}</p></div>}
            {selected.result ? <><ResultSummary command={selected} /><PublishPlatformSummary command={selected} /></> : <Empty text="El trabajo todavía no produjo un resultado" />}
            {events.length > 0 && (
              <div className="event-timeline">
                <h3>Actividad</h3>
                {events.map((event, index) => <div key={String(event.id ?? index)}><span /><p><strong>{String(event.message ?? event.eventType ?? "Evento")}</strong><small>{shortDate(event.createdAt ?? event.created_at)}</small></p></div>)}
              </div>
            )}
            <TechnicalDetails value={{ command: selected, events }} />
            <div className="actions modal-actions">
              {["queued", "claimed"].includes(selected.status) && <button onClick={() => cancelCommand(selected.id).then(refresh)}>Cancelar</button>}
              {["failed", "waiting_manual_retry", "requires_attention", "cancelled"].includes(selected.status) && (
                <button
                  className="primary"
                  onClick={() =>
                    retryCommand(selected.id)
                      .then(refresh)
                      .catch((cause) => window.alert(message(cause)))
                  }
                >
                  Reintentar
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}

export function CommandTable({ items, onOpen }: { items: CommandRecord[]; onOpen?: (item: CommandRecord) => void }) {
  return (
    <div className="table-wrap">
      <table className="work-table">
        <thead><tr><th>Creado</th><th>Trabajo</th><th>Estado</th><th>Etapa</th><th>Progreso</th></tr></thead>
        <tbody>
          {items.map((command) => (
            <tr key={command.id} onClick={() => onOpen?.(command)} className={onOpen ? "clickable" : ""}>
              <td>{shortDate(command.createdAt)}</td>
              <td><strong className="command-name">{commandLabel(command.type)}</strong><small className="command-code">{command.type}</small></td>
              <td><Badge status={command.status} /></td>
              <td>{command.currentStage ? stageLabel(command.currentStage) : "Esperando agente"}</td>
              <td><div className="progress-cell"><div><span style={{ width: `${Math.max(0, Math.min(100, command.progressPercent ?? 0))}%` }} /></div><small>{command.progressPercent ?? 0}%</small></div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function publishItemsSummary(command: CommandRecord): string {
  if (command.type !== "news.publish") return "";
  const payload = command.payload as any;
  const directNewsItems = Array.isArray(payload?.directNewsItems) ? payload.directNewsItems : [];
  const total = directNewsItems.length || (Array.isArray(payload?.selectedIndices) ? payload.selectedIndices.length : 0);
  if (!total) return "";
  if (total === 1 && directNewsItems[0]) return `1 noticia: ${articleTitle(directNewsItems[0])}`;
  return `${total} noticias en este envío`;
}
