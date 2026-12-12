import { useCallback, useEffect, useState } from "react";
import type { NotificationRecord, Severity } from "../../../../../packages/contracts/src/index";
import { getNotifications, markNotificationsRead, type NotificationFeed } from "../../api";
import { Card, Empty, shortDate } from "../../ui";

const SEVERITY: Record<Severity, { label: string; badge: string }> = {
  critical: { label: "Crítico", badge: "failed" },
  error: { label: "Error", badge: "failed" },
  warning: { label: "Advertencia", badge: "requires_attention" },
  info: { label: "Informativa", badge: "completed" },
};
const VIEWS = { open: "Activas", history: "Historial", info: "Informativas" } as const;
type View = keyof typeof VIEWS;
const viewOf = (n: NotificationRecord): View => (n.severity === "info" ? "info" : n.status === "open" ? "open" : "history");
const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));

function period(n: NotificationRecord): string {
  if (n.severity !== "info" && n.resolvedAt) return `${shortDate(n.firstAt)} → ${n.kind === "condition" ? "recuperado" : "sin repetirse"} ${shortDate(n.resolvedAt)}`;
  return n.firstAt === n.lastAt ? shortDate(n.lastAt) : `desde ${shortDate(n.firstAt)} · última ${shortDate(n.lastAt)}`;
}

export function useNotifications(enabled: boolean) {
  const [feed, setFeed] = useState<NotificationFeed | null>(null);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    try { setFeed(await getNotifications()); setError(""); } catch (cause) { setError(errorText(cause)); }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    void reload();
    const timer = window.setInterval(reload, 60_000);
    return () => window.clearInterval(timer);
  }, [enabled, reload]);
  return { feed: enabled ? feed : null, error, reload };
}

export function Notifications({ feed, error, reload }: ReturnType<typeof useNotifications>) {
  const [view, setView] = useState<View>("open");
  const [failure, setFailure] = useState("");
  const all = feed?.items ?? [];
  const items = all.filter((n) => viewOf(n) === view);
  const unread = items.filter((n) => !n.read).map((n) => n.id);
  const read = async (ids: string[]) => {
    try { await markNotificationsRead(ids); setFailure(""); await reload(); } catch (cause) { setFailure(errorText(cause)); }
  };
  return (
    <Card
      title="Notificaciones"
      eyebrow={feed?.monitor.lastSyncAt ? `Último control: ${shortDate(feed.monitor.lastSyncAt)}` : "El monitor todavía no envió datos"}
      actions={<button disabled={!unread.length} onClick={() => void read(unread)}>Marcar como leídas</button>}
    >
      <div className="notification-views">
        {(Object.keys(VIEWS) as View[]).map((id) => (
          <button key={id} className={view === id ? "primary" : ""} aria-pressed={view === id} onClick={() => setView(id)}>{VIEWS[id]} ({all.filter((n) => viewOf(n) === id).length})</button>
        ))}
      </div>
      {(error || failure) && <div className="inline-error">{failure || error}</div>}
      {items.map((n) => (
        <details key={n.id} className={`notification ${n.read ? "" : "unread"}`} onToggle={(event) => { if (event.currentTarget.open && !n.read) void read([n.id]); }}>
          <summary>
            <span className={`badge ${SEVERITY[n.severity].badge}`}>{SEVERITY[n.severity].label}</span>
            <strong>{n.title}</strong>
            {n.count > 1 && <span>{n.count} veces</span>}
            <small>{period(n)}</small>
          </summary>
          <pre>{n.detail || "Sin más detalle."}</pre>
        </details>
      ))}
      {!items.length && !error && <Empty text={view === "open" ? "No hay problemas activos" : "Nada por acá"} />}
    </Card>
  );
}
