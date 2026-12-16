import { describe, expect, it } from "vitest";
import { cleanError, commandOutcome, commandSubject, jobFilterOf } from "../apps/web/src/lib/command-explain.js";

describe("trabajos explicados", () => {
  it("el 409 de nota ya publicada no es una falla: el sistema evitó repetirla", () => {
    const command = { type: "instagram.manual", status: "failed", errorMessage: "Local API 409: Esa nota ya está en el feed: https://www.instagram.com/p/DhAd5cDMaNP/" };
    expect(commandOutcome(command)).toMatchObject({ label: "Ya estaba publicada", tone: "info", protective: true });
    expect(jobFilterOf(command)).toBe("done");
  });
  it("un error desconocido muestra el mensaje real, limpio", () => {
    const outcome = commandOutcome({ type: "news.publish", status: "failed", errorMessage: "Local API 500: {\"detail\":\"WordPress no respondió\"}" });
    expect(outcome).toMatchObject({ label: "Falló", tone: "bad", reason: "WordPress no respondió" });
    expect(cleanError("Local API 409: algo")).toBe("algo");
  });
  it("cortes y estados intermedios", () => {
    expect(commandOutcome({ type: "xvideo.update", status: "failed", errorMessage: "fetch failed" }).label).toBe("Se cortó la conexión");
    expect(commandOutcome({ type: "x", status: "completed_unverified" }).tone).toBe("warn");
    expect(jobFilterOf({ type: "x", status: "running" })).toBe("active");
  });
  it("dice sobre qué actuó", () => {
    expect(commandSubject({ type: "news.publish", status: "completed", payload: { directNewsItems: [{ titulo: "Corte de luz" }], platforms: ["web", "instagram"] } })).toBe("Corte de luz → web, instagram");
    expect(commandSubject({ type: "xvideo.delete", status: "completed", payload: { jobIds: ["a", "b"] } })).toBe("2 videos");
  });
});
