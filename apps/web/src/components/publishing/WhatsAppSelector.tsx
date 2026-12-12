// Selector de grupos de WhatsApp (conjuntos guardados o grupos sueltos). Lo usan Noticias y Videos.
import { useEffect, useRef, useState } from "react";
import { Empty, Field, type ContentItem, type RunCommand, type SnapshotMap } from "../../ui";
import { normalizeGroups, normalizeSets, pickDefaultGroupSet } from "../../lib/whatsapp-groups";


export function WhatsAppSelector({
  snapshots,
  selectedIds,
  selectedSet,
  onSelectedIds,
  onSelectedSet,
  run,
}: {
  snapshots: SnapshotMap;
  selectedIds: string[];
  selectedSet: ContentItem | null;
  onSelectedIds(next: string[]): void;
  onSelectedSet(next: ContentItem | null): void;
  run: RunCommand;
}) {
  const groups = normalizeGroups(snapshots["whatsapp.groups"]?.payload);
  const sets = normalizeSets(snapshots["whatsapp.group_sets"]?.payload);
  const [filter, setFilter] = useState("");
  const [setName, setSetName] = useState("");
  const [editingGroups, setEditingGroups] = useState(false);
  const defaultApplied = useRef(false);
  const visible = groups.filter((group) => String(group.nombre ?? "").toLocaleLowerCase("es").includes(filter.toLocaleLowerCase("es")));

  useEffect(() => {
    if (defaultApplied.current || !sets.length) return;
    if (selectedSet || selectedIds.length) {
      defaultApplied.current = true;
      return;
    }
    const defaultSet = pickDefaultGroupSet(sets);
    if (!defaultSet) return;
    defaultApplied.current = true;
    onSelectedSet(defaultSet);
    onSelectedIds(normalizeGroups(defaultSet).map((group) => String(group.id)));
  }, [onSelectedIds, onSelectedSet, selectedIds.length, selectedSet, sets]);

  function chooseSet(id: string) {
    const set = sets.find((item) => String(item.id) === id) ?? null;
    onSelectedSet(set);
    if (set) {
      onSelectedIds(normalizeGroups(set).map((group) => String(group.id)));
      setEditingGroups(false);
    }
  }

  async function saveSet() {
    const chosen = groups.filter((group) => selectedIds.includes(String(group.id)));
    if (!setName.trim() || !chosen.length) return;
    await run("whatsapp.group_set.save", { nombre: setName.trim(), grupos: chosen }, "Conjunto de WhatsApp encolado");
    setSetName("");
  }

  return (
    <section className="whatsapp-box">
      <div className="whatsapp-head">
        <div><strong>Destino de WhatsApp</strong><span>{selectedSet ? `Conjunto: ${String(selectedSet.nombre)}` : `${selectedIds.length} grupos seleccionados`}</span></div>
        <button onClick={() => setEditingGroups((current) => !current)}>{editingGroups ? "Listo" : "Editar grupos"}</button>
      </div>
      <div className="whatsapp-controls saved-set-controls">
        <Field label="Conjunto guardado">
          <select value={selectedSet ? String(selectedSet.id) : ""} onChange={(event) => chooseSet(event.target.value)}>
            <option value="" disabled>Elegí un conjunto</option>
            {sets.map((set) => <option value={String(set.id)} key={String(set.id)}>{String(set.nombre)}</option>)}
          </select>
        </Field>
      </div>
      {!sets.length && <div className="inline-warning">No hay conjuntos guardados. Tocá “Editar grupos” para crear el primero.</div>}
      {editingGroups && (
        <div className="whatsapp-editor">
          <div className="whatsapp-editor-head">
            <Field label="Buscar grupo"><input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Nombre del grupo…" /></Field>
            <button onClick={() => void run("whatsapp.groups.extract", {}, "Actualización de grupos encolada")}>Actualizar desde WhatsApp</button>
          </div>
          <div className="group-list">
            {visible.map((group) => {
              const id = String(group.id);
              return <label key={id} className={selectedIds.includes(id) ? "selected" : ""}><input type="checkbox" checked={selectedIds.includes(id)} onChange={() => { onSelectedSet(null); onSelectedIds(selectedIds.includes(id) ? selectedIds.filter((item) => item !== id) : [...selectedIds, id]); }} /><span>{String(group.nombre)}</span></label>;
            })}
            {!visible.length && <Empty text="No hay grupos disponibles" detail="Usá “Actualizar desde WhatsApp” para sincronizarlos." />}
          </div>
          <div className="save-set"><input value={setName} onChange={(event) => setSetName(event.target.value)} placeholder="Nombre para guardar esta selección" /><button disabled={!setName.trim() || !selectedIds.length} onClick={() => void saveSet()}>Guardar conjunto</button></div>
        </div>
      )}
    </section>
  );
}


