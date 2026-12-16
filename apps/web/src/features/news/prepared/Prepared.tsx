import { useEffect, useMemo, useRef, useState } from "react";
import type { CommandRecord } from "../../../../../../packages/contracts/src/index";
import { DEST_STATUS_TEXT } from "../../../lib/results";
import { Icon } from "../../../components/Icon";
import { NewsCard, type Chip } from "../../../components/news/NewsCard";
import { PublishSheet, type PublishChoice } from "../../../components/publishing/PublishSheet";
import { ContextBar } from "../../../components/ui/ContextBar";
import { SearchField } from "../../../components/ui/SearchField";
import { Segmented } from "../../../components/ui/Segmented";
import { EmptyState } from "../../../components/ui/States";
import { useSession } from "../../../app/session";
import { NEWS_PLATFORM_KEYS, defaultPlatforms, platformLabel } from "../../../lib/platforms";
import { articleAge, articleExcerpt, articleTitle, isActive, sourceLabel, type ContentItem, type RunCommand, type SnapshotMap } from "../../../ui";
import { filterPrepared, isWordpressImport, latestBatch, newsImage, preparedStatus, publishHistory, type PreparedFilter, type PublishInfo } from "../news-identity";
import { NewsEditor } from "../editor/NewsEditor";
import { articleKey, isEditDirty, usePreparedDrafts } from "../prepared-drafts";
import { useListMemory } from "../../../lib/list-memory";

const PUBLISH_CHIP: Record<PublishInfo["status"], Chip> = {
  unknown: { text: "Sin datos de publicación", tone: "neutral" },
  published: { text: "Ya publicada", tone: "ok" },
  partial: { text: "Publicada en parte", tone: "warn" },
  failed: { text: "Falló al publicar", tone: "bad" },
  in_progress: { text: "Publicándose", tone: "progress" },
  uncertain: { text: "Publicación sin confirmar", tone: "warn" },
};

function normalizeItems(payload: unknown): ContentItem[] {
  const list = Array.isArray(payload) ? payload : payload && typeof payload === "object"
    ? ["items", "articles", "noticias"].map((key) => (payload as ContentItem)[key]).find(Array.isArray) ?? [] : [];
  return list.filter((item: unknown): item is ContentItem => Boolean(item && typeof item === "object" && !Array.isArray(item)));
}

/**
 * Preparadas: por defecto solo las notas editoriales (las importaciones de WordPress guardadas junto a ellas van en su propio
 * filtro). La tanda recién preparada tiene filtro propio con las identidades que devolvió el comando. El editor se monta solo
 * para la nota abierta; las acciones que borran están en Más → Mantenimiento.
 */
export function Prepared({ commands, snapshots, run }: { commands: CommandRecord[]; snapshots: SnapshotMap; run: RunCommand }) {
  const { userId } = useSession();
  const baseItems = useMemo(() => normalizeItems(snapshots["news.current"]?.payload), [snapshots]);
  const drafts = usePreparedDrafts(baseItems, userId ? `ops.draft.v1:${userId}:prepared:all` : undefined);

  const history = useMemo(() => publishHistory(commands), [commands]);
  const memory = useListMemory(`noticias/preparadas:${userId}`, { batchId: "", selected: [] as string[], selecting: false, filter: "" as string, search: "", source: "all", open: "" });
  const batch = useMemo(() => memory.state.batchId
    ? latestBatch(commands.filter((c) => c.id === memory.state.batchId))
    : latestBatch(commands), [commands, memory.state.batchId]);
  const filter: PreparedFilter = (memory.state.filter || (batch ? "batch" : "unknown")) as PreparedFilter;
  const { search, source, open } = memory.state;
  const { selecting, selected } = memory.state;
  const [publishKeys, setPublishKeys] = useState<string[] | null>(null);
  const [publishId, setPublishId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [saveId, setSaveId] = useState("");
  const [savedEdits, setSavedEdits] = useState<{ id: string; edits: typeof drafts.edits } | null>(null);
  const scrollBeforeOpen = useRef(0);
  const list = useRef<HTMLElement>(null);
  useEffect(() => {
    const active = list.current?.querySelector<HTMLElement>(".segmented .on");
    const bar = active?.parentElement;
    if (active && bar && bar.scrollWidth > bar.clientWidth) {
      bar.scrollLeft += active.getBoundingClientRect().left - bar.getBoundingClientRect().left - (bar.clientWidth - active.offsetWidth) / 2;
    }
  }, [filter, open, batch?.commandId]);

  const byKey = useMemo(() => new Map(drafts.items.map((item) => [articleKey(item), item])), [drafts.items]);
  const baseByKey = useMemo(() => new Map(baseItems.map((item) => [articleKey(item), item])), [baseItems]);
  const editorial = drafts.items.filter((item) => !isWordpressImport(item));
  const counts = { batch: batch ? filterPrepared(drafts.items, "batch", batch.keys).length : 0, pending: filterPrepared(editorial, "pending", [], history).length, unknown: filterPrepared(editorial, "unknown", [], history).length, published: filterPrepared(editorial, "published", [], history).length, imports: drafts.items.length - editorial.length };
  const sources = [...new Set(editorial.map((item) => String(item.source || "")).filter(Boolean))];
  const visible = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("es");
    return filterPrepared(drafts.items, filter, batch?.keys ?? [], history).filter((item) => {
      if (filter !== "imports" && source !== "all" && String(item.source) !== source) return false;
      return !term || `${articleTitle(item)} ${articleExcerpt(item)}`.toLocaleLowerCase("es").includes(term);
    });
  }, [batch, drafts.items, filter, history, search, source]);

  const saveCommand = commands.find((command) => command.id === saveId);
  const publishCommand = commands.find((command) => command.id === publishId);
  const saving = submitting || isActive(saveCommand);
  const { clearSaved } = drafts;
  useEffect(() => {
    if (!savedEdits || saveCommand?.id !== savedEdits.id || saveCommand.status !== "completed") return;
    clearSaved(savedEdits.edits);
    setSavedEdits(null);
  }, [clearSaved, saveCommand, savedEdits]);

  const openInfo = history.get(open);
  const openItem = open ? byKey.get(open) : undefined;
  const openBase = open ? baseByKey.get(open) : undefined;
  // Una selección de otra vista no debe sumarse al envío de la tanda actual.
  const visibleKeys = new Set(visible.map((item) => articleKey(item)));
  const selectedKeys = selected.filter((key) => visibleKeys.has(key));

  function setOpen(key: string) {
    if (key && !open) scrollBeforeOpen.current = window.scrollY;
    memory.set({ open: key });
    if (!key) requestAnimationFrame(() => window.scrollTo(0, scrollBeforeOpen.current));
    else window.scrollTo(0, 0);
  }
  function toggle(key: string) {
    memory.set({ selected: selected.includes(key) ? selected.filter((item) => item !== key) : [...selected, key] });
  }
  async function save() {
    if (saving) return;
    setSubmitting(true);
    const edits = Object.fromEntries(Object.entries(drafts.edits).filter(([key]) => baseByKey.has(key)));
    // Se guarda la lista entera (con las importaciones), como siempre: guardar solo lo visible borraría el resto.
    const command = await run("news.save", { items: drafts.items }, "Guardado pedido");
    setSubmitting(false);
    if (!command) return;
    setSaveId(command.id);
    setSavedEdits({ id: command.id, edits });
  }
  async function publish(choice: PublishChoice) {
    const items = (publishKeys ?? []).map((key) => byKey.get(key)).filter(Boolean);
    if (alreadySending || !items.length || items.length !== publishKeys?.length) return;
    const command = await run("news.publish", { selectedIndices: [], directNewsItems: items, ...choice }, "Publicación pedida");
    if (command) setPublishId(command.id);
  }

  const publishItems = (publishKeys ?? []).map((key) => byKey.get(key)).filter((item): item is ContentItem => Boolean(item));
  const alreadySending = publishItems.some((item) => history.get(articleKey(item))?.status === "in_progress");
  const warnings = [...new Set(publishItems.flatMap((item) => {
    const info = history.get(articleKey(item));
    if (!info && !isWordpressImport(item)) return [preparedStatus(item, history) === "published" ? "Esta pieza ya tiene una publicación web." : "Verificá si esta pieza ya salió antes de enviarla."];
    return info && info.status !== "failed" ? [`"${articleTitle(item)}": ${PUBLISH_CHIP[info.status].text.toLowerCase()} (${info.platforms.join(", ") || "destinos sin dato"}). Sin "Volver a publicar" no se repite donde ya salió.`] : [];
  }))];
  const saveFailed = saveCommand && !saving && saveCommand.status !== "completed";

  return (
    <div className={`split${openItem ? " has-detail" : ""}`}>
      <section ref={list} className="split-list news-stack" aria-label="Noticias preparadas">
        <Segmented<PreparedFilter> label="Qué noticias ver" value={filter} onChange={(next) => memory.set({ filter: next, open: "", source: "all", search: "" })} options={[
          ...(batch || filter === "batch" ? [{ id: "batch" as const, label: "Recién preparadas", count: counts.batch }] : []),
          { id: "pending", label: "Para revisar", count: counts.pending },
          { id: "unknown", label: "Sin datos", count: counts.unknown },
          { id: "published", label: "Publicación confirmada", count: counts.published },
          { id: "imports", label: "Traídas de WordPress", count: counts.imports },
        ]} />
        <div className="toolbar">
          <SearchField value={search} onChange={(next) => memory.set({ search: next })} placeholder="Buscar por título o texto" label="Buscar en preparadas" />
          {filter !== "imports" && sources.length > 1 && (
            <select className="select" aria-label="Fuente" value={source} onChange={(event) => memory.set({ source: event.target.value })}>
              <option value="all">Fuentes</option>
              {sources.map((item) => <option key={item} value={item}>{sourceLabel(item)}</option>)}
            </select>
          )}
          <button type="button" className={`btn${selecting ? " ghost" : ""}`} aria-pressed={selecting} onClick={() => { memory.set({ selecting: !selecting, selected: [] }); }}>
            <Icon name={selecting ? "close" : "select"} size={18} />{selecting ? "Cancelar selección" : "Seleccionar"}
          </button>
        </div>
        {filter === "unknown" && <p className="note tone-info">El historial disponible no alcanza para saber si salieron. Verificá los destinos antes de publicar.</p>}
        {filter === "imports" && <p className="note tone-info">Estas notas ya están publicadas en la web: se trajeron de WordPress para volver a compartirlas. No son pendientes de revisión.</p>}
        {drafts.dirtyCount > 0 && (
          <p className="note tone-warn row-note"><span>{drafts.dirtyCount === 1 ? "1 nota con cambios sin guardar." : `${drafts.dirtyCount} notas con cambios sin guardar.`} Quedan en este navegador hasta que las guardes.</span>
            <button type="button" className="btn primary" disabled={saving} onClick={() => void save()}><Icon name="save" size={18} />{saving ? "Guardando…" : "Guardar"}</button></p>
        )}
        {saveFailed && <p className="note tone-bad">No se pudo guardar: {saveCommand?.errorMessage ?? "error sin detalle"}. Tus cambios siguen acá.</p>}
        {visible.length ? (
          <ul className="news-list">
            {visible.map((item) => {
              const key = articleKey(item);
              const info = history.get(key);
              const chips: Chip[] = [];
              if (isEditDirty(baseByKey.get(key) ?? item, drafts.edits[key])) chips.push({ text: "Sin guardar", tone: "warn" });
              if (!isWordpressImport(item)) chips.push(PUBLISH_CHIP[info?.status ?? preparedStatus(item, history)]);
              if (batch?.keys.includes(key) && filter !== "batch") chips.push({ text: "Recién preparada", tone: "info" });
              if (isWordpressImport(item)) chips.push({ text: "En la web", tone: "neutral" });
              return (
                <NewsCard key={key} image={newsImage(item)} title={articleTitle(item)} source={sourceLabel(item.source)} date={articleAge(item)} chips={chips}
                  selectable={selecting} selected={selectedKeys.includes(key)} active={open === key} onToggle={() => toggle(key)} onOpen={() => setOpen(key)} />
              );
            })}
          </ul>
        ) : (
          <EmptyState icon="news" title={filter === "batch" ? "La última tanda ya no está en preparadas" : filter === "imports" ? "No hay notas traídas de WordPress" : "No hay noticias con estos filtros"}
            detail={filter === "pending" ? "Buscá titulares en Encontradas y prepará los que sirvan." : undefined} />
        )}
        {selecting && selectedKeys.length > 0 && (
          <ContextBar>
            <span className="grow">{selectedKeys.length === 1 ? "1 seleccionada" : `${selectedKeys.length} seleccionadas`}</span>
            <button type="button" className="icon-btn" aria-label="Quitar la selección" title="Quitar la selección" onClick={() => memory.set({ selected: [] })}><Icon name="close" /></button>
            <button type="button" className="btn primary" onClick={() => { setPublishId(""); setPublishKeys(selectedKeys); }}><Icon name="publish" size={18} />Publicar</button>
          </ContextBar>
        )}
      </section>
      {openItem && openBase && (
        <section className="split-detail">
          {openInfo && <p className="note tone-info">{Object.entries(openInfo.destinations).map(([platform, status]) => `${platformLabel(platform)} · ${DEST_STATUS_TEXT[status]}`).join(" / ")}</p>}
          <NewsEditor item={openBase} edit={drafts.edits[open]} dirty={isEditDirty(openBase, drafts.edits[open])} saving={saving}
            notice={isWordpressImport(openBase) ? "Ya está publicada en la web: para compartirla en redes, publicala sin elegir Web." : undefined}
            onEdit={(patch) => drafts.editByKey(open, patch)} onDiscard={() => drafts.discard(open)} onSave={() => void save()}
            onPublish={() => { setPublishId(""); setPublishKeys([open]); }} onBack={() => setOpen("")} />
        </section>
      )}
      {publishKeys && <PublishSheet open allowed={publishItems.some(isWordpressImport) ? ["instagram", "facebook", "whatsapp", "x"] : undefined} title="Publicar noticias" pieces={publishItems.length === publishKeys.length ? publishItems.map(articleTitle) : []} warnings={warnings}
        initialPlatforms={publishItems.every(isWordpressImport) ? defaultPlatforms(["instagram", "facebook"]) : defaultPlatforms(NEWS_PLATFORM_KEYS)}
        snapshots={snapshots} run={run} command={publishCommand} onClose={() => setPublishKeys(null)} onConfirm={publish} blocked={alreadySending} />}
    </div>
  );
}
