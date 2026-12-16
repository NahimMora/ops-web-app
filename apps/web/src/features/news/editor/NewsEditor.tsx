import { ZoomImage } from "../../../components/ui/Lightbox";
import { Icon } from "../../../components/Icon";
import { NewsThumb } from "../../../components/news/NewsCard";
import { articleAge, articleUrl, sourceLabel, type ContentItem } from "../../../ui";
import { newsImage } from "../news-identity";
import { editorValues, type ArticleEdit } from "../prepared-drafts";

/** Editor de una noticia preparada. Solo se monta para la nota abierta (panel al lado en escritorio, pantalla entera en el teléfono). */
export function NewsEditor({ item, edit, dirty, saving, onEdit, onDiscard, onSave, onPublish, onBack, onRemove, notice }: {
  item: ContentItem; edit: ArticleEdit | undefined; dirty: boolean; saving: boolean;
  onEdit(patch: ArticleEdit): void; onDiscard(): void; onSave(): void; onPublish(): void; onBack(): void; onRemove?(): void; notice?: string;
}) {
  const values = editorValues(item, edit);
  const image = newsImage(item);
  const url = articleUrl(item);
  return (
    <article className="editor" aria-label="Editar noticia">
      <div className="editor-top">
        <button type="button" className="btn ghost" onClick={onBack}><Icon name="back" size={18} />Volver</button>
        <span className="grow" />
        {url && <a className="link-btn" href={url} target="_blank" rel="noreferrer"><Icon name="external" size={16} />Original</a>}
        {onRemove && <button type="button" className="btn ghost small danger-text" disabled={saving} onClick={onRemove} aria-label="Borrar de Preparadas"><Icon name="trash" size={16} /><span className="hide-phone">Borrar</span></button>}
      </div>
      {image ? <ZoomImage src={image} className="editor-zoom" label="Ver la imagen grande" /> : <NewsThumb hero src={image} label={sourceLabel(item.source)} />}
      <p className="news-card-meta"><span className="news-source">{sourceLabel(item.source)}</span><span aria-hidden="true">·</span><span>{articleAge(item)}</span>
        {dirty && <span className="chip tone-warn">Cambios sin guardar</span>}
        {saving && <span className="chip tone-progress">Guardando…</span>}
      </p>
      {notice && <p className="note tone-info">{notice}</p>}
      <label className="field"><span>Título</span>
        <textarea className="title-input" rows={3} value={values.title} onChange={(event) => onEdit({ title: event.target.value.replace(/\n/g, " ") })} />
        <small>Si lo cambiás, se publica tal cual (la IA no lo reescribe).</small>
      </label>
      <label className="field"><span>Extracto</span><textarea rows={3} value={values.excerpt} onChange={(event) => onEdit({ excerpt: event.target.value })} /></label>
      <label className="field"><span>Contenido completo</span><textarea rows={12} value={values.body} onChange={(event) => onEdit({ body: event.target.value })} /></label>
      <label className="field"><span>Texto de Instagram</span>
        <textarea rows={4} maxLength={2200} value={values.instagramCaption} onChange={(event) => onEdit({ instagramCaption: event.target.value })} />
        <small>Vacío: lo escribe el sistema al publicar.</small>
      </label>
      <label className="check-row"><input type="checkbox" checked={values.skipAi} onChange={(event) => onEdit({ skipAi: event.target.checked })} />Publicar sin pasar por la IA (el texto queda como está)</label>
      <div className="editor-actions">
        <button type="button" className="btn primary" disabled={!dirty || saving} onClick={onSave}><Icon name="save" size={18} />{saving ? "Guardando…" : "Guardar cambios"}</button>
        <button type="button" className="btn" onClick={onPublish}><Icon name="publish" size={18} />Publicar esta noticia</button>
        {dirty && <button type="button" className="btn ghost" disabled={saving} onClick={onDiscard}>Descartar cambios</button>}
      </div>
    </article>
  );
}
