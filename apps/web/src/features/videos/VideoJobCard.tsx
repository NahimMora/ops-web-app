import { useEffect, useState } from "react";
import { Badge, Field, MiniProgressBar, TechnicalDetails, shortDate, stageLabel, statusLabel, type ContentItem, type RunCommand } from "../../ui";
import { clearDraft, editField, fieldValue, isDirty, loadDraft, reconcileField, restoreField, saveDraft, type FieldState } from "../../lib/drafts";
import { useSession } from "../../app/session";
import { VIDEO_PLATFORM_KEYS } from "../../lib/platforms";
import { videoDestinations } from "../../lib/results";
import { DestinationPicker, type Destinations } from "./DestinationPicker";
import { DestinationResults } from "./DestinationResults";
import { SAVE_TEXT, isPreviewStale, saveStateOf, titleOverlayWarning, videoErrorMessage } from "./video-helpers";

export function VideoJobCard({ job, snapshots, run }: { job: ContentItem; snapshots: Record<string, any>; run: RunCommand }) {
  const id = String(job.job_id ?? job.id ?? "");
  const serverTitle = String(job.title ?? ""); const serverCaption = String(job.caption ?? "");
  const { userId } = useSession();
  const stored = useState(() => loadDraft(userId, "video", id))[0];
  const [title, setTitle] = useState<FieldState>(() => restoreField(serverTitle, stored, "title"));
  const [caption, setCaption] = useState<FieldState>(() => restoreField(serverCaption, stored, "caption"));
  const [conflict, setConflict] = useState(false);
  const [restored, setRestored] = useState(() => Boolean(stored) && (isDirty(restoreField(serverTitle, stored, "title")) || isDirty(restoreField(serverCaption, stored, "caption"))));
  const [saving, setSaving] = useState(false);
  const [dest, setDest] = useState<Destinations | null>(null);
  const [requested, setRequested] = useState<string[]>([]);

  // El polling trae el trabajo nuevo: lo que la persona escribió se protege; el resto se actualiza.
  useEffect(() => {
    const t = reconcileField(title, serverTitle); const c = reconcileField(caption, serverCaption);
    setTitle(t.state); setCaption(c.state); setConflict(t.conflict || c.conflict);
    if (!isDirty(t.state) && !isDirty(c.state)) setSaving(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverTitle, serverCaption]);

  const status = String(job.status ?? "");
  const dirty = isDirty(title) || isDirty(caption);
  // Borrador local: lo escrito sobrevive a un cambio de sección o a una recarga; se borra al quedar guardado.
  useEffect(() => {
    if (!dirty) { clearDraft(userId, "video", id); return; }
    saveDraft(userId, "video", id, { base: { title: title.base, caption: caption.base }, values: { title: fieldValue(title), caption: fieldValue(caption) }, at: Date.now() });
  }, [dirty, title, caption, userId, id]);
  function discard() { setTitle({ base: title.base, draft: null }); setCaption({ base: caption.base, draft: null }); setRestored(false); clearDraft(userId, "video", id); }
  const rerenderPending = Boolean(job.rerender_pending);
  const state = saveStateOf({ status, dirty, saving, rerenderPending });
  const busy = rerenderPending || ["queued", "processing", "publishing", "enhancing"].includes(status);
  const ready = status === "ready" && !busy;
  const canPublish = ready && !dirty && !saving && Boolean(dest?.ready);
  const publishing = status === "publishing";
  const errorMessage = videoErrorMessage(job);
  const previewStale = isPreviewStale(job);
  const previewNeedsRetry = job.preview_upload_status === "error" || previewStale;
  const renderProgress = status === "processing" ? Number(job.render_progress_percent ?? 0) : 0;
  const titleWarning = titleOverlayWarning(fieldValue(title));
  const results = videoDestinations(job, requested, publishing);

  async function save() {
    // Solo viajan los campos que la persona cambió: un campo intacto o vacío nunca se manda como edición.
    const payload: Record<string, unknown> = { jobId: id };
    if (isDirty(title)) payload.title = fieldValue(title).trim();
    if (isDirty(caption)) payload.caption = fieldValue(caption).trim();
    if (Object.keys(payload).length === 1 && !previewNeedsRetry) return;
    setSaving(true);
    const command = await run("xvideo.update", payload, previewNeedsRetry && !dirty ? "Reintento de vista previa encolado" : isDirty(title) ? "Cambio de título encolado: se vuelve a armar el video" : "Texto guardado");
    if (!command) setSaving(false); // falló el pedido: se conserva lo escrito
  }
  async function publish() {
    if (!dest?.ready) return;
    setRequested(dest.platforms);
    await run("xvideo.publish", { jobId: id, platforms: dest.platforms, whatsappGroups: dest.groups, whatsappGroupSet: dest.groupSet }, "Publicación de video encolada");
  }

  return (
    <article className="video-card" aria-label={fieldValue(title) || "Video"}>
      <div className="video-card-head">
        <Badge status={status || "unknown"} /><small>{shortDate(job.updated_at ?? job.created_at)}</small>
      </div>
      {renderProgress > 0 && <MiniProgressBar label="Armando el video…" percent={renderProgress} />}
      {publishing && <MiniProgressBar label={stageLabel(String(job.publish_step ?? "")) || "Publicando…"} indeterminate />}
      {errorMessage && <div className="inline-error" role="alert">{errorMessage}</div>}
      {job.preview_url && job.preview_upload_status === "ready" && Number(job.preview_revision) === Number(job.render_revision)
        && <video className="video-preview" src={String(job.preview_url)} controls playsInline preload="none" />}
      {job.preview_upload_status && job.preview_upload_status !== "ready" && (
        <div className={previewNeedsRetry ? "inline-warning" : "preview-state"}>
          Vista previa: {statusLabel(String(job.preview_upload_status))}{job.preview_error ? ` · ${String(job.preview_error)}` : ""}
        </div>
      )}
      <Field label="Título"><input value={fieldValue(title)} maxLength={180} onChange={(event) => { setSaving(false); setTitle(editField(title, event.target.value)); }} /></Field>
      {titleWarning && <div className="inline-warning">{titleWarning}</div>}
      <Field label="Texto para redes"><textarea rows={4} value={fieldValue(caption)} maxLength={2200} onChange={(event) => { setSaving(false); setCaption(editField(caption, event.target.value)); }} /></Field>
      {conflict && <div className="inline-warning" role="status">El texto cambió en el servidor mientras editabas. Se conserva lo que escribiste; al guardar reemplaza esa versión.</div>}
      {restored && dirty && <p className="dest-note" role="status">Recuperamos lo que estabas escribiendo. <button type="button" className="link" onClick={discard}>Descartar borrador</button></p>}
      <p className={`save-state ${state}`} role="status">{SAVE_TEXT[state]}{isDirty(title) && state !== "saving" ? " · cambiar el título vuelve a armar el video" : ""}</p>
      <div className="actions">
        <button disabled={(!dirty && !previewNeedsRetry) || saving} onClick={() => void save()}>{previewNeedsRetry && !dirty ? "Reintentar vista previa" : "Guardar"}</button>
        <button disabled={!ready} onClick={() => void run("xvideo.share_test", { jobId: id }, "Prueba de WhatsApp encolada")}>Grupo de prueba</button>
        <button disabled={!ready} onClick={() => void run("xvideo.export_r2", { jobId: id, filename: `${id}.mp4` }, "Exportación a R2 encolada")}>Descargar</button>
      </div>
      <details className="publish-sheet">
        <summary>Publicar</summary>
        <DestinationPicker keys={VIDEO_PLATFORM_KEYS} snapshots={snapshots} run={run} onChange={setDest} />
        {dirty && <p className="dest-note">Guardá los cambios antes de publicar: se publica la versión guardada.</p>}
        {busy && !publishing && <p className="dest-note">Esperá a que termine de prepararse.</p>}
        <button className="primary wide" disabled={!canPublish} onClick={() => void publish()}>Publicar en {dest?.platforms.length ?? 0} destino(s)</button>
      </details>
      <DestinationResults rows={results} compact />
      {job.platform_results && <TechnicalDetails value={job.platform_results} label="Datos técnicos" />}
    </article>
  );
}
