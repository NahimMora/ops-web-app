import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CommandRecord } from "../../../../packages/contracts/src/index";
import { AlertBanner, StatusDot, computeOpsAlerts, type RunCommand } from "../ui";
import { bootstrapAuth, createCommand, getCommands, getDashboard, getMyCommands, logout } from "../api";
import { useNotifications } from "../features/operations/useNotifications";
import { confirmed, message } from "../lib/format";
import { linkedNote } from "../features/news/linked-note";
import { normalizeItems } from "../lists";
import { sendablePlatforms } from "../lib/platforms";
import { clearUserDrafts, countUserDrafts } from "../lib/drafts";
import { Videos } from "../features/videos/Videos";
import { News } from "../features/news/News";
import { Instagram } from "../features/instagram/Instagram";
import { Hoy } from "../features/home/Hoy";
import { Mas } from "../features/operations/Mas";
import { JobsTray } from "../components/JobsTray";
import { Icon } from "../components/Icon";
import { Login } from "./Login";
import { SessionContext } from "./session";
import { formatHash, parseHash, resolvePlace, visibleSections, type Place } from "./sections";

const placeFromHash = (role: string | undefined): Place => resolvePlace(parseHash(window.location.hash), role);

export function App() {
  const [user, setUser] = useState<any>(null);
  const [checking, setChecking] = useState(true);
  const [place, setPlace] = useState<Place>(() => (linkedNote() ? { section: "instagram", sub: "" } : placeFromHash("admin")));
  const [dashboard, setDashboard] = useState<any>(null);
  const [commands, setCommands] = useState<CommandRecord[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const notifications = useNotifications(user?.role === "admin");
  const role = user?.role as string | undefined;
  const fullHistory = place.section === "mas" && place.sub === "trabajos";

  const go = useCallback((next: Partial<Place>) => {
    const resolved = resolvePlace(next, role);
    setPlace(resolved);
    const hash = formatHash(resolved);
    if (window.location.hash !== hash) window.history.pushState(null, "", hash);
    window.scrollTo?.({ top: 0 });
  }, [role]);

  // Abrir una pieza (video, noticia) suma una entrada al historial: "Volver" y el gesto de atrás del teléfono vuelven a la
  // lista de la misma sección, no al inicio. Si se entró directo por un enlace, "Volver" va a la lista sin salir del panel.
  const openItem = useCallback((item: string | null) => {
    if (item) {
      const next = resolvePlace({ ...place, item }, role);
      if (place.item) window.history.replaceState({ fromList: true }, "", formatHash(next));
      else window.history.pushState({ fromList: true }, "", formatHash(next));
      setPlace(next);
    } else if (window.history.state?.fromList) {
      window.history.back();
    } else {
      go({ section: place.section, sub: place.sub });
    }
  }, [go, place, role]);

  // Los avisos de "pedido enviado" se van solos a los 4 s; los errores quedan hasta cerrarlos.
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const onPop = () => setPlace(placeFromHash(role));
    window.addEventListener("popstate", onPop); window.addEventListener("hashchange", onPop);
    return () => { window.removeEventListener("popstate", onPop); window.removeEventListener("hashchange", onPop); };
  }, [role]);

  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = tabs.current;
    const tab = bar?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!bar || !tab) return;
    const box = tab.getBoundingClientRect();
    const bounds = bar.getBoundingClientRect();
    if (box.right > bounds.right) bar.scrollLeft += box.right - bounds.right;
    if (box.left < bounds.left) bar.scrollLeft -= bounds.left - box.left;
  }, [place.section, place.sub, user]);

  const refreshVersion = useRef(0);
  const refresh = useCallback(async () => {
    if (!user) return;
    const version = ++refreshVersion.current;
    try {
      // Admin: cola completa; operador restringido: solo lo suyo (/api/commands es solo admin).
      const [nextDashboard, nextHistory] = await Promise.all([
        getDashboard(),
        fullHistory ? (user.role === "admin" ? getCommands() : getMyCommands()) : Promise.resolve(null),
      ]);
      if (version !== refreshVersion.current) return;
      setDashboard(nextDashboard);
      setCommands(nextHistory?.items ?? nextDashboard.commands ?? []);
      setError("");
    } catch (cause) {
      if (version === refreshVersion.current) setError(message(cause));
    }
  }, [fullHistory, user]);

  useEffect(() => { bootstrapAuth().then((next) => { setUser(next); setPlace(placeFromHash(next?.role)); }).catch(() => undefined).finally(() => setChecking(false)); }, []);
  useEffect(() => {
    if (!user) return;
    void refresh();
    const pollMs = (dashboard?.counts?.active ?? 0) > 0 ? 2000 : 10000;
    const timer = window.setInterval(refresh, pollMs);
    return () => window.clearInterval(timer);
  }, [dashboard?.counts?.active, user, refresh]);

  const run: RunCommand = async (type, payload, success = "Pedido enviado") => {
    try {
      // Red de seguridad: un destino suspendido (X) nunca viaja en un pedido nuevo, venga de la pantalla que venga.
      const safe = Array.isArray(payload.platforms) ? { ...payload, platforms: sendablePlatforms(payload.platforms.map(String)) } : payload;
      const result = await createCommand(type, safe);
      setNotice(success); setError("");
      const command = result.command as CommandRecord;
      setCommands((current) => [command, ...current.filter((item) => item.id !== command.id)]);
      void refresh();
      return command;
    } catch (cause) {
      setError(message(cause));
      return null;
    }
  };

  const session = useMemo(() => ({ userId: String(user?.id ?? user?.email ?? ""), email: String(user?.email ?? ""), role: String(user?.role ?? "") }), [user]);
  const sections = visibleSections(role);

  function signOut() {
    const drafts = countUserDrafts(session.userId);
    if (drafts && !confirmed(`Hay ${drafts} borrador(es) sin publicar en este navegador. Al salir se borran. ¿Salir igual?`)) return;
    clearUserDrafts(session.userId);
    void logout().then(() => { refreshVersion.current++; setDashboard(null); setCommands([]); setNotice(""); setError(""); setUser(null); });
  }

  if (checking) return <div className="center"><div className="loader" role="status" aria-label="Cargando" /></div>;
  if (!user) return <Login onLogin={(next) => { setUser(next); setPlace(placeFromHash(next?.role)); }} />;

  const snapshots = Object.fromEntries((dashboard?.snapshots ?? []).map((snapshot: any) => [snapshot.key, snapshot]));
  const opsAlerts = computeOpsAlerts(dashboard, snapshots);
  if (notifications.feed?.monitor.silent) opsAlerts.push({ id: "monitor-silent", tone: "critical", message: "El monitor de la PC no informa hace más de 20 minutos: los avisos pueden estar desactualizados." });
  const current = sections.find((section) => section.id === place.section) ?? sections[0]!;
  const inMenuPage = Boolean(current.menu && place.sub);
  const pendingPayload = snapshots["instagram.pending"]?.payload;
  const igPending = normalizeItems(pendingPayload?.pending ?? pendingPayload).length;
  const online = Boolean(dashboard?.agent?.online);
  const unread = notifications.feed?.unread ?? 0;

  return (
    <SessionContext.Provider value={session}>
      <div className="app-shell">
        <a className="skip-link" href="#contenido">Saltar al contenido</a>
        <aside className="rail" aria-label="Secciones">
          <button type="button" className="rail-logo" onClick={() => go({ section: "inicio" })} aria-label="Ir al inicio"><img width="140" height="21" src="/brand/logo-holasalta.png" alt="HolaSalta" /><span>Ops</span></button>
          <nav>
            {sections.map((section) => (
              <button key={section.id} type="button" className={section.id === current.id ? "active" : ""} aria-current={section.id === current.id ? "page" : undefined} onClick={() => go({ section: section.id })}>
                <Icon name={section.icon} size={20} /><span>{section.label}</span>
                {section.id === "instagram" && igPending > 0 && <b>{igPending}</b>}
                {section.id === "mas" && unread > 0 && <b>{unread}</b>}
              </button>
            ))}
          </nav>
          <div className="rail-foot">
            <span className={`rail-agent ${online ? "online" : "offline"}`}><StatusDot online={online} />{online ? "FERNANDO conectada" : "Sin conexión con FERNANDO"}</span>
            <span className="rail-user" title={session.email}>{session.email}</span>
          </div>
        </aside>
        <div className="main-col">
          <header className="topbar">
            <div className="topbar-start">
              {inMenuPage ? (
                <button type="button" className="icon-btn" onClick={() => go({ section: "mas", sub: "" })} aria-label="Volver a Más"><Icon name="back" /></button>
              ) : (
                <button type="button" className="topbar-logo" onClick={() => go({ section: "inicio" })} aria-label="Ir al inicio"><img width="120" height="18" src="/brand/logo-holasalta.png" alt="" /></button>
              )}
              <h1>{inMenuPage ? current.subs.find((sub) => sub.id === place.sub)?.label : current.label}</h1>
            </div>
            <div className="topbar-end">
              <span className={`agent-dot ${online ? "online" : "offline"}`} title={online ? "FERNANDO conectada" : "Sin conexión con FERNANDO"}><StatusDot online={online} /><span className="agent-text">{online ? "Conectada" : "Sin conexión"}</span></span>
              {role === "admin" && <JobsTray commands={commands} onOpenAll={() => go({ section: "mas", sub: "trabajos" })} />}
            </div>
          </header>
          {current.subs.length > 1 && !current.menu && (
            <div ref={tabs} className="subnav" role="tablist" aria-label={current.label}>
              {current.subs.map((sub) => <button key={sub.id} type="button" role="tab" aria-selected={sub.id === place.sub} className={sub.id === place.sub ? "active" : ""} onClick={() => go({ section: current.id, sub: sub.id })}>{sub.label}</button>)}
            </div>
          )}
          <main className="workspace" id="contenido">
            <AlertBanner alerts={opsAlerts.filter((alert) => alert.tone === "critical")} />
            <div className="toast-stack" aria-live="polite">
              {error && <div className="toast is-error" role="alert"><Icon name="alert" size={18} /><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Cerrar aviso">×</button></div>}
              {notice && <div className="toast" role="status"><Icon name="success" size={18} /><span>{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="Cerrar aviso">×</button></div>}
            </div>
            {place.section === "inicio" && <Hoy agentOnline={online} hasData={Boolean(dashboard)} videoJobs={normalizeItems(snapshots["xvideo.jobs"]?.payload)} alerts={opsAlerts} commands={commands} igPending={igPending} unread={unread} run={run} go={go} />}
            {place.section === "videos" && <Videos creating={place.sub === "nuevo"} onCreate={(open) => go({ section: "videos", sub: open ? "nuevo" : "" })} openId={place.item ?? null} onOpen={openItem} snapshots={snapshots} commands={commands} run={run} />}
            {place.section === "noticias" && <News sub={place.sub} item={place.item ?? ""} onOpen={openItem} commands={commands} snapshots={snapshots} run={run} go={(sub) => go({ section: "noticias", sub })} />}
            {place.section === "instagram" && <Instagram sub={place.sub} go={(sub) => go({ section: "instagram", sub })} snapshots={snapshots} run={run} />}
            {place.section === "mas" && <Mas agent={dashboard?.agent ?? null} sub={place.sub} subs={current.subs} go={(sub) => go({ section: "mas", sub })} commands={commands} refresh={refresh} snapshots={snapshots} run={run} notifications={notifications} user={user} setUser={setUser} onLogout={signOut} />}
          </main>
        </div>
      </div>
    </SessionContext.Provider>
  );
}
