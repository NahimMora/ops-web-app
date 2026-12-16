import { Segmented } from "../../components/ui/Segmented";
import { Empty, type RunCommand } from "../../ui";
import { normalizeItems } from "../../lists";
import { InstagramQueue } from "./instagram-queue";
import { InstagramPendingCard } from "./InstagramPending";

/** Instagram: lo que espera publicación manual y lo que quedó pendiente de reintento, en un solo lugar. */
export function Instagram({ sub, go, snapshots, run }: { sub?: string; go?(sub: string): void; snapshots: Record<string, any>; run: RunCommand }) {
  const pendingPayload = snapshots["instagram.pending"]?.payload;
  const pending = normalizeItems(pendingPayload?.pending ?? pendingPayload);
  return (
    <div className="flow-page">
      <Segmented label="Instagram" value={sub || "manual"} onChange={(id) => go?.(id === "manual" ? "" : id)}
        options={[{ id: "manual", label: "Cola" }, { id: "pendientes", label: "Pendientes", count: pending.length }]} />
      {sub !== "pendientes" ? <InstagramQueue snapshot={snapshots["instagram.queue"]} run={run} /> :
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
