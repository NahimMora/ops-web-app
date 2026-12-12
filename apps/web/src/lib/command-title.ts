// Título real de la pieza que toca un comando, para mostrar "Video de los vecinos de San Benito" en vez de "Publicar video".
// Solo usa correlaciones fiables: el payload del propio comando o el trabajo de video con el mismo id.
type Item = Record<string, any>;
const text = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim();

export function commandTitle(command: { type: string; payload: unknown; result?: unknown }, videoJobs: ReadonlyArray<Item> = []): string {
  const payload = (command.payload ?? {}) as Item;
  const byJob = (id: unknown) => text(videoJobs.find((job) => String(job.id ?? job.job_id) === String(id))?.title);
  if (Array.isArray(payload.directNewsItems) && payload.directNewsItems.length) {
    const first = text(payload.directNewsItems[0]?.titulo ?? payload.directNewsItems[0]?.title);
    const more = payload.directNewsItems.length - 1;
    return first ? `${first}${more > 0 ? ` y ${more} más` : ""}` : "";
  }
  if (payload.post && typeof payload.post === "object") return text(payload.post.titulo ?? payload.post.title);
  if (command.type.startsWith("xvideo.") && payload.jobId) return text(payload.title) || byJob(payload.jobId) || text((command.result as Item | null)?.title);
  if (Array.isArray(payload.jobIds) && payload.jobIds.length) {
    const first = byJob(payload.jobIds[0]);
    return first ? `${first}${payload.jobIds.length > 1 ? ` y ${payload.jobIds.length - 1} más` : ""}` : "";
  }
  if (command.type === "xvideo.create_url") return text(payload.title) || text(payload.sourceUrl);
  return "";
}
