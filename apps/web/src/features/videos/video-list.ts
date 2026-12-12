// Lista de videos: filtros, búsqueda y carga progresiva (sin librerías de virtualización).
export type VideoFilter = "all" | "working" | "ready" | "published" | "error";
export const VIDEO_FILTERS: ReadonlyArray<{ id: VideoFilter; label: string }> = [
  { id: "all", label: "Todos" }, { id: "working", label: "En proceso" }, { id: "ready", label: "Listos" },
  { id: "published", label: "Publicados" }, { id: "error", label: "Con error" },
];
export const PAGE_SIZE = 20;

export function filterOf(job: Record<string, any>): Exclude<VideoFilter, "all"> {
  const status = String(job.status ?? "");
  if (status === "ready") return "ready";
  if (status === "completed") return "published";
  if (status === "failed") return "error";
  return "working";
}

export function filterJobs(jobs: Array<Record<string, any>>, filter: VideoFilter, query: string): Array<Record<string, any>> {
  const needle = query.trim().toLowerCase();
  return jobs.filter((job) => (filter === "all" || filterOf(job) === filter)
    && (!needle || [job.title, job.caption, job.source_url, job.job_id].some((value) => String(value ?? "").toLowerCase().includes(needle))));
}

export function filterCounts(jobs: Array<Record<string, any>>): Record<VideoFilter, number> {
  const counts: Record<VideoFilter, number> = { all: jobs.length, working: 0, ready: 0, published: 0, error: 0 };
  for (const job of jobs) counts[filterOf(job)] += 1;
  return counts;
}

export const jobId = (job: Record<string, any>, index = 0) => String(job.job_id ?? job.id ?? index);
