import { useEffect, useState } from "react";
import { Badge, Card, Empty, shortDate } from "../../ui";
import { getAudit } from "../../api";
import { humanize, message } from "../../lib/format";

export function Audit() {
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    getAudit().then((result) => setItems(result.items)).catch((cause) => setError(message(cause)));
  }, []);
  return (
    <Card title="Auditoría administrativa" eyebrow="Trazabilidad">
      {error && <div className="inline-error">{error}</div>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Fecha</th><th>Actor</th><th>Acción</th><th>Destino</th><th>Resultado</th></tr></thead>
          <tbody>
            {items.map((item) => <tr key={item.id}><td>{shortDate(item.createdAt)}</td><td>{String(item.actorType)}</td><td>{humanize(item.action)}</td><td>{humanize(item.targetType ?? "—")}</td><td><Badge status={String(item.result)} /></td></tr>)}
          </tbody>
        </table>
      </div>
      {!items.length && !error && <Empty text="No hay eventos de auditoría" />}
    </Card>
  );
}
