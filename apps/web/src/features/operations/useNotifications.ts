import { useCallback, useEffect, useState } from "react";
import { getNotifications, type NotificationFeed } from "../../api";
export const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));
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
