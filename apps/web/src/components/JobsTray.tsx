import { useState } from "react";
import { createPortal } from "react-dom";
import type { CommandRecord } from "../../../../packages/contracts/src/index";
import { commandLabel, stageLabel } from "../ui";
import { commandOutcome, commandSubject } from "../lib/command-explain";
import { Sheet } from "./ui/Sheet";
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
      {/* Fuera de la barra de arriba (21/12): adentro heredaba sus letras claras y quedaba debajo de la barra del celular. */}
      {createPortal(
        <Sheet open={open} title="Trabajos" onClose={() => setOpen(false)} footer={<button type="button" className="btn wide" onClick={() => { setOpen(false); onOpenAll(); }}>Ver todos los trabajos</button>}>
          {shown.length === 0 && <p className="muted">No hay trabajos en curso ni con problemas.</p>}
          {shown.length > 0 && (
            <ul className="tray-list">
              {shown.map((command) => {
                const outcome = commandOutcome(command);
                const subject = commandSubject(command);
                const running = ACTIVE.includes(command.status);
                return (
                  <li key={command.id}>
                    <span className="tray-row-top"><strong>{commandLabel(command.type)}</strong><span className={`chip tone-${outcome.tone}`}>{outcome.label}</span></span>
                    {subject && <span className="job-subject">{subject}</span>}
                    {running ? <span className="job-progress">{command.status === "queued" ? "Espera su turno" : stageLabel(command.currentStage ?? "")} · {command.progressPercent ?? 0}%</span>
                      : outcome.reason && <span className="job-reason">{outcome.reason}</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </Sheet>, document.body)}
    </>
  );
}
