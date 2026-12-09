import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { CommandRecord } from "../../../packages/contracts/src/index";
import {
  bootstrapAuth,
  cancelCommand,
  clearFailedCommands,
  createCommand,
  enableTotp,
  getAudit,
  getCommandEvents,
  getCommands,
  getDashboard,
  getMyCommands,
  login,
  logout,
  createTemporaryVideoUpload,
  finalizeTemporaryVideoUpload,
  putTemporaryVideo,
  retryCommand,
  setupTotp,
} from "./api";
import { InstagramQueue } from "./instagram-queue";
import { linkedNote } from "./linked-note";
import { Notifications, useNotifications } from "./notifications";
import { ManualNews, Prepared, Scrapers, WhatsAppSelector, WordPressShare, normalizeGroups } from "./content";
import {
  AlertBanner,
  Badge,
  Card,
  computeOpsAlerts,
  CopyButton,
  Empty,
  Field,
  igPendingReasonLabel,
  MiniProgressBar,
  PlatformChooser,
  Progress,
  PublishPlatformSummary,
  ReadableData,
  ResultSummary,
  Stat,
  StatusDot,
  TechnicalDetails,
  articleTitle,
  commandLabel,
  shortDate,
  stageLabel,
  statusLabel,
  type ContentItem,
  type RunCommand,
} from "./ui";

type Tab = "dashboard" | "manual-news" | "prepared" | "wordpress" | "scrapers" | "videos" | "automation" | "commands" | "notifications" | "audit" | "settings";
type IconName = "home" | "manual-news" | "news" | "scraper" | "video" | "automation" | "queue" | "audit" | "security";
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

function Login({ onLogin }: { onLogin(user: any): void }) {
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
        <div className="brand login-brand"><div className="brand-mark">HS</div><div><strong>HolaSalta Ops</strong><span>Acceso autorizado</span></div></div>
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

function Dashboard({ data, commands, snapshots, run, navigate }: any) {
  const status = snapshots["automation.status"]?.payload;
  const snapshotList = Object.values(snapshots) as any[];
  const available = snapshotList.filter((item) => !item?.payload?.unavailable).length;
  const successful = commands.filter((command: CommandRecord) => command.status === "completed").length;
  return (
    <>
      <section className="stats">
        <Stat label="Agente local" value={data?.agent?.online ? "Conectado" : "Desconectado"} tone={data?.agent?.online ? "good" : "bad"} />
        <Stat label="Trabajos activos" value={data?.counts?.active ?? 0} />
        <Stat label="Completados" value={successful} tone="good" />
        <Stat label="Requieren atención" value={data?.counts?.attention ?? 0} tone={data?.counts?.attention ? "warn" : "good"} />
      </section>
      <section className="dashboard-grid">
        <Card title="Acciones rápidas" eyebrow="Operación diaria">
          <div className="quick-actions">
            <button onClick={() => navigate("scrapers")}><NavIcon name="scraper" /><span><strong>Buscar noticias</strong><small>Abrir flujo editorial</small></span></button>
            <button onClick={() => navigate("prepared")}><NavIcon name="news" /><span><strong>Ver preparadas</strong><small>Editar y publicar lo ya procesado</small></span></button>
            <button onClick={() => navigate("manual-news")}><NavIcon name="manual-news" /><span><strong>Crear noticia manual</strong><small>Redactar y publicar en múltiples destinos</small></span></button>
            <button onClick={() => void run("snapshot.refresh", {})}><NavIcon name="queue" /><span><strong>Sincronizar estado</strong><small>Actualizar datos locales</small></span></button>
            <button onClick={() => void run("automation.restart", {})}><NavIcon name="automation" /><span><strong>Reiniciar runtime</strong><small>Restablecer workers</small></span></button>
          </div>
        </Card>
        <Card title="Salud operativa" eyebrow="PC local">
          <div className="health-list">
            <HealthRow label="Backend local" value={data?.agent?.status ?? "offline"} good={data?.agent?.online} />
            <HealthRow label="Automatización" value={String(status?.status ?? "Sin datos")} good={status?.status === "running" || status?.status === "healthy"} />
            <HealthRow label="Último contacto" value={shortDate(data?.agent?.lastSeenAt)} good={data?.agent?.online} />
            <HealthRow label="Datos sincronizados" value={`${available}/${snapshotList.length}`} good={available > 0} />
          </div>
        </Card>
      </section>
      <Card title="Actividad reciente" eyebrow="Últimos comandos" actions={<button onClick={() => navigate("commands")}>Ver toda la cola</button>}>
        <CommandTable items={commands.slice(0, 10)} />
      </Card>
    </>
  );
}

function Automation({ snapshots, run }: { snapshots: Record<string, any>; run: RunCommand }) {
  const status = snapshots["automation.status"]?.payload ?? {};
  const jobs = normalizeItems(snapshots["automation.jobs"]?.payload);
  const pendingPayload = snapshots["instagram.pending"]?.payload;
  const pending = normalizeItems(pendingPayload?.pending ?? pendingPayload);
  const platforms = status?.platforms ?? {};
  const queues = { whatsapp: status?.wpp_queues ?? {}, x: status?.x_queues ?? {} };
  const runtimeStatus = String(status?.status ?? "unknown");
  const runtimeRunning = ["running", "healthy"].includes(runtimeStatus);

  return (
    <div className="flow-page">
      <section className="grid two">
        <Card
          title="Runtime local"
          eyebrow="Control"
          actions={
            <>
              <button onClick={() => void run("automation.start", {})}>Iniciar</button>
              <button onClick={() => void run("automation.restart", {})}>Reiniciar</button>
              <button className="danger-ghost" onClick={() => confirmed("¿Detener la automatización local?") && void run("automation.stop", {})}>Detener</button>
            </>
          }
        >
          <div className={`runtime-callout ${runtimeRunning ? "good" : "warn"}`}>
            <strong>{runtimeRunning ? "Automatización en ejecución" : "Automatización detenida"}</strong>
            <span>{runtimeRunning ? "Los workers locales están disponibles para WhatsApp y X." : "El agente sigue conectado, pero los workers de navegador no están iniciados. Use Iniciar para habilitar WhatsApp y X."}</span>
          </div>
          <div className="data-grid runtime-grid">
            <div className="data-row"><span>Estado</span><strong>{runtimeRunning ? "En ejecución" : runtimeStatus === "stopped" ? "Detenido" : statusLabel(runtimeStatus)}</strong></div>
            <div className="data-row"><span>Modo</span><strong>{status?.mode === "local" ? "En esta PC" : String(status?.mode ?? "—")}</strong></div>
            <div className="data-row"><span>Runtime iniciado</span><strong>{status?.runtime_started ? "Sí" : "No"}</strong></div>
            <div className="data-row"><span>Última señal</span><strong>{shortDate(status?.runtime_heartbeat)}</strong></div>
            <div className="data-row"><span>Estado actualizado</span><strong>{shortDate(status?.updated_at)}</strong></div>
            <div className="data-row"><span>Eventos recientes</span><strong>{Array.isArray(status?.recent_events) ? status.recent_events.length : 0}</strong></div>
          </div>
          <TechnicalDetails value={status} label="Ver diagnóstico técnico del runtime" />
        </Card>
        <Card title="Sesiones y colas" eyebrow="Plataformas">
          <h3 className="subheading">Sesiones</h3>
          <ReadableData value={platforms} empty="Sin sesiones informadas." />
          <h3 className="subheading">Colas</h3>
          <ReadableData value={queues} empty="Sin métricas de colas." />
          <TechnicalDetails value={{ platforms, queues }} />
        </Card>
      </section>

      <InstagramQueue snapshot={snapshots["instagram.queue"]} run={run} />

      <Card
        title="Trabajos locales"
        eyebrow="Automatización"
        actions={<button className="danger-ghost" onClick={() => confirmed("¿Limpiar los trabajos locales finalizados?") && void run("automation.jobs.clear", {})}>Limpiar finalizados</button>}
      >
        <div className="table-wrap">
          <table>
            <thead><tr><th>Trabajo</th><th>Estado</th><th>Etapa</th><th>Progreso</th><th>Actualizado</th><th /></tr></thead>
            <tbody>
              {jobs.map((job) => {
                const id = String(job.job_id ?? job.id ?? "");
                const active = ["queued", "claimed", "running", "processing"].includes(String(job.status));
                return (
                  <tr key={id}>
                    <td><strong>{String(job.title ?? job.type ?? "Trabajo local")}</strong><small className="command-code">{id.slice(0, 12)}</small></td>
                    <td><Badge status={String(job.status ?? "unknown")} /></td>
                    <td>{stageLabel(String(job.current_stage ?? "")) || "—"}</td>
                    <td><div className="progress-cell"><div><span style={{ width: `${Math.max(0, Math.min(100, Number(job.progress_percent ?? 0)))}%` }} /></div><small>{Number(job.progress_percent ?? 0)}%</small></div></td>
                    <td>{shortDate(job.updated_at)}</td>
                    <td>{active && <button onClick={() => confirmed("¿Cancelar este trabajo local?") && void run("automation.job.cancel", { jobId: id })}>Cancelar</button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!jobs.length && <Empty text="No hay trabajos locales sincronizados" />}
      </Card>

      <Card title="Pendientes de Instagram" eyebrow="Intervención">
        <div className="ig-pending-list">
          {pending.map((item, index) => (
            <InstagramPendingCard key={String(item.id ?? item.pending_id ?? index)} item={item} run={run} />
          ))}
          {!pending.length && <Empty text="No hay pendientes de Instagram" detail="Nada esperando reintento o intervención manual en este momento." />}
        </div>
      </Card>
    </div>
  );
}

// Rendered when an Instagram publish attempt gets deferred (rate limit, daily
// cap, publish failure, etc). Before this card, "Pendientes de Instagram"
// only showed a reason code and a timestamp, so there was no way to tell
// what was actually queued for retry without digging into server logs. This
// surfaces the full caption and images so an operator can judge the post on
// sight, and offers copy/download so it can be posted by hand if the retry
// keeps failing.
function InstagramPendingCard({ item, run }: { item: ContentItem; run: RunCommand }) {
  const id = String(item.id ?? item.pending_id ?? "");
  const payload = item.payload && typeof item.payload === "object" ? item.payload : {};
  const caption = String(payload.caption ?? item.caption ?? item.texto_instagram ?? "").trim();
  const rawImages = payload.imagenes ?? item.imagenes ?? item.imagenes_url ?? [];
  const images: string[] = Array.isArray(rawImages)
    ? rawImages.map((value: unknown) => String(value ?? "").trim()).filter(Boolean)
    : typeof rawImages === "string" && rawImages.trim()
      ? [rawImages.trim()]
      : [];
  const status = String(item.status ?? "waiting_manual_retry");
  const attempts = Number(item.attempts ?? 0);
  const lastError = String(item.last_error ?? item.error ?? "").trim();
  const source = String(item.source ?? "").trim();
  const igKey = String(payload.ig_key ?? item.ig_key ?? "").trim();
  const busy = status === "retrying";

  return (
    <article className="ig-pending-card">
      <div className="ig-pending-head">
        <div className="ig-pending-headline">
          <Badge status={status} />
          <strong>{igPendingReasonLabel(String(item.reason ?? ""))}</strong>
        </div>
        <div className="actions">
          <button disabled={busy || status === "manual"} onClick={() => void run("instagram.pending.retry", { pendingId: id })}>{busy ? "Reintentando…" : "Reintentar"}</button>
          <button className="danger-ghost" onClick={() => confirmed("¿Eliminar este pendiente de Instagram? Esta acción no se puede deshacer.") && void run("instagram.pending.delete", { pendingId: id })}>Eliminar</button>
        </div>
      </div>

      <div className="ig-pending-meta">
        <span>Intentos<strong>{attempts}</strong></span>
        <span>Creado<strong>{shortDate(item.created_at)}</strong></span>
        <span>Actualizado<strong>{shortDate(item.updated_at)}</strong></span>
        {source && <span>Origen<strong>{source}</strong></span>}
        {igKey && <span>Clave<strong>{igKey.slice(0, 16)}</strong></span>}
      </div>

      {lastError && <div className="inline-error"><strong>Error técnico: </strong>{lastError}</div>}

      {caption ? (
        <div className="ig-pending-caption">
          <div className="ig-pending-caption-head">
            <span>Texto de la publicación ({caption.length} caracteres)</span>
            <CopyButton text={caption} label="Copiar texto" />
          </div>
          <p>{caption}</p>
        </div>
      ) : (
        <Empty text="Esta publicación no tiene texto guardado" />
      )}

      {images.length > 0 ? (
        <div className="ig-pending-images">
          {images.map((url, index) => (
            <figure className="ig-pending-image" key={`${id}-${index}`}>
              <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.style.display = "none"; }} />
              <a className="button" href={url} download target="_blank" rel="noreferrer">
                Descargar{images.length > 1 ? ` imagen ${index + 1}` : " imagen"}
              </a>
            </figure>
          ))}
        </div>
      ) : (
        <Empty text="Esta publicación no tiene imágenes guardadas" />
      )}

      <TechnicalDetails value={item} label="Ver detalle técnico (JSON)" />
    </article>
  );
}

function Videos({ snapshots, commands, run }: { snapshots: Record<string, any>; commands: CommandRecord[]; run: RunCommand }) {
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [quality, setQuality] = useState("normal");
  const [textMode, setTextMode] = useState("auto");
  const [localFile, setLocalFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadState, setUploadState] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [batch, setBatch] = useState("");
  const [batchAction, setBatchAction] = useState("process");
  const [platforms, setPlatforms] = useState<string[]>(["facebook", "instagram", "x", "whatsapp"]);
  const [selectedJobs, setSelectedJobs] = useState<string[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [selectedGroupSet, setSelectedGroupSet] = useState<ContentItem | null>(null);
  const jobs = normalizeItems(snapshots["xvideo.jobs"]?.payload);
  const groups = normalizeGroups(snapshots["whatsapp.groups"]?.payload);
  const selectedGroups = selectedGroupSet ? normalizeGroups(selectedGroupSet) : groups.filter((group) => selectedGroupIds.includes(String(group.id)));
  const exports = commands.filter((command) => command.type === "xvideo.export_r2" && command.status === "completed" && command.result);

  async function createSingle() {
    if (!url.trim()) return;
    const command = await run("xvideo.create_url", { sourceUrl: url.trim(), title, caption, quality, textMode }, "Procesamiento de video encolado");
    if (command) {
      setUrl("");
      setTitle("");
      setCaption("");
    }
  }

  async function createFromFile() {
    if (!localFile) return;
    setUploadError("");
    setUploadProgress(0);
    try {
      if (localFile.size <= 0 || localFile.size > 250 * 1024 * 1024) throw new Error("El video debe pesar entre 1 byte y 250 MB.");
      const contentType = videoMime(localFile);
      if (!contentType) throw new Error("Usá un archivo MP4, MOV, M4V o WebM válido.");
      setUploadState("Creando carga segura");
      const ticket = await createTemporaryVideoUpload({
        fileName: localFile.name,
        contentType,
        sizeBytes: localFile.size,
        title,
        caption,
        quality: quality as "borrador" | "rapido" | "normal",
        textMode: textMode as "auto" | "manual" | "disabled",
      });
      setUploadState("Subiendo directamente a R2");
      let finalized = false;
      try {
        await putTemporaryVideo(ticket, localFile, setUploadProgress);
      } catch (uploadError) {
        setUploadState("Verificando la recepción en R2");
        try {
          await finalizeTemporaryVideoUpload(ticket.uploadId);
          finalized = true;
        } catch (verificationError) {
          const detail = verificationError instanceof Error ? verificationError.message : "R2 no encontró el objeto.";
          throw new Error(`R2 no confirmó la carga. ${detail}`, { cause: uploadError });
        }
      }
      setUploadProgress(100);
      if (!finalized) {
        setUploadState("Validando y encolando");
        await finalizeTemporaryVideoUpload(ticket.uploadId);
      }
      setUploadState("Carga encolada para procesamiento");
      setLocalFile(null);
      setTitle("");
      setCaption("");
    } catch (error) {
      setUploadState("");
      setUploadError(error instanceof Error ? error.message : "No se pudo cargar el video.");
    }
  }

  async function createBatch() {
    const sourceUrls = uniqueLines(batch);
    if (!sourceUrls.length) return;
    await run("xvideo.batch.create", {
      sourceUrls,
      quality,
      textMode,
      action: batchAction,
      platforms: batchAction === "publish" ? platforms : [],
      whatsappGroups: batchAction === "publish" ? selectedGroups : [],
      whatsappGroupSet: batchAction === "publish" ? selectedGroupSet : null,
    }, "Lote de videos encolado");
  }

  return (
    <div className="flow-page">
      <section className="grid two">
        <Card title="Nuevo video" eyebrow="X, YouTube, R2 o archivo local">
          <Field label="URL de origen"><input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://…" /></Field>
          <div className="source-divider"><span>o cargá desde este dispositivo</span></div>
          <Field label="Archivo MP4, MOV, M4V o WebM (máx. 250 MB)">
            <input
              type="file"
              accept=".mp4,.mov,.m4v,.webm,video/mp4,video/quicktime,video/x-m4v,video/webm"
              onChange={(event) => setLocalFile(event.target.files?.[0] ?? null)}
            />
          </Field>
          <div className="grid two form-grid">
            <Field label="Calidad">
              <select value={quality} onChange={(event) => setQuality(event.target.value)}><option value="borrador">Borrador</option><option value="rapido">Rápido</option><option value="normal">Normal</option></select>
            </Field>
            <Field label="Texto">
              <select value={textMode} onChange={(event) => setTextMode(event.target.value)}><option value="auto">Automático</option><option value="manual">Manual</option><option value="disabled">Sin texto</option></select>
            </Field>
          </div>
          <Field label="Título"><input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={180} /></Field>
          {titleOverlayWarning(title) && <div className="inline-warning">{titleOverlayWarning(title)}</div>}
          <Field label="Caption"><textarea rows={5} value={caption} onChange={(event) => setCaption(event.target.value)} maxLength={2200} /></Field>
          <div className="grid two form-grid">
            <button className="primary wide" disabled={!url.trim() || Boolean(localFile)} onClick={() => void createSingle()}>Procesar URL</button>
            <button className="primary wide" disabled={!localFile || Boolean(url.trim()) || Boolean(uploadState && uploadProgress < 100)} onClick={() => void createFromFile()}>Cargar archivo</button>
          </div>
          {uploadState && <MiniProgressBar label={uploadState} percent={uploadProgress} />}
          {uploadError && <div className="inline-error">{uploadError}</div>}
        </Card>

        <Card title="Lote desde URLs" eyebrow="Hasta 100 videos">
          <Field label="Una URL por línea"><textarea rows={10} value={batch} onChange={(event) => setBatch(event.target.value)} placeholder="https://…&#10;https://…" /></Field>
          <Field label="Acción al terminar">
            <select value={batchAction} onChange={(event) => setBatchAction(event.target.value)}>
              <option value="process">Solo procesar</option>
              <option value="download">Preparar descarga</option>
              <option value="publish">Procesar y publicar</option>
            </select>
          </Field>
          <button className="primary wide" disabled={!uniqueLines(batch).length || (batchAction === "publish" && !platforms.length)} onClick={() => void createBatch()}>Crear lote</button>
        </Card>
      </section>

      <Card title="Destinos de video" eyebrow="Publicación">
        <PlatformChooser selected={platforms} allowed={["facebook", "instagram", "x", "whatsapp"]} onChange={setPlatforms} />
        {platforms.includes("whatsapp") && (
          <WhatsAppSelector snapshots={snapshots} selectedIds={selectedGroupIds} selectedSet={selectedGroupSet} onSelectedIds={setSelectedGroupIds} onSelectedSet={setSelectedGroupSet} run={run} />
        )}
      </Card>

      <Card
        title="Videos locales"
        eyebrow="Producción"
        actions={
          <>
            <button disabled={!selectedJobs.length || !platforms.length || (platforms.includes("whatsapp") && !selectedGroups.length)} onClick={() => void run("xvideo.batch.publish", { jobIds: selectedJobs, platforms, whatsappGroups: selectedGroups, whatsappGroupSet: selectedGroupSet }, "Publicación del lote encolada")}>Publicar seleccionados ({selectedJobs.length})</button>
            <button onClick={() => void run("xvideo.clear_cache", {})}>Limpiar caché</button>
            <button className="danger-ghost" onClick={() => confirmed("¿Limpiar los trabajos de video finalizados?") && void run("xvideo.clear_jobs", {})}>Limpiar trabajos</button>
          </>
        }
      >
        <div className="video-grid">
          {jobs.map((job, index) => {
            const id = String(job.job_id ?? job.id ?? index);
            return (
              <VideoJobCard
                key={id}
                job={job}
                selected={selectedJobs.includes(id)}
                onSelected={() => setSelectedJobs((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])}
                platforms={platforms}
                groups={selectedGroups}
                groupSet={selectedGroupSet}
                run={run}
              />
            );
          })}
          {!jobs.length && <Empty text="No hay videos sincronizados" detail="Procesá una URL o un lote para comenzar." />}
        </div>
      </Card>

      {exports.length > 0 && (
        <Card title="Descargas desde R2" eyebrow="holasaltamedia.cc">
          <div className="download-list">
            {exports.map((command) => {
              const result = command.result as any;
              return <div key={command.id}><span><strong>{String(result?.jobId ?? command.localJobId ?? "Video")}</strong><small>{shortDate(command.updatedAt)}</small></span>{result?.downloadUrl && <a className="button" href={String(result.downloadUrl)} target="_blank" rel="noreferrer">Descargar</a>}</div>;
            })}
          </div>
        </Card>
      )}
    </div>
  );
}

// Rough client-side heuristic for whether a title is likely to fail the
// server's overlay fit check (processor.py raises instead of clipping words,
// so a title that doesn't fit fails the whole render, not just the caption).
// Not pixel-exact — it's a soft warning to catch the failure before a wasted
// render, not a hard limit; the backend remains the source of truth.
const TITLE_OVERLAY_SOFT_LIMIT = 170;

function titleOverlayWarning(title: string): string | null {
  const trimmed = title.trim();
  if (!trimmed) return null;
  if (trimmed.length > TITLE_OVERLAY_SOFT_LIMIT) {
    return `El título tiene ${trimmed.length} caracteres — es posible que no entre en el video (máx. 6 líneas) y el renderizado falle. Achicalo si podés.`;
  }
  const longestWord = Math.max(...trimmed.split(/\s+/).map((word) => word.length));
  if (longestWord > 28) {
    return "Hay una palabra muy larga sin espacios — puede no entrar en el ancho del video.";
  }
  return null;
}

// preview_upload_status sits in "pending"/"uploading" while the PC's agent
// hasn't finished (or hasn't started) uploading the preview clip to R2. If
// the agent was offline or the attempt got lost, this used to hang forever
// with no visible signal. preview_status_at (set by the backend whenever the
// status changes) lets the UI tell "still working" apart from "stuck."
const PREVIEW_STALE_MS = 3 * 60_000;

function isPreviewStale(job: ContentItem): boolean {
  const status = String(job.preview_upload_status ?? "");
  if (!["pending", "uploading"].includes(status)) return false;
  const statusAt = job.preview_status_at ? Date.parse(String(job.preview_status_at)) : NaN;
  if (Number.isNaN(statusAt)) return false;
  return Date.now() - statusAt > PREVIEW_STALE_MS;
}

const VIDEO_ERROR_MESSAGES: Record<string, string> = {
  download_timeout: "La descarga del video de origen superó el tiempo límite. Probá de nuevo — si la URL es muy pesada o la red está lenta puede volver a pasar.",
  download_tool_missing: "Falta una herramienta en la PC para descargar el video (yt-dlp). Avisá para revisar la instalación.",
  download_failed: "No se pudo descargar el video de origen. Revisá que la URL sea válida y pública, y probá de nuevo.",
  title_too_long: "El título no entra en el video ni con la fuente más chica. Achicalo y volvé a guardar los cambios.",
  render_timeout: "El armado del video superó el tiempo límite en la PC. Probá de nuevo; si se repite, puede ser un video muy pesado.",
  render_tool_missing: "Falta una herramienta en la PC para armar el video (ffmpeg/ffprobe). Avisá para revisar la instalación.",
  render_failed: "Falló el armado del video en la PC. Podés reintentar; si persiste, revisá el detalle técnico abajo.",
  publish_failed: "Falló la publicación. El video sigue listo — podés reintentar la publicación cuando quieras.",
  processing_failed: "Algo falló procesando este video. Podés reintentar; si persiste, revisá el detalle técnico abajo.",
};

function videoErrorMessage(job: ContentItem): string | null {
  if (String(job.status) !== "failed") return null;
  const code = String(job.error_code ?? "");
  const friendly = VIDEO_ERROR_MESSAGES[code];
  const raw = String(job.error ?? "").trim();
  if (friendly) return raw ? `${friendly} (${raw})` : friendly;
  return raw || "Este video quedó en estado fallido.";
}

function VideoJobCard({ job, selected, onSelected, platforms, groups, groupSet, run }: { job: ContentItem; selected: boolean; onSelected(): void; platforms: string[]; groups: ContentItem[]; groupSet: ContentItem | null; run: RunCommand }) {
  const id = String(job.job_id ?? job.id ?? "");
  const [title, setTitle] = useState(String(job.title ?? ""));
  const [caption, setCaption] = useState(String(job.caption ?? ""));
  const ready = String(job.status) === "ready";
  const canPublish = ready && platforms.length > 0 && (!platforms.includes("whatsapp") || groups.length > 0);
  const titleWarning = titleOverlayWarning(title);
  const previewStale = isPreviewStale(job);
  const previewNeedsRetry = job.preview_upload_status === "error" || previewStale;
  const errorMessage = videoErrorMessage(job);
  const status = String(job.status ?? "");
  const renderProgress = status === "processing" ? Number(job.render_progress_percent ?? 0) : null;
  const publishing = status === "publishing";
  const publishStep = stageLabel(String(job.publish_step ?? "")) || "Publicando…";
  return (
    <article className={`video-card ${selected ? "selected" : ""}`}>
      <button className="article-select" onClick={onSelected}><span>{selected ? "✓" : ""}</span></button>
      <div className="video-card-head"><Badge status={String(job.status ?? "unknown")} /><small>{shortDate(job.updated_at ?? job.created_at)}</small></div>
      {renderProgress !== null && renderProgress > 0 && (
        <MiniProgressBar label="Armando el video…" percent={renderProgress} />
      )}
      {publishing && <MiniProgressBar label={publishStep} indeterminate />}
      {errorMessage && <div className="inline-error" role="alert">{errorMessage}</div>}
      {job.preview_url
        && job.preview_upload_status === "ready"
        && Number(job.preview_revision) === Number(job.render_revision)
        && <video className="video-preview" src={String(job.preview_url)} controls playsInline preload="metadata" />}
      {job.preview_upload_status && job.preview_upload_status !== "ready" && (
        <div className={job.preview_upload_status === "error" || previewStale ? "inline-warning" : "preview-state"}>
          Preview: {statusLabel(String(job.preview_upload_status))}
          {job.preview_error ? ` · ${String(job.preview_error)}` : ""}
          {previewStale && !job.preview_error ? " · sin novedades hace rato, puede haberse trabado" : ""}
        </div>
      )}
      <Field label="Título"><input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={180} /></Field>
      {titleWarning && <div className="inline-warning">{titleWarning}</div>}
      <Field label="Caption"><textarea rows={4} value={caption} onChange={(event) => setCaption(event.target.value)} maxLength={2200} /></Field>
      <div className="actions">
        <button onClick={() => void run("xvideo.update", { jobId: id, title, caption }, previewNeedsRetry ? "Reintento de preview encolado" : "Edición de video encolada")}>{previewNeedsRetry ? "Reintentar preview" : "Guardar texto"}</button>
        <button disabled={!ready} onClick={() => void run("xvideo.share_test", { jobId: id }, "Prueba de WhatsApp encolada")}>Grupo de prueba</button>
        <button className="primary" disabled={!canPublish} onClick={() => void run("xvideo.publish", { jobId: id, platforms, title, caption, whatsappGroups: groups, whatsappGroupSet: groupSet }, "Publicación de video encolada")}>Publicar</button>
        <button disabled={!ready} onClick={() => void run("xvideo.export_r2", { jobId: id, filename: `${id}.mp4` }, "Exportación a R2 encolada")}>Subir a R2</button>
      </div>
      {job.platform_results && <TechnicalDetails value={job.platform_results} label="Ver resultados por plataforma" />}
    </article>
  );
}

function Commands({ items, refresh }: { items: CommandRecord[]; refresh(): Promise<void> }) {
  const [selected, setSelected] = useState<CommandRecord | null>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [filter, setFilter] = useState("all");
  const [clearing, setClearing] = useState(false);
  const filtered = filter === "all" ? items : items.filter((item) => item.status === filter);
  const active = items.filter((item) => ["queued", "claimed", "running"].includes(item.status)).length;
  const failed = items.filter((item) => ["failed", "requires_attention", "waiting_manual_retry"].includes(item.status)).length;
  const clearableCount = items.filter((item) => ["failed", "requires_attention"].includes(item.status)).length;

  async function open(item: CommandRecord) {
    setSelected(item);
    try {
      setEvents((await getCommandEvents(item.id)).items);
    } catch {
      setEvents([]);
    }
  }

  async function clearFailed() {
    if (!clearableCount || !confirmed(`¿Borrar ${clearableCount} trabajo(s) fallido(s) o que requieren atención? Esta acción no se puede deshacer.`)) return;
    setClearing(true);
    try {
      await clearFailedCommands();
      await refresh();
    } finally {
      setClearing(false);
    }
  }

  return (
    <>
      <section className="queue-summary">
        <Stat label="Total visible" value={items.length} />
        <Stat label="En ejecución" value={active} tone={active ? "neutral" : "good"} />
        <Stat label="Con error o atención" value={failed} tone={failed ? "bad" : "good"} />
      </section>
      <Card title="Cola e historial" eyebrow="Agente local">
        <div className="section-heading">
          <p>Las tareas pesadas se reclaman y ejecutan en la PC operativa.</p>
          <div className="queue-controls">
            <select value={filter} onChange={(event) => setFilter(event.target.value)}>
              <option value="all">Todos los estados</option>
              <option value="queued">En cola</option>
              <option value="running">Ejecutando</option>
              <option value="completed">Completados</option>
              <option value="failed">Fallidos</option>
              <option value="requires_attention">Requieren atención</option>
            </select>
            <button className="danger-ghost" disabled={!clearableCount || clearing} onClick={() => void clearFailed()}>{clearing ? "Borrando…" : `Limpiar fallidos${clearableCount ? ` (${clearableCount})` : ""}`}</button>
          </div>
        </div>
        {filtered.length ? <CommandTable items={filtered} onOpen={open} /> : <Empty text="No hay trabajos para este filtro" />}
      </Card>
      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <section className="modal command-modal" onClick={(event) => event.stopPropagation()}>
            <button className="modal-close" onClick={() => setSelected(null)}>×</button>
            <p className="eyebrow">Detalle del trabajo</p>
            <h2>{commandLabel(selected.type)}</h2>
            <div className="modal-meta"><Badge status={selected.status} /><span>{shortDate(selected.createdAt)}</span><code>{selected.id.slice(0, 8)}</code></div>
            {publishItemsSummary(selected) && <p className="card-intro">{publishItemsSummary(selected)}</p>}
            <Progress command={selected} />
            {selected.errorMessage && <div className="command-error"><strong>{selected.errorCode ?? "Error de ejecución"}</strong><p>{selected.errorMessage}</p></div>}
            {selected.result ? <><ResultSummary command={selected} /><PublishPlatformSummary command={selected} /></> : <Empty text="El trabajo todavía no produjo un resultado" />}
            {events.length > 0 && (
              <div className="event-timeline">
                <h3>Actividad</h3>
                {events.map((event, index) => <div key={String(event.id ?? index)}><span /><p><strong>{String(event.message ?? event.eventType ?? "Evento")}</strong><small>{shortDate(event.createdAt ?? event.created_at)}</small></p></div>)}
              </div>
            )}
            <TechnicalDetails value={{ command: selected, events }} />
            <div className="actions modal-actions">
              {["queued", "claimed"].includes(selected.status) && <button onClick={() => cancelCommand(selected.id).then(refresh)}>Cancelar</button>}
              {["failed", "waiting_manual_retry", "requires_attention", "cancelled"].includes(selected.status) && (
                <button
                  className="primary"
                  onClick={() =>
                    retryCommand(selected.id)
                      .then(refresh)
                      .catch((cause) => window.alert(message(cause)))
                  }
                >
                  Reintentar
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function Audit() {
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    getAudit().then((result) => setItems(result.items)).catch((cause) => setError(message(cause)));
  }, []);
  return (
    <Card title="Auditoría administrativa" eyebrow="Trazabilidad">
      {error && <div className="inline-error">{error}</div>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Fecha</th><th>Actor</th><th>Acción</th><th>Destino</th><th>Resultado</th></tr></thead>
          <tbody>
            {items.map((item) => <tr key={item.id}><td>{shortDate(item.createdAt)}</td><td>{String(item.actorType)}</td><td>{humanize(item.action)}</td><td>{humanize(item.targetType ?? "—")}</td><td><Badge status={String(item.result)} /></td></tr>)}
          </tbody>
        </table>
      </div>
      {!items.length && !error && <Empty text="No hay eventos de auditoría" />}
    </Card>
  );
}

function Settings({ user, setUser }: any) {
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

function CommandTable({ items, onOpen }: { items: CommandRecord[]; onOpen?: (item: CommandRecord) => void }) {
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>Creado</th><th>Trabajo</th><th>Estado</th><th>Etapa</th><th>Progreso</th></tr></thead>
        <tbody>
          {items.map((command) => (
            <tr key={command.id} onClick={() => onOpen?.(command)} className={onOpen ? "clickable" : ""}>
              <td>{shortDate(command.createdAt)}</td>
              <td><strong className="command-name">{commandLabel(command.type)}</strong><small className="command-code">{command.type}</small></td>
              <td><Badge status={command.status} /></td>
              <td>{command.currentStage ? stageLabel(command.currentStage) : "Esperando agente"}</td>
              <td><div className="progress-cell"><div><span style={{ width: `${Math.max(0, Math.min(100, command.progressPercent ?? 0))}%` }} /></div><small>{command.progressPercent ?? 0}%</small></div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HealthRow({ label, value, good }: { label: string; value: string; good: boolean }) {
  return <div><span><StatusDot online={good} />{label}</span><strong>{value}</strong></div>;
}

function NavIcon({ name }: { name: IconName }) {
  const paths: Record<IconName, string> = {
    home: "M3 10.8 12 3l9 7.8V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z",
    "manual-news": "M5 3h10l4 4v14H5zM15 3v5h5M9 13h6M12 10v6",
    news: "M4 4h16v16H4zM8 8h8M8 12h8M8 16h5",
    scraper: "M4 6h16M7 12h10M10 18h4",
    video: "M4 5h12v14H4zM16 10l4-3v10l-4-3z",
    automation: "M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
    queue: "M4 6h16M4 12h16M4 18h10",
    audit: "M6 3h12v18H6zM9 8h6m-6 4h6m-6 4h4",
    security: "M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6Z",
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function normalizeItems(value: unknown): ContentItem[] {
  if (Array.isArray(value)) return value.filter(isObject);
  if (!isObject(value)) return [];
  for (const key of ["items", "jobs", "pending", "articles"]) if (Array.isArray(value[key])) return value[key].filter(isObject);
  return [];
}

function uniqueLines(value: string) {
  return [...new Set(value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean))];
}

function videoMime(file: File): "video/mp4" | "video/quicktime" | "video/x-m4v" | "video/webm" | null {
  const declared = file.type.split(";")[0]!.trim().toLowerCase();
  if (["video/mp4", "video/quicktime", "video/x-m4v", "video/webm"].includes(declared)) {
    return declared as "video/mp4" | "video/quicktime" | "video/x-m4v" | "video/webm";
  }
  const extension = file.name.toLowerCase().split(".").pop();
  return extension === "webm" ? "video/webm"
    : extension === "mov" ? "video/quicktime"
      : extension === "m4v" ? "video/x-m4v"
        : extension === "mp4" ? "video/mp4"
          : null;
}

function isObject(value: unknown): value is ContentItem {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function confirmed(value: string) {
  return window.confirm(value);
}

function publishItemsSummary(command: CommandRecord): string {
  if (command.type !== "news.publish") return "";
  const payload = command.payload as any;
  const directNewsItems = Array.isArray(payload?.directNewsItems) ? payload.directNewsItems : [];
  const total = directNewsItems.length || (Array.isArray(payload?.selectedIndices) ? payload.selectedIndices.length : 0);
  if (!total) return "";
  if (total === 1 && directNewsItems[0]) return `1 noticia: ${articleTitle(directNewsItems[0])}`;
  return `${total} noticias en este envío`;
}

function humanize(value: unknown) {
  return String(value ?? "—").replace(/[._-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
