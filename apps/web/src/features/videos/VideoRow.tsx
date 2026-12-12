import { Icon } from "../../components/Icon";
import { Badge, shortDate, type ContentItem } from "../../ui";
import { videoDestinations, overallOutcome, OUTCOME_TEXT } from "../../lib/results";

/** Fila compacta: título, estado y, si ya se publicó, el resultado en una línea. El detalle se abre aparte. */
export function VideoRow({ job, selecting, selected, onSelected, onOpen }: { job: ContentItem; selecting?: boolean; selected: boolean; onSelected(): void; onOpen(): void }) {
  const poster = String(job.thumbnail_url || job.cover_url || job.preview_poster || "");
  const status = String(job.status ?? "unknown");
  const rows = job.platform_results ? videoDestinations(job) : [];
  const outcome = rows.length ? OUTCOME_TEXT[overallOutcome(rows)] : "";
  const progress = status === "processing" ? Number(job.render_progress_percent ?? 0) : 0;
  const title = String(job.title ?? "").trim() || "Sin título todavía";
  return (
    <li className={`video-row${selected ? " selected" : ""}`}>
      {selecting && <button type="button" className="row-check" aria-pressed={selected} aria-label={`Seleccionar ${title}`} onClick={onSelected}><span className="box">{selected ? "✓" : ""}</span></button>}
      <button type="button" className="row-main" onClick={onOpen}>
        <span className="poster"><Icon name="video" />{/^https?:\/\//i.test(poster) && <img src={poster} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.hidden = true; }} />}</span>
        <strong>{title}</strong>
        <span><Badge status={status} />{progress > 0 ? ` ${progress}%` : ""}{outcome ? ` · ${outcome}` : ""}</span>
        <small>{shortDate(job.updated_at ?? job.created_at)}</small>
      </button>
    </li>
  );
}
