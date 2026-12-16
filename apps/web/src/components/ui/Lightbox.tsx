import { useEffect, useState } from "react";

/** Imagen ampliada en la misma pantalla: se ve sin descargarla. Cierra con la X, tocando afuera o con Escape. */
export function Lightbox({ src, onClose }: { src: string; onClose(): void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label="Imagen ampliada" onClick={onClose}>
      <img src={src} alt="" referrerPolicy="no-referrer" onClick={(event) => event.stopPropagation()} />
      <button type="button" className="lightbox-close" onClick={onClose} aria-label="Cerrar">×</button>
    </div>
  );
}

/** Miniatura que se amplía al tocarla. */
export function ZoomImage({ src, className = "", label = "Ver imagen grande" }: { src: string; className?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  if (!src || broken) return null;
  return (
    <>
      <button type="button" className={`zoom-image ${className}`} onClick={() => setOpen(true)} aria-label={label}>
        <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      </button>
      {open && <Lightbox src={src} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Texto largo colapsado a unas líneas, con "Ver todo". */
export function Clamp({ text, lines = 3 }: { text: string; lines?: number }) {
  const [open, setOpen] = useState(false);
  const long = text.length > lines * 60 || text.split("\n").length > lines;
  return (
    <div className="clamp-wrap">
      <p className={`clamp${open || !long ? " open" : ""}`} style={{ ["--lines" as string]: lines }}>{text}</p>
      {long && <button type="button" className="more-link" onClick={() => setOpen(!open)}>{open ? "Ver menos" : "Ver todo"}</button>}
    </div>
  );
}
