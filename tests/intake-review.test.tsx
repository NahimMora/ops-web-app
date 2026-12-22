// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IntakeReview } from "../apps/web/src/features/videos/IntakeReview.js";
import { intakeJobs } from "../apps/web/src/features/videos/video-intake.js";

vi.mock("../apps/agent/src/config.js", () => ({ agentConfig: { r2: {} } }));
const { executeCommand } = await import("../apps/agent/src/executors.js");

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const mounted: Array<() => void> = [];
afterEach(() => { vi.restoreAllMocks(); while (mounted.length) mounted.pop()!(); document.body.innerHTML = ""; localStorage.clear(); });

function mount(node: React.ReactElement) {
  const host = document.createElement("div"); document.body.appendChild(host);
  const root = createRoot(host); act(() => root.render(node)); mounted.push(() => act(() => root.unmount()));
  return { host, render: (next: React.ReactElement) => act(() => root.render(next)) };
}
const button = (host: HTMLElement, text: RegExp) => [...host.querySelectorAll("button")].find((b) => text.test(b.textContent ?? "")) as HTMLButtonElement;
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const command = (over: Record<string, unknown>) => ({ id: "c1", type: "xvideo.create_url", status: "running", payload: {}, createdAt: "2026-12-21T22:00:00Z", progressPercent: 30, ...over }) as any;
const review = (id: string, over: Record<string, unknown> = {}) => ({ job_id: id, status: "created", error_code: "text_review", title: `Título ${id}`, caption: `Texto ${id}`, ...over });

describe("Revisión del texto dentro del alta (21/12)", () => {
  it("muestra el texto de la IA en la misma hoja y Publicar arma y publica una vez", async () => {
    const run = vi.fn().mockResolvedValue({ id: "k1" });
    const props = { sent: ["c1"], snapshots: {}, run, userId: "u1" };
    const { host, render } = mount(<IntakeReview {...props} jobs={[]} commands={[command({})]} />);
    expect(host.textContent).toContain("Descargando el video y escribiendo el texto… 30%");

    render(<IntakeReview {...props} jobs={[review("j1")]} commands={[command({ status: "completed", localJobId: "j1" })]} />);
    const fields = host.querySelectorAll("textarea");
    expect((fields[0] as HTMLTextAreaElement).value).toBe("Título j1");
    expect((fields[1] as HTMLTextAreaElement).value).toBe("Texto j1");

    act(() => button(host, /^Publicar$/).click());
    await flush();
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith("xvideo.confirm_text", expect.objectContaining({ jobId: "j1", title: "Título j1", caption: "Texto j1", platforms: ["instagram", "facebook"] }), expect.any(String));
  });

  it("un lote se publica de una vez, cada video con su texto", async () => {
    const run = vi.fn().mockResolvedValue({ id: "k" });
    const batch = command({ type: "xvideo.batch.create", status: "running", localJobId: "b1" });
    const { host } = mount(<IntakeReview sent={["c1"]} snapshots={{}} run={run} userId="u1" commands={[batch]}
      jobs={[review("j1", { parent_batch_id: "b1" }), review("j2", { parent_batch_id: "b1" }), { job_id: "otro", status: "created", error_code: "text_review" }]} />);
    act(() => button(host, /Publicar los 2/).click());
    await flush(); await flush();
    expect(run.mock.calls.map((call) => call[1].jobId)).toEqual(["j1", "j2"]);
  });

  it("una confirmación rechazada vuelve a dejar corregir y publicar", () => {
    const jobs = [review("j1")];
    const commands = [command({ status: "completed", localJobId: "j1" }), command({ id: "k1", type: "xvideo.confirm_text", status: "failed", errorMessage: "El título no entra en la placa", payload: { jobId: "j1" } })];
    const { host } = mount(<IntakeReview sent={["c1"]} snapshots={{}} run={vi.fn()} userId="u1" jobs={jobs} commands={commands} />);
    expect(host.textContent).toContain("El título no entra en la placa");
    expect(button(host, /^Publicar$/)).toBeTruthy();
    expect(host.querySelectorAll("textarea")).toHaveLength(2);
  });

  it("un video ya confirmado no vuelve a mostrar el botón", () => {
    const jobs = [review("j1")];
    const commands = [command({ status: "completed", localJobId: "j1" }), command({ id: "k1", type: "xvideo.confirm_text", status: "running", payload: { jobId: "j1" } })];
    const { host } = mount(<IntakeReview sent={["c1"]} snapshots={{}} run={vi.fn()} userId="u1" jobs={jobs} commands={commands} />);
    expect(button(host, /^Publicar$/)).toBeUndefined();
    expect(intakeJobs(["c1"], commands, jobs)[0]?.jobs.map((job) => job.job_id)).toEqual(["j1"]);
  });
});

describe("hoja Nuevo video: del enlace a publicar sin salir", () => {
  it("después de Preparar, el texto aparece abajo y se publica desde ahí", async () => {
    const { NewVideoSheet } = await import("../apps/web/src/features/videos/NewVideoSheet.js");
    const run = vi.fn().mockResolvedValueOnce({ id: "c1" }).mockResolvedValue({ id: "k1" });
    const sheet = (jobs: any[], commands: any[]) => <NewVideoSheet open onClose={() => undefined} jobs={jobs} commands={commands} snapshots={{}} run={run} />;
    const { host, render } = mount(sheet([], []));
    const links = host.querySelector("textarea") as HTMLTextAreaElement;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(links, "https://x.com/cuenta/status/111");
    act(() => { links.dispatchEvent(new Event("input", { bubbles: true })); });
    act(() => button(host, /Preparar video/).click());
    await flush();
    // Un enlace sin texto propio viaja como lote de uno: sus videos se buscan por parent_batch_id.
    expect(run).toHaveBeenCalledWith("xvideo.batch.create", expect.objectContaining({ reviewText: true }), expect.any(String));
    expect(host.textContent).toContain("Descargando el video y escribiendo el texto");

    render(sheet([review("j1", { parent_batch_id: "b1" })], [command({ type: "xvideo.batch.create", status: "running", localJobId: "b1" })]));
    expect(host.textContent).toContain("Texto para redes");
    act(() => button(host, /^Publicar$/).click());
    await flush();
    expect(run).toHaveBeenLastCalledWith("xvideo.confirm_text", expect.objectContaining({ jobId: "j1", platforms: ["instagram", "facebook"] }), expect.any(String));
  });
});

describe("texto propio: se publica al terminar sin volver a entrar (21/12)", () => {
  const ctx = () => ({ progress: async () => undefined, traceId: "t", sideEffect: vi.fn(async () => undefined) }) as any;
  const ready = { job_id: "j1", status: "ready", publish_status: "idle", render_revision: 1 };

  it("buildIntake: un enlace con título y texto propios viaja con sus destinos", async () => {
    const { buildIntake } = await import("../apps/web/src/features/videos/video-intake.js");
    const base = { text: "https://x.com/a/status/1", quality: "normal" as const, textMode: "manual" as const, action: "publish" as const, reviewText: true, whatsappGroups: [] as Array<Record<string, any>>, whatsappGroupSet: null };
    expect(buildIntake({ ...base, title: "Título", caption: "Texto", platforms: ["instagram", "facebook"] })).toMatchObject({
      ok: true, type: "xvideo.create_url", publishes: true, payload: { title: "Título", caption: "Texto", platforms: ["instagram", "facebook"] },
    });
    // Falta el texto: con revisión va al cuadro (la IA completa el texto); sin revisión no se publica a ciegas.
    expect(buildIntake({ ...base, title: "Título", caption: "", platforms: ["instagram"] })).toMatchObject({ ok: true, publishes: false, payload: { reviewText: true } });
    expect(buildIntake({ ...base, reviewText: false, title: "Título", caption: "", platforms: ["instagram"] })).toMatchObject({ ok: false });
  });

  it("agente: con título, texto y destinos publica apenas queda armado, por el camino normal", async () => {
    const post = vi.fn(async (...args: unknown[]): Promise<Record<string, unknown>> => ({ args }));
    let publishing = false;
    const get = vi.fn(async () => publishing ? { ...ready, publish_status: "success" } : ready);
    post.mockImplementation(async () => { publishing = true; return {}; });
    const context = ctx();
    const result = await executeCommand({ type: "xvideo.create_url", payload: { sourceUrl: "https://x.com/a/status/1", title: "Título", caption: "Texto", quality: "normal", textMode: "manual", platforms: ["instagram", "facebook"], whatsappGroups: [] } } as any,
      { form: vi.fn(async () => ({ job_id: "j1" })), get, post } as any, context);
    expect(post).toHaveBeenCalledWith("/api/x-video/jobs/j1/publish", expect.objectContaining({ platforms: ["instagram", "facebook"] }), expect.any(Number));
    expect(post.mock.calls[0]![1]).not.toHaveProperty("force");
    expect(context.sideEffect).toHaveBeenCalled();  // ya no se reintenta solo: evita publicar dos veces
    expect(result.status).toBe("completed");
  });

  it("agente: sin texto propio no publica aunque lleguen destinos", async () => {
    const post = vi.fn(async () => ({}));
    const result = await executeCommand({ type: "xvideo.create_url", payload: { sourceUrl: "https://x.com/a/status/1", title: "Título", caption: "", quality: "normal", textMode: "auto", platforms: ["instagram"] } } as any,
      { form: vi.fn(async () => ({ job_id: "j1" })), get: vi.fn(async () => ready), post } as any, ctx());
    expect(post).not.toHaveBeenCalled();
    expect(result.status).toBe("completed");
  });


});

describe("agente: el alta con revisión termina bien, no como falla", () => {
  it("un video que espera la revisión del texto cierra completed con el texto en el resultado", async () => {
    const form = vi.fn(async () => ({ job_id: "j1" }));
    const get = vi.fn(async () => review("j1"));
    const result = await executeCommand({ type: "xvideo.create_url", payload: { sourceUrl: "https://x.com/a/status/1", title: "", caption: "", quality: "normal", textMode: "auto", reviewText: true } } as any,
      { form, get } as any, { progress: async () => undefined, traceId: "t" } as any);
    expect(result.status).toBe("completed");
    expect((result.result as any).title).toBe("Título j1");
  });
});

