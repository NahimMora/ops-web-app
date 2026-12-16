import { useEffect, useState } from "react";
import { WhatsAppSelector } from "../../components/publishing/WhatsAppSelector";
import { normalizeGroups } from "../../lib/whatsapp-groups";
import type { RunCommand, ContentItem } from "../../ui";
import { PLATFORMS, isSuspended, suspendedReason, type PlatformKey } from "../../lib/platforms";

export type Destinations = { platforms: string[]; groups: ContentItem[]; groupSet: ContentItem | null; ready: boolean; problem: string };

/** Destinos de UNA publicación: cada tarjeta y cada alta tiene los suyos. X aparece deshabilitado con su motivo. */
export function DestinationPicker({ keys, snapshots, run, onChange, blocked, initial = [] }: { keys: PlatformKey[]; blocked?: ReadonlySet<string>; snapshots: Record<string, any>; run: RunCommand; onChange(next: Destinations): void; initial?: readonly string[] }) {
  const [platforms, setPlatforms] = useState<string[]>(() => initial.filter((key) => keys.includes(key as PlatformKey) && !isSuspended(key) && !blocked?.has(key)));
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [groupSet, setGroupSet] = useState<ContentItem | null>(null);
  const all = normalizeGroups(snapshots["whatsapp.groups"]?.payload);
  const groups = groupSet ? normalizeGroups(groupSet) : all.filter((group) => groupIds.includes(String(group.id)));
  const groupsKey = groups.map((group) => String(group.id)).join(",");
  const wantsWa = platforms.includes("whatsapp");
  const problem = !platforms.length ? "Elegí al menos un destino." : wantsWa && !groups.length ? "Elegí los grupos de WhatsApp." : "";
  useEffect(() => {
    onChange({ platforms, groups, groupSet, ready: !problem, problem });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [platforms.join(","), groupsKey, groupSet, problem]);
  return (
    <div className="dest-picker">
      <div className="dest-chips" role="group" aria-label="Destinos">
        {PLATFORMS.filter((platform) => keys.includes(platform.key)).map((platform) => {
          const active = platforms.includes(platform.key);
          const reason = suspendedReason(platform.key);
          return (
            <button type="button" key={platform.key} className={`dest-chip${active ? " active" : ""}`} aria-pressed={active}
              disabled={isSuspended(platform.key) || blocked?.has(platform.key)} title={reason ?? undefined}
              onClick={() => setPlatforms(active ? platforms.filter((key) => key !== platform.key) : [...platforms, platform.key])}>
              <span aria-hidden>{active ? "✓" : "+"}</span>{platform.label}
            </button>
          );
        })}
      </div>
      {keys.filter(isSuspended).map((key) => <p className="dest-note" key={key}>{suspendedReason(key)}</p>)}
      {wantsWa && <WhatsAppSelector snapshots={snapshots} selectedIds={groupIds} selectedSet={groupSet} onSelectedIds={setGroupIds} onSelectedSet={setGroupSet} run={run} />}
      {problem && <p className="dest-note">{problem}</p>}
    </div>
  );
}
