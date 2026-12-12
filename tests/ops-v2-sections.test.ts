import { describe, expect, it } from "vitest";
import { parseHash, resolvePlace } from "../apps/web/src/app/sections.js";

describe("navegación", () => {
  it("Inicio reemplaza a Hoy y los enlaces viejos siguen funcionando", () => {
    expect(resolvePlace(parseHash("#/hoy"), "admin")).toEqual({ section: "inicio", sub: "" });
    expect(resolvePlace(parseHash("#/inicio"), "admin").section).toBe("inicio");
  });
  it("Más sin sub-vista es el menú; con sub-vista abre esa pantalla", () => {
    expect(resolvePlace(parseHash("#/mas"), "admin")).toEqual({ section: "mas", sub: "" });
    expect(resolvePlace(parseHash("#/mas/mantenimiento"), "admin")).toEqual({ section: "mas", sub: "mantenimiento" });
    expect(resolvePlace(parseHash("#/mas/mantenimiento"), "operator")).toEqual({ section: "mas", sub: "" }); // sin permiso: vuelve al menú
  });
  it("Noticias sigue abriendo su primera sub-vista", () => {
    expect(resolvePlace(parseHash("#/noticias"), "admin")).toEqual({ section: "noticias", sub: "encontradas" });
  });
});
