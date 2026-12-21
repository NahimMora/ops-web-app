import { normalizeItems } from "../../lists";

/** Videos que no salieron en Instagram por falta de cupo (21/12). El backend decide cuáles (`instagram_pending`). */
export function pendingInstagramVideos(snapshots: Record<string, any>): any[] {
  return normalizeItems(snapshots["xvideo.jobs"]?.payload)
    .filter((job: any) => job?.instagram_pending)
    .sort((a: any, b: any) => String(b.instagram_pending.desde).localeCompare(String(a.instagram_pending.desde)));
}
