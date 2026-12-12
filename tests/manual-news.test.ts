import { describe, expect, it } from "vitest";
import { commandPayloadSchemas } from "../packages/contracts/src/index.js";
import { buildManualNewsItem, createManualNewsDraft, MANUAL_NEWS_CATEGORIES, validateManualNewsDraft } from "../apps/web/src/features/news/manual-news.js";

const validDraft = {
  sourceId: "db266901-ab02-4a8c-930d-cba463fc1b68",
  title: "Una noticia creada desde el panel",
  body: "Primer párrafo de la noticia.\n\nSegundo párrafo con más información.",
  image: "https://example.com/noticia.jpg",
  category: "Salta",
  aiRewrite: false,
};

describe("manual news publication", () => {
  it("builds the legacy-compatible editorial shape used by the publishing pipeline", () => {
    const item = buildManualNewsItem(validDraft);

    expect(item).toMatchObject({
      titulo: validDraft.title,
      contenido: validDraft.body,
      noticia: validDraft.body,
      parrafos: ["Primer párrafo de la noticia.", "Segundo párrafo con más información."],
      imagen: validDraft.image,
      imagen_url: validDraft.image,
      imagenes_url: [validDraft.image],
      categoria: "Salta",
      source: "Redacción HolaSalta",
      fuente: "Redacción HolaSalta",
      source_id: `manual-${validDraft.sourceId}`,
      origen: "manual",
      es_manual: true,
      manual_override: true,
    });
    expect(item.extracto).toBe("Primer párrafo de la noticia. Segundo párrafo con más información.");
  });

  it("sends new notes through the AI pass by default and skips it only when turned off", () => {
    expect(createManualNewsDraft().aiRewrite).toBe(true);
    expect(buildManualNewsItem({ ...validDraft, aiRewrite: true }).manual_override).toBe(false);
    expect(buildManualNewsItem({ ...validDraft, aiRewrite: false }).manual_override).toBe(true);
  });

  it("validates required editorial fields and rejects non-http image values", () => {
    expect(validateManualNewsDraft(validDraft)).toBeNull();
    expect(validateManualNewsDraft({ ...validDraft, title: "" })).toMatch(/título/i);
    expect(validateManualNewsDraft({ ...validDraft, image: "data:image/png;base64,abc" })).toMatch(/URL http/i);
  });

  it("supports automatic category defaults and always stamps the newsroom source", () => {
    const item = buildManualNewsItem({ ...validDraft, category: "" });
    expect(item.categoria).toBeUndefined();
    expect(item.source).toBe("Redacción HolaSalta");
    expect(item.fuente).toBe("Redacción HolaSalta");
    expect(validateManualNewsDraft({ ...validDraft, category: "" })).toBeNull();
    expect(MANUAL_NEWS_CATEGORIES).toEqual(["Salta", "Policiales", "Nacionales", "Deportes", "Espectáculos", "Internacionales", "¿Sabías que?", "Columnas"]);
  });

  it("is accepted as a direct news item by the existing multichannel command", () => {
    expect(commandPayloadSchemas["news.publish"].safeParse({
      selectedIndices: [],
      directNewsItems: [buildManualNewsItem(validDraft)],
      platforms: ["web", "instagram", "facebook"],
      whatsappGroups: [],
      whatsappGroupSet: null,
      instagramEmojis: true,
    }).success).toBe(true);
  });
});
