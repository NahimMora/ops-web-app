import { useState } from "react";
import { Card, Field } from "../../ui";
import { enableTotp, setupTotp } from "../../api";

export function Settings({ user, setUser }: any) {
  const [setup, setSetup] = useState<any>(null);
  const [code, setCode] = useState("");
  return (
    <section className="grid two">
      <Card title="Autenticación de dos factores" eyebrow="Seguridad">
        <p>Estado: <strong>{user.totpEnabled ? "Activado" : "Desactivado"}</strong></p>
        {!user.totpEnabled && !setup && <button onClick={() => setupTotp().then(setSetup)}>Configurar aplicación autenticadora</button>}
        {setup && (
          <>
            <p className="card-intro">Ingresá esta clave una sola vez en tu aplicación autenticadora. No la compartas.</p>
            <code className="secret-display">{setup.secret}</code>
            <Field label="Código de 6 dígitos"><input value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} maxLength={6} inputMode="numeric" /></Field>
            <button className="primary" disabled={code.length !== 6} onClick={() => enableTotp(code).then(() => setUser({ ...user, totpEnabled: true }))}>Activar 2FA</button>
          </>
        )}
      </Card>
      <Card title="Política de seguridad" eyebrow="Protecciones activas">
        <ul className="security-list">
          <li>Cookie HttpOnly y SameSite Strict</li>
          <li>Protección CSRF en mutaciones</li>
          <li>Sesiones revocables</li>
          <li>Agente local con token independiente</li>
          <li>Credenciales de publicación únicamente en la PC</li>
          <li>Publicaciones inciertas requieren revisión manual</li>
        </ul>
      </Card>
    </section>
  );
}
