import type { CommandRecord } from "../../../../../packages/contracts/src/index";
import type { RunCommand } from "../../ui";
import { Audit } from "./Audit";
import { Commands } from "./Commands";
import { Maintenance } from "./Maintenance";
import { Notifications, useNotifications } from "./notifications";
import { SystemState } from "./SystemState";
import { Cuenta } from "../account/Cuenta";

export function Mas({ sub, commands, refresh, snapshots, run, notifications, user, setUser, onLogout }: {
  sub: string; commands: CommandRecord[]; refresh(): Promise<void>; snapshots: Record<string, any>; run: RunCommand;
  notifications: ReturnType<typeof useNotifications>; user: any; setUser(user: any): void; onLogout(): void;
}) {
  if (sub === "trabajos") return <Commands items={commands} refresh={refresh} />;
  if (sub === "avisos") return <Notifications {...notifications} />;
  if (sub === "estado") return <SystemState snapshots={snapshots} run={run} />;
  if (sub === "mantenimiento") return <Maintenance run={run} />;
  if (sub === "auditoria") return <Audit />;
  return <Cuenta user={user} setUser={setUser} onLogout={onLogout} />;
}
