import type { CommandRecord } from "../../../../../packages/contracts/src/index";
import { Badge, Card, commandLabel, shortDate, stageLabel, type RunCommand } from "../../ui";
import { newsDestinations, overallOutcome, OUTCOME_TEXT, videoDestinations } from "../../lib/results";
import type { Place } from "../../app/sections";

const ACTIVE = ["queued", "claimed", "running"];
const ATTENTION = ["failed", "requires_attention", "waiting_manual_retry", "completed_unverified"];

export type Attention = { id: string; text: string; to: Place };

/** Lo que necesita a una persona ahora, ordenado: sistema caído primero. */
export function attentionItems(input: { agentOnline: boolean; alerts: Array<{ id: string; message: string }>; failed: number; igPending: number; unread: number }): Attention[] {
  const items: Attention[] = [];
  if (!input.agentOnline) items.push({ id: "agent", text: "La PC de producción no responde: nada se prepara ni se publica.", to: { section: "mas", sub: "estado" } });
  for (const alert of input.alerts.filter((item) => item.id !== "agent-offline" && item.id !== "ig-pending")) items.push({ id: alert.id, text: alert.message, to: { section: "mas", sub: "estado" } });
  if (input.igPending) items.push({ id: "ig", text: `${input.igPending} publicación(es) de Instagram esperan tu revisión.`, to: { section: "instagram", sub: "" } });
  if (input.failed) items.push({ id: "failed", text: `${input.failed} trabajo(s) con error o que necesitan revisión.`, to: { section: "mas", sub: "trabajos" } });
  if (input.unread) items.push({ id: "unread", text: `${input.unread} aviso(s) sin leer.`, to: { section: "mas", sub: "avisos" } });
  return items;
}

/** Resultado de una publicación terminada, leído de la estructura real (nunca "pendiente" por falta de dato). */
export function publicationOutcome(command: CommandRecord): string | null {
  if (ACTIVE.includes(command.status)) return null;
  if (command.type === "xvideo.publish") return OUTCOME_TEXT[overallOutcome(videoDestinations(command.result as any, (command.payload as any)?.platforms ?? [], false))];
  if (command.type === "news.publish") return OUTCOME_TEXT[overallOutcome(newsDestinations(command as any))];
  return null;
}

export function Hoy({ agentOnline, alerts, commands, igPending, unread, go }: { agentOnline: boolean; alerts: Array<{ id: string; message: string }>; commands: CommandRecord[]; igPending: number; unread: number; run?: RunCommand; go(place: Place): void }) {
  const failed = commands.filter((command) => ATTENTION.includes(command.status)).length;
  const attention = attentionItems({ agentOnline, alerts, failed, igPending, unread });
  const active = commands.filter((command) => ACTIVE.includes(command.status));
  const published = commands.filter((command) => ["xvideo.publish", "news.publish"].includes(command.type) && !ACTIVE.includes(command.status)).slice(0, 5);
  return (
    <div className="flow-page hoy">
      <Card title="Necesita tu atención">
        {attention.length === 0 ? <p className="all-good">Todo en orden. No hay nada pendiente.</p> : (
          <ul className="attention-list">
            {attention.map((item) => <li key={item.id}><span>{item.text}</span><button type="button" onClick={() => go(item.to)}>Ver</button></li>)}
          </ul>
        )}
      </Card>
      <div className="quick-grid">
        <button type="button" className="primary" onClick={() => go({ section: "videos", sub: "" })}>Nuevo video</button>
        <button type="button" onClick={() => go({ section: "noticias", sub: "encontradas" })}>Buscar noticias</button>
        <button type="button" onClick={() => go({ section: "noticias", sub: "nueva" })}>Nueva noticia</button>
        <button type="button" onClick={() => go({ section: "instagram", sub: "" })}>Instagram</button>
      </div>
      {active.length > 0 && (
        <Card title="En curso" eyebrow={`${active.length}`}>
          <ul className="job-lines">
            {active.map((command) => (
              <li key={command.id}><strong>{commandLabel(command.type)}</strong><span>{command.status === "queued" ? "Espera su turno" : `${stageLabel(command.currentStage ?? "") || "Trabajando"} · ${command.progressPercent ?? 0}%`}</span></li>
            ))}
          </ul>
        </Card>
      )}
      {published.length > 0 && (
        <Card title="Últimas publicaciones">
          <ul className="job-lines">
            {published.map((command) => (
              <li key={command.id}><strong>{commandLabel(command.type)}</strong><span><Badge status={command.status} /> {publicationOutcome(command) ?? ""}</span><small>{shortDate(command.updatedAt)}</small></li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
