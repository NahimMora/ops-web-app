import { describe, expect, it } from "vitest";
import { commandTitle } from "../apps/web/src/lib/command-title.js";

describe("título real de un comando", () => {
  it("usa el titular de la noticia publicada y cuenta el resto", () => {
    expect(commandTitle({ type: "news.publish", payload: { directNewsItems: [{ titulo: "Corte de agua en zona sur" }, { titulo: "Otra" }] } })).toBe("Corte de agua en zona sur y 1 más");
  });
  it("usa el título del trabajo de video por id cuando el pedido no lo trae", () => {
    expect(commandTitle({ type: "xvideo.publish", payload: { jobId: "v1" } }, [{ id: "v1", title: "Reclamo en San Benito" }])).toBe("Reclamo en San Benito");
    expect(commandTitle({ type: "xvideo.publish", payload: { jobId: "v9" } }, [])).toBe("");
  });
  it("posts de WordPress compartidos", () => {
    expect(commandTitle({ type: "wordpress.share", payload: { post: { titulo: "Cronograma de pagos" } } })).toBe("Cronograma de pagos");
  });
});
