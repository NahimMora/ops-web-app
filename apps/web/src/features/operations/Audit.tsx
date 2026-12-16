import { useEffect, useState } from "react";
import { Empty, commandLabel } from "../../ui";
import { getAudit } from "../../api";
import { message } from "../../lib/format";

const ACTIONS: Record<string, string> = {
  "auth.login": "Inicio de sesión", "command.create": "Pedido", "commands.clear_failed": "Limpieza de trabajos fallidos",
  "manual_image.upload": "Subida de imagen", "xvideo.upload.create": "Subida de video", "xvideo.upload.finalize": "Video subido",
  "user.password": "Cambio de contraseña", "notification.read": "Aviso leído",
};
const RESULTS: Record<string, { text: string; tone: string }> = {
  success: { text: "Correcto", tone: "ok" }, created: { text: "Hecho", tone: "ok" }, reused: { text: "Ya estaba pedido", tone: "info" },
  deleted: { text: "Borrado", tone: "neutral" }, denied: { text: "Rechazado", tone: "bad" }, failed: { text: "Falló", tone: "bad" },
};

function describe(item: any): string {
  const meta = item.metadata ?? item.metadataJson ?? {};
  if (item.action === "command.create" && meta.type) return commandLabel(String(meta.type));
  if (item.action === "commands.clear_failed" && meta.count != null) return `${ACTIONS[item.action]} (${meta.count})`;
  if (item.action === "auth.login" && item.result === "denied") return "Intento de inicio de sesión rechazado";
  return ACTIONS[item.action] ?? String(item.action ?? "Acción").replace(/[._]/g, " ");
}

/** Auditoría: quién hizo qué y cuándo, en una lista legible y agrupada por día. */
export function Audit() {
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    getAudit().then((result) => setItems(result.items)).catch((cause) => setError(message(cause))).finally(() => setLoaded(true));
  }, []);
  const days = new Map<string, any[]>();
  for (const item of items) {
    const day = new Date(item.createdAt).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Argentina/Salta" });
    days.set(day, [...(days.get(day) ?? []), item]);
  }
  return (
    <div className="flow-page">
      <p className="page-intro">Registro de lo que se hizo en el panel: inicios de sesión, pedidos y limpiezas. Sirve para saber quién pidió qué y cuándo.</p>
      {error && <p className="note tone-bad">{error}</p>}
      {[...days.entries()].map(([day, list]) => (
        <section key={day} className="state-block">
          <h2 className="block-title">{day.charAt(0).toUpperCase() + day.slice(1)}</h2>
          <ul className="row-list audit-rows">
            {list.map((item) => {
              const result = RESULTS[String(item.result)] ?? { text: String(item.result ?? ""), tone: "neutral" };
              return (
                <li key={item.id}>
                  <span className="audit-time">{new Date(item.createdAt).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Argentina/Salta" })}</span>
                  <span className="status-text"><strong>{describe(item)}</strong><small>{item.actorType === "user" ? "Usuario del panel" : item.actorType === "agent" ? "PC de producción" : item.actorType === "anonymous" ? "Sin sesión" : String(item.actorType ?? "")}</small></span>
                  <span className={`chip tone-${result.tone}`}>{result.text}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {loaded && !items.length && !error && <Empty text="No hay eventos de auditoría" />}
      {!loaded && <p className="muted">Cargando…</p>}
    </div>
  );
}
