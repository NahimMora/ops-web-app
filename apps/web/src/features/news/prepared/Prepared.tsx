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
import { isWordpressImport, latestBatch, newestFirst, newsImage, newsState, publishHistory, webIndex, webMatch, type NewsState } from "../news-identity";
import { confirmed } from "../../../lib/format";
import { NewsEditor } from "../editor/NewsEditor";
import { articleKey, isEditDirty, usePreparedDrafts } from "../prepared-drafts";
import { useListMemory } from "../../../lib/list-memory";

type PreparedFilter = "batch" | "todo" | "published";
const PUBLISH_CHIP: Record<NewsState | "unknown", Chip> = {
  not_published: { text: "Sin publicar", tone: "neutral" },
  unknown: { text: "Sin publicar", tone: "neutral" },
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
 * Preparadas: las notas editoriales listas para revisar y publicar, la más nueva arriba. Las importaciones de WordPress que
 * comparten el archivo no se muestran (ya están en Publicadas) pero se conservan al guardar. El estado sale del historial de
 * publicaciones del panel y, si no hay, de los últimos posts de la web. La nota abierta va en la URL: "Volver" vuelve acá.
 */
export function Prepared({ commands, snapshots, run, open, setOpen: openKey }: { commands: CommandRecord[]; snapshots: SnapshotMap; run: RunCommand; open: string; setOpen(key: string): void }) {
  const { userId } = useSession();
  const baseItems = useMemo(() => normalizeItems(snapshots["news.current"]?.payload), [snapshots]);
  const drafts = usePreparedDrafts(baseItems, userId ? `ops.draft.v1:${userId}:prepared:all` : undefined);

  const history = useMemo(() => publishHistory(commands), [commands]);
  const memory = useListMemory(`noticias/preparadas:${userId}`, { batchId: "", selected: [] as string[], selecting: false, filter: "" as string, search: "", source: "all", open: "" });
  const web = useMemo(() => webIndex(snapshots["wordpress.posts"]?.payload), [snapshots]);
  const batch = useMemo(() => memory.state.batchId
    ? latestBatch(commands.filter((c) => c.id === memory.state.batchId))
    : latestBatch(commands), [commands, memory.state.batchId]);
  const stored = memory.state.filter;
  const filter: PreparedFilter = stored === "batch" || stored === "published" || stored === "todo" ? stored : batch ? "batch" : "todo";
  const { search, source } = memory.state;
  const { selecting, selected } = memory.state;
  const [publishKeys, setPublishKeys] = useState<string[] | null>(null);
  const [publishId, setPublishId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [saveId, setSaveId] = useState("");
  const [removeId, setRemoveId] = useState("");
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
  const editorial = useMemo(() => newestFirst(drafts.items.filter((item) => !isWordpressImport(item))), [drafts.items]);
  const stateOf = useMemo(() => new Map(editorial.map((item) => [articleKey(item), newsState(item, history, web)])), [editorial, history, web]);
  const isPublished = (item: ContentItem) => ["published", "partial", "uncertain"].includes(stateOf.get(articleKey(item)) ?? "");
  const batchKeys = new Set(batch?.keys ?? []);
  const inFilter = (item: ContentItem, which: PreparedFilter) => which === "batch" ? batchKeys.has(articleKey(item)) : which === "published" ? isPublished(item) : !isPublished(item);
  const counts = { batch: editorial.filter((item) => inFilter(item, "batch")).length, todo: editorial.filter((item) => inFilter(item, "todo")).length, published: editorial.filter((item) => inFilter(item, "published")).length };
  const sources = [...new Set(editorial.map((item) => String(item.source || "")).filter(Boolean))];
  const visible = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("es");
    return editorial.filter((item) => {
      if (!inFilter(item, filter)) return false;
      if (source !== "all" && String(item.source) !== source) return false;
      return !term || `${articleTitle(item)} ${articleExcerpt(item)}`.toLocaleLowerCase("es").includes(term);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batch, editorial, filter, stateOf, search, source]);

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
    openKey(key);
    if (!key) requestAnimationFrame(() => window.scrollTo(0, scrollBeforeOpen.current));
    else window.scrollTo(0, 0);
  }
  // Borrar = guardar la lista sin esas notas (el Manager reemplaza el archivo entero). Se parte de lo guardado, no de los
  // borradores: los cambios sin guardar de otras notas siguen en este navegador.
  const removeCommand = commands.find((command) => command.id === removeId);
  async function remove(keys: string[]) {
    if (!keys.length || saving || isActive(removeCommand)) return;
    if (!confirmed(`¿Borrar ${keys.length === 1 ? "esta noticia" : `estas ${keys.length} noticias`} de Preparadas? Lo que ya salió en la web o en redes no se toca.`)) return;
    const drop = new Set(keys);
    const command = await run("news.save", { items: baseItems.filter((item) => !drop.has(articleKey(item))) }, keys.length === 1 ? "Noticia borrada" : `${keys.length} noticias borradas`);
    if (command) { setRemoveId(command.id); keys.forEach((key) => drafts.discard(key)); memory.set({ selected: [], selecting: false }); if (open && drop.has(open)) openKey(""); }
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
    if (!info && !isWordpressImport(item)) return webMatch(item, web) ? [`"${articleTitle(item)}" ya está en la web. Sin "Volver a publicar" no se repite donde ya salió.`] : [];
    return info && info.status !== "failed" ? [`"${articleTitle(item)}": ${PUBLISH_CHIP[info.status].text.toLowerCase()} (${info.platforms.join(", ") || "destinos sin dato"}). Sin "Volver a publicar" no se repite donde ya salió.`] : [];
  }))];
  const saveFailed = saveCommand && !saving && saveCommand.status !== "completed";

  return (
    <div className={`split${openItem ? " has-detail" : ""}`}>
      <section ref={list} className="split-list news-stack" aria-label="Noticias preparadas">
        <p className="page-intro">Las notas que preparaste, la más nueva arriba. Abrí una para revisarla y publicarla; las que ya salieron quedan en "Ya publicadas".</p>
        <Segmented<PreparedFilter> label="Qué noticias ver" value={filter} onChange={(next) => memory.set({ filter: next, source: "all", search: "" })} options={[
          ...(batch || filter === "batch" ? [{ id: "batch" as const, label: "Recién preparadas", count: counts.batch }] : []),
          { id: "todo", label: "Para publicar", count: counts.todo },
          { id: "published", label: "Ya publicadas", count: counts.published },
        ]} />
        <div className="toolbar">
          <SearchField value={search} onChange={(next) => memory.set({ search: next })} placeholder="Buscar por título o texto" label="Buscar en preparadas" />
          {sources.length > 1 && (
            <select className="select" aria-label="Fuente" value={source} onChange={(event) => memory.set({ source: event.target.value })}>
              <option value="all">Fuentes</option>
              {sources.map((item) => <option key={item} value={item}>{sourceLabel(item)}</option>)}
            </select>
          )}
          <button type="button" className={`btn${selecting ? " ghost" : ""}`} aria-pressed={selecting} onClick={() => { memory.set({ selecting: !selecting, selected: [] }); }}>
            <Icon name={selecting ? "close" : "select"} size={18} />{selecting ? "Cancelar selección" : "Seleccionar"}
          </button>
        </div>
        {removeCommand && !isActive(removeCommand) && removeCommand.status !== "completed" && <p className="note tone-bad">No se pudo borrar: {removeCommand.errorMessage ?? "error sin detalle"}.</p>}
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
              chips.push(PUBLISH_CHIP[info?.status && info.status !== "unknown" ? info.status : stateOf.get(key) ?? "not_published"]);
              if (batch?.keys.includes(key) && filter !== "batch") chips.push({ text: "Recién preparada", tone: "info" });
              return (
                <NewsCard key={key} image={newsImage(item)} title={articleTitle(item)} source={sourceLabel(item.source)} date={articleAge(item)} chips={chips}
                  selectable={selecting} selected={selectedKeys.includes(key)} active={open === key} onToggle={() => toggle(key)} onOpen={() => setOpen(key)} />
              );
            })}
          </ul>
        ) : (
          <EmptyState icon="news" title={filter === "batch" ? "La última tanda ya no está en preparadas" : "No hay noticias con estos filtros"}
            detail={filter === "todo" ? "Buscá titulares en Encontradas y prepará los que sirvan." : undefined} />
        )}
        {selecting && selectedKeys.length > 0 && (
          <ContextBar>
            <span className="grow">{selectedKeys.length === 1 ? "1 seleccionada" : `${selectedKeys.length} seleccionadas`}</span>
            <button type="button" className="btn danger" disabled={saving || isActive(removeCommand)} onClick={() => void remove(selectedKeys)}><Icon name="trash" size={18} />Borrar</button>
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
            onPublish={() => { setPublishId(""); setPublishKeys([open]); }} onBack={() => setOpen("")} onRemove={() => void remove([open])} />
        </section>
      )}
      {publishKeys && <PublishSheet open allowed={publishItems.some(isWordpressImport) ? ["instagram", "facebook", "whatsapp", "x"] : undefined} title="Publicar noticias" pieces={publishItems.length === publishKeys.length ? publishItems.map(articleTitle) : []} warnings={warnings}
        initialPlatforms={publishItems.every(isWordpressImport) ? defaultPlatforms(["instagram", "facebook"]) : defaultPlatforms(NEWS_PLATFORM_KEYS)}
        snapshots={snapshots} run={run} command={publishCommand} onClose={() => setPublishKeys(null)} onConfirm={publish} blocked={alreadySending} />}
    </div>
  );
}
