import { useSession } from "../../app/session";
import { useLayoutEffect, useState } from "react";
import type { CommandRecord } from "../../../../../packages/contracts/src/index";
import { Icon } from "../../components/Icon";
import { useListMemory } from "../../lib/list-memory";
import { NewVideoSheet } from "./NewVideoSheet";
import { pendingIntakes } from "./video-intake";
import { normalizeItems } from "../../lists";
import { Empty, commandLabel, shortDate, stageLabel, type ContentItem, type RunCommand } from "../../ui";
import { VIDEO_PLATFORM_KEYS } from "../../lib/platforms";
import { DestinationPicker, type Destinations } from "./DestinationPicker";
import { VideoJobCard } from "./VideoJobCard";
import { VideoRow } from "./VideoRow";
import { PAGE_SIZE, VIDEO_FILTERS, filterCounts, filterJobs, jobId, type VideoFilter } from "./video-list";
export function Videos({ creating = false, onCreate, snapshots, commands, run }: { creating?: boolean; onCreate?(open: boolean): void; snapshots: Record<string, any>; commands: CommandRecord[]; run: RunCommand }) {
  const { userId } = useSession();
  const [submitting, setSubmitting] = useState(false);
  const { state: { filter, query, visible, selected: remembered, selecting }, set } = useListMemory(`videos:${userId}`, {
    filter: "all" as VideoFilter, query: "", visible: PAGE_SIZE, selected: [] as string[], selecting: false,
  });
  const [scroll, setScroll] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  useLayoutEffect(() => { window.scrollTo(0, openId ? 0 : scroll); }, [openId, scroll]);
  const [batchDest, setBatchDest] = useState<Destinations | null>(null);
  const jobs = normalizeItems(snapshots["xvideo.jobs"]?.payload);
  const pending = pendingIntakes(commands);
  const counts = filterCounts(jobs);
  const shown = filterJobs(jobs, filter, query);
  // No incluir en el lote trabajos que desaparecieron o están ocultos por la búsqueda.
  const listed = new Set(shown.slice(0, visible).map(jobId));
  const selected = remembered.filter((id) => listed.has(id));
  const openJob = openId ? jobs.find((job: ContentItem, index: number) => jobId(job, index) === openId) : null;
  const detail = Boolean(openJob && !creating);

  return (
    <div className={`split${detail ? " has-detail" : ""}`}>
    <div className="split-list flow-page videos-page">
      <div className="video-tools">
        <button className="btn primary" onClick={() => onCreate?.(true)}><Icon name="plus" />Nuevo video</button>
        <button className="btn ghost" aria-pressed={selecting} onClick={() => { set({ selecting: !selecting, selected: [] }); setBatchDest(null); }}>{selecting ? "Cancelar" : "Seleccionar"}</button>
      </div>
      <NewVideoSheet open={creating} onClose={() => onCreate?.(false)} jobs={jobs} snapshots={snapshots} run={run} />
      {pending.length > 0 && (
        <details className="intake" open={pending.length === 1}>
          <summary>Pedidos en curso ({pending.length})</summary>
          <ul className="intake-list">
            {pending.map((item) => (
              <li key={item.id}>
                <strong>{commandLabel(item.type)}{item.count > 1 ? ` · ${item.count} videos` : ""}</strong>
                <span>{item.waiting ? "En cola: espera a que termine el anterior" : `${stageLabel(item.stage ?? "") || "Procesando"} · ${item.progress}%`}</span>
                <small>{shortDate(item.createdAt)}</small>
              </li>
            ))}
          </ul>
        </details>
      )}

      {selected.length > 0 && (
        <button disabled={submitting || !batchDest?.ready} onClick={async () => {
          setSubmitting(true);
          if (batchDest?.ready && await run("xvideo.batch.publish", { jobIds: selected, platforms: batchDest.platforms, whatsappGroups: batchDest.groups, whatsappGroupSet: batchDest.groupSet }, "Publicación del lote encolada")) {
            set({ selected: [], selecting: false }); setBatchDest(null);
          }
          setSubmitting(false);
        }}>Publicar {selected.length} seleccionados</button>
      )}
        {selected.length > 0 && <DestinationPicker keys={VIDEO_PLATFORM_KEYS} snapshots={snapshots} run={run} onChange={setBatchDest} />}
        <div className="list-tools">
          <input type="search" value={query} placeholder="Buscar por título o enlace" aria-label="Buscar videos" onChange={(event) => { set({ query: event.target.value, visible: PAGE_SIZE }); }} />
          <div className="chips" role="group" aria-label="Filtrar">
            {VIDEO_FILTERS.map((item) => <button key={item.id} type="button" aria-pressed={filter === item.id} className={filter === item.id ? "active" : ""} onClick={() => { set({ filter: item.id, visible: PAGE_SIZE }); }}>{item.label} {counts[item.id]}</button>)}
          </div>
        </div>
        <ul className="video-list">
          {shown.slice(0, visible).map((job: ContentItem, index: number) => {
            const id = jobId(job, index);
            return <VideoRow key={id} job={job} active={id === openId} selected={selected.includes(id)} selecting={selecting} onOpen={() => { setScroll(window.scrollY); setOpenId(id); }}
              onSelected={() => set({ selected: selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id] })} />;
          })}
        </ul>
        {shown.length > visible && <button type="button" className="wide" onClick={() => set({ visible: visible + PAGE_SIZE })}>Ver más ({shown.length - visible})</button>}
        {!shown.length && <Empty text={jobs.length ? "Ningún video coincide" : "No hay videos todavía"} detail={jobs.length ? "Probá con otro filtro o búsqueda." : "Elegí Nuevo video para empezar."} />}
    </div>
    {detail && openJob && <section className="split-detail">
      <VideoJobCard key={openId} job={openJob} commands={commands} snapshots={snapshots} run={run} onBack={() => setOpenId(null)} />
    </section>}
    </div>
  );
}
