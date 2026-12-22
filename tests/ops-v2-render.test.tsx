// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as api from "../apps/web/src/api.js";
import { VideoJobCard } from "../apps/web/src/features/videos/VideoJobCard.js";
import { Videos } from "../apps/web/src/features/videos/Videos.js";
import { PlatformChooser } from "../apps/web/src/ui.js";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = vi.fn();
const mounted: Array<() => void> = [];
afterEach(() => { vi.restoreAllMocks(); while (mounted.length) mounted.pop()!(); document.body.innerHTML = ""; });

function mount(node: React.ReactElement) {
  const host = document.createElement("div"); document.body.appendChild(host);
  const root = createRoot(host); act(() => root.render(node)); mounted.push(() => act(() => root.unmount()));
  return host;
}
function typeInto(el: HTMLTextAreaElement | HTMLInputElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  act(() => { el.dispatchEvent(new Event("input", { bubbles: true })); });
}
const button = (host: HTMLElement, text: RegExp) => [...host.querySelectorAll("button")].find((b) => text.test(b.textContent ?? "")) as HTMLButtonElement;
const flush = () => act(async () => { await Promise.resolve(); });

describe("Videos: el alta no obliga a recargar", () => {
  it("Archivo propio conserva contexto, título y caption como campos independientes", async () => {
    const ticket = vi.spyOn(api, "createTemporaryVideoUpload").mockResolvedValue({ uploadId: "demo" } as any);
    vi.spyOn(api, "putTemporaryVideo").mockResolvedValue(undefined);
    const finalize = vi.spyOn(api, "finalizeTemporaryVideoUpload").mockResolvedValue({});
    const host = mount(<Videos creating snapshots={{}} commands={[]} run={vi.fn()} />);
    act(() => button(host, /Archivo propio/).click());
    const input = host.querySelector("input[type=file]")!;
    Object.defineProperty(input, "files", { value: [new File(["demo"], "demo.mp4", { type: "video/mp4" })] });
    act(() => { input.dispatchEvent(new Event("change", { bubbles: true })); });
    const areas = host.querySelectorAll("textarea");
    typeInto(areas[0]!, "Barrio San Benito");
    typeInto(areas[1]!, "Portada");
    typeInto(areas[2]!, "Texto final");
    // Con título y texto definitivos se publica al terminar (21/12), con los destinos de siempre ya elegidos.
    await act(async () => { button(host, /Cargar y publicar/).click(); });
    expect(ticket).toHaveBeenCalledWith(expect.objectContaining({ editorialContext: "Barrio San Benito", title: "Portada", caption: "Texto final", textMode: "auto" }));
    expect(finalize).toHaveBeenCalledWith("demo", { platforms: ["instagram", "facebook"], whatsappGroups: [], whatsappGroupSet: null });
    expect(areas[0]!.value).toBe("");
  });

  it("Archivo propio sin destinos solo se arma, como antes", async () => {
    vi.spyOn(api, "createTemporaryVideoUpload").mockResolvedValue({ uploadId: "demo" } as any);
    vi.spyOn(api, "putTemporaryVideo").mockResolvedValue(undefined);
    const finalize = vi.spyOn(api, "finalizeTemporaryVideoUpload").mockResolvedValue({});
    const host = mount(<Videos creating snapshots={{}} commands={[]} run={vi.fn()} />);
    act(() => button(host, /Archivo propio/).click());
    const input = host.querySelector("input[type=file]")!;
    Object.defineProperty(input, "files", { value: [new File(["demo"], "demo.mp4", { type: "video/mp4" })] });
    act(() => { input.dispatchEvent(new Event("change", { bubbles: true })); });
    const areas = host.querySelectorAll("textarea");
    typeInto(areas[1]!, "Portada");
    typeInto(areas[2]!, "Texto final");
    act(() => button(host, /Instagram/).click());
    act(() => button(host, /Facebook/).click());
    await act(async () => { button(host, /Cargar video/).click(); });
    expect(finalize).toHaveBeenCalledWith("demo", null);
  });

  it("un pedido aceptado limpia el campo y deja mandar otro enseguida", async () => {
    const run = vi.fn(async () => ({ id: "c1", status: "queued" }) as any);
    const host = mount(<Videos creating snapshots={{}} commands={[]} run={run} />);
    const area = host.querySelector("textarea")!;
    typeInto(area, "https://x.com/a/status/1");
    await act(async () => { button(host, /Preparar video/).click(); }); await flush();
    expect(run).toHaveBeenCalledTimes(1);
    expect((run.mock.calls[0] as any)[0]).toBe("xvideo.batch.create");
    // Por defecto el video espera a que una persona revise el título y el texto antes de armarse.
    expect((run.mock.calls[0] as any)[1]).toMatchObject({ reviewText: true, action: "process", platforms: [] });
    expect((host.querySelector("textarea") as HTMLTextAreaElement).value).toBe("");
    typeInto(host.querySelector("textarea")!, "https://x.com/b/status/2");
    expect(button(host, /Preparar video/).disabled).toBe(false);
    await act(async () => { button(host, /Preparar video/).click(); }); await flush();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("si el pedido falla conserva lo escrito y avisa que revise los pedidos en curso", async () => {
    const run = vi.fn(async () => null);
    const host = mount(<Videos creating snapshots={{}} commands={[]} run={run} />);
    typeInto(host.querySelector("textarea")!, "https://x.com/a/status/1\nhttps://x.com/b/status/2");
    expect(button(host, /Preparar 2 videos/)).toBeTruthy();
    await act(async () => { button(host, /Preparar 2 videos/).click(); }); await flush();
    expect((host.querySelector("textarea") as HTMLTextAreaElement).value).toContain("status/2");
    expect(host.textContent).toContain("Pedidos en curso");
  });

  it("los pedidos aceptados que esperan turno aparecen en la lista", () => {
    const commands = [{ id: "a", type: "xvideo.batch.create", status: "queued", payload: { sourceUrls: ["u"] }, createdAt: "2026-12-12T10:00:00Z" }] as any;
    const host = mount(<Videos snapshots={{}} commands={commands} run={vi.fn()} />);
    expect(host.textContent).toContain("Espera a que termine el anterior");
  });

  it("los modos de texto usan los nombres acordados y el automatico es el predeterminado", () => {
    const host = mount(<Videos creating snapshots={{}} commands={[]} run={vi.fn()} />);
    expect([...host.querySelectorAll(".mode strong")].map((o) => o.textContent)).toEqual(["Redactar con IA", "Usar texto definitivo propio", "Conservar texto de origen"]);
    expect(host.querySelector<HTMLInputElement>("input[type=radio]:checked")?.value).toBe("auto");
  });
});

describe("destinos", () => {
  it("X se muestra deshabilitado con su motivo y no se puede elegir", () => {
    const onChange = vi.fn();
    const host = mount(<PlatformChooser selected={["instagram", "x"]} onChange={onChange} />);
    const x = button(host, /^.?\s?X/);
    expect(x.disabled).toBe(true);
    expect(x.title).toMatch(/suspendido/i);
    expect(x.getAttribute("aria-pressed")).toBe("false");
  });
});

describe("Detalle de video", () => {
  it.each(["failed", "completed", "completed_unverified"])("permite otro destino después de %s sin repetir los confirmados o inciertos", async (status) => {
    const host = document.createElement("div"); document.body.appendChild(host);
    const root = createRoot(host); mounted.push(() => act(() => root.unmount()));
    const job = { job_id: "demo", title: "Demo", status: "ready", render_revision: 2, preview_revision: 1, preview_upload_status: "ready", preview_url: "/old" };
    const command = { id: "cmd", type: "xvideo.publish", status, payload: { jobId: "demo", platforms: ["instagram"] } } as any;
    const run = vi.fn(async () => command);
    function render(commands: any[]) {
      act(() => root.render(<VideoJobCard job={job} commands={commands} snapshots={{}} run={run} />));
    }
    render([]);
    expect(host.querySelector(".video-preview.is-old")).toBeTruthy();
    act(() => button(host, /^Publicar$/).click());
    act(() => button(host, /Instagram/).click());
    await act(async () => { button(host, /Publicar en 1/).click(); });
    expect(run).toHaveBeenCalledTimes(1);
    render([{ ...command, status: "running" }]);
    expect(button(host, /^Publicar$/).disabled).toBe(true);
    render([command]);
    act(() => button(host, /^Cerrar$/).click());
    act(() => button(host, /^Publicar$/).click());
    expect(button(host, /Facebook/).disabled).toBe(false);
    expect(button(host, /Instagram/).disabled).toBe(status !== "failed");
    expect(button(host, /Publicar en 0/).disabled).toBe(true);
  });
});

it("al guardar, el polling conserva cambios y permite corregir un error posterior a la aceptación", async () => {
  const host = document.createElement("div"); document.body.appendChild(host);
  const root = createRoot(host); mounted.push(() => act(() => root.unmount()));
  const command = { id: "save", type: "xvideo.update", payload: { jobId: "j" } };
  const run = vi.fn(async () => command as any);
  const render = (status: string, title: string) => act(() => root.render(<VideoJobCard job={{job_id:"j", status:"ready", title}} commands={status ? [{...command,status} as any] : []} snapshots={{}} run={run} />));
  render("", "Inicial");
  const field = host.querySelector("textarea")!;
  typeInto(field,"Edición local");
  render("", "Cambio remoto");
  expect(field.value).toBe("Edición local");
  await act(async () => button(host,/Guardar/).click());
  render("running","Cambio remoto");
  expect(field.disabled).toBe(true);
  render("failed","Cambio remoto");
  expect(field.disabled).toBe(false);
  expect(field.value).toBe("Edición local");
  typeInto(field,"Corregido");
  await act(async () => button(host,/Guardar/).click());
  render("completed","Corregido");
  expect(host.textContent).toContain("Guardado");
  expect(run).toHaveBeenCalledTimes(2);
});

it("la descarga vieja no se ofrece para otra revisión", () => {
  const command = { id:"e", type:"xvideo.export_r2", payload:{jobId:"j",filename:"r1-j.mp4"}, status:"completed", result:{downloadUrl:"https://example.test/old"} };
  const host = mount(<VideoJobCard job={{job_id:"j", status:"ready", render_revision:2}} commands={[command as any]} snapshots={{}} run={vi.fn()} />);
  expect(host.querySelector("a[href*=old]")).toBeNull();
  expect(button(host, /Descargar/).disabled).toBe(false);
});
