import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("barrera de las pruebas", () => {
  it("no deja salir a Internet", async () => {
    await expect(fetch("https://example.com")).rejects.toMatchObject({ cause: { message: expect.stringContaining("bloqueado en pruebas") } });
  });
  it("tampoco desde un proceso hijo", () => {
    const code = "fetch('https://example.com').then(()=>console.log('SALIO'),e=>console.log(String(e.cause)))";
    expect(execFileSync(process.execPath, ["-e", code], { encoding: "utf8" })).toContain("bloqueado en pruebas");
  });
  it("oculta la configuración real", () => {
    expect(() => readFileSync(".secrets/agent.env")).toThrow(/oculto en pruebas/);
  });
});
