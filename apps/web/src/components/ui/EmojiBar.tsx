import type { RefObject } from "react";

// Los emojis van en el texto para redes (Instagram, Facebook, WhatsApp). En el título no: va escrito dentro del video
// y la placa no los dibuja. Se insertan donde está el cursor.
const EMOJIS = ["🚨", "📍", "⚠️", "🔴", "📢", "👀", "😱", "🙏", "👇", "🎥", "📰", "⚽", "🚗", "🔥", "💧", "❤️"];

export function EmojiBar({ target, onInsert, disabled = false }: { target: RefObject<HTMLTextAreaElement | null>; onInsert(next: string): void; disabled?: boolean }) {
  function insert(emoji: string) {
    const area = target.current;
    if (!area) return;
    const start = area.selectionStart ?? area.value.length;
    const end = area.selectionEnd ?? start;
    const next = `${area.value.slice(0, start)}${emoji}${area.value.slice(end)}`;
    if (next.length > (area.maxLength > 0 ? area.maxLength : Infinity)) return;
    onInsert(next);
    requestAnimationFrame(() => { area.focus(); area.setSelectionRange(start + emoji.length, start + emoji.length); });
  }
  return (
    <div className="emoji-bar" role="group" aria-label="Agregar emoji al texto">
      <small>Emojis:</small>
      {EMOJIS.map((emoji) => <button key={emoji} type="button" disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={() => insert(emoji)} aria-label={`Agregar ${emoji}`}>{emoji}</button>)}
    </div>
  );
}
