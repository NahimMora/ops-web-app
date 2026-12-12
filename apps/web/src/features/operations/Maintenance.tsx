import { Card } from "../../ui";
import type { RunCommand } from "../../ui";
import { confirmed } from "../../lib/format";

const ACTIONS: Array<{ type: Parameters<RunCommand>[0]; label: string; effect: string; confirm: string; payload?: Record<string, unknown> }> = [
  { type: "xvideo.clear_cache", label: "Limpiar caché de videos", effect: "Libera archivos temporales. No toca videos publicados ni en proceso.", confirm: "¿Limpiar la caché de videos?" },
  { type: "xvideo.clear_jobs", label: "Limpiar trabajos de video", effect: "Quita de la lista los videos finalizados y también su historial. No se puede deshacer.", confirm: "¿Limpiar los trabajos de video finalizados? También se borra su historial. No se puede deshacer." },
  { type: "automation.jobs.clear", label: "Limpiar trabajos locales finalizados", effect: "Quita de la lista los trabajos locales ya terminados.", confirm: "¿Limpiar los trabajos locales finalizados?" },
  { type: "scraper.clear", payload: { source: "all" }, label: "Limpiar titulares encontrados", effect: "Borra los titulares buscados de todas las fuentes (Noticias → Encontradas). No toca lo preparado ni lo publicado.", confirm: "¿Limpiar los titulares encontrados de todas las fuentes?" },
  { type: "publish.clear", label: "Limpiar historial de publicaciones de noticias", effect: "Quita las publicaciones de noticias ya terminadas del historial local de la PC. No borra nada publicado.", confirm: "¿Limpiar el historial de publicaciones terminadas?" },
  { type: "news.load_wordpress", payload: { perPage: 100 }, label: "Traer los últimos 100 posts de WordPress a Preparadas", effect: "No borra nada: suma los posts a Preparadas, en el filtro \"Traídas de WordPress\". Para compartir un post en redes no hace falta: se hace desde Publicadas.", confirm: "¿Traer los últimos 100 posts de WordPress a Preparadas?" },
  { type: "news.clear_cache", label: "Vaciar noticias cargadas", effect: "Vacía la lista de noticias preparadas en el panel. Lo ya publicado no cambia.", confirm: "¿Vaciar las noticias cargadas? No se puede deshacer." },
];

export function Maintenance({ run }: { run: RunCommand }) {
  return (
    <Card title="Mantenimiento" eyebrow="Acciones de limpieza">
      <p className="muted">Cada acción explica qué toca y pide confirmación. Ninguna publica nada.</p>
      <ul className="maint-list">
        {ACTIONS.map((action) => (
          <li key={action.type}>
            <div><strong>{action.label}</strong><small>{action.effect}</small></div>
            <button type="button" className="danger-ghost" onClick={() => confirmed(action.confirm) && void run(action.type, action.payload ?? {}, `${action.label}: pedido enviado`)}>Ejecutar</button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
