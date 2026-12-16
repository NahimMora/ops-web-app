// Cuándo sale una nota de la cola de Instagram, dicho en concreto: hora, cuánto falta y qué tan seguro es.
type Item = Record<string, any>;
export type Eta = { text: string; detail: string; tone: "ok" | "info" | "warn" | "neutral" | "brand" };

const TZ = "America/Argentina/Salta";
const hour = (value: Date) => value.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: TZ });
const dayKey = (value: Date) => value.toLocaleDateString("es-AR", { timeZone: TZ });

function inWords(minutes: number): string {
  if (minutes < 1) return "ya";
  if (minutes < 60) return `en ${Math.round(minutes)} min`;
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes - hours * 60);
  return `en ${hours} h${rest >= 5 ? ` ${rest} min` : ""}`;
}

export function etaText(item: Item, now = new Date()): Eta {
  if (item.estado === "manual") return { text: "La publicás vos", detail: "", tone: "brand" };
  if (item.estado === "publicando") return { text: "Saliendo ahora", detail: "", tone: "ok" };
  const from = new Date(String(item.estimado?.desde ?? ""));
  const to = new Date(String(item.estimado?.hasta ?? ""));
  if (Number.isNaN(from.getTime())) {
    if (item.puede_vencer) return { text: "Puede vencer sin salir", detail: "No entra en los cupos antes de vencer. Si es importante, publicala a mano.", tone: "warn" };
    if (item.estado === "espera_manual") return { text: "Espera a una persona", detail: "", tone: "warn" };
    return { text: "Sin horario todavía", detail: item.estado === "preparando" ? "Se calcula cuando la placa esté lista." : "", tone: "neutral" };
  }
  const validTo = Number.isNaN(to.getTime()) ? from : to;
  // Punto medio de la ventana: una hora concreta es más útil que un rango largo, y el rango va en el detalle.
  const mid = new Date((from.getTime() + validTo.getTime()) / 2);
  const minutes = (mid.getTime() - now.getTime()) / 60_000;
  const otherDay = dayKey(mid) !== dayKey(now) ? (dayKey(mid) === dayKey(new Date(now.getTime() + 86_400_000)) ? "mañana " : `${mid.toLocaleDateString("es-AR", { day: "numeric", month: "numeric", timeZone: TZ })} `) : "";
  const text = minutes <= 0 ? "Sale en la próxima corrida" : `Sale ${otherDay}~${hour(mid)} · ${inWords(minutes)}`;
  const range = validTo.getTime() - from.getTime() > 5 * 60_000 ? `Entre las ${hour(from)} y las ${hour(validTo)}.` : "";
  const detail = item.puede_vencer ? `${range} Podría vencer antes de su turno: si es importante, publicala a mano.`.trim() : range;
  return { text, detail, tone: item.puede_vencer ? "warn" : "info" };
}
