import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { InstagramQueue } from "../apps/web/src/features/instagram/instagram-queue.js";
import { parseCommandPayload, resourceKeyFor } from "../packages/contracts/src/index.js";

vi.mock("../apps/agent/src/config.js", () => ({ agentConfig: { r2: {} } }));

const row = { id: "k1", titulo: "Nota uno", fuente: "tn", caption: "Texto", imagenes: ["https://media.test/a.jpg"], media: "lista", estado: "en_cola", posicion: 1, puntaje: 90, categoria: "Salta",
  motivo: "Espera su turno", estimado: { desde: "2026-12-08T13:00:00-03:00", hasta: "2026-12-08T13:40:00-03:00" } };
const render = (news: unknown[], manager: unknown[] = [], extra = {}) => renderToStaticMarkup(createElement(InstagramQueue, { run: async () => null, snapshot: { payload: { news: { items: news, ...extra }, manager: { items: manager } } } }));

describe("Instagram queue", () => {
  it("shows both real queues, with a range for automatic posts and none for the Manager", () => {
    const html = render([row], [{ ...row, id: "m1", titulo: "Del Manager", estado: "espera_manual", estimado: null, motivo: "Solo se reintenta a mano: no sale sola", codigo: "rate_limited" }]);
    for (const text of ["1.º en la cola", "Nota uno", "puntaje 90", "Salta", "13:00", "13:40", "Del Manager", "no sale sola", "Espera a una persona", "Copiar", "Bajar imagen"]) expect(html).toContain(text);
    expect(html.split("Publicar a mano")).toHaveLength(3);
  });
  it("separates posts with a time from those that may expire first", () => {
    const html = render([row, { ...row, id: "k2", puede_vencer: true }, { ...row, id: "k3", estimado: null, puede_vencer: true }]);
    expect(html).toContain("<dt>Pueden vencer</dt><dd class=\"is-warn\">2</dd>");
    expect(html.split("Podría vencer antes de su turno")).toHaveLength(2);
    expect(html).toContain("Puede vencer sin salir");
    expect(render([row])).not.toContain("Podría vencer");
  });
  it("offers confirm and return only for a taken post, and nothing while it is publishing", () => {
    const taken = render([{ ...row, estado: "manual" }]);
    expect(taken).toContain("Ya la publiqué");
    expect(taken).toContain("Devolver al automático");
    expect(taken).not.toContain("Publicar a mano");
    expect(render([{ ...row, estado: "publicando" }])).not.toContain("<button disabled");
    expect(render([{ ...row, estado: "publicando" }])).not.toContain("Publicar a mano");
  });
  it("says when News is unreachable and hides with an older backend", () => {
    expect(render([], [], { error: "AutoPublicador sin conectar" })).toContain("sin conectar");
    expect(renderToStaticMarkup(createElement(InstagramQueue, { run: async () => null, snapshot: { payload: { unavailable: true } } }))).toBe("");
  });
  it("opens the note linked by the bot, or says it is no longer queued", () => {
    vi.stubGlobal("window", { location: { search: "?nota=k1" } });
    expect(render([row])).toContain('aria-current="true"');
    expect(render([{ ...row, id: "k2" }])).toContain("La nota del enlace no está en la cola");
    vi.unstubAllGlobals();
  });
  it("validates the command and sends it to the backend with its trace", async () => {
    expect(() => parseCommandPayload("instagram.manual", { origin: "otro", id: "k1", action: "tomar" })).toThrow();
    expect(() => parseCommandPayload("instagram.manual", { origin: "news", id: "../x", action: "tomar" })).toThrow();
    const payload = parseCommandPayload("instagram.manual", { origin: "news", id: "k1", action: "tomar" });
    expect(resourceKeyFor("instagram.manual", payload)).not.toBe(resourceKeyFor("instagram.pending.retry", { pendingId: "k1" }));
    const { executeCommand } = await import("../apps/agent/src/executors.js");
    const post = vi.fn(async () => ({ ok: true }));
    await executeCommand({ type: "instagram.manual", payload } as any, { post } as any, { progress: async () => undefined, traceId: "t1" } as any);
    expect(post).toHaveBeenCalledWith("/api/instagram/queue/news/k1", { action: "tomar", by: "Ops t1" }, 420000);
  });
});

import { etaText } from "../apps/web/src/features/instagram/instagram-eta.js";
describe("hora estimada de Instagram", () => {
  const now = new Date("2026-12-16T12:00:00-03:00");
  it("da una hora concreta y cuánto falta, con el rango en el detalle", () => {
    const eta = etaText({ estado: "en_cola", estimado: { desde: "2026-12-16T13:00:00-03:00", hasta: "2026-12-16T13:40:00-03:00" } }, now);
    expect(eta.text).toBe("Sale ~13:20 · en 1 h 20 min");
    expect(eta.detail).toBe("Entre las 13:00 y las 13:40.");
  });
  it("avisa cuando es mañana o puede vencer", () => {
    expect(etaText({ estado: "en_cola", estimado: { desde: "2026-12-17T09:00:00-03:00", hasta: "2026-12-17T09:00:00-03:00" } }, now).text).toBe("Sale mañana ~09:00 · en 21 h");
    expect(etaText({ estado: "en_cola", estimado: null, puede_vencer: true }, now)).toMatchObject({ text: "Puede vencer sin salir", tone: "warn" });
    expect(etaText({ estado: "manual" }, now).text).toBe("La publicás vos");
  });
});
