import { useMemo, useState } from "react";
import type { CommandRecord } from "../../../../../packages/contracts/src/index";
import { createTemporaryVideoUpload, finalizeTemporaryVideoUpload, putTemporaryVideo } from "../../api";
import { normalizeItems } from "../../lists";
import { Card, Empty, Field, MiniProgressBar, commandLabel, shortDate, stageLabel, type ContentItem, type RunCommand } from "../../ui";
import { VIDEO_PLATFORM_KEYS } from "../../lib/platforms";
import { DestinationPicker, type Destinations } from "./DestinationPicker";
import { VideoJobCard } from "./VideoJobCard";
import { VideoRow } from "./VideoRow";
import { PAGE_SIZE, VIDEO_FILTERS, filterCounts, filterJobs, jobId, type VideoFilter } from "./video-list";
import { ACTIONS, MAX_BATCH_URLS, QUALITIES, TEXT_MODES, buildIntake, parseSourceUrls, pendingIntakes, type IntakeAction, type Quality, type TextMode } from "./video-intake";
import { titleOverlayWarning, videoMime } from "./video-helpers";

export function Videos({ snapshots, commands, run }: { snapshots: Record<string, any>; commands: CommandRecord[]; run: RunCommand }) {
  const [text, setText] = useState(""); const [title, setTitle] = useState(""); const [caption, setCaption] = useState("");
  const [quality, setQuality] = useState<Quality>("normal"); const [textMode, setTextMode] = useState<TextMode>("auto"); const [action, setAction] = useState<IntakeAction>("process");
  const [dest, setDest] = useState<Destinations | null>(null);
  const [sending, setSending] = useState(false); const [notice, setNotice] = useState("");
  const [file, setFile] = useState<File | null>(null); const [fileKey, setFileKey] = useState(0);
  const [uploadProgress, setUploadProgress] = useState(0); const [uploadState, setUploadState] = useState(""); const [uploadError, setUploadError] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [filter, setFilter] = useState<VideoFilter>("all"); const [query, setQuery] = useState(""); const [visible, setVisible] = useState(PAGE_SIZE);
  const [openId, setOpenId] = useState<string | null>(null);
  const [batchDest, setBatchDest] = useState<Destinations | null>(null);
  const jobs = normalizeItems(snapshots["xvideo.jobs"]?.payload);
  const parsed = useMemo(() => parseSourceUrls(text), [text]);
  const pending = pendingIntakes(commands);
  const exportsDone = commands.filter((command) => command.type === "xvideo.export_r2" && command.status === "completed" && command.result);
  const counts = filterCounts(jobs);
  const shown = filterJobs(jobs, filter, query);
  const openJob = openId ? jobs.find((job: ContentItem, index: number) => jobId(job, index) === openId) : null;
  const modeHelp = TEXT_MODES.find((mode) => mode.value === textMode)?.help;

  async function submit() {
    const built = buildIntake({ text, title, caption, quality, textMode, action, platforms: dest?.platforms ?? [], whatsappGroups: dest?.groups ?? [], whatsappGroupSet: dest?.groupSet ?? null });
    if (!built.ok) { setNotice(built.error); return; }
    setSending(true); setNotice("");
    const command = await run(built.type, built.payload, built.count === 1 ? "Video recibido" : `${built.count} videos recibidos`);
    setSending(false);
    if (command) {
      // Aceptado: se limpia solo lo enviado y se puede mandar otro enseguida.
      setText(""); setTitle(""); setCaption("");
      setNotice(`${built.count === 1 ? "Video recibido" : `${built.count} videos recibidos`}. Si hay otro en curso, este espera su turno: lo ves abajo en "Pedidos en curso".`);
    } else {
      setNotice("No se pudo confirmar que el pedido llegara. Tus enlaces siguen acá. Antes de reenviar, mirá 'Pedidos en curso' por si ya quedó registrado.");
    }
  }

  async function sendFile() {
    if (!file) return;
    setUploadError(""); setUploadProgress(0);
    try {
      if (file.size <= 0 || file.size > 250 * 1024 * 1024) throw new Error("El video debe pesar entre 1 byte y 250 MB.");
      const contentType = videoMime(file); if (!contentType) throw new Error("Usá un archivo MP4, MOV, M4V o WebM válido.");
      setUploadState("Creando carga segura");
      const ticket = await createTemporaryVideoUpload({ fileName: file.name, contentType, sizeBytes: file.size, title: title.trim(), caption: caption.trim(), quality, textMode });
      setUploadState("Subiendo el archivo");
      let finalized = false;
      try { await putTemporaryVideo(ticket, file, setUploadProgress); } catch (uploadErr) {
        setUploadState("Verificando la recepción");
        try { await finalizeTemporaryVideoUpload(ticket.uploadId); finalized = true; } catch (verifyErr) {
          throw new Error(`No se confirmó la carga. ${verifyErr instanceof Error ? verifyErr.message : ""}`, { cause: uploadErr });
        }
      }
      setUploadProgress(100);
      if (!finalized) { setUploadState("Validando y encolando"); await finalizeTemporaryVideoUpload(ticket.uploadId); }
      setUploadState("Archivo recibido: se está procesando");
      setFile(null); setFileKey((key) => key + 1); setTitle(""); setCaption("");
    } catch (error) {
      setUploadState(""); setUploadError(error instanceof Error ? error.message : "No se pudo cargar el video.");
    }
  }

  if (openId) {
    return (
      <div className="flow-page videos-page">
        <button type="button" className="back-button" onClick={() => setOpenId(null)}>← Volver a los videos</button>
        {openJob ? <VideoJobCard key={openId} job={openJob} snapshots={snapshots} run={run} /> : <Empty text="Este video ya no está en la lista" />}
      </div>
    );
  }
  const uploading = Boolean(uploadState) && uploadProgress < 100 && !uploadState.startsWith("Archivo recibido");
  return (
    <div className="flow-page videos-page">
      <Card title="Nuevo video" eyebrow="Enlaces de X o YouTube, o un archivo">
        <Field label="Enlaces" hint={parsed.urls.length ? `${parsed.urls.length} enlace(s) reconocido(s)${parsed.urls.length > MAX_BATCH_URLS ? ` · el máximo es ${MAX_BATCH_URLS}` : ""}` : "Pegá uno o varios, uno por línea."}>
          <textarea rows={3} value={text} onChange={(event) => setText(event.target.value)} placeholder="https://x.com/…" />
        </Field>
        <div className="grid two form-grid">
          <Field label="Texto del video">
            <select value={textMode} onChange={(event) => setTextMode(event.target.value as TextMode)}>{TEXT_MODES.map((mode) => <option key={mode.value} value={mode.value}>{mode.label}</option>)}</select>
          </Field>
          <Field label="Calidad"><select value={quality} onChange={(event) => setQuality(event.target.value as Quality)}>{QUALITIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></Field>
        </div>
        <p className="dest-note">{modeHelp}</p>
        <details className="optional-fields">
          <summary>Título y texto propios (opcional, un solo video)</summary>
          <Field label="Título"><input value={title} maxLength={180} onChange={(event) => setTitle(event.target.value)} /></Field>
          {titleOverlayWarning(title) && <div className="inline-warning">{titleOverlayWarning(title)}</div>}
          <Field label="Texto para redes"><textarea rows={4} value={caption} maxLength={2200} onChange={(event) => setCaption(event.target.value)} /></Field>
        </details>
        <Field label="Qué hacer"><select value={action} onChange={(event) => setAction(event.target.value as IntakeAction)}>{ACTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></Field>
        {action === "publish" && <DestinationPicker keys={VIDEO_PLATFORM_KEYS} snapshots={snapshots} run={run} onChange={setDest} />}
        <button className="primary wide" disabled={sending || !parsed.urls.length} onClick={() => void submit()}>{sending ? "Enviando…" : parsed.urls.length > 1 ? `Procesar ${parsed.urls.length} videos` : "Procesar video"}</button>
        {notice && <div className="inline-notice" role="status">{notice}</div>}
        <div className="source-divider"><span>o desde este dispositivo</span></div>
        <Field label="Archivo MP4, MOV, M4V o WebM (máx. 250 MB)">
          <input key={fileKey} type="file" accept=".mp4,.mov,.m4v,.webm,video/mp4,video/quicktime,video/x-m4v,video/webm" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
        </Field>
        <button className="wide" disabled={!file || uploading} onClick={() => void sendFile()}>Cargar archivo</button>
        {uploadState && <MiniProgressBar label={uploadState} percent={uploadProgress} />}
        {uploadError && <div className="inline-error" role="alert">{uploadError}</div>}
      </Card>

      {pending.length > 0 && (
        <Card title="Pedidos en curso" eyebrow="Ya recibidos">
          <ul className="intake-list">
            {pending.map((item) => (
              <li key={item.id}>
                <strong>{commandLabel(item.type)}{item.count > 1 ? ` · ${item.count} videos` : ""}</strong>
                <span>{item.waiting ? "En cola: espera a que termine el anterior" : `${stageLabel(item.stage ?? "") || "Procesando"} · ${item.progress}%`}</span>
                <small>{shortDate(item.createdAt)}</small>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Videos" eyebrow={`${jobs.length} en total`}
        actions={<>
          {selected.length > 0 && <button disabled={!batchDest?.ready} onClick={() => void run("xvideo.batch.publish", { jobIds: selected, platforms: batchDest!.platforms, whatsappGroups: batchDest!.groups, whatsappGroupSet: batchDest!.groupSet }, "Publicación del lote encolada")}>Publicar {selected.length} seleccionados</button>}
        </>}>
        {selected.length > 0 && <DestinationPicker keys={VIDEO_PLATFORM_KEYS} snapshots={snapshots} run={run} onChange={setBatchDest} />}
        <div className="list-tools">
          <input type="search" value={query} placeholder="Buscar por título o enlace" aria-label="Buscar videos" onChange={(event) => { setQuery(event.target.value); setVisible(PAGE_SIZE); }} />
          <div className="chips" role="group" aria-label="Filtrar">
            {VIDEO_FILTERS.map((item) => <button key={item.id} type="button" aria-pressed={filter === item.id} className={filter === item.id ? "active" : ""} onClick={() => { setFilter(item.id); setVisible(PAGE_SIZE); }}>{item.label} {counts[item.id]}</button>)}
          </div>
        </div>
        <ul className="video-list">
          {shown.slice(0, visible).map((job: ContentItem, index: number) => {
            const id = jobId(job, index);
            return <VideoRow key={id} job={job} selected={selected.includes(id)} onOpen={() => setOpenId(id)}
              onSelected={() => setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])} />;
          })}
        </ul>
        {shown.length > visible && <button type="button" className="wide" onClick={() => setVisible(visible + PAGE_SIZE)}>Ver más ({shown.length - visible})</button>}
        {!shown.length && <Empty text={jobs.length ? "Ningún video coincide" : "No hay videos todavía"} detail={jobs.length ? "Probá con otro filtro o búsqueda." : "Pegá un enlace arriba para empezar."} />}
      </Card>

      {exportsDone.length > 0 && (
        <Card title="Descargas" eyebrow="Listas">
          <div className="download-list">
            {exportsDone.map((command) => {
              const result = command.result as any;
              return <div key={command.id}><span><strong>{String(result?.jobId ?? command.localJobId ?? "Video")}</strong><small>{shortDate(command.updatedAt)}</small></span>{result?.downloadUrl && <a className="button" href={String(result.downloadUrl)} target="_blank" rel="noreferrer">Descargar</a>}</div>;
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
