import { DEST_STATUS_TEXT, OUTCOME_TEXT, overallOutcome, type DestResult } from "../../lib/results";

export function DestinationResults({ rows, compact = false }: { rows: DestResult[]; compact?: boolean }) {
  if (!rows.length) return null;
  const outcome = overallOutcome(rows);
  return (
    <div className={`dest-results${compact ? " compact" : ""}`}>
      <p className={`dest-outcome ${outcome}`}>{OUTCOME_TEXT[outcome]}</p>
      <ul>
        {rows.map((row) => (
          <li key={row.key} className={`${row.status}${row.counts ? "" : " muted"}`}>
            <span className="dest-name">{row.label}</span>
            <span className="dest-state">{DEST_STATUS_TEXT[row.status]}{row.detail ? ` · ${row.detail}` : ""}</span>
            {row.link && <a href={row.link} target="_blank" rel="noreferrer">Ver</a>}
            {row.children && (
              <ul>{row.children.map((child) => (
                <li key={child.key} className={child.status}><span className="dest-name">{child.label}</span><span className="dest-state">{DEST_STATUS_TEXT[child.status]}{child.detail ? ` · ${child.detail}` : ""}</span></li>
              ))}</ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
