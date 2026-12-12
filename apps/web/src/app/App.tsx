import { useCallback, useEffect, useState } from "react";
import type { CommandRecord } from "../../../../packages/contracts/src/index";
import { AlertBanner, type RunCommand, StatusDot, computeOpsAlerts } from "../ui";
import { bootstrapAuth, createCommand, getCommands, getDashboard, getMyCommands, logout } from "../api";
import { Notifications, useNotifications } from "../features/operations/notifications";
import { message } from "../lib/format";
import { linkedNote } from "../features/news/linked-note";
import { ManualNews, Prepared, Scrapers, WordPressShare } from "../features/news/content";
import { Videos } from "../features/videos/Videos";
import { NavIcon, type IconName } from "../components/NavIcon";
import { Commands } from "../features/operations/Commands";
import { Dashboard } from "../features/home/Dashboard";
import { Automation } from "../features/operations/Automation";
import { Audit } from "../features/operations/Audit";
import { Settings } from "../features/account/Settings";
import { Login } from "./Login";

export type Tab = "dashboard" | "manual-news" | "prepared" | "wordpress" | "scrapers" | "videos" | "automation" | "commands" | "notifications" | "audit" | "settings";
type NavItem = { id: Tab; label: string; description: string; icon: IconName };

const navGroups: Array<{ title: string; items: NavItem[] }> = [
  { title: "Inicio", items: [{ id: "dashboard", label: "Resumen", description: "Estado general y acciones rápidas", icon: "home" }] },
  { title: "Contenido", items: [
    { id: "scrapers", label: "Scrapers", description: "Buscar y preparar titulares por fuente", icon: "scraper" },
    { id: "prepared", label: "Preparadas", description: "Todo lo preparado por los scrapers, de todas las fuentes, listo para editar y publicar", icon: "news" },
    { id: "manual-news", label: "Publicación manual", description: "Crear una noticia y publicarla en uno o más destinos", icon: "manual-news" },
    { id: "wordpress", label: "WordPress", description: "Importar y republicar posts ya publicados", icon: "news" },
    { id: "videos", label: "Videos", description: "Procesamiento, publicación y R2", icon: "video" },
  ] },
  { title: "Operación", items: [
    { id: "automation", label: "Automatización", description: "Runtime, sesiones y trabajos locales", icon: "automation" },
    { id: "commands", label: "Cola de trabajos", description: "Seguimiento, reintentos y detalle", icon: "queue" },
    { id: "notifications", label: "Notificaciones", description: "Avisos, advertencias y errores, con su recuperación", icon: "audit" },
    { id: "audit", label: "Auditoría", description: "Registro de accesos y acciones", icon: "audit" },
  ] },
  { title: "Cuenta", items: [{ id: "settings", label: "Seguridad", description: "Cuenta y segundo factor", icon: "security" }] },
];
const nav = navGroups.flatMap((group) => group.items);

// Restricted "operator" accounts (e.g. a login shared only for manual
// publishing) see Publicación manual and their own Cola de trabajos —
// mirrors the backend gate in apps/server/src/app.ts
// (operatorAllowedCommandTypes) so a restricted user can't reach other
// pages even by guessing a tab id.
const OPERATOR_TABS: readonly Tab[] = ["manual-news", "commands"];

function navGroupsForRole(role: string | undefined): Array<{ title: string; items: NavItem[] }> {
  if (role === "admin") return navGroups;
  return navGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => (OPERATOR_TABS as readonly string[]).includes(item.id)) }))
    .filter((group) => group.items.length > 0);
}

export function App() {
  const [user, setUser] = useState<any>(null);
  const [checking, setChecking] = useState(true);
  const [tab, setTab] = useState<Tab>(linkedNote() ? "automation" : "dashboard");
  const [dashboard, setDashboard] = useState<any>(null);
  const [commands, setCommands] = useState<CommandRecord[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const notifications = useNotifications(user?.role === "admin");

  const refresh = useCallback(async () => {
    if (!user) return;
    try {
      // Admins get the full cross-account queue; restricted operators only
      // have access to their own submissions (/api/commands is admin-only).
      const [nextDashboard, nextHistory] = await Promise.all([
        getDashboard(),
        tab === "commands" ? (user.role === "admin" ? getCommands() : getMyCommands()) : Promise.resolve(null),
      ]);
      setDashboard(nextDashboard);
      setCommands(nextHistory?.items ?? nextDashboard.commands ?? []);
      setError("");
    } catch (cause) {
      setError(message(cause));
    }
  }, [tab, user]);

  useEffect(() => {
    bootstrapAuth().then(setUser).catch(() => undefined).finally(() => setChecking(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    const allowed = navGroupsForRole(user.role).flatMap((group) => group.items).map((item) => item.id);
    if (!allowed.includes(tab)) setTab((allowed[0] ?? "dashboard") as Tab);
  }, [user, tab]);

  useEffect(() => {
    if (!user) return;
    void refresh();
    const pollMs = (dashboard?.counts?.active ?? 0) > 0 ? 2000 : 10000;
    const timer = window.setInterval(refresh, pollMs);
    return () => window.clearInterval(timer);
  }, [dashboard?.counts?.active, user, refresh]);

  const run: RunCommand = async (type, payload, success = "Comando encolado") => {
    try {
      const result = await createCommand(type, payload);
      setNotice(success);
      setError("");
      const command = result.command as CommandRecord;
      setCommands((current) => [command, ...current.filter((item) => item.id !== command.id)]);
      void refresh();
      return command;
    } catch (cause) {
      setError(message(cause));
      return null;
    }
  };

  if (checking) return <div className="center"><div className="loader" /></div>;
  if (!user) return <Login onLogin={setUser} />;

  const snapshots = Object.fromEntries((dashboard?.snapshots ?? []).map((snapshot: any) => [snapshot.key, snapshot]));
  const opsAlerts = computeOpsAlerts(dashboard, snapshots);
  if (notifications.feed?.monitor.silent) opsAlerts.push({ id: "monitor-silent", tone: "critical", message: "El monitor de la PC no informa hace más de 20 minutos: las notificaciones pueden estar desactualizadas." });
  const scopedNavGroups = navGroupsForRole(user.role);
  const scopedNav = scopedNavGroups.flatMap((group) => group.items);
  const currentPage = scopedNav.find((item) => item.id === tab) ?? scopedNav[0] ?? nav[0]!;
  const navigate = (next: Tab) => {
    if (!scopedNav.some((item) => item.id === next)) return;
    setTab(next);
    setMobileNavOpen(false);
  };

  return (
    <div className={`shell ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
      <aside className={mobileNavOpen ? "mobile-open" : ""}>
        <div className="brand-panel">
          <div className="brand"><div className="brand-mark">HS</div><div className="brand-copy"><strong>HolaSalta</strong><span>Operations</span></div></div>
          <button className="mobile-close" onClick={() => setMobileNavOpen(false)} aria-label="Cerrar navegación">×</button>
        </div>
        <nav aria-label="Navegación principal">
          {scopedNavGroups.map((group) => (
            <div className="nav-group" key={group.title}>
              <p>{group.title}</p>
              {group.items.map((item) => (
                <button key={item.id} title={item.label} className={tab === item.id ? "active" : ""} onClick={() => navigate(item.id)}>
                  <NavIcon name={item.icon} /><span>{item.label}</span>
                  {item.id === "commands" && (dashboard?.counts?.active ?? 0) > 0 && <b>{dashboard.counts.active}</b>}
                  {item.id === "notifications" && (notifications.feed?.unread ?? 0) > 0 && <b>{notifications.feed!.unread}</b>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div><StatusDot online={dashboard?.agent?.online} /><span>{dashboard?.agent?.online ? "PC operativa conectada" : "PC operativa sin conexión"}</span></div>
          <small>Las tareas pesadas se ejecutan localmente.</small>
        </div>
      </aside>
      {mobileNavOpen && <button className="nav-backdrop" aria-label="Cerrar navegación" onClick={() => setMobileNavOpen(false)} />}

      <div className="content-shell">
        <header className="topbar">
          <div className="topbar-start">
            <button className="icon-button mobile-menu" onClick={() => setMobileNavOpen(true)} aria-label="Abrir navegación">☰</button>
            <button className="icon-button collapse-button" onClick={() => setSidebarCollapsed((value) => !value)} aria-label="Contraer navegación">{sidebarCollapsed ? "›" : "‹"}</button>
            <div><strong>{currentPage.label}</strong><span>HolaSalta Ops</span></div>
          </div>
          <div className="topbar-end">
            {user.role === "admin" && <button className={`agent-pill ${dashboard?.agent?.online ? "online" : "offline"}`} onClick={() => navigate("dashboard")}><StatusDot online={dashboard?.agent?.online} />{dashboard?.agent?.online ? "Agente conectado" : "Agente desconectado"}</button>}
            {user.role === "admin" && <button className="jobs-pill" onClick={() => navigate("commands")}>Activos <b>{dashboard?.counts?.active ?? 0}</b></button>}
            <div className="user"><span>{user.email}</span><button className="ghost" onClick={() => logout().then(() => setUser(null))}>Salir</button></div>
          </div>
        </header>

        <main className="workspace">
          <div className="page-heading"><div><p className="eyebrow">HolaSalta Operations</p><h1>{currentPage.label}</h1><p>{currentPage.description}</p></div><button className="refresh-button" onClick={() => void refresh()}>Actualizar vista</button></div>
          <AlertBanner alerts={opsAlerts} />
          {error && <div className="alert error">{error}<button onClick={() => setError("")}>×</button></div>}
          {notice && <div className="alert success">{notice}<button onClick={() => setNotice("")}>×</button></div>}
          {tab === "dashboard" && <Dashboard data={dashboard} commands={commands} snapshots={snapshots} run={run} navigate={navigate} />}
          {tab === "scrapers" && <Scrapers commands={commands} snapshots={snapshots} run={run} />}
          {tab === "manual-news" && <ManualNews commands={commands} snapshots={snapshots} run={run} />}
          {tab === "prepared" && <Prepared commands={commands} snapshots={snapshots} run={run} />}
          {tab === "wordpress" && <WordPressShare commands={commands} snapshots={snapshots} run={run} />}
          {tab === "automation" && <Automation snapshots={snapshots} run={run} />}
          {tab === "videos" && <Videos snapshots={snapshots} commands={commands} run={run} />}
          {tab === "commands" && <Commands items={commands} refresh={refresh} />}
          {tab === "notifications" && <Notifications {...notifications} />}
          {tab === "audit" && <Audit />}
          {tab === "settings" && <Settings user={user} setUser={setUser} />}
        </main>
      </div>
    </div>
  );
}
