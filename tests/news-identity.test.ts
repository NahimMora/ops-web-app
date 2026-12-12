import { describe, expect, it } from "vitest";
import { filterPrepared, isWordpressImport, latestBatch, newsImage, newsKind, publishHistory } from "../apps/web/src/features/news/news-identity.js";

// Formas reales (anonimizadas) de Noticias_completas.json y de /api/wordpress/posts.
const editorial = (n: number, extra: Record<string, unknown> = {}) => ({
  titulo: `Nota editorial ${n}`, extracto: "Extracto", url: `https://medio.example/nota-${n}`, source: "nuevodiariodesalta",
  imagen: `C:\\HolaSalta\\WebApp_HolaSalta\\backend\\data\\fotos\\nota_${n}.jpg`,
  imagen_optimizada: `C:\\HolaSalta\\WebApp_HolaSalta\\backend\\data\\fotos\\nota_${n}_opt.jpg`,
  imagenes_url: `['https://medio.example/wp-content/uploads/foto-${n}.jpg', 'https://medio.example/otra.jpg']`,
  parrafos: ["Uno", "Dos"], ...extra,
});
const imported = (n: number) => ({
  wordpress_post_id: 1000 + n, wordpress_imported: true, titulo: `Post ${n}`, extracto: "", parrafos: ["x"], content_html: "<p>x</p>",
  url_wordpress: `https://holasalta.example/post-${n}`, web_url: `https://holasalta.example/post-${n}`, link: `https://holasalta.example/post-${n}`,
  imagen: `https://holasalta.example/wp-content/uploads/${n}.jpg`, source: "web",
});
const cmd = (over: Record<string, any>) => ({ id: "c", type: "news.publish", status: "completed", payload: {}, createdAt: "2026-12-12T10:00:00Z", updatedAt: "2026-12-12T10:05:00Z", ...over }) as any;

describe("origen de una pieza", () => {
  it("reconoce las importaciones de WordPress con la misma regla del Manager", () => {
    expect(isWordpressImport(imported(1))).toBe(true);
    expect(isWordpressImport({ source: "web", url_wordpress: "https://h/x", content_html: "" })).toBe(true);
    expect(isWordpressImport({ source: "web", web_url: "https://h/x" })).toBe(false); // nota publicada sin contenido importado
    expect(isWordpressImport(editorial(1))).toBe(false);
    expect(newsKind(imported(2))).toBe("wordpress_import");
  });

  it("Preparadas por defecto no muestra las 200 importadas", () => {
    const store = [...Array.from({ length: 200 }, (_, i) => imported(i)), ...Array.from({ length: 31 }, (_, i) => editorial(i))];
    expect(filterPrepared(store, "pending")).toHaveLength(0);
    expect(filterPrepared(store, "unknown")).toHaveLength(31);
    expect(filterPrepared(store, "imports")).toHaveLength(200);
  });
});

describe("imagen mostrable", () => {
  it("nunca devuelve rutas locales de Windows y lee imagenes_url aunque venga como texto de lista", () => {
    expect(newsImage(editorial(3))).toBe("https://medio.example/wp-content/uploads/foto-3.jpg");
    expect(newsImage({ imagen: "C:\\fotos\\a.jpg", imagen_optimizada: "C:\\fotos\\b.jpg" })).toBe("");
  });
  it("prefiere la vista previa de R2 y acepta listas reales", () => {
    expect(newsImage(editorial(4, { preview_image_url: "https://media.example/og/p.jpg" }))).toBe("https://media.example/og/p.jpg");
    expect(newsImage({ imagenes_url: ["https://a.example/1.jpg"] })).toBe("https://a.example/1.jpg");
    expect(newsImage(imported(5))).toBe("https://holasalta.example/wp-content/uploads/5.jpg");
    expect(newsImage({ id: 9, titulo: "Post sin imagen", imagen: null })).toBe("");
  });
});

describe("tanda recién preparada", () => {
  it("toma las identidades reales del último scraper.details terminado", () => {
    const commands = [
      cmd({ id: "viejo", type: "scraper.details", updatedAt: "2026-12-12T08:00:00Z", result: { articles: [editorial(1)] } }),
      cmd({ id: "nuevo", type: "scraper.all.details", updatedAt: "2026-12-12T09:00:00Z", result: { articles: [editorial(7), editorial(8)] } }),
      cmd({ id: "corriendo", type: "scraper.details", status: "running", updatedAt: "2026-12-12T09:30:00Z", result: null }),
    ];
    const batch = latestBatch(commands)!;
    expect(batch.commandId).toBe("nuevo");
    expect(batch.keys).toEqual(["https://medio.example/nota-7", "https://medio.example/nota-8"]);
    const store = [...Array.from({ length: 100 }, (_, i) => imported(i)), ...Array.from({ length: 10 }, (_, i) => editorial(i))];
    expect(filterPrepared(store, "batch", batch.keys).map((item) => item.titulo)).toEqual(["Nota editorial 7", "Nota editorial 8"]);
  });
  it("sin tanda terminada devuelve null", () => {
    expect(latestBatch([cmd({ type: "scraper.details", status: "failed" })])).toBeNull();
  });
});

describe("historial de publicación por pieza", () => {
  it("solo afirma lo que dice el historial de comandos y gana el más reciente", () => {
    const history = publishHistory([
      cmd({ id: "a", status: "failed", createdAt: "2026-12-12T08:00:00Z", payload: { platforms: ["web"], directNewsItems: [editorial(1)] } }),
      cmd({ id: "b", result: { items: [{ news_index: 0, platform_results: { web: { status: "success" }, instagram: { status: "failed" } } }] }, status: "partial_success", createdAt: "2026-12-12T09:00:00Z", payload: { platforms: ["web", "instagram"], directNewsItems: [editorial(1)] } }),
      cmd({ id: "c", status: "running", createdAt: "2026-12-12T09:30:00Z", payload: { platforms: ["web"], directNewsItems: [editorial(2)] } }),
    ]);
    expect(history.get("https://medio.example/nota-1")?.status).toBe("partial");
    expect(history.get("https://medio.example/nota-2")?.status).toBe("in_progress");
    expect(history.has("https://medio.example/nota-3")).toBe(false);
  });
});

it("separa por índice real, mantiene parciales y nunca proyecta el resumen del lote", () => {
  const items = [1,2,3,4].map(n => editorial(n));
  const history = publishHistory([cmd({
    payload: { directNewsItems: items, platforms: ["web","instagram"] },
    result: { summary: { web: { status: "success" } }, items: [
      { news_index: 2, platform_results: { web: { status: "failed" }, instagram: { status: "skipped" } } },
      { news_index: 0, platform_results: { web: { status: "success" }, instagram: { status: "success" } } },
      { news_index: 1, platform_results: { web: { status: "success" }, instagram: { status: "partial_success" } } },
    ] },
  })]);
  expect(items.map(item => history.get(item.url)?.status)).toEqual(["published","partial","failed","unknown"]);
  expect(filterPrepared(items, "pending", [], history)).toEqual(items.slice(1,3));
  expect(filterPrepared(items, "unknown", [], history)).toEqual([items[3]]);
  expect(filterPrepared([...items, imported(2)], "published", [], history)).toEqual([items[0]]);
  expect(filterPrepared([editorial(7,{url_wordpress:"https://example.test/post"})], "published")).toHaveLength(1);
});

it("un envío posterior solo actualiza los destinos solicitados", () => {
  const note = editorial(2);
  const command = (platform: string, status: string) => cmd({payload:{directNewsItems:[note], platforms:[platform]}, result:{summary:{[platform]:{status}}}});
  const history = publishHistory([command("web","success"), command("facebook","failed")]);
  expect(history.get(note.url)?.status).toBe("partial");
  expect(publishHistory([command("web","success"),command("instagram","unverified")]).get(note.url)?.status).toBe("uncertain");
});
