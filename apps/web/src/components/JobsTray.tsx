import { useState } from "react";
import type { CommandRecord } from "../../../../packages/contracts/src/index";
import { Badge, commandLabel, stageLabel } from "../ui";
import { Icon } from "./Icon";

const ACTIVE = ["queued", "claimed", "running"];
const ATTENTION = ["failed", "requires_attention", "waiting_manual_retry", "completed_unverified"];

/** Bandeja global de trabajos: siempre a mano, sin cambiar de sección. */
export function JobsTray({ commands, onOpenAll }: { commands: CommandRecord[]; onOpenAll(): void }) {
  const [open, setOpen] = useState(false);
  const active = commands.filter((command) => ACTIVE.includes(command.status));
  const attention = commands.filter((command) => ATTENTION.includes(command.status)).slice(0, 5);
  const shown = [...active, ...attention];
  return (
    <>
      <button type="button" className={`jobs-button${active.length ? " busy" : ""}`} aria-expanded={open} aria-label="Trabajos" onClick={() => setOpen(!open)}>
        <Icon name="jobs" size={20} /><span className="jobs-text">Trabajos</span>{active.length > 0 && <b>{active.length}</b>}
      </button>
      {open && (
        <div className="sheet-backdrop" onClick={() => setOpen(false)}>
          <section className="sheet" role="dialog" aria-label="Trabajos" onClick={(event) => event.stopPropagation()}>
            <header><h2>Trabajos</h2><button type="button" onClick={() => setOpen(false)} aria-label="Cerrar">×</button></header>
            {shown.length === 0 && <p className="muted">No hay trabajos en curso ni con problemas.</p>}
            <ul className="tray-list">
              {shown.map((command) => (
                <li key={command.id}>
                  <strong>{commandLabel(command.type)}</strong>
                  <span><Badge status={command.status} />{ACTIVE.includes(command.status) ? ` ${command.status === "queued" ? "Espera su turno" : stageLabel(command.currentStage ?? "")} · ${command.progressPercent ?? 0}%` : ` ${command.errorMessage ?? ""}`}</span>
                </li>
              ))}
            </ul>
            <button type="button" className="wide" onClick={() => { setOpen(false); onOpenAll(); }}>Ver todos los trabajos</button>
          </section>
        </div>
      )}
    </>
  );
}
