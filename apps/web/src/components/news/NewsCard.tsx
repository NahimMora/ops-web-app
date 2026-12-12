import { useState, type ReactNode } from "react";
import { Icon } from "../Icon";

export type Tone = "info" | "progress" | "ok" | "warn" | "bad" | "neutral" | "brand";
export type Chip = { text: string; tone: Tone };

/** Miniatura con fallback: sin imagen o con imagen rota se ve una placa con la fuente, nunca un hueco. */
export function NewsThumb({ src, label, hero = false }: { src: string; label: string; hero?: boolean }) {
  const [broken, setBroken] = useState("");
  if (!src || broken === src) {
    return (
      <div className="news-thumb fallback" aria-hidden="true">
        <Icon name="news" size={22} />
        <span>{label}</span>
      </div>
    );
  }
  return <img className={hero ? "editor-hero" : "news-thumb"} src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(src)} />;
}

/**
 * Pieza editorial común a Encontradas, Preparadas y Publicadas: imagen, titular (hasta 3 líneas), fuente, fecha y estado.
 * Nunca lleva editores adentro: tocarla abre la pieza (o la selecciona si la lista está en modo selección).
 */
export function NewsCard({ image, title, source, date, chips = [], selectable = false, selected = false, active = false, onToggle, onOpen, actions }: {
  image: string; title: string; source: string; date: string; chips?: Chip[];
  selectable?: boolean; selected?: boolean; active?: boolean; onToggle?(): void; onOpen?(): void; actions?: ReactNode;
}) {
  const main = selectable ? onToggle : onOpen;
  return (
    <li className={`news-card${selected ? " is-selected" : ""}${active ? " is-active" : ""}`}>
      <button type="button" className="news-card-main" onClick={main} aria-pressed={selectable ? selected : undefined}
        aria-label={selectable ? `${selected ? "Quitar" : "Seleccionar"}: ${title}` : undefined}>
        <span className="news-card-media">
          <NewsThumb src={image} label={source} />
          {selectable && <span className={`news-check${selected ? " on" : ""}`} aria-hidden="true">{selected && <Icon name="check" size={16} />}</span>}
        </span>
        <span className="news-card-body">
          <span className="news-card-title">{title}</span>
          <span className="news-card-meta"><span className="news-source">{source}</span><span aria-hidden="true">·</span><span>{date}</span></span>
          {chips.length > 0 && <span className="news-card-chips">{chips.map((chip) => <span key={chip.text} className={`chip tone-${chip.tone}`}>{chip.text}</span>)}</span>}
        </span>
      </button>
      {(actions || (selectable && onOpen)) && (
        <span className="news-card-actions">
          {selectable && onOpen && <button type="button" className="icon-btn" onClick={onOpen} aria-label={`Abrir: ${title}`}><Icon name="next" /></button>}
          {actions}
        </span>
      )}
    </li>
  );
}
