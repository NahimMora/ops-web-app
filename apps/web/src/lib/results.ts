// Resultado por destino. Lee las estructuras reales de resultados (video: job.platform_results; noticias:
// command.result.summary). La falta de información NUNCA se muestra como pendiente ni como publicado.
import { isSuspended, platformLabel } from "./platforms";

export type DestStatus = "confirmed" | "partial" | "failed" | "uncertain" | "skipped" | "duplicate" | "pending" | "unknown";

export type DestResult = {
  key: string;
  label: string;
  status: DestStatus;
  /** Explicación breve para la persona (no el JSON). */
  detail?: string;
  link?: string;
  children?: DestResult[];
  /** Falso para destinos suspendidos: se muestran tal como quedaron pero no cuentan en el resultado general. */
  counts: boolean;
};

export const DEST_STATUS_TEXT: Record<DestStatus, string> = {
  confirmed: "Publicado",
  partial: "Publicado parcialmente",
  failed: "No salió",
  uncertain: "No se pudo confirmar",
  skipped: "Omitido",
  duplicate: "Ya estaba publicado",
  pending: "En proceso",
  unknown: "Sin información",
};

const rec = (value: unknown): value is Record<string, any> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const num = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);

const ERROR_TEXT: Record<string, string> = {
  x_rate_limited: "Alcanzó el límite diario.",
  web_url_required: "Depende de la nota en WordPress, que no salió primero.",
  already_published: "Ya estaba publicado: no se repitió.",
};

function firstLink(entry: Record<string, any>): string | undefined {
  for (const key of ["instagram_url", "permalink_url", "permalink", "video_url", "url", "link"]) {
    const value = entry[key];
    if (typeof value === "string" && /^https?:\/\//i.test(value)) return value;
  }
  return undefined;
}

function reasonOf(entry: Record<string, any>): string | undefined {
  const code = String(entry.error_code ?? "").trim();
  const message = String(entry.error_message ?? entry.error ?? "").trim();
  if (ERROR_TEXT[code]) return ERROR_TEXT[code];
  return message || (code ? code.replace(/_/g, " ") : undefined);
}

/** Un solo destino (o una página) a partir de su entrada de resultado. */
export function classifyEntry(key: string, label: string, entry: unknown): DestResult {
  const counts = !isSuspended(key);
  if (!rec(entry)) return { key, label, status: "unknown", detail: "El sistema no informó el resultado.", counts };
  const status = String(entry.status ?? "").toLowerCase();
  const link = firstLink(entry);
  const code = String(entry.error_code ?? "");
  if (entry.publish_uncertain || ["unverified", "completed_unverified", "revision"].includes(status)) {
    return { key, label, status: "uncertain", detail: "Pudo haber salido. Verificá en la plataforma antes de reintentar.", link, counts };
  }
  if (code === "already_published") return { key, label, status: "duplicate", detail: ERROR_TEXT.already_published, link, counts };
  if (status === "skipped") return { key, label, status: "skipped", detail: reasonOf(entry), counts };
  const total = num(entry.targets_total);
  const failedTargets = num(entry.targets_failed ?? entry.messages_failed ?? entry.items_failed);
  const okTargets = num(entry.targets_success ?? entry.messages_sent ?? entry.items_success);
  const partialTargets = num(entry.targets_partial_success);
  if (status === "partial_success" || (status !== "failed" && (partialTargets > 0 || (failedTargets > 0 && okTargets > 0)))) {
    return { key, label, status: "partial", detail: total ? `${okTargets} de ${total} grupos` : undefined, link, counts };
  }
  if (status === "failed" || (failedTargets > 0 && okTargets === 0)) {
    return { key, label, status: "failed", detail: reasonOf(entry), counts };
  }
  if (status === "success" || okTargets > 0) {
    return { key, label, status: "confirmed", detail: total ? `${okTargets} de ${total} grupos` : undefined, link, counts };
  }
  return { key, label, status: "unknown", detail: "El sistema no informó el resultado.", counts };
}

function pagesOf(entry: Record<string, any>): Array<[string, unknown]> {
  const pages = entry.pages;
  if (Array.isArray(pages)) return pages.map((page, index) => [String(rec(page) ? page.page_name ?? page.name ?? page.page_id ?? index + 1 : index + 1), page]);
  if (rec(pages)) return Object.entries(pages);
  return [];
}

/**
 * Destinos de un video. `requested` son los destinos pedidos al publicar: sin entrada y con el video publicándose
 * quedan "En proceso"; sin entrada y sin publicación en curso, "Sin información" (nunca "Pendiente").
 */
export function videoDestinations(job: Record<string, any> | null | undefined, requested: readonly string[] = [], publishing = false): DestResult[] {
  const results = rec(job?.platform_results) ? (job!.platform_results as Record<string, any>) : {};
  const rows: DestResult[] = [];
  for (const [key, entry] of Object.entries(results)) {
    if (key === "whatsapp_test") continue; // el grupo de prueba no es una publicación
    const row = classifyEntry(key, platformLabel(key), entry);
    if (key === "facebook" && rec(entry)) {
      const pages = pagesOf(entry).map(([name, page], index) => classifyEntry(`facebook:${name}`, `Página ${index + 1}`, page));
      if (pages.length) {
        row.children = pages;
        const confirmed = pages.filter((page) => page.status === "confirmed").length;
        if (pages.some((page) => page.status === "uncertain")) row.status = "uncertain";
        else if (row.status === "confirmed" && confirmed < pages.length) row.status = "partial";
        row.detail = `${confirmed} de ${pages.length} páginas`;
      }
    }
    rows.push(row);
  }
  for (const key of requested) {
    if (key in results) continue;
    rows.push({
      key, label: platformLabel(key), counts: !isSuspended(key),
      status: publishing ? "pending" : "unknown",
      detail: publishing ? "Se está publicando." : "El sistema no informó el resultado.",
    });
  }
  return rows;
}

/** Destinos de un pedido de publicar noticias (command.result.summary). */
export function newsDestinations(command: { payload?: any; result?: any; status?: string } | null | undefined): DestResult[] {
  const platforms: string[] = Array.isArray(command?.payload?.platforms) ? command!.payload.platforms.map(String) : [];
  const summary = rec(command?.result) && rec(command!.result.summary) ? (command!.result.summary as Record<string, any>) : null;
  const finished = ["completed", "partial_success", "failed", "completed_unverified", "requires_attention", "cancelled"].includes(String(command?.status));
  return platforms.map((key) => {
    const entry = summary ? summary[key] : undefined;
    if (entry === undefined) {
      return { key, label: platformLabel(key), counts: !isSuspended(key), status: finished ? "unknown" : "pending", detail: finished ? "El sistema no informó el resultado." : "Se está publicando." } as DestResult;
    }
    return classifyEntry(key, platformLabel(key), entry);
  });
}

export type Outcome = "confirmed" | "partial" | "failed" | "uncertain" | "pending" | "none";

/** Resultado general: lo incierto manda; luego lo parcial. Los destinos suspendidos no cuentan. */
export function overallOutcome(rows: readonly DestResult[]): Outcome {
  const counted = rows.filter((row) => row.counts);
  if (!counted.length) return "none";
  if (counted.some((row) => row.status === "uncertain")) return "uncertain";
  if (counted.some((row) => row.status === "pending")) return "pending";
  const done = (row: DestResult) => row.status === "confirmed" || row.status === "duplicate";
  if (counted.every(done)) return "confirmed";
  if (counted.every((row) => row.status === "unknown")) return "none";
  // Sin información sobre algún destino y sin fallos conocidos: no se afirma ni éxito total ni parcial.
  if (counted.some((row) => row.status === "unknown") && !counted.some((row) => row.status === "partial")) return "uncertain";
  const anyOk = counted.some((row) => done(row) || row.status === "partial");
  return anyOk ? "partial" : "failed";
}

export const OUTCOME_TEXT: Record<Outcome, string> = {
  confirmed: "Publicado en todos los destinos",
  partial: "Publicado parcialmente",
  failed: "No se pudo publicar",
  uncertain: "Resultado sin confirmar",
  pending: "Publicando",
  none: "Sin resultado de publicación",
};
