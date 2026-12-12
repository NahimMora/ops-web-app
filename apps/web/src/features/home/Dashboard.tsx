import type { CommandRecord } from "../../../../../packages/contracts/src/index";
import { Card, Stat, StatusDot, shortDate } from "../../ui";
import { NavIcon } from "../../components/NavIcon";
import { CommandTable } from "../operations/Commands";

export function Dashboard({ data, commands, snapshots, run, navigate }: any) {
  const status = snapshots["automation.status"]?.payload;
  const snapshotList = Object.values(snapshots) as any[];
  const available = snapshotList.filter((item) => !item?.payload?.unavailable).length;
  const successful = commands.filter((command: CommandRecord) => command.status === "completed").length;
  return (
    <>
      <section className="stats">
        <Stat label="Agente local" value={data?.agent?.online ? "Conectado" : "Desconectado"} tone={data?.agent?.online ? "good" : "bad"} />
        <Stat label="Trabajos activos" value={data?.counts?.active ?? 0} />
        <Stat label="Completados" value={successful} tone="good" />
        <Stat label="Requieren atención" value={data?.counts?.attention ?? 0} tone={data?.counts?.attention ? "warn" : "good"} />
      </section>
      <section className="dashboard-grid">
        <Card title="Acciones rápidas" eyebrow="Operación diaria">
          <div className="quick-actions">
            <button onClick={() => navigate("scrapers")}><NavIcon name="scraper" /><span><strong>Buscar noticias</strong><small>Abrir flujo editorial</small></span></button>
            <button onClick={() => navigate("prepared")}><NavIcon name="news" /><span><strong>Ver preparadas</strong><small>Editar y publicar lo ya procesado</small></span></button>
            <button onClick={() => navigate("manual-news")}><NavIcon name="manual-news" /><span><strong>Crear noticia manual</strong><small>Redactar y publicar en múltiples destinos</small></span></button>
            <button onClick={() => void run("snapshot.refresh", {})}><NavIcon name="queue" /><span><strong>Sincronizar estado</strong><small>Actualizar datos locales</small></span></button>
            <button onClick={() => void run("automation.restart", {})}><NavIcon name="automation" /><span><strong>Reiniciar runtime</strong><small>Restablecer workers</small></span></button>
          </div>
        </Card>
        <Card title="Salud operativa" eyebrow="PC local">
          <div className="health-list">
            <HealthRow label="Backend local" value={data?.agent?.status ?? "offline"} good={data?.agent?.online} />
            <HealthRow label="Automatización" value={String(status?.status ?? "Sin datos")} good={status?.status === "running" || status?.status === "healthy"} />
            <HealthRow label="Último contacto" value={shortDate(data?.agent?.lastSeenAt)} good={data?.agent?.online} />
            <HealthRow label="Datos sincronizados" value={`${available}/${snapshotList.length}`} good={available > 0} />
          </div>
        </Card>
      </section>
      <Card title="Actividad reciente" eyebrow="Últimos comandos" actions={<button onClick={() => navigate("commands")}>Ver toda la cola</button>}>
        <CommandTable items={commands.slice(0, 10)} />
      </Card>
    </>
  );
}

function HealthRow({ label, value, good }: { label: string; value: string; good: boolean }) {
  return <div><span><StatusDot online={good} />{label}</span><strong>{value}</strong></div>;
}
