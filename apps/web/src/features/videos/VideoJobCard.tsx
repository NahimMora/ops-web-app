import { useEffect, useRef, useState } from "react";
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
import { VIDEO_STEPS, awaitsText, isStale, videoStep } from "./video-list";
import { EmojiBar } from "../../components/ui/EmojiBar";
import { confirmed } from "../../lib/format";
import { rememberVideoDestinations, rememberedVideoDestinations } from "./video-defaults";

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
  const [confirmId, setConfirmId] = useState("");
  const [reviewDest, setReviewDest] = useState<Destinations | null>(null);
  const captionRef = useRef<HTMLTextAreaElement>(null);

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
  const reviewing = awaitsText(job);
  const confirmCommand = activeForJob("xvideo.confirm_text") ?? commands.find((command) => command.id === confirmId);
  const confirming = Boolean(confirmCommand && ACTIVE.includes(confirmCommand.status));
  async function confirmText(withPublish: boolean) {
    const nextTitle = fieldValue(title).trim();
    if (!nextTitle) return;
    if (withPublish && !reviewDest?.ready) return;
    setSubmitting(true);
    const platforms = withPublish ? reviewDest?.platforms ?? [] : [];
    const command = await run("xvideo.confirm_text", {
      jobId: id, title: nextTitle, caption: fieldValue(caption).trim(), platforms,
      whatsappGroups: withPublish ? reviewDest?.groups ?? [] : [], whatsappGroupSet: withPublish ? reviewDest?.groupSet ?? null : null,
    }, withPublish ? "Texto confirmado: se arma y se publica" : "Texto confirmado: se arma el video");
    setSubmitting(false);
    if (command) { setConfirmId(command.id); if (platforms.length) rememberVideoDestinations(userId, platforms); clearDraft(userId, "video", id); }
  }
  const deleteCommand = commands.find((command) => command.type === "xvideo.delete" && ACTIVE.includes(command.status) && Array.isArray((command.payload as ContentItem)?.jobIds) && (command.payload as ContentItem).jobIds.includes(id));
  const canDelete = !["queued", "processing", "enhancing", "publishing"].includes(status) || isStale(job);
  async function remove() {
    if (!confirmed("¿Eliminar este video de la lista? Se borran el archivo y la vista previa. Lo que ya salió en redes no se toca.")) return;
    setSubmitting(true);
    const command = await run("xvideo.delete", { jobIds: [id] }, "Eliminando el video");
    setSubmitting(false);
    if (command) onBack?.();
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
  const stale = isStale(job);
  const hint = step.failed ? ""
    : stale ? "Este pedido quedó trabado: no avanza hace horas y no se va a retomar solo. Eliminalo y volvé a cargar el enlace."
      : reviewing ? (String(job.error_code) === "title_required" ? "No hay un título usable. Escribilo y confirmá: el video se arma con ese título." : "Revisá el título y el texto que escribió la IA. Al confirmar, el video se arma una sola vez con este texto.")
        : confirming ? "Texto confirmado. Se está armando el video; si elegiste destinos, se publica al terminar."
          : dirty ? "Tenés cambios sin guardar. Guardalos antes de publicar: se publica la versión guardada."
            : step.step === "publish" && step.waiting ? "Mirá la vista previa. Si está bien, publicalo."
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
        {job.source_url && /^https?:\/\//i.test(String(job.source_url)) && <a className="link-btn" href={String(job.source_url)} target="_blank" rel="noreferrer"><Icon name="external" size={16} />Original</a>}
        {ready && <button type="button" className="btn ghost small" disabled={locked || Boolean(exportCommand && ACTIVE.includes(exportCommand.status))} onClick={() => void exportVideo()}><Icon name="download" size={16} />Descargar</button>}
        {ready && <button type="button" className="btn ghost small" disabled={dirty || locked} onClick={() => void run("xvideo.share_test", { jobId: id }, "Envío al grupo de prueba pedido")}><Icon name="whatsapp" size={16} />Prueba</button>}
        {canDelete && <button type="button" className="btn ghost small danger-text" disabled={locked || Boolean(deleteCommand)} onClick={() => void remove()} aria-label="Eliminar video"><Icon name="trash" size={16} /><span className="hide-phone">Eliminar</span></button>}
      </div>

      <ol className="steps" aria-label="Pasos del video">
        {VIDEO_STEPS.map((item, index) => {
          const state = index < stepIndex || (index === stepIndex && step.done) ? "done" : index === stepIndex ? (step.failed || stale ? "failed" : step.waiting ? "waiting" : "current") : "todo";
          return <li key={item.id} className={`step is-${state}`} aria-current={state === "current" || state === "failed" ? "step" : undefined}>
            <span className="step-mark">{state === "done" ? "✓" : state === "failed" ? "!" : index + 1}</span><span className="step-label">{item.label}</span>
          </li>;
        })}
      </ol>

      {renderProgress > 0 && <div className="upload-progress"><span>Armando el video… {renderProgress}%</span><span className="bar"><span style={{ width: `${renderProgress}%` }} /></span></div>}
      {publishing && <p className="note tone-progress"><Icon name="processing" size={16} className="spin" /> {stageLabel(String(job.publish_step ?? "")) || "Publicando…"}</p>}
      {errorMessage && <p className="note tone-bad" role="alert">{errorMessage}</p>}
      {hint && <p className={`next-hint${reviewing || stale ? " is-action" : ""}`}>{hint} <small className="muted">Actualizado {shortDate(job.updated_at ?? job.created_at)}.</small></p>}
      {confirmCommand && !confirming && confirmCommand.status !== "completed" && <p className="note tone-bad" role="alert">No se pudo confirmar el texto{confirmCommand.errorMessage ? `: ${confirmCommand.errorMessage}` : ""}. Lo escrito sigue acá.</p>}

      <div className={`video-body${reviewing || stale ? " text-only" : ""}`}>
        {!(step.failed && step.step === "download") && !reviewing && !stale && <div className="video-media">
          {previewMatches ? <video className="video-preview" src={String(job.preview_url)} poster={job.cover_url ? String(job.cover_url) : undefined} controls playsInline preload={job.cover_url ? "none" : "metadata"} />
            : previewOld ? <><video className="video-preview is-old" src={String(job.preview_url)} controls playsInline preload="metadata" /><p className="note tone-warn">Vista previa de la versión anterior: el video se está volviendo a armar con el texto nuevo.</p></>
              : <div className="preview-empty"><Icon name="preview" size={22} /><span>{job.preview_upload_status ? `Vista previa: ${statusLabel(String(job.preview_upload_status))}${job.preview_error ? ` · ${String(job.preview_error)}` : ""}` : "Todavía no hay vista previa."}</span></div>}
        </div>}
        <div className="video-fields">
          <label className="field"><span>Título (va dentro del video)</span>
            <textarea className="title-input" rows={3} maxLength={180} value={fieldValue(title)} disabled={locked || confirming} onChange={(event) => { setSaveId(""); setTitle(editField(title, event.target.value.replace(/\n/g, " "))); }} />
            <small>{fieldValue(title).length}/180 · {reviewing ? "va escrito dentro del video, sin emojis" : "si lo cambiás, el video se vuelve a armar"}</small>
          </label>
          {titleWarning && <p className="note tone-warn">{titleWarning}</p>}
          <label className="field"><span>Texto para redes</span>
            <textarea ref={captionRef} rows={8} maxLength={2200} value={fieldValue(caption)} disabled={locked || confirming} onChange={(event) => { setSaveId(""); setCaption(editField(caption, event.target.value)); }} />
            <small>{fieldValue(caption).length}/2200{reviewing ? "" : " · cambiarlo no vuelve a armar el video"}</small>
          </label>
          <EmojiBar target={captionRef} disabled={locked || confirming} onInsert={(next) => { setSaveId(""); setCaption(editField(caption, next)); }} />
          {restored && dirty && !reviewing && <p className="note tone-info">Recuperamos lo que estabas escribiendo. <button type="button" className="btn ghost" onClick={discard}>Descartar borrador</button></p>}
          {state !== "clean" && !reviewing && (
            <p className={`note tone-${state === "error" ? "bad" : state === "saved" ? "ok" : state === "dirty" || state === "conflict" ? "warn" : "progress"}`} role="status">
              {["sending", "accepted", "rendering"].includes(state) && <Icon name="processing" size={16} className="spin" />}
              {EDITOR_TEXT[state]}{state === "error" && saveCommand?.errorMessage ? `: ${saveCommand.errorMessage}. Lo que escribiste sigue acá.` : ""}
              {state === "conflict" ? ". Se conserva lo que escribiste; al guardar reemplaza esa versión." : ""}
            </p>
          )}
        </div>
      </div>

      {reviewing && !confirming && (
        <section className="review-publish">
          <div className="field"><span>Publicar al terminar en</span>
            <DestinationPicker keys={VIDEO_PLATFORM_KEYS} initial={rememberedVideoDestinations(userId)} snapshots={snapshots} run={run} onChange={setReviewDest} />
          </div>
          <div className="editor-actions">
            <button type="button" className="btn primary" disabled={locked || !fieldValue(title).trim() || !reviewDest?.ready} onClick={() => void confirmText(true)}><Icon name="publish" size={18} />Confirmar y publicar</button>
            <button type="button" className="btn" disabled={locked || !fieldValue(title).trim()} onClick={() => void confirmText(false)}><Icon name="check" size={18} />Solo armar</button>
          </div>
        </section>
      )}
      {!reviewing && (ready || dirty || previewNeedsRetry || publishing) && <div className="editor-actions">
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
