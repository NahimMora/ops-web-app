// Identidad, origen e imagen de una pieza de Noticias. Funciones puras, probadas con las formas reales de los datos
// (Noticias_completas.json del Manager y /api/wordpress/posts). Ver continuar-codex.md §2.
import type { CommandRecord } from "../../../../../packages/contracts/src/index";
import { articleKey } from "./prepared-drafts";

type Item = Record<string, any>;

/** Misma regla que `is_wordpress_import()` del Manager (pipeline/editorial/identity.py). */
export function isWordpressImport(item: Item): boolean {
  const source = String(item.source ?? item.fuente ?? "").trim().toLowerCase();
  return Boolean(
    item.wordpress_imported
    || item.wordpress_post_id
    || (["web", "wordpress"].includes(source) && (item.url_wordpress || item.web_url) && item.content_html !== undefined),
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
    .filter((item) => PREPARE_TYPES.has(item.type) && DONE.has(item.status))
    .sort((a, b) => String(b.updatedAt ?? b.createdAt).localeCompare(String(a.updatedAt ?? a.createdAt)))[0];
  const articles = (command?.result as Item | undefined)?.articles;
  if (!command || !Array.isArray(articles)) return null;
  const keys = articles.filter((entry) => entry && typeof entry === "object").map((entry) => articleKey(entry)).filter(Boolean);
  return keys.length ? { commandId: command.id, at: String(command.updatedAt ?? command.createdAt), keys } : null;
}

export type PublishInfo = { status: "published" | "partial" | "failed" | "in_progress" | "uncertain"; at: string; platforms: string[] };

/**
 * Qué se sabe de publicaciones anteriores de cada pieza, solo por el historial de comandos `news.publish` que llegó al panel
 * (el Manager no marca la nota guardada cuando Ops publica en modo directo). Sin datos → la pieza no aparece en el mapa.
 */
export function publishHistory(commands: readonly CommandRecord[]): Map<string, PublishInfo> {
  const map = new Map<string, PublishInfo>();
  const ordered = [...commands].filter((command) => command.type === "news.publish")
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  for (const command of ordered) {
    const items = (command.payload as Item)?.directNewsItems;
    if (!Array.isArray(items)) continue;
    const status: PublishInfo["status"] = ["queued", "claimed", "running"].includes(command.status) ? "in_progress"
      : command.status === "completed" ? "published"
        : command.status === "partial_success" ? "partial"
          : command.status === "completed_unverified" || command.status === "requires_attention" ? "uncertain" : "failed";
    const platforms = Array.isArray((command.payload as Item)?.platforms) ? (command.payload as Item).platforms.map(String) : [];
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const key = articleKey(item);
      if (key) map.set(key, { status, at: String(command.updatedAt ?? command.createdAt), platforms });
    }
  }
  return map;
}

export type PreparedFilter = "batch" | "pending" | "imports";

/** Piezas de `news.current` según el filtro. "pending" = editoriales (nunca las importadas de WordPress). */
export function filterPrepared(items: readonly Item[], filter: PreparedFilter, batchKeys: readonly string[] = []): Item[] {
  if (filter === "imports") return items.filter(isWordpressImport);
  const editorial = items.filter((item) => !isWordpressImport(item));
  if (filter === "batch") {
    const wanted = new Set(batchKeys);
    return editorial.filter((item) => wanted.has(articleKey(item)));
  }
  return editorial;
}
