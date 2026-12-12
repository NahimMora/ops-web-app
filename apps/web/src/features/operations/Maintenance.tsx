import { Card } from "../../ui";
import type { RunCommand } from "../../ui";
import { confirmed } from "../../lib/format";

const ACTIONS: Array<{ type: Parameters<RunCommand>[0]; label: string; effect: string; confirm: string }> = [
  { type: "xvideo.clear_cache", label: "Limpiar caché de videos", effect: "Libera archivos temporales. No toca videos publicados ni en proceso.", confirm: "¿Limpiar la caché de videos?" },
  { type: "xvideo.clear_jobs", label: "Limpiar trabajos de video", effect: "Quita de la lista los videos finalizados y también su historial. No se puede deshacer.", confirm: "¿Limpiar los trabajos de video finalizados? También se borra su historial. No se puede deshacer." },
  { type: "automation.jobs.clear", label: "Limpiar trabajos locales finalizados", effect: "Quita de la lista los trabajos locales ya terminados.", confirm: "¿Limpiar los trabajos locales finalizados?" },
  { type: "news.clear_cache", label: "Vaciar noticias cargadas", effect: "Vacía la lista de noticias preparadas en el panel. Lo ya publicado no cambia.", confirm: "¿Vaciar las noticias cargadas? No se puede deshacer." },
];

export function Maintenance({ run }: { run: RunCommand }) {
  return (
    <Card title="Mantenimiento" eyebrow="Acciones que borran">
      <p className="muted">Cada acción pide confirmación. Ninguna publica nada.</p>
      <ul className="maint-list">
        {ACTIONS.map((action) => (
          <li key={action.type}>
            <div><strong>{action.label}</strong><small>{action.effect}</small></div>
            <button type="button" className="danger-ghost" onClick={() => confirmed(action.confirm) && void run(action.type, {}, `${action.label}: pedido enviado`)}>Ejecutar</button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
