import type { CommandRecord } from "../../../../../packages/contracts/src/index";
import { Icon, type IconName } from "../../components/Icon";
import type { Tone } from "../../components/news/NewsCard";
import { commandLabel, relativeAge, stageLabel, type RunCommand } from "../../ui";
import { commandTitle } from "../../lib/command-title";
import { newsDestinations, overallOutcome, OUTCOME_TEXT, videoDestinations } from "../../lib/results";
import type { Place } from "../../app/sections";

const ACTIVE = ["queued", "claimed", "running"];
const ATTENTION = ["failed", "requires_attention", "waiting_manual_retry", "completed_unverified", "partial_success"];
const PUBLISH_TYPES = ["xvideo.publish", "xvideo.batch.publish", "news.publish", "wordpress.share"];

export type Attention = { id: string; text: string; to: Place; tone: "bad" | "warn" | "info" };

/** Lo que necesita a una persona ahora, ordenado: conexión primero. */
export function attentionItems(input: { agentOnline: boolean; alerts: Array<{ id: string; message: string }>; failed: number; partial?: number; igPending: number; unread: number }): Attention[] {
  const items: Attention[] = [];
  if (!input.agentOnline) items.push({ id: "agent", tone: "bad", text: "Sin conexión con FERNANDO. Los trabajos iniciados pueden continuar.", to: { section: "mas", sub: "estado" } });
  for (const alert of input.alerts.filter((item) => item.id !== "agent-offline" && item.id !== "ig-pending")) items.push({ id: alert.id, tone: "warn", text: alert.message, to: { section: "mas", sub: "estado" } });
  if (input.igPending) items.push({ id: "ig", tone: "warn", text: input.igPending === 1 ? "1 publicación de Instagram espera tu revisión." : `${input.igPending} publicaciones de Instagram esperan tu revisión.`, to: { section: "instagram", sub: "" } });
  if (input.partial) items.push({ id: "partial", tone: "warn", text: input.partial === 1 ? "1 publicación salió solo en algunos destinos." : `${input.partial} publicaciones salieron solo en algunos destinos.`, to: { section: "mas", sub: "trabajos" } });
  if (input.failed) items.push({ id: "failed", tone: "bad", text: input.failed === 1 ? "1 trabajo falló o necesita revisión." : `${input.failed} trabajos fallaron o necesitan revisión.`, to: { section: "mas", sub: "trabajos" } });
  if (input.unread) items.push({ id: "unread", tone: "info", text: input.unread === 1 ? "1 aviso sin leer." : `${input.unread} avisos sin leer.`, to: { section: "mas", sub: "avisos" } });
  return items;
}

/** Resultado de una publicación terminada, leído de la estructura real (nunca "pendiente" por falta de dato). */
export function publicationOutcome(command: CommandRecord): string | null {
  if (ACTIVE.includes(command.status)) return null;
  if (command.type === "xvideo.publish") return OUTCOME_TEXT[overallOutcome(videoDestinations(command.result as any, (command.payload as any)?.platforms ?? [], false))];
  if (command.type === "news.publish") return OUTCOME_TEXT[overallOutcome(newsDestinations(command as any))];
  return null;
}

/** Estado final del comando tal como lo informó la PC: una falta de confirmación no es una falla. */
export function outcomeChip(command: CommandRecord): { text: string; tone: Tone } {
  if (command.status === "completed") return { text: "Publicado", tone: "ok" };
  if (command.status === "partial_success") return { text: "Publicado en parte", tone: "warn" };
  if (command.status === "completed_unverified" || command.status === "requires_attention") return { text: "Sin confirmar", tone: "warn" };
  if (command.status === "cancelled") return { text: "Cancelado", tone: "neutral" };
  return { text: "Falló", tone: "bad" };
}

const QUICK: Array<{ label: string; detail: string; icon: IconName; to: Place; primary?: boolean }> = [
  { label: "Nuevo video", detail: "Enlaces o archivo propio", icon: "video", to: { section: "videos", sub: "nuevo" }, primary: true },
  { label: "Buscar noticias", detail: "Titulares de las fuentes", icon: "search", to: { section: "noticias", sub: "encontradas" } },
  { label: "Nueva noticia", detail: "Escribir a mano", icon: "edit", to: { section: "noticias", sub: "nueva" } },
  { label: "Instagram", detail: "Publicación manual y pendientes", icon: "instagram", to: { section: "instagram", sub: "" } },
];

/** Inicio: qué necesita intervención, qué se está procesando y qué se publicó, con los títulos reales de las piezas. */
export function Hoy({ agentOnline, hasData = true, alerts, commands, igPending, unread, videoJobs = [], go }: {
  agentOnline: boolean; hasData?: boolean; alerts: Array<{ id: string; message: string }>; commands: CommandRecord[]; igPending: number; unread: number;
  videoJobs?: ReadonlyArray<Record<string, any>>; run?: RunCommand; go(place: Place): void;
}) {
  const failed = commands.filter((command) => ATTENTION.includes(command.status) && command.status !== "partial_success").length;
  const partial = commands.filter((command) => command.status === "partial_success" && PUBLISH_TYPES.includes(command.type)).length;
  const attention = attentionItems({ agentOnline, alerts, failed, partial, igPending, unread });
  const active = commands.filter((command) => ACTIVE.includes(command.status));
  const published = commands.filter((command) => PUBLISH_TYPES.includes(command.type) && !ACTIVE.includes(command.status)).slice(0, 6);
  const title = (command: CommandRecord) => commandTitle(command, videoJobs) || commandLabel(command.type);

  return (
    <div className="home">
      <nav className="quick-actions" aria-label="Accesos rápidos">
        {QUICK.map((item) => (
          <button key={item.label} type="button" className={`quick${item.primary ? " primary" : ""}`} onClick={() => go(item.to)}>
            <span className="quick-icon"><Icon name={item.icon} size={22} /></span>
            <span className="quick-text"><strong>{item.label}</strong><small>{item.detail}</small></span>
          </button>
        ))}
      </nav>

      <section className="home-block" aria-labelledby="h-atencion">
        <h2 id="h-atencion">Necesita tu atención</h2>
        {!hasData ? <p className="note tone-neutral">Sin datos todavía: el panel no recibió información de la PC.</p>
          : attention.length === 0 ? <p className="note tone-ok"><Icon name="success" size={16} /> Nada pendiente en lo que el panel puede ver.</p> : (
            <ul className="row-list">
              {attention.map((item) => (
                <li key={item.id} className={`row tone-line-${item.tone}`}>
                  <Icon name={item.tone === "bad" ? "fail" : item.tone === "warn" ? "alert" : "info"} size={20} className={`tone-icon-${item.tone}`} />
                  <span className="row-text">{item.text}</span>
                  <button type="button" className="btn" onClick={() => go(item.to)}>Abrir</button>
                </li>
              ))}
            </ul>
          )}
      </section>

      <section className="home-block" aria-labelledby="h-curso">
        <h2 id="h-curso">En curso</h2>
        {active.length === 0 ? <p className="muted">Nada procesándose ahora.</p> : (
          <ul className="row-list">
            {active.map((command) => (
              <li key={command.id} className="row">
                <Icon name="processing" size={20} className="spin tone-icon-progress" />
                <span className="row-text"><strong>{title(command)}</strong>
                  <small>{commandLabel(command.type)} · {command.status === "queued" ? "Espera su turno" : `${stageLabel(command.currentStage ?? "") || "Trabajando"} · ${command.progressPercent ?? 0}%`}</small>
                  {command.status !== "queued" && <span className="bar"><span style={{ width: `${Math.max(4, Math.min(100, command.progressPercent ?? 0))}%` }} /></span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="home-block" aria-labelledby="h-publicado">
        <h2 id="h-publicado">Publicado hace poco</h2>
        {published.length === 0 ? <p className="muted">Sin publicaciones en el historial reciente del panel.</p> : (
          <ul className="row-list">
            {published.map((command) => (
              <li key={command.id} className="row">
                <Icon name={command.type.startsWith("xvideo") ? "video" : "news"} size={20} className="tone-icon-neutral" />
                <span className="row-text"><strong>{title(command)}</strong>
                  <small>{relativeAge(Date.parse(command.updatedAt))} · <span className={`chip tone-${outcomeChip(command).tone}`}>{outcomeChip(command).text}</span></small>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
