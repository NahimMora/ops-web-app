import { useState } from "react";
import { countUserDrafts, clearUserDrafts } from "../../lib/drafts";
import { useSession } from "../../app/session";
import { Card } from "../../ui";
import { confirmed } from "../../lib/format";
import { Settings } from "./Settings";

export function Cuenta({ user, setUser, onLogout }: { user: any; setUser(user: any): void; onLogout(): void }) {
  const session = useSession();
  const [drafts, setDrafts] = useState(() => countUserDrafts(session.userId));
  return (
    <div className="flow-page">
      <Card title="Tu cuenta" eyebrow={session.role === "admin" ? "Administración" : "Operador"}>
        <p>{session.email}</p>
        <p className="muted">Borradores guardados en este navegador: <strong>{drafts}</strong>. Solo contienen textos que estabas editando.</p>
        <div className="actions">
          <button type="button" disabled={!drafts} onClick={() => { if (confirmed("¿Descartar todos los borradores de este navegador? No se pueden recuperar.")) { clearUserDrafts(session.userId); setDrafts(0); } }}>Descartar borradores</button>
          <button type="button" onClick={onLogout}>Cerrar sesión</button>
        </div>
      </Card>
      <Settings user={user} setUser={setUser} />
    </div>
  );
}
