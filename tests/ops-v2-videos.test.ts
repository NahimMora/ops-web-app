import { describe, expect, it, vi } from "vitest";
import { alreadyListed, buildIntake, parseSourceUrls, pendingIntakes, type IntakeInput } from "../apps/web/src/features/videos/video-intake.js";
import { clearUserDrafts, countUserDrafts, editField, loadDraft, markSaved, reconcileField, saveDraft, fieldValue, isDirty } from "../apps/web/src/lib/drafts.js";

vi.mock("../apps/agent/src/config.js", () => ({ agentConfig: { r2: {} } }));
const { executeCommand } = await import("../apps/agent/src/executors.js");

const base: IntakeInput = { text: "", title: "", caption: "", quality: "normal", textMode: "auto", action: "process", platforms: ["instagram", "facebook"], whatsappGroups: [], whatsappGroupSet: null };
const X1 = "https://x.com/cuenta/status/111";
const X2 = "https://twitter.com/otra/status/222";

describe("alta de videos: un solo campo", () => {
  it("acepta una URL, varias por linea, separadas por espacios y sin esquema", () => {
    expect(parseSourceUrls(X1).urls).toEqual([X1]);
    expect(parseSourceUrls(`${X1}\n${X2}\n`).urls).toHaveLength(2);
    expect(parseSourceUrls(`${X1} ${X2}`).urls).toHaveLength(2);
    expect(parseSourceUrls("youtu.be/abc123").urls).toEqual(["https://youtu.be/abc123"]);
    const mixed = parseSourceUrls(`${X1}\nhola que tal\n${X1}`);
    expect(mixed.urls).toEqual([X1]);
    expect(mixed.invalid).toEqual(["hola", "que", "tal"]);
    expect(mixed.duplicates).toBe(1);
  });

  it("una URL sin texto propio usa el lote (el camino que ya funciona) y manda textMode tal cual", () => {
    for (const textMode of ["auto", "disabled"] as const) {
      const built = buildIntake({ ...base, text: X1, textMode });
      expect(built).toMatchObject({ ok: true, type: "xvideo.batch.create", count: 1 });
      expect((built as any).payload).toMatchObject({ sourceUrls: [X1], textMode, action: "process", platforms: [] });
    }
  });

  it("texto definitivo propio exige escribirlo; el contexto viaja solo con IA y con un solo enlace", () => {
    expect(buildIntake({ ...base, text: X1, textMode: "manual" })).toMatchObject({ ok: false });
    expect(buildIntake({ ...base, text: X1, textMode: "manual", title: "Titulo" })).toMatchObject({ ok: true, type: "xvideo.create_url" });
    const withContext = buildIntake({ ...base, text: X1, textMode: "auto", editorialContext: "  Vecinos reclaman agua  " });
    expect(withContext).toMatchObject({ ok: true, type: "xvideo.create_url", payload: { sourceUrl: X1, editorialContext: "Vecinos reclaman agua", textMode: "auto" } });
    expect((withContext as any).payload.title).toBeUndefined();
    // Sin IA, el contexto no se manda (no tendría quién lo lea).
    const noAi = buildIntake({ ...base, text: X1, textMode: "disabled", editorialContext: "algo" });
    expect((noAi as any).payload.editorialContext).toBeUndefined();
    expect(buildIntake({ ...base, text: `${X1}
https://x.com/b/status/2`, textMode: "auto", editorialContext: "algo" })).toMatchObject({ ok: false });
  });

  it("muestra antes de enviar los enlaces repetidos y los que ya están en la lista", () => {
    const parsed = parseSourceUrls(`${X1} ${X1} hola`);
    expect(parsed.duplicateUrls).toEqual([X1]);
    expect(parsed.invalid).toEqual(["hola"]);
    expect(alreadyListed([X1, "https://x.com/otro/status/9"], [{ source_url: X1.replace("x.com", "twitter.com") + "/video/1" }])).toEqual([X1]);
  });

  it("con titulo o texto propio usa el comando individual y NO envia campos vacios como ediciones", () => {
    const soloTitulo = buildIntake({ ...base, text: X1, title: "  Mi titulo  " }) as any;
    expect(soloTitulo.type).toBe("xvideo.create_url");
    expect(soloTitulo.payload).toEqual({ sourceUrl: X1, quality: "normal", textMode: "auto", title: "Mi titulo" });
    const soloTexto = buildIntake({ ...base, text: X1, caption: "Texto para redes" }) as any;
    expect(soloTexto.payload).not.toHaveProperty("title");
    expect(soloTexto.payload.caption).toBe("Texto para redes");
    const vacios = buildIntake({ ...base, text: X1, title: "   ", caption: "" }) as any;
    expect(vacios.type).toBe("xvideo.batch.create");
  });

  it("titulo propio con varias URLs se rechaza en vez de aplicarlo a todos", () => {
    expect(buildIntake({ ...base, text: `${X1}\n${X2}`, title: "Uno" })).toMatchObject({ ok: false });
  });

  it("procesar y publicar exige destinos, saca X y exige grupos si hay WhatsApp", () => {
    expect(buildIntake({ ...base, text: X1, action: "publish", platforms: ["x"] })).toMatchObject({ ok: false });
    const sinGrupos = buildIntake({ ...base, text: X1, action: "publish", platforms: ["whatsapp"] });
    expect(sinGrupos).toMatchObject({ ok: false });
    const ok = buildIntake({ ...base, text: `${X1}\n${X2}`, action: "publish", platforms: ["instagram", "x"] }) as any;
    expect(ok.ok).toBe(true);
    expect(ok.publishes).toBe(true);
    expect(ok.payload.platforms).toEqual(["instagram"]);
  });

  it("los pedidos aceptados que esperan turno se listan para que no parezcan perdidos", () => {
    const rows = pendingIntakes([
      { id: "a", type: "xvideo.batch.create", status: "running", createdAt: "2026-12-12T10:00:00Z", payload: { sourceUrls: ["u1", "u2"] }, progressPercent: 30 },
      { id: "b", type: "xvideo.create_url", status: "queued", createdAt: "2026-12-12T10:05:00Z", payload: {} },
      { id: "c", type: "xvideo.publish", status: "queued", createdAt: "2026-12-12T10:06:00Z" },
      { id: "d", type: "xvideo.batch.create", status: "completed", createdAt: "2026-12-12T09:00:00Z" },
    ]);
    expect(rows.map((row) => row.id)).toEqual(["b", "a"]);
    expect(rows[0].waiting).toBe(true);
    expect(rows[1].count).toBe(2);
  });
});

describe("borradores: reconciliacion con el polling", () => {
  it("sin edicion local muestra el valor nuevo del servidor", () => {
    const { state, conflict } = reconcileField({ base: "viejo", draft: null }, "nuevo");
    expect(fieldValue(state)).toBe("nuevo");
    expect(conflict).toBe(false);
  });
  it("con edicion local la protege frente al polling y avisa conflicto si el servidor cambio", () => {
    const editado = editField({ base: "viejo", draft: null }, "lo que escribi");
    expect(reconcileField(editado, "viejo")).toMatchObject({ conflict: false });
    expect(fieldValue(reconcileField(editado, "viejo").state)).toBe("lo que escribi");
    const choque = reconcileField(editado, "cambio externo");
    expect(choque.conflict).toBe(true);
    expect(fieldValue(choque.state)).toBe("lo que escribi");
  });
  it("si el servidor ya tiene lo mismo que escribi, queda saldado", () => {
    const editado = editField({ base: "a", draft: null }, "b");
    const { state, conflict } = reconcileField(editado, "b");
    expect(conflict).toBe(false);
    expect(isDirty(state)).toBe(false);
  });
  it("un guardado correcto pasa a ser la base; si se siguio escribiendo se conserva", () => {
    expect(isDirty(markSaved(editField({ base: "a", draft: null }, "b"), "b"))).toBe(false);
    expect(fieldValue(markSaved(editField({ base: "a", draft: null }, "bc"), "b"))).toBe("bc");
  });
  it("un guardado fallido no toca el borrador (no se llama markSaved)", () => {
    const editado = editField({ base: "a", draft: null }, "b");
    expect(isDirty(editado)).toBe(true);
  });
});

describe("borradores locales por cuenta", () => {
  const memory = () => { const m = new Map<string, string>(); return { get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() } as Storage; };
  it("guarda, restaura, aisla por cuenta y se limpia al cerrar sesion", () => {
    const store = memory();
    saveDraft("u1", "video", "j1", { base: { title: "a" }, values: { title: "b" }, at: 1 }, store);
    saveDraft("u2", "video", "j1", { base: { title: "a" }, values: { title: "z" }, at: 1 }, store);
    expect(loadDraft("u1", "video", "j1", store)?.values.title).toBe("b");
    expect(loadDraft("u1", "video", "j2", store)).toBeNull();
    expect(countUserDrafts("u1", store)).toBe(1);
    clearUserDrafts("u1", store);
    expect(loadDraft("u1", "video", "j1", store)).toBeNull();
    expect(loadDraft("u2", "video", "j1", store)?.values.title).toBe("z");
  });
});

describe("agente: el modo de texto llega al motor sin cambiar su semantica", () => {
  const ctx = { progress: async () => undefined, traceId: "t", sideEffect: async () => undefined } as any;
  it.each(["auto", "manual", "disabled"])("xvideo.create_url envia text_mode=%s y solo lo escrito por la persona", async (mode) => {
    vi.useFakeTimers();
    let sent: FormData | null = null;
    const form = vi.fn(async (_path: string, body: FormData) => { sent = body; return { job_id: "j1" }; });
    const get = vi.fn(async () => ({ job_id: "j1", status: "failed" }));
    const running = executeCommand({ type: "xvideo.create_url", payload: { sourceUrl: "https://x.com/a/status/1", title: "", caption: "", quality: "normal", textMode: mode } } as any, { form, get } as any, ctx);
    await vi.runAllTimersAsync(); await running; vi.useRealTimers();
    expect(sent!.get("text_mode")).toBe(mode);
    expect(sent!.get("title")).toBe("");
    expect(sent!.get("caption")).toBe("");
    expect((form.mock.calls as any)[0][0]).toBe("/api/x-video/jobs");
  });
  it("archivo propio: el agente pasa el contexto separado a Manager", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", async () => new Response(new Blob(["demo"], { type: "video/mp4" })));
    try {
      const form = vi.fn<(path: string, body: FormData) => Promise<{ job_id: string }>>().mockResolvedValue({ job_id: "j1" });
      const get = async () => ({ status: "failed" });
      const upload = { fileName: "demo.mp4", contentType: "video/mp4", sizeBytes: 4, editorialContext: "Salta", title: "Portada", caption: "Redes", textMode: "auto", quality: "normal" };
      const running = executeCommand({ type: "xvideo.create_upload", payload: { uploadId: "u1" } } as any, { form, get } as any,
        { ...ctx, getTemporaryMediaUpload: async () => ({ upload, downloadUrl: "https://example.test/demo" }), completeTemporaryMediaUpload: async () => ({}) } as any);
      await vi.runAllTimersAsync();
      await running;
      const [path, body] = form.mock.calls[0]!;
      expect(path).toBe("/api/x-video/jobs");
      expect(Object.fromEntries(body.entries())).toMatchObject({ editorial_context: "Salta", title: "Portada", caption: "Redes", text_mode: "auto" });
    } finally { vi.unstubAllGlobals(); vi.useRealTimers(); }
  });
  it("xvideo.batch.create envia text_mode y action del lote", async () => {
    vi.useFakeTimers();
    const post = vi.fn(async () => ({ batch: { job_id: "b1" } }));
    const get = vi.fn(async (path: string) => path.includes("/api/automation/jobs/") ? { job: { status: "completed" } } : { items: [] });
    const running = executeCommand({ type: "xvideo.batch.create", payload: { sourceUrls: ["https://x.com/a/status/1"], quality: "rapido", textMode: "disabled", action: "process", platforms: [], whatsappGroups: [], whatsappGroupSet: null } } as any, { post, get } as any, ctx);
    await vi.runAllTimersAsync(); await running; vi.useRealTimers();
    expect((post.mock.calls as any)[0][0]).toBe("/api/x-video/batches");
    expect((post.mock.calls as any)[0][1]).toMatchObject({ source_urls: ["https://x.com/a/status/1"], quality: "rapido", text_mode: "disabled", action: "process" });
  });
});

import { saveStateOf } from "../apps/web/src/features/videos/video-helpers.js";
describe("estados de edicion de un video", () => {
  const base = { status: "ready", dirty: false, saving: false, rerenderPending: false };
  it("cubre los siete estados", () => {
    expect(saveStateOf(base)).toBe("ready");
    expect(saveStateOf({ ...base, dirty: true })).toBe("dirty");
    expect(saveStateOf({ ...base, dirty: true, saving: true })).toBe("saving");
    expect(saveStateOf({ ...base, saving: true })).toBe("saving");
    expect(saveStateOf({ ...base, rerenderPending: true, status: "queued" })).toBe("rendering");
    expect(saveStateOf({ ...base, status: "processing" })).toBe("rendering");
    expect(saveStateOf({ ...base, status: "failed" })).toBe("error");
    expect(saveStateOf({ ...base, status: "created" })).toBe("clean");
  });
});

import { filterCounts, filterJobs, filterOf, PAGE_SIZE } from "../apps/web/src/features/videos/video-list.js";
describe("lista de videos", () => {
  const jobs = [
    { job_id: "1", status: "ready", title: "Incendio en Salta" }, { job_id: "2", status: "processing", title: "Choque" },
    { job_id: "3", status: "completed", title: "Partido", source_url: "https://x.com/a/status/9" }, { job_id: "4", status: "failed", title: "" }, { job_id: "5", status: "queued" },
  ];
  it("agrupa por estado y cuenta", () => {
    expect(jobs.map(filterOf)).toEqual(["ready", "working", "published", "error", "working"]);
    expect(filterCounts(jobs)).toEqual({ all: 5, review: 0, working: 2, ready: 1, published: 1, error: 1 });
  });
  it("busca por titulo o enlace sin distinguir mayusculas y combina con el filtro", () => {
    expect(filterJobs(jobs, "all", "INCENDIO")).toHaveLength(1);
    expect(filterJobs(jobs, "all", "status/9")[0]!.job_id).toBe("3");
    expect(filterJobs(jobs, "working", "")).toHaveLength(2);
    expect(filterJobs(jobs, "ready", "choque")).toHaveLength(0);
  });
  it("la carga progresiva es de 20 en 20", () => { expect(PAGE_SIZE).toBe(20); });
});

describe("estado del guardado de un video", () => {
  const base = { dirty: false, sending: false, conflict: false, commandStatus: null, rerenderPending: false, jobStatus: "ready", savedNow: false };
  it("aceptar el pedido no es lo mismo que guardar", async () => {
    const { editorStateOf } = await import("../apps/web/src/features/videos/video-helpers.js");
    expect(editorStateOf({ ...base, dirty: true, commandStatus: "queued" })).toBe("accepted");
    expect(editorStateOf({ ...base, commandStatus: "completed", savedNow: true, rerenderPending: true, jobStatus: "queued" })).toBe("rendering");
    expect(editorStateOf({ ...base, commandStatus: "completed", savedNow: true })).toBe("saved");
    expect(editorStateOf({ ...base, dirty: true, commandStatus: "failed" })).toBe("error");
    expect(editorStateOf({ ...base, dirty: true })).toBe("dirty");
    expect(editorStateOf({ ...base, dirty: true, conflict: true })).toBe("conflict");
  });
});
