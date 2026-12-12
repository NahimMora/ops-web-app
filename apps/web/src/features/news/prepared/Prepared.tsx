import { useEffect, useMemo, useRef, useState } from "react";
import type { CommandRecord } from "../../../../../../packages/contracts/src/index";
import { Icon } from "../../../components/Icon";
import { NewsCard, type Chip } from "../../../components/news/NewsCard";
import { PublishSheet, type PublishChoice } from "../../../components/publishing/PublishSheet";
import { ContextBar } from "../../../components/ui/ContextBar";
import { SearchField } from "../../../components/ui/SearchField";
import { Segmented } from "../../../components/ui/Segmented";
import { EmptyState } from "../../../components/ui/States";
import { useSession } from "../../../app/session";
import { NEWS_PLATFORM_KEYS, defaultPlatforms } from "../../../lib/platforms";
import { articleAge, articleExcerpt, articleTitle, isActive, isTerminalSuccess, sourceLabel, type ContentItem, type RunCommand, type SnapshotMap } from "../../../ui";
import { filterPrepared, isWordpressImport, latestBatch, newsImage, publishHistory, type PreparedFilter, type PublishInfo } from "../news-identity";
import { NewsEditor } from "../editor/NewsEditor";
import { articleKey, isEditDirty, usePreparedDrafts } from "../prepared-drafts";
import { useListMemory } from "../../../lib/list-memory";

const PUBLISH_CHIP: Record<PublishInfo["status"], Chip> = {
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
  const batch = useMemo(() => latestBatch(commands), [commands]);
  const history = useMemo(() => publishHistory(commands), [commands]);
  const memory = useListMemory("noticias/preparadas", { filter: "" as string, search: "", source: "all", open: "" });
  const filter: PreparedFilter = (memory.state.filter === "batch" && !batch ? "pending" : memory.state.filter || (batch ? "batch" : "pending")) as PreparedFilter;
  const { search, source, open } = memory.state;
  const [selecting, setSelecting] = useState(false);
  const [publishKeys, setPublishKeys] = useState<string[] | null>(null);
  const [publishId, setPublishId] = useState("");
  const [saveId, setSaveId] = useState("");
  const [savedEdits, setSavedEdits] = useState<{ id: string; edits: typeof drafts.edits } | null>(null);
  const scrollBeforeOpen = useRef(0);

  const byKey = useMemo(() => new Map(drafts.items.map((item) => [articleKey(item), item])), [drafts.items]);
  const baseByKey = useMemo(() => new Map(baseItems.map((item) => [articleKey(item), item])), [baseItems]);
  const editorial = drafts.items.filter((item) => !isWordpressImport(item));
  const counts = { batch: batch ? filterPrepared(drafts.items, "batch", batch.keys).length : 0, pending: editorial.length, imports: drafts.items.length - editorial.length };
  const sources = [...new Set(editorial.map((item) => String(item.source || "")).filter(Boolean))];
  const visible = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("es");
    return filterPrepared(drafts.items, filter, batch?.keys ?? []).filter((item) => {
      if (filter !== "imports" && source !== "all" && String(item.source) !== source) return false;
      return !term || `${articleTitle(item)} ${articleExcerpt(item)}`.toLocaleLowerCase("es").includes(term);
    });
  }, [batch, drafts.items, filter, search, source]);

  const saveCommand = commands.find((command) => command.id === saveId);
  const publishCommand = commands.find((command) => command.id === publishId);
  const saving = isActive(saveCommand);
  const { clearSaved } = drafts;
  useEffect(() => {
    if (!savedEdits || saveCommand?.id !== savedEdits.id || !isTerminalSuccess(saveCommand)) return;
    clearSaved(savedEdits.edits);
    setSavedEdits(null);
  }, [clearSaved, saveCommand, savedEdits]);

  const openItem = open ? byKey.get(open) : undefined;
  const openBase = open ? baseByKey.get(open) : undefined;
  // Una selección de otra vista no debe sumarse al envío de la tanda actual.
  const visibleKeys = new Set(visible.map((item) => articleKey(item)));
  const selectedKeys = drafts.selectedKeys.filter((key) => visibleKeys.has(key));

  function setOpen(key: string) {
    if (key && !open) scrollBeforeOpen.current = window.scrollY;
    memory.set({ open: key });
    if (!key) requestAnimationFrame(() => window.scrollTo(0, scrollBeforeOpen.current));
    else window.scrollTo(0, 0);
  }
  function toggle(key: string) {
    drafts.setSelectedKeys((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
  }
  async function save() {
    const edits = drafts.edits;
    // Se guarda la lista entera (con las importaciones), como siempre: guardar solo lo visible borraría el resto.
    const command = await run("news.save", { items: drafts.items }, "Guardado pedido");
    if (!command) return;
    setSaveId(command.id);
    setSavedEdits({ id: command.id, edits });
  }
  async function publish(choice: PublishChoice) {
    const items = (publishKeys ?? []).map((key) => byKey.get(key)).filter(Boolean);
    const command = await run("news.publish", { selectedIndices: [], directNewsItems: items, ...choice }, "Publicación pedida");
    if (command) setPublishId(command.id);
  }

  const publishItems = (publishKeys ?? []).map((key) => byKey.get(key)).filter((item): item is ContentItem => Boolean(item));
  const warnings = publishItems.flatMap((item) => {
    const info = history.get(articleKey(item));
    return info && info.status !== "failed" ? [`"${articleTitle(item)}": ${PUBLISH_CHIP[info.status].text.toLowerCase()} (${info.platforms.join(", ") || "destinos sin dato"}). Sin "Volver a publicar" no se repite donde ya salió.`] : [];
  });
  const saveFailed = saveCommand && !saving && !isTerminalSuccess(saveCommand);

  return (
    <div className={`split${openItem ? " has-detail" : ""}`}>
      <section className="split-list news-stack" aria-label="Noticias preparadas">
        <Segmented<PreparedFilter> label="Qué noticias ver" value={filter} onChange={(next) => memory.set({ filter: next, open: "", source: "all", search: "" })} options={[
          ...(batch ? [{ id: "batch" as const, label: "Recién preparadas", count: counts.batch }] : []),
          { id: "pending", label: "Para revisar", count: counts.pending },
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
          <button type="button" className={`btn${selecting ? " primary" : ""}`} aria-pressed={selecting} onClick={() => { setSelecting(!selecting); if (selecting) drafts.setSelectedKeys([]); }}>
            <Icon name="select" size={18} />{selecting ? "Listo" : "Seleccionar"}
          </button>
        </div>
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
              if (info) chips.push(PUBLISH_CHIP[info.status]);
              if (batch?.keys.includes(key) && filter !== "batch") chips.push({ text: "Recién preparada", tone: "info" });
              if (isWordpressImport(item)) chips.push({ text: "En la web", tone: "neutral" });
              return (
                <NewsCard key={key} image={newsImage(item)} title={articleTitle(item)} source={sourceLabel(item.source)} date={articleAge(item)} chips={chips}
                  selectable={selecting} selected={selectedKeys.includes(key)} active={open === key} onToggle={() => toggle(key)} onOpen={() => setOpen(key)} />
              );
            })}
          </ul>
        ) : (
          <EmptyState icon="news" title={filter === "batch" ? "La última tanda ya no está en preparadas" : filter === "imports" ? "No hay notas traídas de WordPress" : "No hay noticias para revisar"}
            detail={filter === "pending" ? "Buscá titulares en Encontradas y prepará los que sirvan." : undefined} />
        )}
        {selecting && selectedKeys.length > 0 && (
          <ContextBar>
            <span className="grow">{selectedKeys.length === 1 ? "1 seleccionada" : `${selectedKeys.length} seleccionadas`}</span>
            <button type="button" className="icon-btn" aria-label="Quitar la selección" title="Quitar la selección" onClick={() => drafts.setSelectedKeys([])}><Icon name="close" /></button>
            <button type="button" className="btn primary" onClick={() => { setPublishId(""); setPublishKeys(selectedKeys); }}><Icon name="publish" size={18} />Publicar</button>
          </ContextBar>
        )}
      </section>
      {openItem && openBase && (
        <section className="split-detail">
          <NewsEditor item={openBase} edit={drafts.edits[open]} dirty={isEditDirty(openBase, drafts.edits[open])} saving={saving}
            notice={isWordpressImport(openBase) ? "Ya está publicada en la web: para compartirla en redes, publicala sin elegir Web." : undefined}
            onEdit={(patch) => drafts.editByKey(open, patch)} onDiscard={() => drafts.discard(open)} onSave={() => void save()}
            onPublish={() => { setPublishId(""); setPublishKeys([open]); }} onBack={() => setOpen("")} />
        </section>
      )}
      <PublishSheet open={publishKeys !== null} title="Publicar noticias" pieces={publishItems.map(articleTitle)} warnings={warnings}
        initialPlatforms={publishItems.every(isWordpressImport) ? defaultPlatforms(["instagram", "facebook"]) : defaultPlatforms(NEWS_PLATFORM_KEYS)}
        snapshots={snapshots} run={run} command={publishCommand} onClose={() => setPublishKeys(null)} onConfirm={(choice) => void publish(choice)} />
    </div>
  );
}
