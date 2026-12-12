import { describe, expect, it } from "vitest";
import { newsDestinations, overallOutcome, videoDestinations } from "../apps/web/src/lib/results.js";
import { defaultPlatforms, sendablePlatforms } from "../apps/web/src/lib/platforms.js";

const job = (platform_results: any) => ({ platform_results });

describe("resultados por destino (estructuras reales del Manager)", () => {
  it("un video con X fallido por cupo no figura como parcial: X se muestra pero no cuenta", () => {
    const rows = videoDestinations(job({
      instagram: { status: "success", instagram_url: "https://www.instagram.com/reel/abc/" },
      facebook: { status: "success", pages: [{ page_id: "1", status: "success" }, { page_id: "2", status: "success" }] },
      x: { status: "failed", error_code: "x_rate_limited" },
      whatsapp: { status: "success", targets_total: 3, targets_success: 3, targets_failed: 0 },
      whatsapp_test: { status: "success" },
    }));
    expect(rows.map((row) => row.key)).toEqual(["instagram", "facebook", "x", "whatsapp"]);
    const x = rows.find((row) => row.key === "x")!;
    expect(x.status).toBe("failed");
    expect(x.counts).toBe(false);
    expect(rows[0].link).toContain("instagram.com");
    expect(rows[1].children).toHaveLength(2);
    expect(overallOutcome(rows)).toBe("confirmed");
  });

  it("una pagina de Facebook que fallo deja el destino parcial, no confirmado", () => {
    const rows = videoDestinations(job({ facebook: { status: "success", pages: [{ page_id: "1", status: "success" }, { page_id: "2", status: "failed", error_message: "Meta rechazo la subida" }] } }));
    expect(rows[0].status).toBe("partial");
    expect(rows[0].detail).toBe("1 de 2 páginas");
    expect(overallOutcome(rows)).toBe("partial");
  });

  it("publish_uncertain es resultado incierto y manda sobre el resto", () => {
    const rows = videoDestinations(job({ instagram: { status: "success" }, facebook: { status: "failed", pages: [{ page_id: "2", status: "failed", publish_uncertain: true }], publish_uncertain: true } }));
    expect(rows[1].status).toBe("uncertain");
    expect(overallOutcome(rows)).toBe("uncertain");
  });

  it("already_published es duplicado evitado y cuenta como ya publicado", () => {
    const rows = videoDestinations(job({ instagram: { status: "failed", error_code: "already_published" } }));
    expect(rows[0].status).toBe("duplicate");
    expect(overallOutcome(rows)).toBe("confirmed");
  });

  it("la falta de informacion no es pendiente ni publicado", () => {
    const sinNada = videoDestinations(job({}), ["instagram", "facebook"], false);
    expect(sinNada.every((row) => row.status === "unknown")).toBe(true);
    expect(overallOutcome(sinNada)).toBe("none");
    const publicando = videoDestinations(job({}), ["instagram"], true);
    expect(publicando[0].status).toBe("pending");
    const mezcla = videoDestinations(job({ instagram: { status: "success" } }), ["instagram", "facebook"], false);
    expect(overallOutcome(mezcla)).toBe("uncertain");
  });

  it("noticias: lee summary; sin summary y terminado queda sin informacion, nunca pendiente", () => {
    const done = newsDestinations({ status: "partial_success", payload: { platforms: ["web", "x"] }, result: { summary: { web: { items_success: 2, items_failed: 0 }, x: { items_failed: 2, items_success: 0 } } } });
    expect(done.map((row) => row.status)).toEqual(["confirmed", "failed"]);
    expect(overallOutcome(done)).toBe("confirmed");
    const video = newsDestinations({ status: "completed", payload: { platforms: ["instagram"] }, result: { job_id: "j" } });
    expect(video[0].status).toBe("unknown");
    expect(newsDestinations({ status: "running", payload: { platforms: ["web"] }, result: null })[0].status).toBe("pending");
  });

  it("WhatsApp con grupos fallidos es parcial y entrega el conteo", () => {
    const row = videoDestinations(job({ whatsapp: { status: "success", targets_total: 4, targets_success: 3, targets_failed: 1 } }))[0];
    expect(row.status).toBe("partial");
    expect(row.detail).toBe("3 de 4 grupos");
  });
});

describe("destinos de pedidos nuevos", () => {
  it("X no viene seleccionado y nunca se envia", () => {
    expect(defaultPlatforms(["instagram", "facebook", "whatsapp", "x"])).toEqual(["instagram", "facebook", "whatsapp"]);
    expect(sendablePlatforms(["instagram", "x"])).toEqual(["instagram"]);
  });
});

it("un rechazo y otro resultado desconocido no equivalen a un fallo total", () => {
  expect(overallOutcome(videoDestinations(job({ whatsapp: { status: "failed" }, instagram: {} })))).toBe("uncertain");
  const facebook = { status: "partial_success", pages: [{status:"success"}, {status:"unverified"}] };
  expect(videoDestinations(job({ facebook }))[0]?.status).toBe("uncertain");
});
