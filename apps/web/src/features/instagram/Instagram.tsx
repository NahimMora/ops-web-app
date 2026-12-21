import { Segmented } from "../../components/ui/Segmented";
import { Empty, type RunCommand } from "../../ui";
import { normalizeItems } from "../../lists";
import { InstagramQueue } from "./instagram-queue";
import { InstagramPendingCard } from "./InstagramPending";
import { InstagramVideos } from "./InstagramVideos";
import { pendingInstagramVideos } from "./instagram-videos";

/** Instagram: las notas que esperan (cola y pendientes de reintento) y, aparte, los videos que quedaron sin cupo. */
export function Instagram({ sub, go, snapshots, run }: { sub?: string; go?(sub: string): void; snapshots: Record<string, any>; run: RunCommand }) {
  const pendingPayload = snapshots["instagram.pending"]?.payload;
  const pending = normalizeItems(pendingPayload?.pending ?? pendingPayload);
  const videos = pendingInstagramVideos(snapshots).length;
  const tab = sub === "pendientes" || sub === "videos" ? sub : "manual";
  return (
    <div className="flow-page">
      <Segmented label="Instagram" value={tab} onChange={(id) => go?.(id === "manual" ? "" : id)}
        options={[{ id: "manual", label: "Cola" }, { id: "pendientes", label: "Pendientes", count: pending.length }, { id: "videos", label: "Videos", count: videos }]} />
      {tab === "manual" && <InstagramQueue snapshot={snapshots["instagram.queue"]} run={run} />}
      {tab === "videos" && <InstagramVideos snapshots={snapshots} run={run} />}
      {tab === "pendientes" &&
      <section aria-label="Pendientes de reintento">
        <p className="page-intro">Publicaciones que fallaron y esperan un reintento. Nada se marca como publicado desde acá: si ya la subiste a mano, el sistema lo detecta solo.</p>
        <div className="ig-pending-list">
          {pending.map((item, index) => <InstagramPendingCard key={String(item.id ?? item.pending_id ?? index)} item={item} run={run} />)}
          {!pending.length && <Empty text="No hay pendientes" detail="Nada espera reintento ni intervención manual." />}
        </div>
      </section>}
    </div>
  );
}
