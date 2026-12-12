// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Videos } from "../apps/web/src/features/videos/Videos.js";
import { PlatformChooser } from "../apps/web/src/ui.js";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = vi.fn();
const mounted: Array<() => void> = [];
afterEach(() => { while (mounted.length) mounted.pop()!(); document.body.innerHTML = ""; });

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
  it("un pedido aceptado limpia el campo y deja mandar otro enseguida", async () => {
    const run = vi.fn(async () => ({ id: "c1", status: "queued" }) as any);
    const host = mount(<Videos creating snapshots={{}} commands={[]} run={run} />);
    const area = host.querySelector("textarea")!;
    typeInto(area, "https://x.com/a/status/1");
    await act(async () => { button(host, /Procesar video/).click(); }); await flush();
    expect(run).toHaveBeenCalledTimes(1);
    expect((run.mock.calls[0] as any)[0]).toBe("xvideo.batch.create");
    expect((host.querySelector("textarea") as HTMLTextAreaElement).value).toBe("");
    typeInto(host.querySelector("textarea")!, "https://x.com/b/status/2");
    expect(button(host, /Procesar video/).disabled).toBe(false);
    await act(async () => { button(host, /Procesar video/).click(); }); await flush();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("si el pedido falla conserva lo escrito y avisa que revise los pedidos en curso", async () => {
    const run = vi.fn(async () => null);
    const host = mount(<Videos creating snapshots={{}} commands={[]} run={run} />);
    typeInto(host.querySelector("textarea")!, "https://x.com/a/status/1\nhttps://x.com/b/status/2");
    expect(button(host, /Procesar 2 videos/)).toBeTruthy();
    await act(async () => { button(host, /Procesar 2 videos/).click(); }); await flush();
    expect((host.querySelector("textarea") as HTMLTextAreaElement).value).toContain("status/2");
    expect(host.textContent).toContain("Pedidos en curso");
  });

  it("los pedidos aceptados que esperan turno aparecen en la lista", () => {
    const commands = [{ id: "a", type: "xvideo.batch.create", status: "queued", payload: { sourceUrls: ["u"] }, createdAt: "2026-12-12T10:00:00Z" }] as any;
    const host = mount(<Videos snapshots={{}} commands={commands} run={vi.fn()} />);
    expect(host.textContent).toContain("espera a que termine el anterior");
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
