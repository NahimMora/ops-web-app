import type { CommandRecord } from "../../../../../packages/contracts/src/index";
import type { RunCommand } from "../../ui";
import { Audit } from "./Audit";
import { Commands } from "./Commands";
import { Maintenance } from "./Maintenance";
import type { useNotifications } from "./useNotifications";
import { Notifications } from "./notifications";
import { SystemState } from "./SystemState";
import { Cuenta } from "../account/Cuenta";
import { Icon, type IconName } from "../../components/Icon";

const MENU_ICONS: Record<string, IconName> = { trabajos: "jobs", avisos: "bell", estado: "activity", mantenimiento: "wrench", auditoria: "history", cuenta: "user" };

/** Menú de "Más": una lista real de opciones, no pestañas. */
function MasMenu({ subs, go, unread }: { subs: ReadonlyArray<{ id: string; label: string; detail?: string }>; go(sub: string): void; unread: number }) {
  return (
    <ul className="menu-list">
      {subs.map((sub) => (
        <li key={sub.id}>
          <button type="button" onClick={() => go(sub.id)}>
            <span className="menu-icon"><Icon name={MENU_ICONS[sub.id] ?? "next"} /></span>
            <span className="menu-text"><strong>{sub.label}</strong>{sub.detail && <small>{sub.detail}</small>}</span>
            {sub.id === "avisos" && unread > 0 && <span className="chip tone-brand">{unread} sin leer</span>}
            <Icon name="next" className="menu-chevron" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function Mas({ agent, sub, subs, go, commands, refresh, snapshots, run, notifications, user, setUser, onLogout }: {
  sub: string; subs: ReadonlyArray<{ id: string; label: string; detail?: string }>; go(sub: string): void; commands: CommandRecord[]; refresh(): Promise<void>; snapshots: Record<string, any>; run: RunCommand;
  notifications: ReturnType<typeof useNotifications>; agent: { online?: boolean; lastSeenAt?: string } | null; user: any; setUser(user: any): void; onLogout(): void;
}) {
  if (!sub) return <MasMenu subs={subs} go={go} unread={notifications.feed?.unread ?? 0} />;
  if (sub === "trabajos") return <Commands items={commands} refresh={refresh} />;
  if (sub === "avisos") return <Notifications {...notifications} />;
  if (sub === "estado") return <SystemState agent={agent} snapshots={snapshots} run={run} />;
  if (sub === "mantenimiento") return <Maintenance run={run} />;
  if (sub === "auditoria") return <Audit />;
  return <Cuenta user={user} setUser={setUser} onLogout={onLogout} />;
}
