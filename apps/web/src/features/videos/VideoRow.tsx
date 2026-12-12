import { Badge, shortDate, type ContentItem } from "../../ui";
import { videoDestinations, overallOutcome, OUTCOME_TEXT } from "../../lib/results";

/** Fila compacta: título, estado y, si ya se publicó, el resultado en una línea. El detalle se abre aparte. */
export function VideoRow({ job, selected, onSelected, onOpen }: { job: ContentItem; selected: boolean; onSelected(): void; onOpen(): void }) {
  const status = String(job.status ?? "unknown");
  const rows = job.platform_results ? videoDestinations(job) : [];
  const outcome = rows.length ? OUTCOME_TEXT[overallOutcome(rows)] : "";
  const progress = status === "processing" ? Number(job.render_progress_percent ?? 0) : 0;
  const title = String(job.title ?? "").trim() || "Sin título todavía";
  return (
    <li className={`video-row${selected ? " selected" : ""}`}>
      <button type="button" className="row-check" aria-pressed={selected} aria-label={`Seleccionar ${title}`} onClick={onSelected}><span className="box">{selected ? "✓" : ""}</span></button>
      <button type="button" className="row-main" onClick={onOpen}>
        <strong>{title}</strong>
        <span><Badge status={status} />{progress > 0 ? ` ${progress}%` : ""}{outcome ? ` · ${outcome}` : ""}</span>
        <small>{shortDate(job.updated_at ?? job.created_at)}</small>
      </button>
    </li>
  );
}
