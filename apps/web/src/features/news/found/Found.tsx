import { useSession } from "../../../app/session";
import { useEffect, useMemo, useState } from "react";
import type { CommandRecord } from "../../../../../../packages/contracts/src/index";
import { Icon } from "../../../components/Icon";
import { NewsCard, type Chip } from "../../../components/news/NewsCard";
import { ContextBar } from "../../../components/ui/ContextBar";
import { SearchField } from "../../../components/ui/SearchField";
import { Sheet } from "../../../components/ui/Sheet";
import { EmptyState, LoadingState } from "../../../components/ui/States";
import { patchListMemory, useListMemory } from "../../../lib/list-memory";
import { SOURCE_OPTIONS, articleAge, articleExcerpt, articleTitle, articleUrl, extractArticles, isActive, isTerminalSuccess, sourceLabel, type RunCommand, type SnapshotMap } from "../../../ui";
import { isWordpressImport, newsImage, publishHistory } from "../news-identity";
import { articleKey } from "../prepared-drafts";

const ACTIVE = (command?: CommandRecord) => Boolean(command && isActive(command));

/**
 * Encontradas: elegir fuente → Buscar → seleccionar → Preparar. Al terminar la tanda, un acceso directo abre Preparadas con
 * exactamente esas notas (las identidades que devolvió el comando). Limpiar titulares está en Mantenimiento.
 */
export function Found({ commands, snapshots, run, go }: { commands: CommandRecord[]; snapshots: SnapshotMap; run: RunCommand; go(sub: string): void }) {
  const { userId } = useSession();
  const memory = useListMemory(`noticias/encontradas:${userId}`, { clearedId: "", source: "all", max: 20, search: "", selected: [] as string[], titleId: "", detailId: "" });
  const { source, max, search, selected, titleId, detailId } = memory.state;
  const setMemory = memory.set;
  const [filtersOpen, setFiltersOpen] = useState(false);


  const lastClear = commands.find((command) => command.type === "scraper.clear" && isTerminalSuccess(command)
    && (source === "all" || ["all", source].includes(String((command.payload as Record<string, unknown>).source))));
  const latestTitles = commands.find((command) => (source === "all" ? command.type === "scraper.all.titles" : command.type === "scraper.titles" && (command.payload as Record<string, unknown>).source === source) && Boolean(command.result || isActive(command)));
  const candidate = commands.find((command) => command.id === titleId) ?? latestTitles;
  const titleCommand = candidate && (!lastClear || Date.parse(candidate.createdAt) > Date.parse(lastClear.createdAt)) ? candidate : undefined;
  const detailCommand = commands.find((command) => command.id === detailId);

  const titles = useMemo(() => extractArticles(titleCommand?.result).map((item) => ({ ...item, source: item.source || source })), [source, titleCommand?.result]);
  const sourceUrl = (item: Record<string, unknown>) => String(item.url || item.source_url || articleUrl(item)).trim();
  const keyOf = (item: Record<string, unknown>) => sourceUrl(item) || articleKey(item);
  const prepared = useMemo(() => {
    const payload = snapshots["news.current"]?.payload;
    const list = Array.isArray(payload) ? payload : Array.isArray(payload?.articles) ? payload.articles : Array.isArray(payload?.items) ? payload.items : [];
    return new Set(list.filter((item: Record<string, unknown>) => item && !isWordpressImport(item)).flatMap((item: Record<string, unknown>) => [sourceUrl(item), String(item.url_pedida ?? "")]).filter(Boolean));
  }, [snapshots]);
  const history = useMemo(() => publishHistory(commands), [commands]);
  const visible = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("es");
    return titles.filter((item) => !term || `${articleTitle(item)} ${articleExcerpt(item)} ${sourceLabel(item.source)}`.toLocaleLowerCase("es").includes(term));
  }, [search, titles]);
  const chosen = titles.filter((item) => selected.includes(keyOf(item)));
  const searching = ACTIVE(titleCommand);
  const preparing = ACTIVE(detailCommand);
  const prepCount = extractArticles(detailCommand?.result).length;
  const prepDone = detailCommand && isTerminalSuccess(detailCommand) && prepCount > 0;

  useEffect(() => {
    // Lo recién preparado deja de estar seleccionado (ya no hace falta volver a pedirlo).
    if (!prepDone || memory.state.clearedId === detailCommand.id) return;
    setMemory({ selected: [], clearedId: detailCommand.id });
  }, [detailCommand, setMemory, prepDone, memory.state.clearedId]);

  async function searchTitles() {
    const command = source === "all"
      ? await run("scraper.all.titles", { maxArticlesPerSource: Math.min(max, 50) }, "Búsqueda en todas las fuentes pedida")
      : await run("scraper.titles", { source, maxArticles: max }, `Búsqueda en ${sourceLabel(source)} pedida`);
    if (command) memory.set({ titleId: command.id, selected: [], detailId: "" });
  }
  async function prepare() {
    if (!chosen.length) return;
    const command = source === "all"
      ? await run("scraper.all.details", { items: chosen.map((item) => ({ source: String(item.source), url: sourceUrl(item) })) }, "Preparación pedida")
      : await run("scraper.details", { source, urls: chosen.map(sourceUrl) }, "Preparación pedida");
    if (command) memory.set({ detailId: command.id });
  }
  function openBatch() {
    patchListMemory(`noticias/preparadas:${userId}`, { batchId: detailCommand?.id, filter: "batch", open: "", search: "", source: "all" });
    go("preparadas");
  }
  function toggle(key: string) {
    memory.set((current) => ({ selected: current.selected.includes(key) ? current.selected.filter((item) => item !== key) : [...current.selected, key] }));
  }
  const allShown = visible.length > 0 && visible.every((item) => selected.includes(keyOf(item)));

  return (
    <section className="news-stack" aria-label="Titulares encontrados">
      <div className="toolbar">
        <select className="select" aria-label="Fuente" value={source} onChange={(event) => memory.set({ source: event.target.value, titleId: "", detailId: "", selected: [] })}>
          {SOURCE_OPTIONS.map((item) => <option key={item.key} value={item.key}>{item.key === "all" ? "Todas" : item.label}</option>)}
        </select>
        <button type="button" className="btn primary" disabled={searching || preparing} onClick={() => void searchTitles()}>
          <Icon name={searching ? "processing" : "search"} size={18} className={searching ? "spin" : ""} />{searching ? "Buscando…" : "Buscar"}
        </button>
        <button type="button" className="icon-btn" onClick={() => setFiltersOpen(true)} aria-label="Filtros y cantidad" title="Filtros"><Icon name="filter" /></button>
      </div>

      {preparing && <p className="note tone-progress row-note"><span><Icon name="processing" size={16} className="spin" /> Preparando {detailCommand?.payload && Array.isArray((detailCommand.payload as Record<string, unknown>).urls) ? ((detailCommand.payload as Record<string, unknown>).urls as unknown[]).length : chosen.length || ""} noticias: la PC descarga el texto y las imágenes.</span></p>}
      {prepDone && (
        <div className="note tone-ok row-note">
          <span><Icon name="success" size={16} /> {prepCount === 1 ? "1 noticia preparada." : `${prepCount} noticias preparadas.`}</span>
          <button type="button" className="btn primary" onClick={openBatch}>Ver las noticias que acabás de preparar<Icon name="next" size={18} /></button>
        </div>
      )}
      {detailCommand && !preparing && !prepDone && <p className="note tone-bad">No se pudieron preparar: {detailCommand.errorMessage ?? "error sin detalle"}. La selección sigue acá para reintentar.</p>}
      {titleCommand && !searching && !isTerminalSuccess(titleCommand) && <p className="note tone-bad">La búsqueda falló: {titleCommand.errorMessage ?? "error sin detalle"}.</p>}

      {titles.length > 0 && (
        <div className="list-head">
          <span className="list-caption">{visible.length === titles.length ? `${titles.length} titulares` : `${visible.length} de ${titles.length} titulares`}{source === "all" ? "" : ` · ${sourceLabel(source)}`}</span>
          <button type="button" className="btn ghost" onClick={() => memory.set({ selected: allShown ? selected.filter((key) => !visible.some((item) => keyOf(item) === key)) : [...new Set([...selected, ...visible.map(keyOf)])] })}>
            {allShown ? "Quitar selección" : "Seleccionar todos"}
          </button>
        </div>
      )}
      {searching && !titles.length ? <LoadingState text="Buscando titulares…" /> : visible.length ? (
        <ul className="news-list">
          {visible.map((item) => {
            const key = keyOf(item);
            const chips: Chip[] = [];
            if (prepared.has(sourceUrl(item))) chips.push({ text: "Ya preparada", tone: "info" });
            const info = history.get(articleKey(item)) ?? history.get(key);
            if (info && info.status !== "failed") chips.push({ text: ({ published: "Ya publicada", partial: "Publicada en parte", uncertain: "Sin confirmar", unknown: "Sin datos", in_progress: "Publicándose" })[info.status], tone: info.status === "published" ? "ok" : "warn" });
            return <NewsCard key={key} image={newsImage(item)} title={articleTitle(item)} source={sourceLabel(item.source)} date={articleAge(item)} chips={chips}
              selectable selected={selected.includes(key)} onToggle={() => toggle(key)} />;
          })}
        </ul>
      ) : (
        <EmptyState icon="search" title={titles.length ? "Ningún titular coincide con el filtro" : "Elegí una fuente y buscá titulares"} detail={titles.length ? undefined : "Los resultados aparecen acá; marcá los que sirvan y preparalos."} />
      )}

      {chosen.length > 0 && (
        <ContextBar>
          <span className="grow">{chosen.length === 1 ? "1 seleccionado" : `${chosen.length} seleccionados`}</span>
          <button type="button" className="icon-btn" aria-label="Quitar la selección" title="Quitar la selección" onClick={() => memory.set({ selected: [] })}><Icon name="close" /></button>
          <button type="button" className="btn primary" disabled={preparing || searching} onClick={() => void prepare()}>
            <Icon name="check" size={18} />{preparing ? "Preparando…" : `Preparar ${chosen.length}`}
          </button>
        </ContextBar>
      )}

      <Sheet open={filtersOpen} title="Filtros" onClose={() => setFiltersOpen(false)} footer={<button type="button" className="btn primary" onClick={() => setFiltersOpen(false)}>Listo</button>}>
        <label className="field"><span>Fuente</span>
          <select className="select" value={source} onChange={(event) => memory.set({ source: event.target.value, titleId: "", detailId: "", selected: [] })}>
            {SOURCE_OPTIONS.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
        </label>
        <label className="field"><span>{source === "all" ? "Máximo de titulares por fuente" : "Máximo de titulares"}</span>
          <input className="select" type="number" min={1} max={source === "all" ? 50 : 100} value={max} onChange={(event) => memory.set({ max: Math.max(1, Math.min(source === "all" ? 50 : 100, Number(event.target.value) || 1)) })} />
          <small>Se aplica en la próxima búsqueda.</small>
        </label>
        <div className="field"><span>Filtrar los resultados</span>
          <SearchField value={search} onChange={(next) => memory.set({ search: next })} placeholder="Título, texto o medio" label="Filtrar titulares" />
        </div>
      </Sheet>
    </section>
  );
}
