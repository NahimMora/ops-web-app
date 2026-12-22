import { useSession } from "../../app/session";
import { useLayoutEffect, useRef, useState } from "react";
import type { CommandRecord } from "../../../../../packages/contracts/src/index";
import { Icon } from "../../components/Icon";
import { ContextBar } from "../../components/ui/ContextBar";
import { SearchField } from "../../components/ui/SearchField";
import { Segmented } from "../../components/ui/Segmented";
import { Sheet } from "../../components/ui/Sheet";
import { useListMemory } from "../../lib/list-memory";
import { confirmed } from "../../lib/format";
import { NewVideoSheet } from "./NewVideoSheet";
import { pendingIntakes } from "./video-intake";
import { normalizeItems } from "../../lists";
import { Empty, commandLabel, shortDate, stageLabel, type ContentItem, type RunCommand } from "../../ui";
import { VIDEO_PLATFORM_KEYS } from "../../lib/platforms";
import { DestinationPicker, type Destinations } from "./DestinationPicker";
import { VideoJobCard } from "./VideoJobCard";
import { VideoRow } from "./VideoRow";
import { rememberVideoDestinations, rememberedVideoDestinations } from "./video-defaults";
import { PAGE_SIZE, VIDEO_FILTERS, filterCounts, filterJobs, filterOf, isStale, jobId, newestFirst, type VideoFilter } from "./video-list";

const ACTIVE = new Set(["queued", "processing", "enhancing", "publishing"]);

export function Videos({ creating = false, onCreate, openId = null, onOpen, snapshots, commands, run }: {
  creating?: boolean; onCreate?(open: boolean): void; openId?: string | null; onOpen?(id: string | null): void;
  snapshots: Record<string, any>; commands: CommandRecord[]; run: RunCommand;
}) {
  const { userId } = useSession();
  const { state: { filter, query, visible, selected: remembered, selecting }, set } = useListMemory(`videos:${userId}`, {
    filter: "all" as VideoFilter, query: "", visible: PAGE_SIZE, selected: [] as string[], selecting: false,
  });
  const scroll = useRef(0);
  useLayoutEffect(() => { window.scrollTo(0, openId ? 0 : scroll.current); }, [openId]);
  const [publishing, setPublishing] = useState(false);
  const [batchDest, setBatchDest] = useState<Destinations | null>(null);
  const [busy, setBusy] = useState(false);
  const jobs = newestFirst(normalizeItems(snapshots["xvideo.jobs"]?.payload));
  const pending = pendingIntakes(commands);
  const counts = filterCounts(jobs);
  const shown = filterJobs(jobs, filter, query);
  // No incluir en el lote trabajos que desaparecieron o están ocultos por la búsqueda.
  const listed = new Set(shown.slice(0, visible).map(jobId));
  const selected = remembered.filter((id) => listed.has(id));
  const chosen = jobs.filter((job) => selected.includes(jobId(job)));
  const publishable = chosen.filter((job) => filterOf(job) === "ready");
  const deletable = chosen.filter((job) => !ACTIVE.has(String(job.status)) || isStale(job));
  const openJob = openId ? jobs.find((job: ContentItem, index: number) => jobId(job, index) === openId) : null;
  const detail = Boolean(openJob && !creating);
  const deleting = commands.some((command) => command.type === "xvideo.delete" && ["queued", "claimed", "running"].includes(command.status));

  function open(id: string) { scroll.current = window.scrollY; onOpen?.(id); }
  async function removeSelected() {
    const ids = deletable.map((job) => jobId(job));
    if (!ids.length || !confirmed(`¿Eliminar ${ids.length === 1 ? "este video" : `estos ${ids.length} videos`} de la lista? Se borran el archivo y la vista previa. Lo que ya salió en redes no se toca.`)) return;
    setBusy(true);
    if (await run("xvideo.delete", { jobIds: ids }, ids.length === 1 ? "Eliminando el video" : `Eliminando ${ids.length} videos`)) set({ selected: [], selecting: false });
    setBusy(false);
  }
  async function publishSelected() {
    if (!batchDest?.ready || !publishable.length) return;
    setBusy(true);
    const command = await run("xvideo.batch.publish", { jobIds: publishable.map((job) => jobId(job)), platforms: batchDest.platforms, whatsappGroups: batchDest.groups, whatsappGroupSet: batchDest.groupSet }, "Publicación del lote pedida");
    if (command) { rememberVideoDestinations(userId, batchDest.platforms); set({ selected: [], selecting: false }); setPublishing(false); }
    setBusy(false);
  }

  return (
    <div className={`split${detail ? " has-detail" : ""}`}>
      <div className="split-list flow-page videos-page">
        <div className="video-tools">
          <button className="btn primary" onClick={() => onCreate?.(true)}><Icon name="plus" />Nuevo video</button>
          <SearchField value={query} onChange={(next) => set({ query: next, visible: PAGE_SIZE })} placeholder="Buscar por título o enlace" label="Buscar videos" />
          <button className="btn ghost" aria-pressed={selecting} onClick={() => set({ selecting: !selecting, selected: [] })}>
            <Icon name={selecting ? "close" : "select"} size={18} />{selecting ? "Cancelar" : "Seleccionar"}
          </button>
        </div>
        <NewVideoSheet open={creating} onClose={() => onCreate?.(false)} jobs={jobs} commands={commands} snapshots={snapshots} run={run} />
        {pending.length > 0 && (
          <ul className="intake-list" aria-label="Pedidos en curso">
            {pending.map((item) => (
              <li key={item.id}>
                <Icon name="processing" size={16} className="spin" />
                <strong>{commandLabel(item.type)}{item.count > 1 ? ` · ${item.count} videos` : ""}</strong>
                <span>{item.waiting ? "Espera a que termine el anterior" : `${stageLabel(item.stage ?? "") || "Procesando"} · ${item.progress}%`}</span>
                <small>{shortDate(item.createdAt)}</small>
              </li>
            ))}
          </ul>
        )}
        <Segmented<VideoFilter> label="Filtrar videos" value={filter} onChange={(next) => set({ filter: next, visible: PAGE_SIZE })}
          options={VIDEO_FILTERS.filter((item) => item.id === "all" || counts[item.id] > 0 || item.id === filter).map((item) => ({ id: item.id, label: item.label, count: counts[item.id] }))} />
        {filter === "review" && <p className="page-intro">Estos videos ya se descargaron y la IA escribió el título y el texto. Revisalos y confirmá: recién ahí se arma el video, una sola vez.</p>}
        <ul className="video-list">
          {shown.slice(0, visible).map((job: ContentItem, index: number) => {
            const id = jobId(job, index);
            return <VideoRow key={id} job={job} active={id === openId} selected={selected.includes(id)} selecting={selecting} onOpen={() => open(id)}
              onSelected={() => set({ selected: selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id] })} />;
          })}
        </ul>
        {shown.length > visible && <button type="button" className="btn wide" onClick={() => set({ visible: visible + PAGE_SIZE })}>Ver más ({shown.length - visible})</button>}
        {!shown.length && <Empty text={jobs.length ? "Ningún video coincide" : "No hay videos todavía"} detail={jobs.length ? "Probá con otro filtro o búsqueda." : "Elegí Nuevo video para empezar."} />}
        {selecting && selected.length > 0 && (
          <ContextBar>
            <span className="grow">{selected.length === 1 ? "1 seleccionado" : `${selected.length} seleccionados`}</span>
            <button type="button" className="btn danger" disabled={busy || deleting || !deletable.length} onClick={() => void removeSelected()}><Icon name="trash" size={18} />Eliminar{deletable.length && deletable.length !== selected.length ? ` ${deletable.length}` : ""}</button>
            <button type="button" className="btn primary" disabled={busy || !publishable.length} onClick={() => setPublishing(true)}><Icon name="publish" size={18} />Publicar{publishable.length && publishable.length !== selected.length ? ` ${publishable.length}` : ""}</button>
          </ContextBar>
        )}
      </div>
      {detail && openJob && <section className="split-detail">
        <VideoJobCard key={openId} job={openJob} commands={commands} snapshots={snapshots} run={run} onBack={() => onOpen?.(null)} />
      </section>}
      <Sheet open={publishing} title={`Publicar ${publishable.length === 1 ? "1 video" : `${publishable.length} videos`}`} onClose={() => setPublishing(false)} footer={(
        <>
          <button type="button" className="btn ghost" onClick={() => setPublishing(false)}>Cancelar</button>
          <button type="button" className="btn primary" disabled={busy || !batchDest?.ready} onClick={() => void publishSelected()}><Icon name="publish" size={18} />Publicar</button>
        </>
      )}>
        {publishable.length < selected.length && <p className="note tone-info">Solo se publican los que están listos: {publishable.length} de {selected.length}.</p>}
        <section className="field"><span>Destinos</span>
          {publishing && <DestinationPicker keys={VIDEO_PLATFORM_KEYS} initial={rememberedVideoDestinations(userId)} snapshots={snapshots} run={run} onChange={setBatchDest} />}
        </section>
      </Sheet>
    </div>
  );
}
