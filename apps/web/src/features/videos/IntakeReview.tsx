import { useState } from "react";
import type { CommandRecord } from "../../../../../packages/contracts/src/index";
import { Icon } from "../../components/Icon";
import { VIDEO_PLATFORM_KEYS } from "../../lib/platforms";
import type { ContentItem, RunCommand } from "../../ui";
import { DestinationPicker, type Destinations } from "./DestinationPicker";
import { rememberVideoDestinations, rememberedVideoDestinations } from "./video-defaults";
import { titleOverlayWarning, videoErrorMessage } from "./video-helpers";
import { intakeJobs } from "./video-intake";
import { awaitsText, jobId, videoNextLabel } from "./video-list";

const ACTIVE = ["queued", "claimed", "running"];
type Draft = { title: string; caption: string };

/**
 * Revisión del texto dentro del alta (operador 21/12): apenas la IA escribe el título y el texto, aparecen acá, se
 * corrigen si hace falta y "Publicar" arma el video una sola vez y lo publica (xvideo.confirm_text con destinos). Antes
 * había que cerrar la hoja, buscar el video en "Revisar texto", abrirlo y confirmar: 36 minutos de mediana en el medio.
 */
export function IntakeReview({ sent, jobs, commands, snapshots, run, userId }: {
  sent: readonly string[]; jobs: readonly ContentItem[]; commands: readonly CommandRecord[]; snapshots: Record<string, any>; run: RunCommand; userId: string;
}) {
  const [dest, setDest] = useState<Destinations | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [confirms, setConfirms] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const groups = intakeJobs(sent, commands, jobs);
  if (!groups.length) return null;

  const confirmOf = (id: string) => commands.find((command) => command.id === confirms[id])
    ?? commands.find((command) => command.type === "xvideo.confirm_text" && (command.payload as ContentItem)?.jobId === id);
  const textOf = (job: ContentItem): Draft => drafts[jobId(job)] ?? { title: String(job.title ?? ""), caption: String(job.caption ?? "") };
  const failedConfirm = (id: string) => { const command = confirmOf(id); return Boolean(command && !ACTIVE.includes(command.status) && command.status !== "completed"); };
  const waiting = groups.flatMap((group) => group.jobs).filter((job) => awaitsText(job) && (!confirmOf(jobId(job)) || failedConfirm(jobId(job))) && !busy[jobId(job)]);

  async function confirm(job: ContentItem, publish: boolean) {
    const id = jobId(job); const text = textOf(job);
    if (!text.title.trim() || (publish && !dest?.ready)) return;
    setBusy((value) => ({ ...value, [id]: true }));
    const command = await run("xvideo.confirm_text", {
      jobId: id, title: text.title.trim(), caption: text.caption.trim(), platforms: publish ? dest!.platforms : [],
      whatsappGroups: publish ? dest!.groups : [], whatsappGroupSet: publish ? dest!.groupSet : null,
    }, publish ? "Se arma y se publica" : "Se arma el video");
    setBusy((value) => ({ ...value, [id]: false }));
    if (command) {
      setConfirms((value) => ({ ...value, [id]: command.id }));
      if (publish) rememberVideoDestinations(userId, dest!.platforms);
    }
  }
  async function confirmAll() {
    for (const job of waiting.filter((item) => textOf(item).title.trim())) await confirm(job, true);
  }

  return (
    <section className="intake-review" aria-label="Videos de este pedido">
      <div className="field"><span>Publicar en</span>
        <DestinationPicker keys={VIDEO_PLATFORM_KEYS} initial={rememberedVideoDestinations(userId)} snapshots={snapshots} run={run} onChange={setDest} />
      </div>
      {waiting.length > 1 && (
        <button type="button" className="btn primary wide" disabled={!dest?.ready} onClick={() => void confirmAll()}>
          <Icon name="publish" size={18} />Publicar los {waiting.length} con su texto
        </button>
      )}
      <ul className="intake-review-list">
        {groups.map(({ commandId, command, jobs: found }) => {
          if (!found.length) {
            const failed = command && !ACTIVE.includes(command.status);
            return <li key={commandId} className="intake-review-item">
              {failed ? <p className="note tone-bad">No se pudo preparar{command?.errorMessage ? `: ${command.errorMessage}` : ""}.</p>
                : <p className="note tone-progress"><Icon name="processing" size={16} className="spin" /> Descargando el video y escribiendo el texto…{command?.progressPercent ? ` ${command.progressPercent}%` : ""}</p>}
            </li>;
          }
          return found.map((job) => {
            const id = jobId(job); const text = textOf(job); const confirmCommand = confirmOf(id);
            // Una confirmación rechazada (título que no entra, publicación en curso) vuelve a dejar editar: el video sigue esperando.
            const sentConfirm = Boolean(confirmCommand && !ACTIVE.includes(confirmCommand.status) && confirmCommand.status !== "completed");
            const reviewing = awaitsText(job) && (!confirmCommand || sentConfirm);
            const label = videoNextLabel(job); const error = videoErrorMessage(job); const warning = titleOverlayWarning(text.title);
            const edit = (patch: Partial<Draft>) => setDrafts((value) => ({ ...value, [id]: { ...text, ...patch } }));
            return (
              <li key={id} className="intake-review-item">
                {reviewing ? (
                  <>
                    <label className="field"><span>Título (va dentro del video)</span>
                      <textarea className="title-input" rows={2} maxLength={180} value={text.title} disabled={busy[id]} onChange={(event) => edit({ title: event.target.value.replace(/\n/g, " ") })} />
                      <small>{text.title.length}/180 · sin emojis{String(job.error_code) === "title_required" ? " · la IA no pudo escribirlo: falta el título" : ""}</small>
                    </label>
                    {sentConfirm && <p className="note tone-bad" role="alert">No se pudo confirmar{confirmCommand?.errorMessage ? `: ${confirmCommand.errorMessage}` : ""}. Corregilo y volvé a tocar Publicar.</p>}
                    {warning && <p className="note tone-warn">{warning}</p>}
                    <label className="field"><span>Texto para redes</span>
                      <textarea rows={4} maxLength={2200} value={text.caption} disabled={busy[id]} onChange={(event) => edit({ caption: event.target.value })} />
                    </label>
                    <div className="editor-actions">
                      <button type="button" className="btn primary" disabled={busy[id] || !text.title.trim() || !dest?.ready} onClick={() => void confirm(job, true)}><Icon name="publish" size={18} />Publicar</button>
                      <button type="button" className="btn ghost" disabled={busy[id] || !text.title.trim()} onClick={() => void confirm(job, false)}>Solo armar</button>
                    </div>
                  </>
                ) : (
                  <p className={`note tone-${error || sentConfirm ? "bad" : label.tone === "ok" ? "ok" : label.tone === "warn" ? "warn" : "progress"}`}>
                    <strong>{String(job.title ?? "") || "Video"}</strong> · {error || (sentConfirm ? `No se pudo confirmar${confirmCommand?.errorMessage ? `: ${confirmCommand.errorMessage}` : ""}` : label.text)}
                  </p>
                )}
              </li>
            );
          });
        })}
      </ul>
    </section>
  );
}
