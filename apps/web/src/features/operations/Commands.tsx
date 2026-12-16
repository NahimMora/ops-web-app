import { useState } from "react";
import type { CommandRecord } from "../../../../../packages/contracts/src/index";
import { Icon } from "../../components/Icon";
import { Segmented } from "../../components/ui/Segmented";
import { Sheet } from "../../components/ui/Sheet";
import { Empty, Progress, PublishPlatformSummary, ResultSummary, TechnicalDetails, commandLabel, shortDate, stageLabel } from "../../ui";
import { cancelCommand, clearFailedCommands, getCommandEvents, retryCommand } from "../../api";
import { confirmed, message } from "../../lib/format";
import { commandOutcome, commandSubject, jobFilterOf, type JobFilter } from "../../lib/command-explain";

const FILTERS: ReadonlyArray<{ id: JobFilter; label: string }> = [
  { id: "all", label: "Todos" }, { id: "active", label: "En curso" }, { id: "problems", label: "Con problemas" }, { id: "done", label: "Hechos" },
];
const PAGE = 30;

/** Trabajos: cada pedido del panel en una tarjeta con qué fue, sobre qué, cómo terminó y, si falló, el motivo real. */
export function Commands({ items, refresh }: { items: CommandRecord[]; refresh(): Promise<void> }) {
  const [selected, setSelected] = useState<CommandRecord | null>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [filter, setFilter] = useState<JobFilter>("all");
  const [visible, setVisible] = useState(PAGE);
  const [clearing, setClearing] = useState(false);
  const [problem, setProblem] = useState("");
  const counts = { all: items.length, active: 0, problems: 0, done: 0 } as Record<JobFilter, number>;
  for (const item of items) counts[jobFilterOf(item)] += 1;
  const filtered = filter === "all" ? items : items.filter((item) => jobFilterOf(item) === filter);
  const clearableCount = items.filter((item) => ["failed", "requires_attention"].includes(item.status)).length;

  async function open(item: CommandRecord) {
    setSelected(item);
    setProblem("");
    try { setEvents((await getCommandEvents(item.id)).items); } catch { setEvents([]); }
  }
  async function clearFailed() {
    if (!clearableCount || !confirmed(`¿Borrar ${clearableCount} trabajo(s) fallido(s) o que requieren atención de esta lista? No borra nada publicado.`)) return;
    setClearing(true);
    try { await clearFailedCommands(); await refresh(); } finally { setClearing(false); }
  }

  return (
    <div className="flow-page jobs-page">
      <p className="page-intro">Cada pedido que se hizo desde el panel y cómo terminó. Los que dicen "Ya estaba publicada" no son fallas: el sistema evitó repetir algo.</p>
      <div className="jobs-tools">
        <Segmented<JobFilter> label="Filtrar trabajos" value={filter} onChange={(next) => { setFilter(next); setVisible(PAGE); }} options={FILTERS.map((item) => ({ ...item, count: counts[item.id] }))} />
        {clearableCount > 0 && <button type="button" className="btn ghost small danger-text" disabled={clearing} onClick={() => void clearFailed()}><Icon name="trash" size={16} />{clearing ? "Borrando…" : `Limpiar fallidos (${clearableCount})`}</button>}
      </div>
      {filtered.length ? (
        <ul className="job-list">
          {filtered.slice(0, visible).map((command) => <JobRow key={command.id} command={command} onOpen={() => void open(command)} />)}
        </ul>
      ) : <Empty text="No hay trabajos para este filtro" />}
      {filtered.length > visible && <button type="button" className="btn wide" onClick={() => setVisible(visible + PAGE)}>Ver más ({filtered.length - visible})</button>}

      <Sheet open={Boolean(selected)} title={selected ? commandLabel(selected.type) : ""} onClose={() => setSelected(null)} footer={selected && (
        <>
          {["queued", "claimed"].includes(selected.status) && <button type="button" className="btn" onClick={() => void cancelCommand(selected.id).then(refresh).then(() => setSelected(null))}>Cancelar pedido</button>}
          {["failed", "waiting_manual_retry", "requires_attention", "cancelled"].includes(selected.status) && !commandOutcome(selected).protective && (
            <button type="button" className="btn primary" onClick={() => { if (confirmed("¿Repetir este pedido? Si publica, revisá antes que no haya salido.")) void retryCommand(selected.id).then(refresh).then(() => setSelected(null)).catch((cause) => setProblem(message(cause))); }}>
              <Icon name="refresh" size={18} />Reintentar
            </button>
          )}
        </>
      )}>
        {selected && <JobDetail command={selected} events={events} problem={problem} />}
      </Sheet>
    </div>
  );
}

function JobRow({ command, onOpen }: { command: CommandRecord; onOpen(): void }) {
  const outcome = commandOutcome(command);
  const subject = commandSubject(command);
  const active = outcome.tone === "progress";
  return (
    <li>
      <button type="button" className={`job-row tone-line-${outcome.tone}`} onClick={onOpen}>
        <span className="job-row-top"><strong>{commandLabel(command.type)}</strong><span className={`chip tone-${outcome.tone}`}>{outcome.label}</span></span>
        {subject && <span className="job-subject">{subject}</span>}
        {outcome.reason && <span className="job-reason">{outcome.reason}</span>}
        {active && <span className="job-progress">{command.currentStage ? stageLabel(command.currentStage) : "Esperando a la PC"} · {command.progressPercent ?? 0}%</span>}
        <small>{shortDate(command.createdAt)}</small>
      </button>
    </li>
  );
}

function JobDetail({ command, events, problem }: { command: CommandRecord; events: any[]; problem: string }) {
  const outcome = commandOutcome(command);
  return (
    <>
      <dl className="facts">
        <div><dt>Resultado</dt><dd><span className={`chip tone-${outcome.tone}`}>{outcome.label}</span></dd></div>
        <div><dt>Pedido</dt><dd>{shortDate(command.createdAt)}</dd></div>
        {command.updatedAt && <div><dt>Último cambio</dt><dd>{shortDate(command.updatedAt)}</dd></div>}
      </dl>
      {commandSubject(command) && <p className="detail-text">{commandSubject(command)}</p>}
      {outcome.reason && <p className={`note tone-${outcome.tone === "info" ? "info" : outcome.tone === "warn" ? "warn" : "bad"}`}>{outcome.reason}</p>}
      {command.errorMessage && outcome.reason !== command.errorMessage && <details className="more-options"><summary>Mensaje original</summary><p className="mono-text">{command.errorMessage}</p></details>}
      {problem && <p className="note tone-bad" role="alert">{problem}</p>}
      <Progress command={command} />
      {command.result ? <><ResultSummary command={command} /><PublishPlatformSummary command={command} /></> : null}
      {events.length > 0 && (
        <ol className="timeline">
          {events.map((event, index) => <li key={String(event.id ?? index)}><span>{String(event.message ?? event.eventType ?? "Evento")}</span><small>{shortDate(event.createdAt ?? event.created_at)}</small></li>)}
        </ol>
      )}
      <TechnicalDetails value={{ command, events }} label="Detalle técnico" />
    </>
  );
}
