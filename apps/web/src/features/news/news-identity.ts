// Identidad, origen e imagen de una pieza de Noticias. Funciones puras, probadas con las formas reales de los datos
// (Noticias_completas.json del Manager y /api/wordpress/posts). Ver continuar-codex.md §2.
import type { CommandRecord } from "../../../../../packages/contracts/src/index";
import { classifyEntry, type DestStatus } from "../../lib/results";
import { isSuspended } from "../../lib/platforms";
import { articleKey } from "./prepared-drafts";

type Item = Record<string, any>;

/** Misma regla que `is_wordpress_import()` del Manager (pipeline/editorial/identity.py). */
export function isWordpressImport(item: Item): boolean {
  const source = String(item.source || item.fuente || "").trim().toLowerCase();
  return Boolean(
    item.wordpress_imported
    || item.wordpress_post_id
    || (["web", "wordpress"].includes(source) && (item.url_wordpress || item.web_url) && item.content_html != null),
  );
}

export { newsImage } from "../../lib/news-image";

export type NewsKind = "editorial" | "wordpress_import";
export const newsKind = (item: Item): NewsKind => (isWordpressImport(item) ? "wordpress_import" : "editorial");

const PREPARE_TYPES = new Set(["scraper.details", "scraper.all.details"]);
const DONE = new Set(["completed", "partial_success", "completed_unverified"]);

/** La última tanda preparada: identidades reales devueltas por el comando (`result.articles`). */
export function latestBatch(commands: readonly CommandRecord[]): { commandId: string; at: string; keys: string[] } | null {
  const command = commands
    .filter((item) => PREPARE_TYPES.has(item.type) && DONE.has(item.status) && Array.isArray((item.result as Item)?.articles) && (item.result as Item).articles.length)
    .sort((a, b) => String(b.updatedAt ?? b.createdAt).localeCompare(String(a.updatedAt ?? a.createdAt)))[0];
  const articles = (command?.result as Item | undefined)?.articles;
  if (!command || !Array.isArray(articles)) return null;
  const keys = articles.filter((entry) => entry && typeof entry === "object").map((entry) => articleKey(entry)).filter(Boolean);
  return keys.length ? { commandId: command.id, at: String(command.updatedAt ?? command.createdAt), keys } : null;
}

export type PublishInfo = {
  status: "published" | "partial" | "failed" | "in_progress" | "uncertain" | "unknown";
  at: string;
  platforms: string[];
  destinations: Record<string, DestStatus>;
};

function publicationStatus(destinations: PublishInfo["destinations"]): PublishInfo["status"] {
  const states = Object.values(destinations);
  if (states.includes("pending")) return "in_progress";
  if (states.includes("uncertain")) return "uncertain";
  if (states.includes("partial")) return "partial";
  if (!states.length || states.includes("unknown")) return states.some((state) => ["confirmed", "duplicate", "failed"].includes(state)) ? "uncertain" : "unknown";
  const success = states.filter((state) => state === "confirmed" || state === "duplicate").length;
  if (success === states.length) return "published";
  if (success) return "partial";
  return states.includes("failed") ? "failed" : "unknown";
}

// En modo directo Manager enumera direct_news_items desde cero antes de distribuirlos.
// El orden de respuesta y el resumen global no identifican el resultado de una pieza.
export function publishHistory(commands: readonly CommandRecord[]): Map<string, PublishInfo> {
  const map = new Map<string, PublishInfo>();
  const ordered = commands.filter((c) => c.type === "news.publish")
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  for (const command of ordered) {
    const payload = command.payload as Item;
    const items = payload?.directNewsItems;
    if (!Array.isArray(items) || !Array.isArray(payload.platforms)) continue;
    const result = command.result as Item | null;
    const rows: Item[] = Array.isArray(result?.items) ? result.items : [];
    const active = ["queued", "claimed", "running"].includes(command.status);
    const uncertain = ["completed_unverified", "requires_attention", "waiting_manual_retry"].includes(command.status);
    items.forEach((item, index) => {
      if (!item || typeof item !== "object") return;
      const key = articleKey(item);
      if (!key) return;
      const matches = rows.filter((row) => row?.news_index === index);
      const individual = matches.length === 1 ? matches[0]?.platform_results : undefined;
      const entries = individual ?? (items.length === 1 && !rows.length ? result?.summary : undefined);
      const destinations = { ...map.get(key)?.destinations };
      for (const platform of payload.platforms) {
        if (isSuspended(platform)) continue;
        const entry = entries?.[platform];
        const state = classifyEntry(platform, platform, entry).status;
        destinations[platform] = active ? "pending" : state === "unknown" && uncertain ? "uncertain" : state;
      }
      map.set(key, { status: publicationStatus(destinations), destinations, platforms: Object.keys(destinations), at: command.updatedAt ?? command.createdAt });
    });
  }
  return map;
}

export type PreparedFilter = "batch" | "pending" | "unknown" | "published" | "imports";

export function preparedStatus(item: Item, history: ReadonlyMap<string, PublishInfo>): PublishInfo["status"] {
  const info = history.get(articleKey(item));
  if (info) return info.status;
  // Una URL de la fuente no es prueba de publicación en nuestro WordPress.
  return [item.url_wordpress, item.web_url, item.wordpress_url].some((url) => /^https?:\/\//i.test(String(url))) ? "published" : "unknown";
}

export function filterPrepared(items: readonly Item[], filter: PreparedFilter, batchKeys: readonly string[] = [], history: ReadonlyMap<string, PublishInfo> = new Map()): Item[] {
  if (filter === "imports") return items.filter(isWordpressImport);
  const editorial = items.filter((item) => !isWordpressImport(item));
  if (filter === "batch") {
    const wanted = new Set(batchKeys);
    return editorial.filter((item) => wanted.has(articleKey(item)));
  }
  return editorial.filter((item) => {
    const status = preparedStatus(item, history);
    return filter === "pending" ? status !== "published" && status !== "unknown" : status === filter;
  });
}

// ── 16/12: orden, cruce con la web y estado sin "Sin datos" ──────────────────────────────────────────────────────────

/** Momento de la pieza para ordenar (más nueva arriba): cuándo se preparó o, si no, cuándo se publicó en la fuente. */
export function newsTime(item: Item): number {
  for (const value of [item.fecha_scraping, item.prepared_at, item.fecha_publicacion, item.published_at, item.date, item.fecha, item.fecha_hora]) {
    const time = Date.parse(String(value ?? ""));
    if (Number.isFinite(time)) return time;
  }
  return 0;
}
export function newestFirst<T extends Item>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => newsTime(b) - newsTime(a));
}

const normTitle = (value: unknown) => String(value ?? "").replace(/<[^>]+>/g, "").normalize("NFD").replace(/[̀-ͯ]/g, "")
  .toLowerCase().replace(/&[a-z#0-9]+;/g, " ").replace(/[^a-z0-9ñ ]+/g, " ").replace(/\s+/g, " ").trim();
const postTitle = (post: Item) => (typeof post.title === "object" ? post.title?.rendered : post.title) ?? post.titulo ?? "";
const postLink = (post: Item) => String(post.url_wordpress ?? post.link ?? post.web_url ?? post.url ?? "");

/** Lo publicado en la web (snapshot `wordpress.posts`, los últimos posts): títulos normalizados y enlaces. */
export type WebIndex = { titles: Map<string, string>; urls: Set<string> };
export function webIndex(payload: unknown): WebIndex {
  const list = Array.isArray(payload) ? payload : (payload as Item | null)?.posts ?? (payload as Item | null)?.items ?? [];
  const titles = new Map<string, string>(); const urls = new Set<string>();
  for (const post of Array.isArray(list) ? list : []) {
    if (!post || typeof post !== "object") continue;
    const title = normTitle(postTitle(post));
    if (title.length >= 20) titles.set(title, postLink(post));
    if (postLink(post)) urls.add(postLink(post).replace(/\/$/, ""));
  }
  return { titles, urls };
}

/** Enlace del post de la web que corresponde a la pieza (mismo enlace o mismo título), o "". */
export function webMatch(item: Item, index: WebIndex): string {
  for (const url of [item.url_wordpress, item.web_url, item.wordpress_url]) {
    const clean = String(url ?? "").replace(/\/$/, "");
    if (clean && index.urls.has(clean)) return clean;
  }
  for (const title of [item.titulo_publicado, item.titulo, item.title]) {
    const found = index.titles.get(normTitle(title));
    if (found !== undefined) return found || "web";
  }
  return "";
}

export type NewsState = "published" | "partial" | "failed" | "in_progress" | "uncertain" | "not_published";
/**
 * Estado de una preparada: el historial de publicaciones del panel manda; si no hay, se busca en la web. Lo que no aparece en
 * ninguno de los dos se muestra como "No figura publicada" (antes "Sin datos": la nota se preparó y nadie la publicó desde el
 * panel en los últimos días, o salió por el automático con otro título).
 */
export function newsState(item: Item, history: ReadonlyMap<string, PublishInfo>, web: WebIndex): NewsState {
  const info = history.get(articleKey(item));
  if (info && info.status !== "unknown") return info.status;
  return webMatch(item, web) ? "published" : "not_published";
}
