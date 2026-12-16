import { useEffect, useState } from "react";
import type { CommandRecord } from "../../../../../packages/contracts/src/index";
import { Icon } from "../../components/Icon";
import { Sheet } from "../../components/ui/Sheet";
import { TechnicalDetails, shortDate, stageLabel, statusLabel, type ContentItem, type RunCommand } from "../../ui";
import { clearDraft, editField, fieldValue, isDirty, loadDraft, reconcileField, restoreField, saveDraft, type FieldState } from "../../lib/drafts";
import { useSession } from "../../app/session";
import { VIDEO_PLATFORM_KEYS } from "../../lib/platforms";
import { videoDestinations } from "../../lib/results";
import { DestinationPicker, type Destinations } from "./DestinationPicker";
import { DestinationResults } from "./DestinationResults";
import { EDITOR_TEXT, editorStateOf, isPreviewStale, titleOverlayWarning, videoErrorMessage } from "./video-helpers";
import { VIDEO_STEPS, videoStep } from "./video-list";

const ACTIVE = ["queued", "claimed", "running"];

/**
 * Detalle y edición de UN video. El guardado sigue el comando real hasta su estado final: "Pedido aceptado" no es
 * "Guardado". Si falla, se desbloquea y lo escrito queda. Publicar abre un diálogo con versión, destinos y resultados previos.
 */
export function VideoJobCard({ job, commands = [], snapshots, run, onBack }: { job: ContentItem; commands?: CommandRecord[]; snapshots: Record<string, any>; run: RunCommand; onBack?(): void }) {
  const id = String(job.job_id ?? job.id ?? "");
  const serverTitle = String(job.title ?? ""); const serverCaption = String(job.caption ?? "");
  const { userId } = useSession();
  const stored = useState(() => loadDraft(userId, "video", id))[0];
  const [title, setTitle] = useState<FieldState>(() => restoreField(serverTitle, stored, "title"));
  const [caption, setCaption] = useState<FieldState>(() => restoreField(serverCaption, stored, "caption"));
  const [conflict, setConflict] = useState(false);
  const [restored, setRestored] = useState(() => Boolean(stored) && (isDirty(restoreField(serverTitle, stored, "title")) || isDirty(restoreField(serverCaption, stored, "caption"))));
  const [sending, setSending] = useState(false);
  const [saveId, setSaveId] = useState("");
  const [publishOpen, setPublishOpen] = useState(false);
  const [dest, setDest] = useState<Destinations | null>(null);
  const [requested, setRequested] = useState<string[]>([]);
  const [publishId, setPublishId] = useState("");
  const [exportId, setExportId] = useState("");

  useEffect(() => {
    const t = reconcileField(title, serverTitle); const c = reconcileField(caption, serverCaption);
    setTitle(t.state); setCaption(c.state); setConflict(t.conflict || c.conflict);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverTitle, serverCaption]);

  const status = String(job.status ?? "");
  const dirty = isDirty(title) || isDirty(caption);
  useEffect(() => {
    if (!dirty) { clearDraft(userId, "video", id); return; }
    saveDraft(userId, "video", id, { base: { title: title.base, caption: caption.base }, values: { title: fieldValue(title), caption: fieldValue(caption) }, at: Date.now() });
  }, [dirty, title, caption, userId, id]);
  function discard() { setTitle({ base: title.base, draft: null }); setCaption({ base: caption.base, draft: null }); setRestored(false); clearDraft(userId, "video", id); }

  const [submitting, setSubmitting] = useState(false);
  const activeForJob = (type: CommandRecord["type"]) => commands.find((command) => command.type === type
    && (command.payload as ContentItem)?.jobId === id && ACTIVE.includes(command.status));
  const saveCommand = activeForJob("xvideo.update") ?? commands.find((command) => command.id === saveId);
  const publishCommand = activeForJob("xvideo.publish") ?? commands.find((command) => command.id === publishId);
  const exportCommand = activeForJob("xvideo.export_r2") ?? commands.find((command) => command.id === exportId)
    ?? commands.find((command) => command.type === "xvideo.export_r2" && (command.payload as ContentItem)?.jobId === id);
  const rerenderPending = Boolean(job.rerender_pending);
  const saveActive = Boolean(saveCommand && ACTIVE.includes(saveCommand.status));
  const state = editorStateOf({ dirty, sending, conflict, commandStatus: saveCommand?.status ?? null, rerenderPending, jobStatus: status, savedNow: Boolean(saveCommand && saveCommand.status === "completed") });
  const busy = rerenderPending || ["queued", "processing", "publishing", "enhancing"].includes(status);
  const ready = status === "ready" && !busy;
  const publishing = ["queued", "publishing"].includes(String(job.publish_status)) || status === "publishing" || Boolean(publishCommand && ACTIVE.includes(publishCommand.status));
  const errorMessage = videoErrorMessage(job);
  const revision = Number(job.render_revision);
  const previewMatches = job.preview_url && job.preview_upload_status === "ready" && !rerenderPending
    && Number.isInteger(revision) && revision > 0 && Number(job.preview_revision) === revision;
  const previewOld = job.preview_url && job.preview_upload_status === "ready" && !previewMatches;
  const previewNeedsRetry = job.preview_upload_status === "error" || isPreviewStale(job);
  const renderProgress = status === "processing" ? Number(job.render_progress_percent ?? 0) : 0;
  const titleWarning = titleOverlayWarning(fieldValue(title));
  const results = videoDestinations(job, requested, publishing);
  const exportName = Number.isInteger(revision) && revision > 0 ? `r${revision}-${id}.mp4` : `${id}.mp4`;
  const download = (exportCommand?.payload as ContentItem)?.filename === exportName
    && exportCommand?.status === "completed" && ready ? (exportCommand.result as ContentItem)?.downloadUrl : null;
  const previous = commands.filter((c) => c.type === "xvideo.publish" && (c.payload as ContentItem)?.jobId === id);
  const protectedPlatforms = previous.flatMap((command) => {
    const platforms = (command.payload as ContentItem)?.platforms;
    if (["completed", "completed_unverified", "requires_attention", "waiting_manual_retry"].includes(command.status)) {
      return Array.isArray(platforms) ? platforms.map(String) : [];
    }
    return videoDestinations(command.result as ContentItem).filter((row) =>
      ["confirmed", "duplicate", "uncertain"].includes(row.status)).map((row) => row.key);
  });
  const blocked = new Set<string>([
    ...results.filter((row) => ["confirmed", "duplicate", "uncertain"].includes(row.status)).map((row) => row.key),
    ...protectedPlatforms,
  ]);

  async function save() {
    const payload: Record<string, unknown> = { jobId: id };
    if (isDirty(title)) payload.title = fieldValue(title).trim();
    if (isDirty(caption)) payload.caption = fieldValue(caption).trim();
    if (Object.keys(payload).length === 1 && !previewNeedsRetry) return;
    setSending(true);
    const command = await run("xvideo.update", payload, previewNeedsRetry && !dirty ? "Reintento de vista previa pedido" : isDirty(title) ? "Cambio de título pedido: se vuelve a armar el video" : "Cambio de texto pedido");
    setSending(false);
    if (command) setSaveId(command.id);
  }
  async function publish() {
    if (!dest?.ready || dest.platforms.some((platform) => blocked.has(platform))) return;
    setSubmitting(true);
    setRequested(dest.platforms);
    const command = await run("xvideo.publish", { jobId: id, platforms: dest.platforms, whatsappGroups: dest.groups, whatsappGroupSet: dest.groupSet }, "Publicación pedida");
    setSubmitting(false);
    if (command) setPublishId(command.id);
  }
  async function exportVideo() {
    setSubmitting(true);
    const command = await run("xvideo.export_r2", { jobId: id, filename: exportName }, "Preparando la descarga");
    setSubmitting(false);
    if (command) setExportId(command.id);
  }

  const locked = submitting || publishing || sending || saveActive;
  const step = videoStep(job);
  const stepIndex = VIDEO_STEPS.findIndex((item) => item.id === step.step);
  const saveFirst = dirty || (previewNeedsRetry && !ready);
  const hint = step.failed ? ""
    : dirty ? "Tenés cambios sin guardar. Guardalos antes de publicar: se publica la versión guardada."
      : step.step === "review" ? "Mirá la vista previa y revisá el título y el texto. Si está todo bien, publicalo."
        : step.done ? "Ya salió. Podés publicarlo en otro destino o descargarlo."
          : step.step === "publish" ? "Se está publicando. El resultado de cada destino aparece abajo."
            : "Se está preparando. El avance se actualiza solo: podés quedarte o volver a la lista.";
  const saveButton = (dirty || previewNeedsRetry) && (
    <button type="button" className={`btn${saveFirst || !ready ? " primary" : ""}`} disabled={(!dirty && !previewNeedsRetry) || locked || busy} onClick={() => void save()}><Icon name="save" size={18} />{previewNeedsRetry && !dirty ? "Reintentar vista previa" : "Guardar cambios"}</button>
  );
  const publishButton = (
    <button type="button" className={`btn${!saveFirst && ready ? " primary" : ""}`} disabled={!ready || dirty || locked} onClick={() => { setPublishId(""); setDest(null); setPublishOpen(true); }}><Icon name="publish" size={18} />Publicar</button>
  );
  return (
    <article className="editor video-editor" aria-label={fieldValue(title) || "Video"}>
      <div className="editor-top">
        {onBack && <button type="button" className="btn ghost" onClick={onBack} aria-label="Volver a la lista"><Icon name="back" size={18} /><span className="hide-phone">Volver</span></button>}
        <span className="grow" />
        <button type="button" className="btn ghost" disabled={!ready || locked || Boolean(exportCommand && ACTIVE.includes(exportCommand.status))} onClick={() => void exportVideo()}><Icon name="download" size={18} />Descargar</button>
        <button type="button" className="btn ghost" disabled={!ready || dirty || locked} onClick={() => void run("xvideo.share_test", { jobId: id }, "Envío al grupo de prueba pedido")}>Grupo de prueba</button>
      </div>

      <ol className="steps" aria-label="Pasos del video">
        {VIDEO_STEPS.map((item, index) => {
          const state = index < stepIndex || (index === stepIndex && step.done) ? "done" : index === stepIndex ? (step.failed ? "failed" : "current") : "todo";
          return <li key={item.id} className={`step is-${state}`} aria-current={state === "current" || state === "failed" ? "step" : undefined}>
            <span className="step-mark">{state === "done" ? "✓" : state === "failed" ? "!" : index + 1}</span><span className="step-label">{item.label}</span>
          </li>;
        })}
      </ol>

      {renderProgress > 0 && <div className="upload-progress"><span>Armando el video… {renderProgress}%</span><span className="bar"><span style={{ width: `${renderProgress}%` }} /></span></div>}
      {publishing && <p className="note tone-progress"><Icon name="processing" size={16} className="spin" /> {stageLabel(String(job.publish_step ?? "")) || "Publicando…"}</p>}
      {errorMessage && <p className="note tone-bad" role="alert">{errorMessage}</p>}
      {hint && <p className="next-hint">{hint} <small className="muted">Actualizado {shortDate(job.updated_at ?? job.created_at)}.</small></p>}

      <div className="video-body">
        {!(step.failed && step.step === "download") && <div className="video-media">
          {previewMatches ? <video className="video-preview" src={String(job.preview_url)} controls playsInline preload="metadata" />
            : previewOld ? <><video className="video-preview is-old" src={String(job.preview_url)} controls playsInline preload="metadata" /><p className="note tone-warn">Vista previa de la versión anterior: el video se está volviendo a armar con el texto nuevo.</p></>
              : <div className="preview-empty"><Icon name="preview" size={22} /><span>{job.preview_upload_status ? `Vista previa: ${statusLabel(String(job.preview_upload_status))}${job.preview_error ? ` · ${String(job.preview_error)}` : ""}` : "Todavía no hay vista previa."}</span></div>}
        </div>}
        <div className="video-fields">
          <label className="field"><span>Título (va dentro del video)</span>
            <textarea className="title-input" rows={3} maxLength={180} value={fieldValue(title)} disabled={locked} onChange={(event) => { setSaveId(""); setTitle(editField(title, event.target.value.replace(/\n/g, " "))); }} />
            <small>{fieldValue(title).length}/180 · si lo cambiás, el video se vuelve a armar</small>
          </label>
          {titleWarning && <p className="note tone-warn">{titleWarning}</p>}
          <label className="field"><span>Texto para redes</span>
            <textarea rows={8} maxLength={2200} value={fieldValue(caption)} disabled={locked} onChange={(event) => { setSaveId(""); setCaption(editField(caption, event.target.value)); }} />
            <small>{fieldValue(caption).length}/2200 · cambiarlo no vuelve a armar el video</small>
          </label>
          {restored && dirty && <p className="note tone-info">Recuperamos lo que estabas escribiendo. <button type="button" className="btn ghost" onClick={discard}>Descartar borrador</button></p>}
          {state !== "clean" && (
            <p className={`note tone-${state === "error" ? "bad" : state === "saved" ? "ok" : state === "dirty" || state === "conflict" ? "warn" : "progress"}`} role="status">
              {["sending", "accepted", "rendering"].includes(state) && <Icon name="processing" size={16} className="spin" />}
              {EDITOR_TEXT[state]}{state === "error" && saveCommand?.errorMessage ? `: ${saveCommand.errorMessage}. Lo que escribiste sigue acá.` : ""}
              {state === "conflict" ? ". Se conserva lo que escribiste; al guardar reemplaza esa versión." : ""}
            </p>
          )}
        </div>
      </div>

      {(ready || dirty || previewNeedsRetry || publishing) && <div className="editor-actions">
        {saveFirst ? <>{saveButton}{publishButton}</> : <>{publishButton}{saveButton}</>}
      </div>}
      {exportCommand && (ACTIVE.includes(exportCommand.status) || (exportCommand.payload as ContentItem)?.filename === exportName) && (
        <div className="note tone-info row-note" role="status">
          {ACTIVE.includes(exportCommand.status) ? <span><Icon name="processing" size={16} className="spin" /> Preparando la descarga… {exportCommand.progressPercent ?? 0}%</span>
            : exportCommand.status === "completed" && !download ? <span>Esperá a que termine la versión actual.</span> : download ? <><span>Descarga lista.</span><a className="btn primary" href={String(download)} target="_blank" rel="noreferrer"><Icon name="download" size={18} />Descargar el video</a></>
              : <span>No se pudo preparar la descarga{exportCommand.errorMessage ? `: ${exportCommand.errorMessage}` : ""}.</span>}
        </div>
      )}

      {results.length > 0 && <section className="field"><span>Resultado por destino</span><DestinationResults rows={results} compact /></section>}
      {job.platform_results && <TechnicalDetails value={job.platform_results} label="Datos técnicos" />}

      <Sheet open={publishOpen} title="Publicar video" onClose={() => setPublishOpen(false)} footer={(
        <>
          <button type="button" className="btn ghost" onClick={() => setPublishOpen(false)}>Cerrar</button>
          {!publishCommand && <button type="button" className="btn primary" disabled={!dest?.ready || dest.platforms.some((key) => blocked.has(key)) || !ready || locked || dirty} onClick={() => void publish()}><Icon name="publish" size={18} />Publicar en {dest?.platforms.length ?? 0} destino{dest?.platforms.length === 1 ? "" : "s"}</button>}
        </>
      )}>
        <section className="field"><span>Pieza</span><p className="detail-text"><strong>{serverTitle || "Sin título"}</strong></p>
          <small>Versión {Number(job.render_revision ?? 1)} del video{previewMatches ? ", la de la vista previa" : ""}.</small></section>
        {results.length > 0 && <section className="field"><span>Resultados anteriores</span><DestinationResults rows={results} compact /><small>Lo que ya salió no se repite; lo incierto no se reintenta solo.</small></section>}
        {blocked.size > 0 && <p className="note tone-warn">Los destinos ya publicados o sin confirmar quedan bloqueados para evitar duplicados. Revisá el resultado en Trabajos.</p>}
        {!publishCommand ? <section className="field"><span>Destinos</span><DestinationPicker blocked={blocked} keys={VIDEO_PLATFORM_KEYS} snapshots={snapshots} run={run} onChange={setDest} /></section>
          : <p className={`note tone-${ACTIVE.includes(publishCommand.status) ? "progress" : publishCommand.status === "completed" ? "ok" : "warn"}`}>
            {ACTIVE.includes(publishCommand.status) ? "Pedido aceptado: se está publicando. El resultado por destino aparece en el detalle." : `Terminó: ${statusLabel(publishCommand.status)}. Mirá el resultado por destino en el detalle.`}
          </p>}
      </Sheet>
    </article>
  );
}
