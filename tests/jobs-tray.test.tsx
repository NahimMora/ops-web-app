// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { JobsTray } from "../apps/web/src/components/JobsTray";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

describe("bandeja de Trabajos (21/12)", () => {
  it("se abre fuera de la barra de arriba, con el motivo explicado y sin letras heredadas", () => {
    const bar = document.createElement("header"); bar.className = "topbar"; document.body.append(bar);
    const commands = [
      { id: "a", type: "xvideo.confirm_text", status: "running", currentStage: "render", progressPercent: 45, payload: { jobId: "j1" }, createdAt: new Date().toISOString() },
      { id: "b", type: "instagram.manual", status: "failed", errorMessage: "409: ya está en el feed", payload: {}, createdAt: new Date().toISOString() },
    ] as any[];
    const open = vi.fn();
    act(() => createRoot(bar).render(<JobsTray commands={commands} onOpenAll={open} />));
    act(() => (bar.querySelector("button[aria-label=Trabajos]") as HTMLButtonElement).click());
    const sheet = document.querySelector(".sheet")!;
    expect(bar.contains(sheet)).toBe(false);
    expect(sheet.textContent).toContain("Ya estaba publicada");
    expect(sheet.textContent).toContain("45%");
    act(() => ([...sheet.querySelectorAll("button")].find((item) => /Ver todos/.test(item.textContent ?? "")) as HTMLButtonElement).click());
    expect(open).toHaveBeenCalled();
    expect(document.querySelector(".sheet")).toBeNull();
  });
});
