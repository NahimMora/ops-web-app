import { useState } from "react";
import { Icon } from "../../components/Icon";
import { Clamp } from "../../components/ui/Lightbox";
import { commandRefusal } from "../../lib/command-result";
import { CopyButton, Empty, shortDate, type RunCommand } from "../../ui";
import { pendingInstagramVideos } from "./instagram-videos";

export function InstagramVideos({ snapshots, run }: { snapshots: Record<string, any>; run: RunCommand }) {
  const videos = pendingInstagramVideos(snapshots);
  return (
    <section aria-label="Videos sin cupo de Instagram">
      <p className="page-intro">Videos que no salieron en Instagram porque se terminó el cupo (100 publicaciones por día, compartido con las notas). Volvé a intentarlo cuando haya lugar, o bajalo, copiá el texto, subilo desde la app y confirmalo acá para que no salga dos veces.</p>
      <div className="ig-pending-list">
        {videos.map((job) => <VideoCard key={String(job.job_id)} job={job} run={run} />)}
        {!videos.length && <Empty text="No hay videos esperando" detail="Todo lo que se pidió en Instagram salió o se resolvió." />}
      </div>
    </section>
  );
}

function VideoCard({ job, run }: { job: any; run: RunCommand }) {
  const info = job.instagram_pending;
  const id = String(job.job_id);
  const caption = String(job.caption ?? "").trim();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [link, setLink] = useState("");
  const working = busy || info.publicando;
  const send = async (type: "xvideo.publish" | "xvideo.instagram", payload: Record<string, unknown>, success: string, question?: string) => {
    if (question && !window.confirm(question)) return;
    setBusy(true);
    setProblem("");
    const command = await run(type, { jobId: id, ...payload }, success);
    setProblem(command ? await commandRefusal(command.id, 90) : "Pedido sin confirmar. Revisá Trabajos antes de repetirlo.");
    setBusy(false);
  };
  const linkOk = !link.trim() || /^https:\/\/(www\.)?instagram\.com\/(reel|p|tv)\/[\w-]+\/?(\?.*)?$/.test(link.trim());
  return (
    <article className="ig-card ig-video-card">
      <VideoMedia src={info.descarga ? String(info.descarga) : ""} cover={job.cover_url ? String(job.cover_url) : ""} title={String(job.title || "Video")} />
      <div className="ig-video-body">
      <div className="ig-card-text">
        <span className="ig-eta tone-warn"><Icon name="clock" size={14} />Sin cupo desde {shortDate(info.desde)}</span>
        <strong>{job.title || "Video sin título"}</strong>
        <small>{info.publicando ? "Publicándose ahora" : "Espera reintento o publicación a mano"}{job.source_url ? " · " : ""}{job.source_url && <a href={String(job.source_url)} target="_blank" rel="noreferrer">fuente</a>}</small>
      </div>
      {working && <p className="note tone-progress">Trabajando en la PC…</p>}
      {problem && <p role="alert" className="note tone-bad">{problem}</p>}
      {caption ? (
        <div className="ig-caption">
          <div className="ig-caption-head"><span>Texto ({caption.length} caracteres)</span><CopyButton text={caption} label="Copiar texto" className="link-btn" /></div>
          <Clamp text={caption} lines={3} />
        </div>
      ) : <p className="muted">Sin texto guardado.</p>}
      <div className="ig-links">
        {info.descarga ? <a className="link-btn" href={String(info.descarga)} download={`${id}.mp4`} target="_blank" rel="noreferrer"><Icon name="download" size={14} />Descargar video</a>
          : <span className="muted">No hay copia para bajar: usá Volver a intentar.</span>}
        <a className="link-btn" href="https://www.instagram.com/" target="_blank" rel="noreferrer"><Icon name="instagram" size={14} />Abrir Instagram</a>
      </div>
      <label className="field">
        <span>Enlace del post, si ya lo subiste (opcional)</span>
        <input type="url" inputMode="url" placeholder="https://www.instagram.com/reel/…" value={link} onChange={(event) => setLink(event.target.value)} aria-invalid={!linkOk} />
        {!linkOk && <small className="tone-bad">Tiene que ser un enlace de un post o reel de Instagram.</small>}
      </label>
      <div className="ig-actions">
        <button className="btn ghost danger-text" disabled={working} onClick={() => void send("xvideo.instagram", { action: "descartar" }, "Instagram descartado para este video", "¿No publicar este video en Instagram? Los demás destinos no cambian.")}>No publicar en Instagram</button>
        <button className="btn" disabled={working || !linkOk} onClick={() => void send("xvideo.instagram", { action: "publicada", ...(link.trim() ? { link: link.trim() } : {}) }, "Anotado como publicado", "¿Ya está publicado en Instagram? Queda anotado y no se vuelve a publicar.")}><Icon name="check" size={16} />Ya lo publiqué</button>
        <button className="btn primary" disabled={working || !info.puede_reintentar} title={info.puede_reintentar ? undefined : "El video ya no está en la PC"} onClick={() => void send("xvideo.publish", { platforms: ["instagram"] }, "Reintento en Instagram pedido")}><Icon name="refresh" size={16} />Volver a intentar</button>
      </div>
      </div>
    </article>
  );
}

/** Video grande con la portada de la plantilla de entrada; el video se baja recién al tocar play. Sin portada, el cuadro del segundo 1 (el primero de la plantilla es negro). */
function VideoMedia({ src, cover, title }: { src: string; cover: string; title: string }) {
  const [coverBroken, setCoverBroken] = useState(false);
  const poster = cover && !coverBroken ? cover : undefined;
  if (src) return (
    <div className="ig-video-media">
      <video src={poster ? src : `${src}#t=1`} poster={poster} preload={poster ? "none" : "metadata"} controls playsInline aria-label={`Video: ${title}`} />
      {cover && !coverBroken && <img hidden alt="" src={cover} onError={() => setCoverBroken(true)} />}
    </div>
  );
  if (poster) return <div className="ig-video-media"><img src={poster} alt={`Portada: ${title}`} onError={() => setCoverBroken(true)} /></div>;
  return <div className="ig-video-media is-empty"><Icon name="video" /><span>Sin vista previa</span></div>;
}
