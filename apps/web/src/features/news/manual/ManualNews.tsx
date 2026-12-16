import { useRef, useState, type DragEvent, type FormEvent } from "react";
import type { CommandRecord } from "../../../../../../packages/contracts/src/index";
import { uploadManualNewsImage } from "../../../api";
import { IMAGE_ACCEPT, looksLikeImage, prepareImage } from "../../../lib/image-prepare";
import {
  buildManualNewsItem,
  createManualNewsDraft,
  MANUAL_NEWS_CATEGORIES,
  validateManualNewsDraft,
  type ManualNewsDraft,
} from "../manual-news";
import { NEWS_PLATFORM_KEYS, defaultPlatforms } from "../../../lib/platforms";
import { WhatsAppSelector } from "../../../components/publishing/WhatsAppSelector";
import { normalizeGroups, resolveSelectedGroups } from "../../../lib/whatsapp-groups";
import {
  Card,
  Field,
  PlatformChooser,
  Progress,
  ResultSummary,
  ReviewModal,
  TechnicalDetails,
  isActive,
  type ContentItem,
  type RunCommand,
  type SnapshotMap,
} from "../../../ui";

type ContentProps = {
  commands: CommandRecord[];
  snapshots: SnapshotMap;
  run: RunCommand;
};

const DEFAULT_PLATFORMS: string[] = defaultPlatforms(NEWS_PLATFORM_KEYS);

export function ManualNews({ commands, snapshots, run }: ContentProps) {
  const [draft, setDraft] = useState<ManualNewsDraft>(() => createManualNewsDraft());
  const [platforms, setPlatforms] = useState<string[]>(DEFAULT_PLATFORMS);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [selectedGroupSet, setSelectedGroupSet] = useState<ContentItem | null>(null);
  const [reviewItem, setReviewItem] = useState<ContentItem | null>(null);
  const [publishCommandId, setPublishCommandId] = useState("");
  const [formError, setFormError] = useState("");
  const [imageUploadError, setImageUploadError] = useState("");
  const [imageUploadBusy, setImageUploadBusy] = useState(false);
  const [imageDragging, setImageDragging] = useState(false);
  const [imageFileName, setImageFileName] = useState("");
  const imageInput = useRef<HTMLInputElement>(null);

  const groups = normalizeGroups(snapshots["whatsapp.groups"]?.payload);
  const selectedGroups = resolveSelectedGroups(groups, selectedGroupIds, selectedGroupSet);
  const publishCommand = commands.find((command) => command.id === publishCommandId);

  function update<K extends keyof ManualNewsDraft>(key: K, value: ManualNewsDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setFormError("");
  }

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (imageUploadBusy) {
      setFormError("Esperá a que termine de subir la imagen.");
      return;
    }
    const error = validateManualNewsDraft(draft);
    if (error) {
      setFormError(error);
      return;
    }
    if (!platforms.length) {
      setFormError("Elegí al menos un destino de publicación.");
      return;
    }
    if (platforms.includes("instagram") && !draft.image) {
      // Sin foto Instagram falla y el resto sale con el logo de HolaSalta (16/12, nota de la concejal).
      setFormError("Instagram necesita una foto. Subila o sacá Instagram de los destinos.");
      return;
    }
    if (platforms.includes("whatsapp") && !selectedGroups.length) {
      setFormError("Elegí al menos un grupo para publicar en WhatsApp.");
      return;
    }
    setReviewItem(buildManualNewsItem(draft));
  }

  async function publish(forceResend: boolean) {
    if (!reviewItem || !platforms.length) return;
    setReviewItem(null);
    const command = await run("news.publish", {
      selectedIndices: [],
      directNewsItems: [reviewItem],
      platforms,
      whatsappGroups: selectedGroups,
      whatsappGroupSet: selectedGroupSet,
      forceResend,
    }, "Publicación manual encolada");
    if (command) setPublishCommandId(command.id);
  }

  function reset() {
    setDraft(createManualNewsDraft());
    setFormError("");
    setImageUploadError("");
    setImageFileName("");
    setReviewItem(null);
    setPublishCommandId("");
  }

  async function selectImage(file?: File) {
    if (!file) return;
    setImageUploadError("");
    if (!looksLikeImage(file)) {
      setImageUploadError("Elegí una foto (JPG, PNG, WebP o la del iPhone).");
      return;
    }
    setImageUploadBusy(true);
    try {
      const prepared = await prepareImage(file);
      const dataUrl = await fileAsDataUrl(prepared.blob);
      const uploaded = await uploadManualNewsImage(dataUrl, prepared.name).catch((cause: Error & { status?: number; code?: string }) => {
        const why = cause.status === 429 ? "demasiadas subidas seguidas, esperá unos minutos" : cause.message;
        throw new Error(`No se pudo subir la foto: ${why} (subir: ${cause.status ?? "sin respuesta"}${cause.code ? ` ${cause.code}` : ""}, ${(prepared.blob.size / 1048576).toFixed(1)} MB)`);
      });
      update("image", uploaded.url);
      setImageFileName(prepared.name);
    } catch (cause) {
      setImageUploadError(cause instanceof Error ? cause.message : "No se pudo subir la imagen.");
    } finally {
      setImageUploadBusy(false);
      if (imageInput.current) imageInput.current.value = "";
    }
  }

  function dropImage(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setImageDragging(false);
    void selectImage(event.dataTransfer.files[0]);
  }

  return (
    <div className="flow-page manual-news-page">
      <Card title="Nueva noticia" eyebrow="Carga manual">
        <p className="card-intro">Completá la nota. Al confirmar se enviará al mismo pipeline editorial que las demás noticias.</p>
          <form onSubmit={review} noValidate>
            <Field label="Título" hint={`${draft.title.length}/240 caracteres`}>
              <input value={draft.title} onChange={(event) => update("title", event.target.value)} maxLength={240} placeholder="Título de la noticia" autoFocus />
            </Field>
            <Field label="Noticia" hint={`${draft.body.length}/50.000 caracteres · separá los párrafos con una línea en blanco`}>
              <textarea className="manual-news-body" value={draft.body} onChange={(event) => update("body", event.target.value)} maxLength={50_000} rows={16} placeholder="Escribí el contenido completo de la noticia…" />
            </Field>
            <label className="switch-row">
              <input type="checkbox" checked={draft.aiRewrite} onChange={(event) => update("aiRewrite", event.target.checked)} />
              Dejar que la IA repase y reescriba el texto antes de publicar
            </label>
            <Field label="Texto de Instagram" hint="Opcional. Si lo dejás vacío se escribe solo, con el mismo estilo que las notas automáticas.">
              <textarea value={draft.instagramCaption} onChange={(event) => update("instagramCaption", event.target.value)} maxLength={2200} rows={4} />
            </Field>
            {!draft.aiRewrite && <p className="card-intro">Se va a publicar exactamente lo que escribiste arriba, sin pasar por el reescritor editorial.</p>}
            <div className="manual-meta-grid">
              <Field label="Categoría" hint="Si no elegís una, el pipeline la clasifica según el título y el contenido.">
                <select value={draft.category} onChange={(event) => update("category", event.target.value)}>
                  <option value="">Automática</option>
                  {MANUAL_NEWS_CATEGORIES.map((category) => <option value={category} key={category}>{category}</option>)}
                </select>
              </Field>
            </div>
            {/* Sin <Field>: es un <label> y, con el input adentro, un toque lo activaba dos veces y Safari de iPhone
                cerraba el selector o perdía la foto (16/12). El cuadro es un <label htmlFor> y el input queda afuera. */}
            <div className="field">
              <span>Imagen</span>
              <label
                htmlFor="manual-image-file"
                className={`manual-image-dropzone ${imageDragging ? "dragging" : ""} ${draft.image ? "has-image" : ""} ${imageUploadBusy ? "busy" : ""}`}
                onClick={(event) => { if (imageUploadBusy) event.preventDefault(); }}
                onDragEnter={(event) => { event.preventDefault(); setImageDragging(true); }}
                onDragOver={(event) => event.preventDefault()}
                onDragLeave={() => setImageDragging(false)}
                onDrop={dropImage}
              >
                {imageUploadBusy
                  ? <><span className="manual-upload-icon">↥</span><strong>Preparando y subiendo la foto…</strong><small>No cierres esta pantalla.</small></>
                  : draft.image
                    ? <><span className="manual-upload-icon">✓</span><strong>{imageFileName || "Imagen cargada"}</strong><small>Tocá para reemplazarla.</small><button type="button" onClick={(event) => { event.preventDefault(); event.stopPropagation(); update("image", ""); setImageFileName(""); }}>Quitar</button></>
                    : <><span className="manual-upload-icon">＋</span><strong>Tocá para elegir una foto</strong><small>De la galería o la cámara. En la computadora también podés arrastrarla. Las grandes se achican solas.</small></>}
              </label>
              <input id="manual-image-file" ref={imageInput} className="manual-image-input" type="file" accept={IMAGE_ACCEPT} disabled={imageUploadBusy} onChange={(event) => void selectImage(event.target.files?.[0])} />
              {draft.image && <img className="manual-image-preview" src={draft.image} alt="Foto elegida" />}
              {imageUploadError && <div className="inline-error" role="alert">{imageUploadError}</div>}
            </div>
            {formError && <div className="inline-error" role="alert">{formError}</div>}
            <div className="actions manual-form-actions">
              <button type="button" onClick={reset}>Limpiar formulario</button>
              <button className="primary" type="submit" disabled={isActive(publishCommand)}>Revisar publicación</button>
            </div>
          </form>
      </Card>

      <Card title="Destinos de publicación" eyebrow="WordPress y redes" className="publication-controls manual-destinations">
        <PlatformChooser selected={platforms} onChange={(next) => { setPlatforms(next); setFormError(""); }} />
        {platforms.includes("whatsapp") && (
          <WhatsAppSelector
            snapshots={snapshots}
            selectedIds={selectedGroupIds}
            selectedSet={selectedGroupSet}
            onSelectedIds={setSelectedGroupIds}
            onSelectedSet={setSelectedGroupSet}
            run={run}
          />
        )}
        <Progress command={publishCommand} />
        {publishCommand?.result && <><ResultSummary command={publishCommand} /><TechnicalDetails value={publishCommand.result} /></>}
      </Card>

      <ReviewModal
        open={Boolean(reviewItem)}
        title="Publicar noticia manual"
        items={reviewItem ? [reviewItem] : []}
        platforms={platforms}
        groups={selectedGroups}
        busy={isActive(publishCommand)}
        onClose={() => setReviewItem(null)}
        onConfirm={(forceResend) => void publish(forceResend)}
      />
    </div>
  );
}

function fileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("No se pudo leer la imagen."));
    reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
    reader.readAsDataURL(file);
  });
}
