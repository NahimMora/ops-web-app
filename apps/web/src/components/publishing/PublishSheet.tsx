import { useState } from "react";
import type { CommandRecord } from "../../../../../packages/contracts/src/index";
import { PlatformChooser, ResendOption, ResultSummary, isActive, type ContentItem, type RunCommand, type SnapshotMap } from "../../ui";
import { normalizeGroups, resolveSelectedGroups } from "../../lib/whatsapp-groups";
import { Icon } from "../Icon";
import { Sheet } from "../ui/Sheet";
import { WhatsAppSelector } from "./WhatsAppSelector";

export type PublishChoice = { platforms: string[]; whatsappGroups: ContentItem[]; whatsappGroupSet: ContentItem | null; forceResend: boolean };

/**
 * Publicación de noticias en un diálogo real: qué piezas, qué destinos, qué grupos y, después de confirmar, el resultado.
 * No preselecciona destinos que no se pidieron (`initialPlatforms`); X suspendido aparece deshabilitado.
 */
export function PublishSheet({ open, title, pieces, initialPlatforms, allowed, snapshots, run, command, warnings = [], blocked = false, onClose, onConfirm }: {
  open: boolean; title: string; pieces: string[]; initialPlatforms: string[]; allowed?: string[];
  snapshots: SnapshotMap; run: RunCommand; command?: CommandRecord | null; warnings?: string[]; blocked?: boolean;
  onClose(): void; onConfirm(choice: PublishChoice): Promise<void>;
}) {
  const [platforms, setPlatforms] = useState<string[]>(initialPlatforms);
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [groupSet, setGroupSet] = useState<ContentItem | null>(null);
  const [forceResend, setForceResend] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const groups = resolveSelectedGroups(normalizeGroups(snapshots["whatsapp.groups"]?.payload), groupIds, groupSet);
  const needsGroups = platforms.includes("whatsapp") && !groups.length;
  const busy = submitting || isActive(command);
  const done = command && !busy;

  return (
    <Sheet open={open} title={title} onClose={onClose} footer={done ? <button type="button" className="btn" onClick={onClose}>Cerrar</button> : (
      <>
        <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
        <button type="button" className="btn primary" disabled={busy || blocked || !pieces.length || !platforms.length || needsGroups}
          onClick={async () => {
            setSubmitting(true);
            try { await onConfirm({ platforms, whatsappGroups: groups, whatsappGroupSet: groupSet, forceResend }); }
            finally { setSubmitting(false); }
          }}>
          <Icon name="publish" size={18} />{busy ? "Publicando…" : `Publicar ${pieces.length === 1 ? "1 pieza" : `${pieces.length} piezas`}`}
        </button>
      </>
    )}>
      <section className="field">
        <span>{pieces.length === 1 ? "Pieza" : `${pieces.length} piezas`}</span>
        <ul className="publish-pieces">{pieces.slice(0, 8).map((piece, index) => <li key={`${piece}-${index}`}>{piece}</li>)}</ul>
        {pieces.length > 8 && <small>Y {pieces.length - 8} más.</small>}
      </section>
      {warnings.map((warning) => <p key={warning} className="note tone-warn">{warning}</p>)}
      {!done && (
        <>
          <section className="field"><span>Destinos</span><PlatformChooser selected={platforms} onChange={setPlatforms} allowed={allowed} /></section>
          {platforms.includes("whatsapp") && (
            <section className="field"><span>Grupos de WhatsApp</span>
              <WhatsAppSelector snapshots={snapshots} selectedIds={groupIds} selectedSet={groupSet} onSelectedIds={setGroupIds} onSelectedSet={setGroupSet} run={run} />
              {needsGroups && <small>Elegí al menos un grupo.</small>}
            </section>
          )}
          <ResendOption checked={forceResend} onChange={setForceResend} />
        </>
      )}
      {command && (
        <section className="field" aria-live="polite">
          <span>Resultado</span>
          {busy ? <p className="note tone-progress"><Icon name="processing" size={16} className="spin" /> Pedido aceptado: se está publicando. Podés cerrar esto; el resultado queda en Trabajos.</p> : <ResultSummary command={command} />}
        </section>
      )}
    </Sheet>
  );
}
