import { useState, type FormEvent } from "react";
import { login } from "../api";
import { message } from "../lib/format";

export function Login({ onLogin }: { onLogin(user: any): void }) {
  const [email, setEmail] = useState("holasalta@acceso.com");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      onLogin(await login(email, password, totp));
    } catch (cause: any) {
      setError(cause.code === "TOTP_REQUIRED" ? "La cuenta requiere el código de autenticación." : message(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-logo"><img width="150" height="22" src="/brand/logo-holasalta.png" alt="HolaSalta" /><span>Panel de operaciones · acceso autorizado</span></div>
        <form onSubmit={submit}>
          <label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" /></label>
          <label>Contraseña<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" autoFocus /></label>
          <label>Código 2FA <small>(si está activado)</small><input inputMode="numeric" maxLength={6} value={totp} onChange={(event) => setTotp(event.target.value.replace(/\D/g, ""))} /></label>
          {error && <div className="inline-error">{error}</div>}
          <button className="primary wide" disabled={busy}>{busy ? "Ingresando…" : "Ingresar"}</button>
        </form>
      </div>
    </div>
  );
}
