// Navegación: cinco secciones y sub-vistas. Una sola fuente para el menú, el hash de la URL y los permisos.
export type SectionId = "inicio" | "videos" | "noticias" | "instagram" | "mas";
export type SectionDef = { id: SectionId; label: string; icon: "home" | "video" | "news" | "instagram" | "more"; menu?: boolean; hidden?: string[]; subs: Array<{ id: string; label: string; detail?: string; admin?: boolean }> };

export const SECTIONS: readonly SectionDef[] = [
  { id: "inicio", label: "Inicio", icon: "home", subs: [] },
  // "nuevo" abre directamente la hoja de alta (acceso rápido de Inicio); no aparece como pestaña.
  { id: "videos", label: "Videos", icon: "video", hidden: ["nuevo"], subs: [] },
  { id: "noticias", label: "Noticias", icon: "news", subs: [
    { id: "encontradas", label: "Encontradas", admin: true },
    { id: "preparadas", label: "Preparadas", admin: true },
    { id: "publicadas", label: "Publicadas", admin: true },
    { id: "nueva", label: "Nueva noticia" },
  ] },
  { id: "instagram", label: "Instagram", icon: "instagram", hidden: ["pendientes", "videos"], subs: [] },
  // "Más" es un menú: sin sub-vista se ve la lista de opciones.
  { id: "mas", label: "Más", icon: "more", menu: true, subs: [
    { id: "trabajos", label: "Trabajos", detail: "Todo lo que se pidió desde el panel y cómo terminó" },
    { id: "avisos", label: "Avisos", detail: "Problemas que detectó el monitor de la PC", admin: true },
    { id: "estado", label: "Estado del sistema", detail: "PC, WhatsApp, automatizaciones y cupos", admin: true },
    { id: "mantenimiento", label: "Mantenimiento", detail: "Limpiezas que borran: cada una explica qué toca", admin: true },
    { id: "auditoria", label: "Auditoría", detail: "Quién hizo qué y cuándo", admin: true },
    { id: "cuenta", label: "Cuenta", detail: "Contraseña, segundo factor y salir" },
  ] },
];

/** Una cuenta restringida (operador) solo ve publicación manual y su propia cola, como el servidor. */
const OPERATOR_SECTIONS: readonly SectionId[] = ["noticias", "mas"];

/** `item`: la pieza abierta dentro de la sección (un video, una noticia). Va en la URL: atrás vuelve a la lista. */
export type Place = { section: SectionId; sub: string; item?: string };

export function visibleSections(role: string | undefined): SectionDef[] {
  const admin = role === "admin";
  return SECTIONS.filter((section) => admin || OPERATOR_SECTIONS.includes(section.id))
    .map((section) => ({ ...section, subs: section.subs.filter((sub) => admin || !sub.admin) }));
}

/** Corrige cualquier lugar pedido (hash viejo, rol sin permiso) al más cercano permitido. */
export function resolvePlace(place: Partial<Place>, role: string | undefined): Place {
  const sections = visibleSections(role);
  const section = sections.find((item) => item.id === place.section) ?? sections[0]!;
  const sub = section.subs.find((item) => item.id === place.sub)?.id ?? (place.sub && section.hidden?.includes(place.sub) ? place.sub : undefined) ?? (section.menu ? "" : section.subs[0]?.id ?? "");
  const item = section.id === place.section && place.item ? place.item : undefined;
  return item ? { section: section.id, sub, item } : { section: section.id, sub };
}

export function parseHash(hash: string): Partial<Place> {
  const [path, rawItem] = hash.replace(/^#\/?/, "").split("/~");
  const [raw, sub] = (path ?? "").split("/");
  const section = raw === "hoy" ? "inicio" : raw; // enlaces viejos
  let item: string | undefined;
  try { item = rawItem ? decodeURIComponent(rawItem) : undefined; } catch { item = undefined; }
  return { section: SECTIONS.find((entry) => entry.id === section)?.id, sub: sub || undefined, ...(item ? { item } : {}) };
}
export function formatHash(place: Place): string {
  return `#/${place.section}${place.sub ? `/${place.sub}` : ""}${place.item ? `/~${encodeURIComponent(place.item)}` : ""}`;
}
