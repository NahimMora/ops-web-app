import { Icon } from "../../components/Icon";
import { shortDate, type ContentItem } from "../../ui";
import { videoNextLabel } from "./video-list";

/** Fila compacta: miniatura, título y qué pasa con el video o qué falta hacer. El detalle se abre aparte. */
export function VideoRow({ job, selecting, selected, active, onSelected, onOpen }: { job: ContentItem; selecting?: boolean; selected: boolean; active?: boolean; onSelected(): void; onOpen(): void }) {
  const poster = String(job.thumbnail_url || job.cover_url || job.preview_poster || "");
  const next = videoNextLabel(job);
  const title = String(job.title ?? "").trim() || "Sin título todavía";
  const progress = next.tone === "progress" ? Number(job.render_progress_percent ?? 0) : 0;
  return (
    <li className={`video-row${selected ? " selected" : ""}${active ? " is-active" : ""}`}>
      {selecting && <button type="button" className="row-check" aria-pressed={selected} aria-label={`Seleccionar ${title}`} onClick={onSelected}><span className="box">{selected ? "✓" : ""}</span></button>}
      <button type="button" className="row-main" onClick={onOpen} aria-current={active ? "true" : undefined}>
        <span className="poster"><Icon name="video" />{/^https?:\/\//i.test(poster) && <img src={poster} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.hidden = true; }} />}</span>
        <strong>{title}</strong>
        <span className="row-status"><span className={`chip tone-${next.tone}`}>{next.text}</span><small>{shortDate(job.updated_at ?? job.created_at)}</small></span>
        {progress > 0 && <span className="bar row-bar"><span style={{ width: `${progress}%` }} /></span>}
      </button>
    </li>
  );
}
