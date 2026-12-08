import { useState } from "react";
import { getCommand } from "./api";
import { Card, Empty, shortDate } from "./ui";
import { postIdFrom } from "./x-post-id";

const STATES: Record<string, string> = {
  idle: "Funcionando, sin trabajos", working: "Publicando", unverified: "Sesión guardada, todavía sin validar",
  limited: "Con límite de publicación", degraded: "Con fallas temporales", auth_required: "No puede publicar",
};
const SESSIONS: Record<string, string> = {
  valid: "Válida", unverified: "Guardada, sin validar", missing: "No hay sesión guardada", unreadable: "No se puede descifrar en esta PC",
  expired: "Vencida", restricted: "Cuenta restringida por X", wrong_account: "Es de otra cuenta", browser: "Perfil del navegador",
};
const POSTS: Record<string, string> = {
  queued: "En cola", preparing_media: "Preparando", submitting: "Enviando", published: "Publicado", uncertain: "Sin confirmar", wrong_account: "Salió en otra cuenta",
  retryable_failure: "No salió (se puede repetir)", permanent_failure: "No salió", rate_limited: "No salió: cupo", auth_required: "No salió: sesión",
};

// .alert deja sus botones sin borde ni margen; estos dos no pueden confundirse.
const BUTTON = { border: "1px solid currentColor", borderRadius: 8, padding: "8px 14px", marginRight: 16 };

type Run = (type: "x.resolve", payload: Record<string, unknown>) => Promise<{ id: string } | null>;

export function XEnginePanel({ engine, snapshots, run }: { engine: any; snapshots: Record<string, any>; run: Run }) {
  if (!engine) return null;
  const list = (key: string): any[] => (Array.isArray(snapshots[key]?.payload) ? snapshots[key].payload : []);
  const unresolved = list("x.unresolved");
  const limit = engine.limits?.find((l: any) => l.scope === "post") ?? engine.limits?.[0];
  const rows = [
    ["Motor", engine.transport === "http" ? "HTTP (sin navegador)" : "Navegador (respaldo)"],
    ["Estado", STATES[engine.state] ?? engine.state],
    ["Sesión", SESSIONS[engine.session?.state] ?? "—"],
    ["Última validación", shortDate(engine.session?.validated_at)],
    ["Trabajos en curso", engine.pending],
    ["Próximo intento", limit ? `${shortDate(limit.until)} (${limit.source === "provider" ? "lo informó X" : "pausa propia"})` : "—"],
  ];
  return (
    <Card title="Motor de X" eyebrow="Plataformas">
      <div className="data-grid runtime-grid">
        {rows.map(([label, value]) => <div className="data-row" key={label}><span>{label}</span><strong>{value}</strong></div>)}
      </div>
      {engine.session?.check_error && ["valid", "unverified"].includes(engine.session.state) && <p className="alert warning">La última comprobación de la sesión no se pudo completar ({engine.session.check_error}).</p>}
      {engine.incidents?.length > 0 && <h3 className="subheading">Incidentes abiertos</h3>}
      {engine.incidents?.map((i: any) => (
        <p key={i.id} className="alert warning">{i.code}: {i.message} · {i.count} trabajo(s) · desde {shortDate(i.opened_at)}</p>
      ))}
      {unresolved.length > 0 && <h3 className="subheading">Para resolver</h3>}
      {unresolved.map((post) => <Unresolved key={post.key} post={post} run={run} />)}
      <h3 className="subheading">Últimos posts</h3>
      <div className="table-wrap">
        <table>
          <tbody>
            {list("x.posts").map((post) => (
              <tr key={post.key}>
                <td>{String(post.text).slice(0, 90)}</td>
                <td>{POSTS[post.state] ?? post.state}</td>
                <td>{shortDate(post.updated_at)}</td>
                <td>{post.url && <a href={post.url} target="_blank" rel="noreferrer">Ver en X</a>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!list("x.posts").length && <Empty text="Todavía no hay posts" />}
    </Card>
  );
}

/** "Local API 409: {"detail":"..."}" -> el detalle. */
function reason(message: string | null): string {
  return /"detail":"([^"]+)"/.exec(message ?? "")?.[1] ?? message ?? "El backend rechazó la respuesta";
}

/** El backend puede rechazar la respuesta (otro contenido, otra cuenta, todavía puede salir): hay que mostrar por qué. */
async function refusal(id: string): Promise<string> {
  for (let i = 0; i < 60; i++) {
    const command = await getCommand(id).catch(() => null);
    if (command?.completedAt) return command.status === "completed" ? "" : reason(command.errorMessage);
    await new Promise((done) => setTimeout(done, 2000));
  }
  return "Sin respuesta de la PC; mirar la Cola de trabajos";
}

function Unresolved({ post, run }: { post: any; run: Run }) {
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const postId = postIdFrom(link);
  const optional = post.automatic && post.state === "uncertain";
  const resolve = async (question: string, payload: Record<string, unknown>) => {
    if (!window.confirm(question)) return;
    setBusy(true);
    setProblem("");
    const command = await run("x.resolve", { key: post.key, ...payload });
    if (command) setProblem(await refusal(command.id));
    setBusy(false);
  };
  return (
    <div className={`alert ${optional ? "warning" : "error"}`} style={{ display: "block" }}>
      <strong>{POSTS[post.state]}</strong> · {shortDate(post.submitted_at ?? post.updated_at)}
      <p>{post.text}</p>
      {optional && <p>Automático: no hace falta resolverlo, salvo para publicar esta nota a mano.</p>}
      {post.url && <p><a href={post.url} target="_blank" rel="noreferrer">Post que salió en otra cuenta</a></p>}
      <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Enlace del post en X" aria-label="Enlace del post en X" style={{ marginBottom: 8 }} />
      <button style={BUTTON} disabled={busy || !postId} onClick={() => void resolve("¿Confirmás que ese enlace es este post?", { published: true, postId, note: "Está en la cuenta" })}>Está publicado</button>
      <button
        className="danger-ghost"
        style={BUTTON}
        disabled={busy}
        onClick={() => void resolve("¿Revisaste la cuenta y el post NO está? Se va a poder publicar de nuevo.", { published: false, note: "No está en la cuenta" })}
      >
        No salió
      </button>
      {busy && <p>Comprobando en X…</p>}
      {problem && <p role="alert">No se resolvió. {problem}</p>}
    </div>
  );
}
