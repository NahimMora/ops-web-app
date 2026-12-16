import { useSession } from "../../../app/session";
import { useMemo, useRef, useState } from "react";
import type { CommandRecord } from "../../../../../../packages/contracts/src/index";
import { Icon } from "../../../components/Icon";
import { NewsCard, NewsThumb, type Chip } from "../../../components/news/NewsCard";
import { PublishSheet, type PublishChoice } from "../../../components/publishing/PublishSheet";
import { SearchField } from "../../../components/ui/SearchField";
import { EmptyState } from "../../../components/ui/States";
import { useListMemory } from "../../../lib/list-memory";
import { platformLabel } from "../../../lib/platforms";
import { articleAge, articleExcerpt, articleTitle, isActive, relativeAge, shortDate, type ContentItem, type RunCommand, type SnapshotMap } from "../../../ui";
import { newsImage } from "../news-identity";

const SHARE_ALLOWED = ["facebook", "instagram", "x", "whatsapp"];

function posts(payload: unknown): ContentItem[] {
  const list = Array.isArray(payload) ? payload : (payload as ContentItem | null)?.posts ?? (payload as ContentItem | null)?.items ?? [];
  return Array.isArray(list) ? list.filter((item) => item && typeof item === "object") : [];
}
const postId = (post: ContentItem) => String(post.id ?? post.url_wordpress ?? post.link ?? articleTitle(post));
const postUrl = (post: ContentItem) => String(post.url_wordpress ?? post.link ?? post.web_url ?? post.url ?? "");

type ShareInfo = { status: string; at: string; platforms: string[] };

/** Lo que se sabe de redistribuciones anteriores de cada post: el historial de comandos `wordpress.share` que llegó al panel. */
function shareHistory(commands: readonly CommandRecord[]): Map<string, ShareInfo> {
  const map = new Map<string, ShareInfo>();
  for (const command of [...commands].filter((item) => item.type === "wordpress.share").sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))) {
    const payload = command.payload as ContentItem;
    if (!payload?.post || typeof payload.post !== "object") continue;
    map.set(postId(payload.post), { status: command.status, at: String(command.updatedAt ?? command.createdAt), platforms: Array.isArray(payload.platforms) ? payload.platforms.map(String) : [] });
  }
  return map;
}

function shareChip(info: ShareInfo | undefined): Chip | null {
  if (!info) return null;
  if (["queued", "claimed", "running"].includes(info.status)) return { text: "Compartiéndose", tone: "progress" };
  if (info.status === "completed") return { text: `Compartida: ${info.platforms.map(platformLabel).join(", ")}`, tone: "ok" };
  if (info.status === "partial_success") return { text: "Compartida en parte", tone: "warn" };
  if (info.status === "completed_unverified" || info.status === "requires_attention") return { text: "Sin confirmar", tone: "warn" };
  return { text: "Falló al compartir", tone: "bad" };
}

/**
 * Publicadas: los últimos posts de WordPress (snapshot `wordpress.posts`, se actualiza solo cada 10 min). Ya están en la web:
 * desde acá solo se comparten en redes (`wordpress.share`, que vuelve a leer el post antes de publicar).
 */
export function Published({ commands, snapshots, run, open, setOpen: openKey }: { commands: CommandRecord[]; snapshots: SnapshotMap; run: RunCommand; open: string; setOpen(key: string): void }) {
  const snapshot = snapshots["wordpress.posts"];
  const all = useMemo(() => posts(snapshot?.payload), [snapshot?.payload]);
  const history = useMemo(() => shareHistory(commands), [commands]);
  const { userId } = useSession();
  const memory = useListMemory(`noticias/publicadas:${userId}`, { search: "", open: "", onlyUnshared: false });
  const { search, onlyUnshared } = memory.state;
  const [shareId, setShareId] = useState("");
  const [sharing, setSharing] = useState<ContentItem | null>(null);
  const [refreshId, setRefreshId] = useState("");
  const scrollBeforeOpen = useRef(0);

  const visible = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("es");
    return all.filter((post) => (!term || articleTitle(post).toLocaleLowerCase("es").includes(term)) && (!onlyUnshared || history.get(postId(post))?.status !== "completed"));
  }, [all, history, onlyUnshared, search]);
  const openPost = open ? all.find((post) => postId(post) === open) : undefined;
  const shareCommand = commands.find((command) => command.id === shareId);
  const refreshCommand = commands.find((command) => command.id === refreshId);
  const updated = snapshot?.updatedAt ? relativeAge(Date.parse(snapshot.updatedAt)) : "";

  function setOpen(key: string) {
    if (key && !open) scrollBeforeOpen.current = window.scrollY;
    openKey(key);
    if (!key) requestAnimationFrame(() => window.scrollTo(0, scrollBeforeOpen.current));
    else window.scrollTo(0, 0);
  }
  async function share(choice: PublishChoice) {
    if (!sharing) return;
    const command = await run("wordpress.share", { post: sharing, ...choice }, "Pedido para compartir enviado");
    if (command) setShareId(command.id);
  }
  async function refresh() {
    const command = await run("snapshot.refresh", { keys: ["wordpress.posts"] }, "Actualizando la lista de WordPress");
    if (command) setRefreshId(command.id);
  }

  return (
    <div className={`split${openPost ? " has-detail" : ""}`}>
      <section className="split-list news-stack" aria-label="Publicadas en WordPress">
        <div className="toolbar">
          <SearchField value={search} onChange={(next) => memory.set({ search: next })} placeholder="Buscar por título" label="Buscar en publicadas" />
          <button type="button" className={`btn${onlyUnshared ? " primary" : ""}`} aria-pressed={onlyUnshared} onClick={() => memory.set({ onlyUnshared: !onlyUnshared })}>
            <Icon name="filter" size={18} />Sin confirmar
          </button>
          <button type="button" className="icon-btn" disabled={isActive(refreshCommand)} onClick={() => void refresh()} aria-label="Actualizar la lista de WordPress" title="Actualizar">
            <Icon name="refresh" className={isActive(refreshCommand) ? "spin" : ""} />
          </button>
        </div>
        <p className="list-caption">{visible.length === all.length ? `${all.length} posts` : `${visible.length} de ${all.length} posts`}{updated && ` · lista actualizada ${updated.toLowerCase()}`}</p>
        {visible.length ? (
          <ul className="news-list">
            {visible.map((post) => {
              const key = postId(post);
              const chip = shareChip(history.get(key));
              return <NewsCard key={key} image={newsImage(post)} title={articleTitle(post)} source="HolaSalta" date={articleAge(post)} chips={chip ? [chip] : []} active={open === key} onOpen={() => setOpen(key)} />;
            })}
          </ul>
        ) : (
          <EmptyState icon="web" title={all.length ? "Ningún post coincide" : "Todavía no llegó la lista de WordPress"} detail={all.length ? undefined : "La PC la manda cada 10 minutos. Podés pedirla ahora con Actualizar."} />
        )}
      </section>
      {openPost && (
        <section className="split-detail">
          <article className="editor" aria-label="Post publicado">
            <div className="editor-top">
              <button type="button" className="btn ghost" onClick={() => setOpen("")}><Icon name="back" size={18} />Volver</button>
              <span className="grow" />
              {postUrl(openPost) && <a className="btn ghost" href={postUrl(openPost)} target="_blank" rel="noreferrer"><Icon name="external" size={18} />Ver en la web</a>}
            </div>
            <NewsThumb hero src={newsImage(openPost)} label="HolaSalta" />
            <h2 className="detail-title">{articleTitle(openPost)}</h2>
            <p className="news-card-meta"><span>{articleAge(openPost)}</span></p>
            {articleExcerpt(openPost) && <p className="detail-text">{articleExcerpt(openPost).replace(/<[^>]+>/g, "")}</p>}
            <section className="field"><span>Compartido desde Ops</span>
              {history.get(open) ? <p className="detail-text">{shareChip(history.get(open))?.text} · {shortDate(history.get(open)!.at)}</p> : <small>Sin datos en el historial reciente del panel.</small>}
            </section>
            <div className="editor-actions">
              <button type="button" className="btn primary" disabled={["queued", "claimed", "running"].includes(history.get(open)?.status ?? "")} onClick={() => { setShareId(""); setSharing(openPost); }}><Icon name="publish" size={18} />Compartir en redes</button>
            </div>
          </article>
        </section>
      )}
      {sharing && <PublishSheet open title="Compartir en redes" pieces={sharing ? [articleTitle(sharing)] : []} allowed={SHARE_ALLOWED}
        warnings={sharing && history.get(postId(sharing)) ? [`Ya se pidió compartir este post (${shareChip(history.get(postId(sharing)))?.text.toLowerCase()}). Sin "Volver a publicar" no se repite donde ya salió.`] : []}
        initialPlatforms={["instagram", "facebook"]} snapshots={snapshots} run={run} command={shareCommand} onClose={() => setSharing(null)} onConfirm={share} />}
    </div>
  );
}
