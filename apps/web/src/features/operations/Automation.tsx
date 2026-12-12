import { Badge, Card, type ContentItem, CopyButton, Empty, ReadableData, type RunCommand, TechnicalDetails, igPendingReasonLabel, shortDate, stageLabel, statusLabel } from "../../ui";
import { InstagramQueue } from "../instagram/instagram-queue";
import { confirmed } from "../../lib/format";
import { normalizeItems } from "../../lists";

export function Automation({ snapshots, run }: { snapshots: Record<string, any>; run: RunCommand }) {
  const status = snapshots["automation.status"]?.payload ?? {};
  const jobs = normalizeItems(snapshots["automation.jobs"]?.payload);
  const pendingPayload = snapshots["instagram.pending"]?.payload;
  const pending = normalizeItems(pendingPayload?.pending ?? pendingPayload);
  const platforms = status?.platforms ?? {};
  const queues = { whatsapp: status?.wpp_queues ?? {}, x: status?.x_queues ?? {} };
  const runtimeStatus = String(status?.status ?? "unknown");
  const runtimeRunning = ["running", "healthy"].includes(runtimeStatus);

  return (
    <div className="flow-page">
      <section className="grid two">
        <Card
          title="Runtime local"
          eyebrow="Control"
          actions={
            <>
              <button onClick={() => void run("automation.start", {})}>Iniciar</button>
              <button onClick={() => void run("automation.restart", {})}>Reiniciar</button>
              <button className="danger-ghost" onClick={() => confirmed("¿Detener la automatización local?") && void run("automation.stop", {})}>Detener</button>
            </>
          }
        >
          <div className={`runtime-callout ${runtimeRunning ? "good" : "warn"}`}>
            <strong>{runtimeRunning ? "Automatización en ejecución" : "Automatización detenida"}</strong>
            <span>{runtimeRunning ? "Los workers locales están disponibles para WhatsApp y X." : "El agente sigue conectado, pero los workers de navegador no están iniciados. Use Iniciar para habilitar WhatsApp y X."}</span>
          </div>
          <div className="data-grid runtime-grid">
            <div className="data-row"><span>Estado</span><strong>{runtimeRunning ? "En ejecución" : runtimeStatus === "stopped" ? "Detenido" : statusLabel(runtimeStatus)}</strong></div>
            <div className="data-row"><span>Modo</span><strong>{status?.mode === "local" ? "En esta PC" : String(status?.mode ?? "—")}</strong></div>
            <div className="data-row"><span>Runtime iniciado</span><strong>{status?.runtime_started ? "Sí" : "No"}</strong></div>
            <div className="data-row"><span>Última señal</span><strong>{shortDate(status?.runtime_heartbeat)}</strong></div>
            <div className="data-row"><span>Estado actualizado</span><strong>{shortDate(status?.updated_at)}</strong></div>
            <div className="data-row"><span>Eventos recientes</span><strong>{Array.isArray(status?.recent_events) ? status.recent_events.length : 0}</strong></div>
          </div>
          <TechnicalDetails value={status} label="Ver diagnóstico técnico del runtime" />
        </Card>
        <Card title="Sesiones y colas" eyebrow="Plataformas">
          <h3 className="subheading">Sesiones</h3>
          <ReadableData value={platforms} empty="Sin sesiones informadas." />
          <h3 className="subheading">Colas</h3>
          <ReadableData value={queues} empty="Sin métricas de colas." />
          <TechnicalDetails value={{ platforms, queues }} />
        </Card>
      </section>

      <InstagramQueue snapshot={snapshots["instagram.queue"]} run={run} />

      <Card
        title="Trabajos locales"
        eyebrow="Automatización"
        actions={<button className="danger-ghost" onClick={() => confirmed("¿Limpiar los trabajos locales finalizados?") && void run("automation.jobs.clear", {})}>Limpiar finalizados</button>}
      >
        <div className="table-wrap">
          <table>
            <thead><tr><th>Trabajo</th><th>Estado</th><th>Etapa</th><th>Progreso</th><th>Actualizado</th><th /></tr></thead>
            <tbody>
              {jobs.map((job) => {
                const id = String(job.job_id ?? job.id ?? "");
                const active = ["queued", "claimed", "running", "processing"].includes(String(job.status));
                return (
                  <tr key={id}>
                    <td><strong>{String(job.title ?? job.type ?? "Trabajo local")}</strong><small className="command-code">{id.slice(0, 12)}</small></td>
                    <td><Badge status={String(job.status ?? "unknown")} /></td>
                    <td>{stageLabel(String(job.current_stage ?? "")) || "—"}</td>
                    <td><div className="progress-cell"><div><span style={{ width: `${Math.max(0, Math.min(100, Number(job.progress_percent ?? 0)))}%` }} /></div><small>{Number(job.progress_percent ?? 0)}%</small></div></td>
                    <td>{shortDate(job.updated_at)}</td>
                    <td>{active && <button onClick={() => confirmed("¿Cancelar este trabajo local?") && void run("automation.job.cancel", { jobId: id })}>Cancelar</button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!jobs.length && <Empty text="No hay trabajos locales sincronizados" />}
      </Card>

      <Card title="Pendientes de Instagram" eyebrow="Intervención">
        <div className="ig-pending-list">
          {pending.map((item, index) => (
            <InstagramPendingCard key={String(item.id ?? item.pending_id ?? index)} item={item} run={run} />
          ))}
          {!pending.length && <Empty text="No hay pendientes de Instagram" detail="Nada esperando reintento o intervención manual en este momento." />}
        </div>
      </Card>
    </div>
  );
}

// Rendered when an Instagram publish attempt gets deferred (rate limit, daily
// cap, publish failure, etc). Before this card, "Pendientes de Instagram"
// only showed a reason code and a timestamp, so there was no way to tell
// what was actually queued for retry without digging into server logs. This
// surfaces the full caption and images so an operator can judge the post on
// sight, and offers copy/download so it can be posted by hand if the retry
// keeps failing.
function InstagramPendingCard({ item, run }: { item: ContentItem; run: RunCommand }) {
  const id = String(item.id ?? item.pending_id ?? "");
  const payload = item.payload && typeof item.payload === "object" ? item.payload : {};
  const caption = String(payload.caption ?? item.caption ?? item.texto_instagram ?? "").trim();
  const rawImages = payload.imagenes ?? item.imagenes ?? item.imagenes_url ?? [];
  const images: string[] = Array.isArray(rawImages)
    ? rawImages.map((value: unknown) => String(value ?? "").trim()).filter(Boolean)
    : typeof rawImages === "string" && rawImages.trim()
      ? [rawImages.trim()]
      : [];
  const status = String(item.status ?? "waiting_manual_retry");
  const attempts = Number(item.attempts ?? 0);
  const lastError = String(item.last_error ?? item.error ?? "").trim();
  const source = String(item.source ?? "").trim();
  const igKey = String(payload.ig_key ?? item.ig_key ?? "").trim();
  const busy = status === "retrying";

  return (
    <article className="ig-pending-card">
      <div className="ig-pending-head">
        <div className="ig-pending-headline">
          <Badge status={status} />
          <strong>{igPendingReasonLabel(String(item.reason ?? ""))}</strong>
        </div>
        <div className="actions">
          <button disabled={busy || status === "manual"} onClick={() => void run("instagram.pending.retry", { pendingId: id })}>{busy ? "Reintentando…" : "Reintentar"}</button>
          <button className="danger-ghost" onClick={() => confirmed("¿Eliminar este pendiente de Instagram? Esta acción no se puede deshacer.") && void run("instagram.pending.delete", { pendingId: id })}>Eliminar</button>
        </div>
      </div>

      <div className="ig-pending-meta">
        <span>Intentos<strong>{attempts}</strong></span>
        <span>Creado<strong>{shortDate(item.created_at)}</strong></span>
        <span>Actualizado<strong>{shortDate(item.updated_at)}</strong></span>
        {source && <span>Origen<strong>{source}</strong></span>}
        {igKey && <span>Clave<strong>{igKey.slice(0, 16)}</strong></span>}
      </div>

      {lastError && <div className="inline-error"><strong>Error técnico: </strong>{lastError}</div>}

      {caption ? (
        <div className="ig-pending-caption">
          <div className="ig-pending-caption-head">
            <span>Texto de la publicación ({caption.length} caracteres)</span>
            <CopyButton text={caption} label="Copiar texto" />
          </div>
          <p>{caption}</p>
        </div>
      ) : (
        <Empty text="Esta publicación no tiene texto guardado" />
      )}

      {images.length > 0 ? (
        <div className="ig-pending-images">
          {images.map((url, index) => (
            <figure className="ig-pending-image" key={`${id}-${index}`}>
              <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.style.display = "none"; }} />
              <a className="button" href={url} download target="_blank" rel="noreferrer">
                Descargar{images.length > 1 ? ` imagen ${index + 1}` : " imagen"}
              </a>
            </figure>
          ))}
        </div>
      ) : (
        <Empty text="Esta publicación no tiene imágenes guardadas" />
      )}

      <TechnicalDetails value={item} label="Ver detalle técnico (JSON)" />
    </article>
  );
}
