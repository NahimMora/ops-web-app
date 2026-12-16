import { Icon } from "../../components/Icon";
import { useEffect, useRef, useState } from "react";
import { commandRefusal } from "../../lib/command-result";
import { linkedNote } from "../news/linked-note";
import { Clamp, ZoomImage } from "../../components/ui/Lightbox";
import { CopyButton, Empty, igPendingReasonLabel, shortDate } from "../../ui";
import { etaText } from "./instagram-eta";

const MEDIA: Record<string, string> = {
  lista: "Placa y texto listos", falta_texto: "Falta el texto final", se_rehace: "La placa se vuelve a armar", sin_placa: "Falta armar la placa", preparando: "Preparando",
};
const STATES: Record<string, string> = {
  manual: "La estás publicando a mano", publicando: "Publicándose", en_cola: "En cola automática", preparando: "Preparándose", espera_manual: "Espera a una persona",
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
  const items = all.sort((a, b) => priority(a) - priority(b) || Number(a.posicion ?? 99) - Number(b.posicion ?? 99));
  const linked = linkedNote();
  const risky = items.filter((item) => item.puede_vencer).length;
  const manual = items.filter((item) => item.estado === "manual").length;
  return (
    <section aria-label="Cola de Instagram" className="ig-queue">
      <dl className="facts ig-facts">
        <div><dt>En cola</dt><dd>{items.length}</dd></div>
        {payload.news.proxima_corrida && <div><dt>Próxima corrida</dt><dd>{hour(payload.news.proxima_corrida)}</dd></div>}
        {manual > 0 && <div><dt>A mano</dt><dd>{manual}</dd></div>}
        {risky > 0 && <div><dt>Pueden vencer</dt><dd className="is-warn">{risky}</dd></div>}
        <div><dt>Actualizado</dt><dd>{shortDate(snapshot.capturedAt)}</dd></div>
      </dl>
      <p className="page-intro">Cada nota dice cuándo sale. El horario se calcula con los cupos y la cola de hoy: si entra algo con más prioridad, se corre.</p>
      {payload.manager?.error && <p className="note tone-warn">{payload.manager.error}</p>}
      {payload.news.error && <p className="note tone-warn">{payload.news.error}</p>}
      {linked && !payload.news.error && !items.some((item) => item.id === linked) && <p className="note tone-warn">La nota del enlace no está en la cola: ya salió, se confirmó o se canceló.</p>}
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
  const images: string[] = Array.isArray(item.imagenes) ? item.imagenes.filter((url: unknown) => /^https?:\/\//i.test(String(url))) : [];
  const eta = etaText(item);
  const act = async (action: Action) => {
    if (QUESTIONS[action] && !window.confirm(QUESTIONS[action])) return;
    setBusy(true);
    setProblem("");
    const command = await run("instagram.manual", { origin: item.origin, id: item.id, action });
    setProblem(command ? await commandRefusal(command.id, 210) : "Pedido sin confirmar. Revisá Trabajos antes de repetirlo.");
    setBusy(false);
  };
  return (
    <article className={`ig-card${manual ? " is-manual" : ""}`} ref={card} aria-current={linked ? "true" : undefined}>
      <div className="ig-card-main">
        {images[0] ? <ZoomImage src={images[0]} className="ig-thumb" /> : <span className="ig-thumb is-empty"><Icon name="image" /></span>}
        <div className="ig-card-text">
          <span className={`ig-eta tone-${eta.tone}`}><Icon name="clock" size={14} />{eta.text}</span>
          <strong>{item.titulo || "Sin título"}</strong>
          <small>{item.posicion ? `${item.posicion}.º en la cola · ` : ""}{STATES[item.estado] ?? item.estado}{item.media && item.media !== "lista" ? ` · ${MEDIA[item.media] ?? item.media}` : ""} · {item.origin === "news" ? item.fuente || "AutoPublicador" : "Manager"}{item.categoria ? ` · ${item.categoria}` : ""}{item.puntaje != null ? ` · puntaje ${item.puntaje}` : ""}</small>
        </div>
      </div>
      {eta.detail && <p className="ig-eta-detail">{eta.detail}</p>}
      {(item.motivo || item.codigo) && <p className="muted ig-reason">{item.motivo}{item.codigo ? ` (${igPendingReasonLabel(item.codigo)})` : ""}{manual && item.tomada && !item.motivo ? `La tomaste ${shortDate(item.tomada)}` : ""}</p>}
      {item.aviso && <p className="note tone-warn">{item.aviso}</p>}
      {busy && <p className="note tone-progress">Trabajando en la PC… preparar una placa puede tardar un par de minutos.</p>}
      {problem && <p role="alert" className="note tone-bad">{problem}</p>}
      {images.length > 1 && <div className="ig-more-images">{images.slice(1).map((url) => <ZoomImage key={url} src={url} className="ig-thumb small" />)}</div>}
      {item.caption && (
        <div className="ig-caption">
          <div className="ig-caption-head"><span>{item.media === "lista" ? "Texto final" : "Texto provisorio"}</span><CopyButton text={item.caption} label="Copiar" className="link-btn" /></div>
          <Clamp text={String(item.caption)} lines={manual ? 6 : 2} />
        </div>
      )}
      {manual && (
        <ol className="ig-howto" aria-label="Cómo publicarla">
          <li><strong>Bajá {images.length > 1 ? "las imágenes" : "la imagen"}</strong>{!images.length && <small> Todavía no hay imagen lista.</small>}</li>
          <li><strong>Copiá el texto</strong> y publicala en Instagram.</li>
          <li><strong>Confirmá que salió</strong>, así no se publica dos veces.</li>
        </ol>
      )}
      <div className="ig-links">
        {images.map((url, index) => <a key={url} className="link-btn" href={url} download target="_blank" rel="noreferrer"><Icon name="download" size={14} />Bajar{images.length > 1 ? ` ${index + 1}` : " imagen"}</a>)}
        {item.web && <a className="link-btn" href={item.web} target="_blank" rel="noreferrer"><Icon name="web" size={14} />Ver en la web</a>}
        {item.fuente_url && <a className="link-btn" href={item.fuente_url} target="_blank" rel="noreferrer"><Icon name="external" size={14} />Fuente</a>}
        {manual && <a className="link-btn" href="https://www.instagram.com/" target="_blank" rel="noreferrer"><Icon name="instagram" size={14} />Abrir Instagram</a>}
      </div>
      <div className="ig-actions">
        {["en_cola", "espera_manual"].includes(item.estado) && <button className="btn" disabled={busy} onClick={() => void act("tomar")}><Icon name="user" size={16} />Publicar a mano</button>}
        {manual && <button className="btn ghost danger-text" disabled={busy} onClick={() => void act("devolver")}>{item.origin === "news" ? "Devolver al automático" : "Dejar de publicar a mano"}</button>}
        {manual && <button className="btn primary" disabled={busy || item.media !== "lista"} onClick={() => void act("publicada")}><Icon name="check" size={16} />Ya la publiqué</button>}
      </div>
    </article>
  );
}
