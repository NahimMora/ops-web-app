import { Icon } from "../../components/Icon";
import { useEffect, useRef, useState } from "react";
import { commandRefusal } from "../../lib/command-result";
import { linkedNote } from "../news/linked-note";
import { CopyButton, Empty, igPendingReasonLabel, shortDate } from "../../ui";

const MEDIA: Record<string, string> = {
  lista: "Placa y texto listos", falta_texto: "Falta el texto final", se_rehace: "La placa se vuelve a armar", sin_placa: "Falta armar la placa", preparando: "Preparando",
};
const STATES: Record<string, string> = {
  manual: "Publicación manual en curso", publicando: "Publicándose", en_cola: "En cola automática", preparando: "Preparándose", espera_manual: "Espera a una persona",
};
const QUESTIONS: Record<string, string> = {
  publicada: "¿Ya está publicada en Instagram? No va a salir de nuevo.",
  devolver: "¿Seguro que NO la publicó? Si ya está en Instagram, saldría repetida.",
};

type Action = "tomar" | "publicada" | "devolver";
type Origin = "news" | "manager";
type Run = (type: any, payload: Record<string, unknown>) => Promise<{ id: string } | null>;

const hour = (value: string) => new Date(value).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Argentina/Salta" });

/** Las colas reales de los dos publicadores, leídas por el backend. No se guarda ninguna copia editable. */
export function InstagramQueue({ snapshot, run }: { snapshot: any; run: Run }) {
  const payload = snapshot?.payload;
  if (!payload?.news) return null; // backend anterior
  const rows = (origin: Origin): any[] => (payload[origin]?.items ?? []).map((item: any) => ({ ...item, origin }));
  const all = [...rows("news"), ...rows("manager")];
  const priority = (item: typeof all[number]) => item.estado === "manual" ? 0 : item.estado === "espera_manual" || item.puede_vencer ? 1 : 2;
  const items = all.sort((a, b) => priority(a) - priority(b));
  const linked = linkedNote();
  const risky = items.filter((item) => item.puede_vencer).length;
  const timed = items.filter((item) => item.estimado && !item.puede_vencer).length;
  return (
    <section aria-label="Cola de Instagram">
      <details className="ig-summary">
        <summary>Cola ({items.length}) · Horarios y prioridad</summary>
      <p>
        Último cambio: {shortDate(snapshot.capturedAt)}. {payload.news.proxima_corrida && `Próxima corrida automática: cerca de las ${hour(payload.news.proxima_corrida)}. `}
        Los horarios son aproximados: cambian si entran notas con más prioridad.
      </p>
      {items.length > 0 && <p><strong>{timed}</strong> con horario estimado · <strong>{risky}</strong> {risky === 1 ? "podría" : "podrían"} vencer antes de su turno</p>}
      </details>
      {payload.manager?.error && <p className="alert warning">{payload.manager.error}</p>}
      {payload.news.error && <p className="alert warning">{payload.news.error}</p>}
      {linked && !payload.news.error && !items.some((item) => item.id === linked) && <p className="alert warning">La nota del enlace no está en la cola: ya salió, se confirmó o se canceló.</p>}
      <div className="ig-pending-list">
        {items.map((item) => <QueueItem key={`${item.origin}-${item.id}`} item={item} run={run} />)}
        {!items.length && !payload.news.error && !payload.manager?.error && <Empty text="No hay publicaciones esperando" />}
      </div>
    </section>
  );
}

function QueueItem({ item, run }: { item: any; run: Run }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const manual = item.estado === "manual";
  const linked = linkedNote() === item.id;
  const card = useRef<HTMLElement>(null);
  useEffect(() => { if (linked) card.current?.scrollIntoView({ block: "start" }); }, [linked]);
  const images: string[] = Array.isArray(item.imagenes) ? item.imagenes : [];
  const act = async (action: Action) => {
    if (QUESTIONS[action] && !window.confirm(QUESTIONS[action])) return;
    setBusy(true);
    setProblem("");
    const command = await run("instagram.manual", { origin: item.origin, id: item.id, action });
    setProblem(command ? await commandRefusal(command.id, 210) : "Pedido sin confirmar. Revisá Trabajos antes de repetirlo.");
    setBusy(false);
  };
  return (
    <article className="ig-pending-card" ref={card} aria-current={linked ? "true" : undefined}>
      <div className="ig-pending-head">
        <div className="ig-pending-headline"><strong>{item.posicion ? `${item.posicion}. ` : ""}{item.titulo || "Sin título"}</strong></div>
      </div>
      <details>
        <summary>{STATES[item.estado] ?? item.estado} · Detalles</summary>
      <div className="ig-pending-meta">
        <span>Estado<strong>{STATES[item.estado] ?? item.estado}</strong></span>
        <span>Origen<strong>{item.origin === "news" ? `AutoPublicador · ${item.fuente}` : "Manager"}</strong></span>
        {item.puntaje != null && <span>Puntaje<strong>{item.puntaje}</strong></span>}
        {item.categoria && <span>Categoría<strong>{item.categoria}</strong></span>}
        <span>Ingreso<strong>{shortDate(item.ingreso)}</strong></span>
        {item.media && <span>Multimedia<strong>{MEDIA[item.media] ?? item.media}</strong></span>}
        <span>Salida estimada<strong>{item.estimado ? `${hour(item.estimado.desde)} a ${hour(item.estimado.hasta)}` : "Sin horario"}</strong></span>
      </div>
      </details>
      {item.puede_vencer && <p className="alert warning">Podría vencer antes de su turno. Si es importante, publicala a mano.</p>}
      {(item.motivo || item.codigo || item.tomada || item.web || item.fuente_url) && <p>
        {item.motivo}{item.codigo ? ` (${igPendingReasonLabel(item.codigo)})` : ""}{manual && item.tomada ? ` · desde ${shortDate(item.tomada)}` : ""}{" "}
        {item.web && <a href={item.web} target="_blank" rel="noreferrer">Ver en la web</a>}{" "}
        {item.fuente_url && <a href={item.fuente_url} target="_blank" rel="noreferrer">Ver la fuente</a>}
      </p>}
      {item.aviso && <p className="alert warning">{item.aviso}</p>}
      {busy && <p>Trabajando en la PC… preparar una placa puede tardar un par de minutos.</p>}
      {problem && <p role="alert" className="alert error">{problem}</p>}
      <div className="ig-content">
        <div className="ig-pending-images">
          {images.map((url, index) => (
            <figure className="ig-pending-image" key={url}>
              <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" />
              {!manual && <a className="button" href={url} download target="_blank" rel="noreferrer"><Icon name="download" size={16} /> Descargar{images.length > 1 ? ` ${index + 1}` : ""}</a>}
            </figure>
          ))}
        </div>
        {manual ? (
          <ol className="ig-steps" aria-label="Cómo publicarla">
            <li><div className="ig-step-text"><strong>Descargá {images.length > 1 ? "las imágenes" : "la imagen"}</strong>{!images.length && <small>Todavía no hay imagen lista.</small>}</div>
              <div className="ig-step-actions">{images.map((url, index) => <a key={url} className="button" href={url} download target="_blank" rel="noreferrer"><Icon name="download" size={16} /> Descargar{images.length > 1 ? ` ${index + 1}` : ""}</a>)}</div></li>
            <li><div className="ig-step-text"><strong>Copiá el texto</strong>{item.caption ? <p className="ig-step-caption">{item.caption}</p> : <small>No hay texto preparado.</small>}</div>
              {item.caption && <div className="ig-step-actions"><CopyButton text={item.caption} label="Copiar texto" /></div>}</li>
            <li><div className="ig-step-text"><strong>Publicala en Instagram</strong><small>Desde la app o la web, con la imagen y el texto de arriba.</small></div>
              <div className="ig-step-actions"><a className="button" href="https://www.instagram.com/" target="_blank" rel="noreferrer"><Icon name="instagram" size={16} /> Abrir Instagram</a></div></li>
            <li><div className="ig-step-text"><strong>Confirmá que salió</strong><small>{item.media !== "lista" ? "Esperá a que la placa esté lista." : "Así no se publica dos veces."}</small></div>
              <div className="ig-step-actions"><button className="primary" disabled={busy || item.media !== "lista"} onClick={() => void act("publicada")}>Ya la publiqué</button></div></li>
          </ol>
        ) : item.caption && (
          <div className="ig-pending-caption">
            <div className="ig-pending-caption-head"><span>{item.media === "lista" ? "Texto final" : "Texto provisorio"}</span><CopyButton text={item.caption} label="Copiar texto" /></div>
            <p>{item.caption}</p>
          </div>
        )}
      </div>
        <div className="actions">
          {["en_cola", "espera_manual"].includes(item.estado) && <button className="primary" disabled={busy} onClick={() => void act("tomar")}>Publicar a mano</button>}
          {manual && <button className="danger-ghost" disabled={busy} onClick={() => void act("devolver")}>{item.origin === "news" ? "Devolver al automático" : "Dejar de publicar a mano"}</button>}
        </div>
    </article>
  );
}
