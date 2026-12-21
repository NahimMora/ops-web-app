// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as commandResult from "../apps/web/src/lib/command-result.js";
import { Instagram } from "../apps/web/src/features/instagram/Instagram.js";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const mounted: Array<() => void> = [];
afterEach(() => { vi.restoreAllMocks(); while (mounted.length) mounted.pop()!(); document.body.innerHTML = ""; });

function mount(node: React.ReactElement) {
  const host = document.createElement("div"); document.body.appendChild(host);
  const root = createRoot(host); act(() => root.render(node)); mounted.push(() => act(() => root.unmount()));
  return host;
}
const button = (host: HTMLElement, text: RegExp) => [...host.querySelectorAll("button")].find((b) => text.test(b.textContent ?? "")) as HTMLButtonElement;
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

const waiting = {
  job_id: "a3d2fa8d", title: "Wanda Nara visitó su local", caption: "Texto listo para Instagram", status: "ready", publish_status: "failed",
  instagram_pending: { motivo: "sin_cupo", desde: "2026-12-21T18:24:57Z", publicando: false, puede_reintentar: true, descarga: "https://media.test/preview.mp4" },
};
const snapshots = { "xvideo.jobs": { payload: { jobs: [waiting, { job_id: "ok", title: "Ya salió", instagram_pending: null }] } } };

describe("Instagram > Videos (sin cupo, 21/12)", () => {
  it("separa los videos en su propia pestaña con su cantidad", () => {
    const host = mount(<Instagram sub="videos" snapshots={snapshots} run={vi.fn()} />);
    expect(host.textContent).toContain("Videos1");
    expect(host.textContent).toContain("Wanda Nara visitó su local");
    expect(host.textContent).not.toContain("Ya salió");
    const download = [...host.querySelectorAll("a")].find((a) => /Descargar video/.test(a.textContent ?? ""));
    expect(download?.getAttribute("href")).toBe("https://media.test/preview.mp4");
    expect(button(host, /Copiar texto/)).toBeTruthy();
  });

  it("volver a intentar publica solo en Instagram, sin forzar", async () => {
    vi.spyOn(commandResult, "commandRefusal").mockResolvedValue("");
    const run = vi.fn().mockResolvedValue({ id: "c1" });
    const host = mount(<Instagram sub="videos" snapshots={snapshots} run={run} />);
    act(() => button(host, /Volver a intentar/).click());
    await flush();
    expect(run).toHaveBeenCalledWith("xvideo.publish", { jobId: "a3d2fa8d", platforms: ["instagram"] }, expect.any(String));
  });

  it("ya lo publiqué lo confirma con el enlace y no publica", async () => {
    vi.spyOn(commandResult, "commandRefusal").mockResolvedValue("");
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const run = vi.fn().mockResolvedValue({ id: "c2" });
    const host = mount(<Instagram sub="videos" snapshots={snapshots} run={run} />);
    const input = host.querySelector("input[type=url]") as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "https://www.instagram.com/reel/DhOFfPoR5EZ/");
    act(() => { input.dispatchEvent(new Event("input", { bubbles: true })); });
    act(() => button(host, /Ya lo publiqué/).click());
    await flush();
    expect(run).toHaveBeenCalledWith("xvideo.instagram", { jobId: "a3d2fa8d", action: "publicada", link: "https://www.instagram.com/reel/DhOFfPoR5EZ/" }, expect.any(String));
  });

  it("la cola de notas no muestra los videos", () => {
    const host = mount(<Instagram sub="" snapshots={snapshots} run={vi.fn()} />);
    expect(host.textContent).not.toContain("Wanda Nara visitó su local");
  });
});
