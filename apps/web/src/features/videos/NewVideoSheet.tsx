import { useMemo, useState } from "react";
import type { CommandRecord } from "../../../../../packages/contracts/src/index";
import { useSession } from "../../app/session";
import { createTemporaryVideoUpload, finalizeTemporaryVideoUpload, putTemporaryVideo } from "../../api";
import { Icon } from "../../components/Icon";
import { Segmented } from "../../components/ui/Segmented";
import { Sheet } from "../../components/ui/Sheet";
import { VIDEO_PLATFORM_KEYS } from "../../lib/platforms";
import type { ContentItem, RunCommand } from "../../ui";
import { DestinationPicker, type Destinations } from "./DestinationPicker";
import { IntakeReview } from "./IntakeReview";
import { titleOverlayWarning, videoMime } from "./video-helpers";
import {
  ACTIONS, CONTEXT_EXAMPLE, CONTEXT_HELP, EDITORIAL_CONTEXT_MAX, MAX_BATCH_URLS, QUALITIES, TEXT_MODES, alreadyListed, buildIntake, parseSourceUrls,
  type IntakeAction, type Quality, type TextMode,
} from "./video-intake";

type Tab = "links" | "file";

/**
 * Alta de videos en una hoja: Enlaces o Archivo propio. Al aceptar un pedido se limpian solo los campos enviados y se puede
 * mandar otro enseguida; si falla, todo lo escrito queda. Lo único que se bloquea es reenviar el mismo pedido mientras viaja.
 */
export function NewVideoSheet({ open, onClose, jobs, commands = [], snapshots, run }: { open: boolean; onClose(): void; jobs: ContentItem[]; commands?: CommandRecord[]; snapshots: Record<string, any>; run: RunCommand }) {
  const { userId } = useSession();
  // Pedidos con revisión mandados desde esta hoja: su texto aparece abajo para confirmarlo sin salir (21/12).
  const [sent, setSent] = useState<string[]>([]);
  const [tab, setTab] = useState<Tab>("links");
  const [review, setReview] = useState(true);
  const [text, setText] = useState("");
  const [context, setContext] = useState("");
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [textMode, setTextMode] = useState<TextMode>("auto");
  const [quality, setQuality] = useState<Quality>("normal");
  const [action, setAction] = useState<IntakeAction>("process");
  const [dest, setDest] = useState<Destinations | null>(null);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "bad" | "warn"; text: string } | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState("");

  const parsed = useMemo(() => parseSourceUrls(text), [text]);
  const listed = useMemo(() => alreadyListed(parsed.urls, jobs), [jobs, parsed.urls]);
  const single = tab === "file" || parsed.urls.length <= 1;
  const showContext = textMode === "auto" && single;
  // Con revisión previa el título y el texto se escriben al revisar: acá solo hace falta el contexto.
  const showOwnText = textMode !== "disabled" && single && (!review || textMode === "manual" || tab === "file");
  const titleWarning = titleOverlayWarning(title);
  const ownVideoNoContext = tab === "file" && textMode === "auto" && !context.trim() && !(title.trim() && caption.trim());

  function clearSent() {
    if (tab === "links") setText((value) => value === text ? "" : value);
    if (showContext) setContext((value) => value === context ? "" : value);
    if (showOwnText) {
      setTitle((value) => value === title ? "" : value);
      setCaption((value) => value === caption ? "" : value);
    }
  }

  async function sendLinks() {
    if (!single && textMode === "manual") { setNotice({ tone: "bad", text: "Para varios enlaces, elegí redactar con IA o conservar el texto de origen." }); return; }
    const built = buildIntake({ text, title: showOwnText ? title : "", caption: showOwnText ? caption : "", editorialContext: showContext ? context : "", quality, textMode, action: review ? "process" : action, reviewText: review, platforms: dest?.platforms ?? [], whatsappGroups: dest?.groups ?? [], whatsappGroupSet: dest?.groupSet ?? null });
    if (!built.ok) { setNotice({ tone: "bad", text: built.error }); return; }
    setSending(true); setNotice(null);
    const command = await run(built.type, built.payload, built.count === 1 ? "Video recibido" : `${built.count} videos recibidos`);
    setSending(false);
    if (command) {
      clearSent();
      if (review) setSent((value) => [command.id, ...value].slice(0, 30));
      setAction("process"); setDest(null);
      setNotice({ tone: "ok", text: review
        ? `${built.count === 1 ? "Video recibido" : `${built.count} videos recibidos`}. Se descarga y la IA escribe el texto: aparece abajo en unos segundos para que lo revises y lo publiques desde acá. Podés mandar otro.`
        : `${built.count === 1 ? "Video recibido" : `${built.count} videos recibidos`}: ya aparece en la lista. Si hay otro procesándose, espera su turno. Podés mandar otro.` });
    } else {
      setNotice({ tone: "bad", text: "No se pudo confirmar que el pedido llegara. Lo escrito sigue acá. Antes de reenviar, mirá Pedidos en curso por si ya quedó registrado." });
    }
  }

  async function sendFile() {
    if (!file) return;
    if (textMode === "manual" && !title.trim() && !caption.trim()) { setNotice({ tone: "bad", text: "Con \"Usar texto definitivo propio\" escribí al menos el título o el texto para redes." }); return; }
    setNotice(null); setProgress(0); setSending(true);
    try {
      if (file.size <= 0 || file.size > 250 * 1024 * 1024) throw new Error("El video debe pesar entre 1 byte y 250 MB.");
      const contentType = videoMime(file); if (!contentType) throw new Error("Usá un archivo MP4, MOV, M4V o WebM válido.");
      setStage("Creando la carga segura");
      const ticket = await createTemporaryVideoUpload({
        fileName: file.name, contentType, sizeBytes: file.size, title: showOwnText ? title.trim() : "", caption: showOwnText ? caption.trim() : "", quality, textMode,
        ...(textMode === "auto" && context.trim() ? { editorialContext: context.trim().slice(0, EDITORIAL_CONTEXT_MAX) } : {}),
      });
      setStage("Subiendo el archivo");
      let finalized = false;
      try { await putTemporaryVideo(ticket, file, setProgress); } catch (uploadError) {
        setStage("Verificando la recepción");
        try { await finalizeTemporaryVideoUpload(ticket.uploadId); finalized = true; } catch (verifyError) {
          throw new Error(`No se confirmó la carga. ${verifyError instanceof Error ? verifyError.message : ""}`, { cause: uploadError });
        }
      }
      setProgress(100);
      if (!finalized) { setStage("Validando y encolando"); await finalizeTemporaryVideoUpload(ticket.uploadId); }
      setStage("");
      setFile(null); setFileKey((key) => key + 1); clearSent();
      setNotice({ tone: "ok", text: "Archivo recibido: se está procesando y ya aparece en la lista. Podés cargar otro." });
    } catch (error) {
      setStage("");
      setNotice({ tone: "bad", text: `${error instanceof Error ? error.message : "No se pudo cargar el video."} Lo escrito sigue acá.` });
    } finally {
      setSending(false);
    }
  }

  const canSend = tab === "links" ? parsed.urls.length > 0 && parsed.urls.length <= MAX_BATCH_URLS : Boolean(file);
  const sendLabel = sending ? (tab === "file" ? stage || "Enviando…" : "Enviando…")
    : tab === "file" ? "Cargar video" : !review && action === "publish" ? `Procesar y publicar (${parsed.urls.length})` : parsed.urls.length > 1 ? `Preparar ${parsed.urls.length} videos` : "Preparar video";

  return (
    <Sheet open={open} title="Nuevo video" onClose={onClose} footer={(
      <>
        <button type="button" className="btn ghost" onClick={onClose}>Cerrar</button>
        <button type="button" className="btn primary" disabled={!canSend || sending || (tab === "links" && !review && action === "publish" && !dest?.ready)} onClick={() => void (tab === "file" ? sendFile() : sendLinks())}>
          <Icon name={tab === "file" ? "upload" : "video"} size={18} />{sendLabel}
        </button>
      </>
    )}>
      <Segmented<Tab> label="Origen del video" value={tab} onChange={(next) => { setTab(next); setNotice(null); setAction("process"); setDest(null); }} options={[{ id: "links", label: "Enlaces" }, { id: "file", label: "Archivo propio" }]} />

      {tab === "links" ? (
        <label className="field"><span>Enlaces de X o YouTube</span>
          <textarea rows={3} value={text} onChange={(event) => setText(event.target.value)} placeholder="https://x.com/… (uno o varios, uno por línea)" />
          <small>{parsed.urls.length ? `${parsed.urls.length} enlace${parsed.urls.length === 1 ? "" : "s"} reconocido${parsed.urls.length === 1 ? "" : "s"}${parsed.urls.length > MAX_BATCH_URLS ? ` · el máximo es ${MAX_BATCH_URLS}` : ""}` : "Pegá uno o varios."}</small>
        </label>
      ) : (
        <label className="field"><span>Archivo MP4, MOV, M4V o WebM (hasta 250 MB)</span>
          <input key={fileKey} className="file-input" type="file" disabled={sending} accept=".mp4,.mov,.m4v,.webm,video/mp4,video/quicktime,video/x-m4v,video/webm" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
        </label>
      )}

      {tab === "links" && (parsed.invalid.length > 0 || parsed.duplicateUrls.length > 0 || listed.length > 0) && (
        <div className="note tone-warn stack-note" role="status">
          {parsed.invalid.length > 0 && <p><strong>No son enlaces válidos (no se envían):</strong> {parsed.invalid.join(" · ")}</p>}
          {parsed.duplicateUrls.length > 0 && <p><strong>Repetidos (se envían una vez):</strong> {[...new Set(parsed.duplicateUrls)].join(" · ")}</p>}
          {listed.length > 0 && <p><strong>Ya están en la lista de videos:</strong> {listed.join(" · ")}. El sistema no los vuelve a publicar donde ya salieron.</p>}
        </div>
      )}

      <div className="field"><span>Texto del video</span>
        <div className="mode-list" role="radiogroup" aria-label="Texto del video">
          {TEXT_MODES.map((mode) => (
            <label key={mode.value} className={`mode${textMode === mode.value ? " on" : ""}`}>
              <input type="radio" name="text-mode" value={mode.value} checked={textMode === mode.value} onChange={() => setTextMode(mode.value)} />
              <span><strong>{mode.label}</strong>{textMode === mode.value && <small>{mode.help}</small>}</span>
            </label>
          ))}
        </div>
      </div>

      {!single && textMode !== "disabled" && <p className="note tone-info">Con varios enlaces cada video se redacta con su propio material. El contexto, el título y el texto se cargan de a un video.</p>}

      {showContext && (
        <label className="field"><span>Contexto para la IA{tab === "file" ? "" : " (opcional)"}</span>
          <textarea rows={3} maxLength={EDITORIAL_CONTEXT_MAX} value={context} onChange={(event) => setContext(event.target.value)} placeholder={`Ej.: ${CONTEXT_EXAMPLE}`} />
          <small>{CONTEXT_HELP} No se publica.</small>
        </label>
      )}
      {ownVideoNoContext && <p className="note tone-warn">Sin contexto, un video propio queda para revisión: la IA no inventa a partir del nombre del archivo.</p>}

      {showOwnText && (
        <>
          <label className="field"><span>Título definitivo{textMode === "manual" ? "" : " (opcional)"}</span>
            <textarea className="title-input" rows={2} maxLength={180} value={title} onChange={(event) => setTitle(event.target.value.replace(/\n/g, " "))} />
            <small>Si lo completás, se respeta exactamente lo que escribiste, sujeto a las validaciones de portada.</small>
          </label>
          {titleWarning && <p className="note tone-warn">{titleWarning}</p>}
          <label className="field"><span>Texto definitivo para redes{textMode === "manual" ? "" : " (opcional)"}</span>
            <textarea rows={4} maxLength={2200} value={caption} onChange={(event) => setCaption(event.target.value)} />
            <small>Si lo completás, se conserva como texto de publicación.</small>
          </label>
        </>
      )}

      {tab === "links" && review && !sent.length && <p className="note tone-info">La IA escribe el título y el texto y aparecen acá abajo: los revisás y tocás Publicar. El video se arma una sola vez y sale solo.</p>}
      <details className="more-options">
        <summary>Más opciones</summary>
        {tab === "links" && <label className="switch-row"><input type="checkbox" checked={review} onChange={(event) => setReview(event.target.checked)} /><span>Revisar el título y el texto antes de armarlo <small>(recomendado)</small></span></label>}
        <div className="field-row">
          <label className="field"><span>Calidad</span>
            <select className="select" value={quality} onChange={(event) => setQuality(event.target.value as Quality)}>{QUALITIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
          </label>
          {tab === "links" && !review && (
            <label className="field"><span>Qué hacer</span>
              <select className="select" value={action} onChange={(event) => setAction(event.target.value as IntakeAction)}>{ACTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
            </label>
          )}
        </div>
        {tab === "links" && !review && action === "publish" && <DestinationPicker keys={VIDEO_PLATFORM_KEYS} initial={["instagram", "facebook"]} snapshots={snapshots} run={run} onChange={setDest} />}
      </details>

      {tab === "file" && stage && (
        <div className="upload-progress" role="status"><span>{stage}</span><span className="bar"><span style={{ width: `${Math.max(3, progress)}%` }} /></span><small>{progress}%</small></div>
      )}
      {notice && <p className={`note tone-${notice.tone}`} role={notice.tone === "bad" ? "alert" : "status"}>{notice.text}</p>}
      <IntakeReview sent={sent} jobs={jobs} commands={commands} snapshots={snapshots} run={run} userId={userId} />
    </Sheet>
  );
}
