import { Icon } from "../../components/Icon";
import type { RunCommand } from "../../ui";
import { confirmed } from "../../lib/format";

type Action = { type: Parameters<RunCommand>[0]; label: string; effect: string; confirm: string; payload?: Record<string, unknown>; risky?: boolean };

// Agrupadas por sección. Ninguna publica nada; las que borran historial van marcadas.
const GROUPS: ReadonlyArray<{ title: string; actions: Action[] }> = [
  { title: "Videos", actions: [
    { type: "xvideo.clear_cache", label: "Liberar espacio de videos", effect: "Borra archivos temporales. No toca videos publicados ni en proceso.", confirm: "¿Liberar el espacio temporal de videos?" },
    { type: "xvideo.clear_jobs", label: "Vaciar la lista de videos terminados", effect: "Quita los terminados y también su historial. Para quitar algunos, usá Seleccionar en Videos.", confirm: "¿Vaciar la lista de videos terminados? También se borra su historial. No se puede deshacer.", risky: true },
  ] },
  { title: "Noticias", actions: [
    { type: "scraper.clear", payload: { source: "all" }, label: "Vaciar Encontradas", effect: "Borra los titulares buscados de todas las fuentes. No toca lo preparado ni lo publicado.", confirm: "¿Vaciar los titulares encontrados de todas las fuentes?" },
    { type: "news.clear_cache", label: "Vaciar Preparadas", effect: "Borra todas las notas preparadas. Para borrar algunas, usá Seleccionar en Preparadas.", confirm: "¿Vaciar Preparadas? No se puede deshacer.", risky: true },
    { type: "publish.clear", label: "Limpiar historial de publicaciones", effect: "Quita las publicaciones de noticias ya terminadas del historial de la PC. No borra nada publicado.", confirm: "¿Limpiar el historial de publicaciones terminadas?" },
  ] },
  { title: "PC", actions: [
    { type: "automation.jobs.clear", label: "Limpiar trabajos terminados de la PC", effect: "Quita de la lista los trabajos locales ya terminados.", confirm: "¿Limpiar los trabajos locales terminados?" },
  ] },
];

export function Maintenance({ run }: { run: RunCommand }) {
  return (
    <div className="flow-page">
      <p className="page-intro">Limpiezas. Cada una dice qué toca y pide confirmación. Ninguna publica nada.</p>
      {GROUPS.map((group) => (
        <section key={group.title} className="state-block">
          <h2 className="block-title">{group.title}</h2>
          <ul className="row-list maint-rows">
            {group.actions.map((action) => (
              <li key={action.type}>
                <span className="status-text"><strong>{action.label}</strong><small>{action.effect}</small></span>
                <button type="button" className={`btn small${action.risky ? " danger" : ""}`} onClick={() => confirmed(action.confirm) && void run(action.type, action.payload ?? {}, `${action.label}: pedido enviado`)}>
                  <Icon name={action.risky ? "trash" : "wrench"} size={16} />Hacer
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
