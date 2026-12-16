import { useState } from "react";
import { commandRefusal } from "../../lib/command-result";
import { Icon } from "../../components/Icon";
import { Badge, CopyButton, TechnicalDetails, igPendingReasonLabel, shortDate, type ContentItem, type RunCommand } from "../../ui";
import { confirmed } from "../../lib/format";
import { Clamp, ZoomImage } from "../../components/ui/Lightbox";

// Pendiente de Instagram: se muestra con texto e imágenes para juzgarlo y publicarlo a mano si el reintento falla.
// Nunca se marca como publicado desde acá: lo decide el backend.
// Detalle original: when an Instagram publish attempt gets deferred (rate limit, daily
// cap, publish failure, etc). Before this card, "Pendientes de Instagram"
// only showed a reason code and a timestamp, so there was no way to tell
// what was actually queued for retry without digging into server logs. This
// surfaces the full caption and images so an operator can judge the post on
// sight, and offers copy/download so it can be posted by hand if the retry
// keeps failing.
export function InstagramPendingCard({ item, run }: { item: ContentItem; run: RunCommand }) {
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
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState("");
  const busy = status === "retrying" || sending;
  async function act(type: "instagram.pending.retry" | "instagram.pending.delete") {
    if (!id || busy) return;
    setSending(true);
    setProblem("");
    try {
      const command = await run(type, { pendingId: id });
      setProblem(command ? await commandRefusal(command.id) : "Pedido sin confirmar. Revisá Trabajos antes de repetirlo.");
    } finally { setSending(false); }
  }

  return (
    <article className="ig-card">
      <div className="ig-card-main">
        {images[0] ? <ZoomImage src={images[0]} className="ig-thumb" /> : <span className="ig-thumb is-empty"><Icon name="image" /></span>}
        <div className="ig-card-text">
          <span className="ig-eta"><Badge status={status} /></span>
          <strong>{igPendingReasonLabel(String(item.reason ?? ""))}</strong>
          <small>{attempts === 1 ? "1 intento" : `${attempts} intentos`} · desde {shortDate(item.created_at)}{source ? ` · ${source}` : ""}</small>
        </div>
      </div>
      {problem && <p role="alert" className="note tone-warn">{problem}</p>}
      {lastError && <p className="note tone-bad">{lastError}</p>}
      {images.length > 1 && <div className="ig-more-images">{images.slice(1).map((url) => <ZoomImage key={url} src={url} className="ig-thumb small" />)}</div>}
      {caption ? (
        <div className="ig-caption">
          <div className="ig-caption-head"><span>Texto ({caption.length} caracteres)</span><CopyButton text={caption} label="Copiar" className="link-btn" /></div>
          <Clamp text={caption} lines={2} />
        </div>
      ) : <p className="muted">Sin texto guardado.</p>}
      <div className="ig-links">
        {images.map((url, index) => <a key={`${id}-${index}`} className="link-btn" href={url} download target="_blank" rel="noreferrer"><Icon name="download" size={14} />Bajar{images.length > 1 ? ` ${index + 1}` : " imagen"}</a>)}
      </div>
      <div className="ig-actions">
        <button className="btn ghost danger-text" disabled={busy} onClick={() => confirmed("¿Eliminar este pendiente de Instagram? Esta acción no se puede deshacer.") && void act("instagram.pending.delete")}><Icon name="trash" size={16} />Eliminar</button>
        <button className="btn primary" disabled={busy || status === "manual"} onClick={() => void act("instagram.pending.retry")}><Icon name="refresh" size={16} />{busy ? "Reintentando…" : "Reintentar"}</button>
      </div>
      <TechnicalDetails value={item} label="Detalle técnico" />
    </article>
  );
}
