// Navegación: cinco secciones y sub-vistas. Una sola fuente para el menú, el hash de la URL y los permisos.
export type SectionId = "hoy" | "videos" | "noticias" | "instagram" | "mas";
export type SectionDef = { id: SectionId; label: string; icon: "today" | "video" | "news" | "instagram" | "more"; subs: Array<{ id: string; label: string; admin?: boolean }> };

export const SECTIONS: readonly SectionDef[] = [
  { id: "hoy", label: "Hoy", icon: "today", subs: [] },
  { id: "videos", label: "Videos", icon: "video", subs: [] },
  { id: "noticias", label: "Noticias", icon: "news", subs: [
    { id: "encontradas", label: "Encontradas", admin: true },
    { id: "preparadas", label: "Preparadas", admin: true },
    { id: "publicadas", label: "Publicadas", admin: true },
    { id: "nueva", label: "Nueva noticia" },
  ] },
  { id: "instagram", label: "Instagram", icon: "instagram", subs: [] },
  { id: "mas", label: "Más", icon: "more", subs: [
    { id: "trabajos", label: "Trabajos" },
    { id: "avisos", label: "Avisos", admin: true },
    { id: "estado", label: "Estado del sistema", admin: true },
    { id: "mantenimiento", label: "Mantenimiento", admin: true },
    { id: "auditoria", label: "Auditoría", admin: true },
    { id: "cuenta", label: "Cuenta" },
  ] },
];

/** Una cuenta restringida (operador) solo ve publicación manual y su propia cola, como el servidor. */
const OPERATOR_SECTIONS: readonly SectionId[] = ["noticias", "mas"];

export type Place = { section: SectionId; sub: string };

export function visibleSections(role: string | undefined): SectionDef[] {
  const admin = role === "admin";
  return SECTIONS.filter((section) => admin || OPERATOR_SECTIONS.includes(section.id))
    .map((section) => ({ ...section, subs: section.subs.filter((sub) => admin || !sub.admin) }));
}

/** Corrige cualquier lugar pedido (hash viejo, rol sin permiso) al más cercano permitido. */
export function resolvePlace(place: Partial<Place>, role: string | undefined): Place {
  const sections = visibleSections(role);
  const section = sections.find((item) => item.id === place.section) ?? sections[0]!;
  const sub = section.subs.find((item) => item.id === place.sub)?.id ?? section.subs[0]?.id ?? "";
  return { section: section.id, sub };
}

export function parseHash(hash: string): Partial<Place> {
  const [section, sub] = hash.replace(/^#\/?/, "").split("/");
  return { section: SECTIONS.find((item) => item.id === section)?.id, sub: sub || undefined };
}
export function formatHash(place: Place): string {
  return `#/${place.section}${place.sub ? `/${place.sub}` : ""}`;
}
