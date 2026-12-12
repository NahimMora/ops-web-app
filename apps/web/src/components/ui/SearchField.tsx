import { Icon } from "../Icon";

export function SearchField({ value, onChange, placeholder, label }: { value: string; onChange(next: string): void; placeholder: string; label: string }) {
  return (
    <label className="search-field">
      <Icon name="search" size={18} />
      <input type="search" value={value} placeholder={placeholder} aria-label={label} onChange={(event) => onChange(event.target.value)} />
      {value && <button type="button" className="icon-btn" aria-label="Borrar búsqueda" onClick={() => onChange("")}><Icon name="close" size={16} /></button>}
    </label>
  );
}
