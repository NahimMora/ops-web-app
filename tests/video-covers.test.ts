import { beforeEach, describe, expect, it, vi } from "vitest";

const r2 = vi.hoisted(() => ({ uploads: [] as any[], existing: new Map<string, string>(), sends: [] as string[] }));
vi.mock("../apps/agent/src/config.js", () => ({ agentConfig: { r2: { bucket: "b", publicBaseUrl: "https://media.test", previewPrefix: "ops/previews", region: "auto", endpoint: "https://r2.test", accessKeyId: "x", secretAccessKey: "y" } } }));
vi.mock("@aws-sdk/client-s3", () => ({
  S3Client: class { async send(command: any) { r2.sends.push(command.kind); if (command.kind === "head") { const rev = r2.existing.get(command.input.Key); if (!rev) throw new Error("NotFound"); return { Metadata: { revision: rev } }; } return {}; } },
  HeadObjectCommand: class { kind = "head"; constructor(public input: any) {} },
  DeleteObjectCommand: class { kind = "delete"; constructor(public input: any) {} },
}));
vi.mock("@aws-sdk/lib-storage", () => ({ Upload: class { constructor(public opts: any) {} async done() { r2.uploads.push(this.opts.params); } } }));
const { attachVideoCovers } = await import("../apps/agent/src/executors.js");
const { LocalApiError } = await import("../apps/agent/src/local-api.js");

const api = (missing: string[] = []) => ({ download: vi.fn(async (path: string) => { if (missing.some((id) => path.includes(id))) throw new LocalApiError(404, "Portada no disponible"); return new Response(new Uint8Array([1, 2, 3])); }) }) as any;

describe("portadas de Videos en R2 (21/12)", () => {
  beforeEach(() => { r2.uploads.length = 0; r2.sends.length = 0; r2.existing.clear(); });

  it("sube la portada de cada video armado y la agrega a la lista", async () => {
    const out = await attachVideoCovers({ items: [{ job_id: "v1", render_revision: 2 }, { job_id: "v2", render_revision: 0 }] }, api());
    expect(out.items[0].cover_url).toBe("https://media.test/ops/previews/v1/cover.jpg?v=2");
    expect(out.items[1].cover_url).toBeUndefined(); // sin armar todavía
    expect(r2.uploads[0]).toMatchObject({ Key: "ops/previews/v1/cover.jpg", ContentType: "image/jpeg", Metadata: { revision: "2" } });
  });

  it("no vuelve a subir la que ya está en R2 para esa versión (reinicio del agente)", async () => {
    r2.existing.set("ops/previews/v3/cover.jpg", "1");
    const local = api();
    const out = await attachVideoCovers({ items: [{ job_id: "v3", render_revision: 1 }] }, local);
    expect(out.items[0].cover_url).toContain("/v3/cover.jpg?v=1");
    expect(local.download).not.toHaveBeenCalled();
    expect(r2.uploads).toHaveLength(0);
  });

  it("un video sin portada (render ffmpeg o ya limpiado) no se vuelve a pedir", async () => {
    const local = api(["v4"]);
    await attachVideoCovers({ items: [{ job_id: "v4", render_revision: 1 }] }, local);
    const again = await attachVideoCovers({ items: [{ job_id: "v4", render_revision: 1 }] }, local);
    expect(again.items[0].cover_url).toBeUndefined();
    expect(local.download).toHaveBeenCalledTimes(1);
  });

  it("sube pocas por vuelta para no frenar la actualización de la lista", async () => {
    const items = Array.from({ length: 9 }, (_, index) => ({ job_id: `w${index}`, render_revision: 1 }));
    const out = await attachVideoCovers({ items }, api());
    expect(out.items.filter((job: any) => job.cover_url)).toHaveLength(5);
  });
});
