// Servidor de capturas: sirve el build REAL actual de Ops (apps/web) con datos FICTICIOS.
// Solo lectura: cualquier POST/PUT/PATCH/DELETE responde 405. No toca producción ni red externa.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.argv[2]);
const PORT = Number(process.argv[3] || 5180);
const now = Date.now();
const iso = (minAgo) => new Date(now - minAgo * 60000).toISOString();
const hex = (n) => n.toString(16).padStart(32, "0");

const LONG_TITLE = "Tras horas de intenso operativo, vecinos de zona sur denuncian cortes de agua prolongados y el municipio anunció un plan de contingencia con camiones cisterna para barrios afectados";
const LONG_CAPTION = "🚨 Demo: cortes de agua en zona sur.\n\nVecinos de varios barrios reclaman soluciones tras más de 48 horas sin suministro. El municipio anunció camiones cisterna y una mesa de trabajo con la empresa prestataria.\n\n¿Cómo te afecta a vos? Contanos en los comentarios.\n\n#Salta #HolaSalta #Demo";
const img = (n) => `http://127.0.0.1:${PORT}/placeholder/${n}.svg`;

const articles = [
  { id: "a1", source: "infobae", titulo: LONG_TITLE, extracto: "Vecinos de varios barrios reclaman soluciones. El municipio anunció camiones cisterna.", parrafos: ["Vecinos de varios barrios reclaman soluciones tras más de 48 horas sin suministro.", "El municipio anunció camiones cisterna y una mesa de trabajo con la empresa prestataria.", "Se espera normalizar el servicio durante la tarde."], imagen: img(1), web_url: "https://ejemplo.test/nota-1", fecha_texto: "Hace 25 minutos", caption: LONG_CAPTION },
  { id: "a2", source: "tn", titulo: "Demo: se juega la fecha del torneo regional con tres equipos salteños", extracto: "Programación completa y horarios.", parrafos: ["Programación completa y horarios del fin de semana."], imagen: img(2), web_url: "https://ejemplo.test/nota-2", fecha_texto: "Hace 1 hora" },
  { id: "a3", source: "eltribuno", titulo: "Demo: nueva edición de la feria de artesanos reúne a más de cien puestos", extracto: "La feria se realizará en la plaza central.", parrafos: ["La feria se realizará en la plaza central durante todo el fin de semana."], imagen: img(3), web_url: "https://ejemplo.test/nota-3", fecha_texto: "Hace 2 horas" },
  { id: "a4", source: "elonce", titulo: "Demo: alerta amarilla por tormentas para el norte de la provincia", extracto: "Rige desde la tarde.", parrafos: ["Rige desde la tarde."], imagen: "", web_url: "https://ejemplo.test/nota-4", fecha_texto: "Hace 3 horas" },
  { id: "a5", source: "quepasasalta", titulo: "Demo: reabre el museo con una muestra de fotografía histórica", extracto: "Entrada libre y gratuita.", parrafos: ["Entrada libre y gratuita."], imagen: img(5), web_url: "https://ejemplo.test/nota-5", fecha_texto: "Hace 5 horas" },
];

// Formas reales (V2 calidad): editoriales con imagen en ruta local de Windows e imagenes_url como texto de lista de Python,
// importaciones de WordPress guardadas junto a ellas, y 100 posts de WordPress (algunos sin imagen o con imagen rota).
const SOURCES = ["nuevodiariodesalta", "eltribuno", "quepasasalta", "infobae", "tn", "elonce"];
const editorials = Array.from({ length: 30 }, (_, i) => ({
  titulo: i % 7 === 0 ? LONG_TITLE.slice(0, 100) : `Demo editorial ${i + 1}: el concejo debate una ordenanza sobre transporte y horarios nocturnos`,
  extracto: "Extracto de demostración.", url: `https://medio.ejemplo.test/nota-${i + 1}`, source: SOURCES[i % SOURCES.length],
  imagen: `C:\HolaSalta\demo\fotos\nota_${i}.jpg`, imagen_optimizada: `C:\HolaSalta\demo\fotos\nota_${i}_opt.jpg`,
  imagenes_url: i % 4 === 3 ? "[]" : `['${img(i + 10)}', 'https://medio.ejemplo.test/otra.jpg']`,
  parrafos: ["Primer párrafo de demostración.", "Segundo párrafo."], fecha_scraping: iso(20 + i * 9),
}));
const imports = Array.from({ length: 200 }, (_, i) => ({
  wordpress_post_id: 5000 + i, wordpress_imported: true, titulo: `Demo publicada en la web ${i + 1}: obras en avenidas y cortes de tránsito`, extracto: "",
  parrafos: ["x"], content_html: "<p>x</p>", url_wordpress: `https://holasalta.ejemplo.test/p-${i}`, web_url: `https://holasalta.ejemplo.test/p-${i}`,
  imagen: img(i), source: "web",
}));
const groups = Array.from({ length: 14 }, (_, i) => ({ id: `g${i}@g.us`, nombre: `Grupo demo ${i + 1}` }));
const wpPosts = Array.from({ length: 100 }, (_, i) => ({ id: 9000 + i, titulo: i % 9 === 0 ? LONG_TITLE.slice(0, 100) : `Demo post ${i + 1}: la provincia anunció el cronograma de pagos de diciembre`, extracto: "Extracto del post.", url_wordpress: `https://holasalta.ejemplo.test/post-${i}`, fecha: iso(60 * (i + 1)), imagen: i % 6 === 5 ? null : i % 11 === 10 ? "https://holasalta.ejemplo.test/rota.jpg" : img(i + 40), featured_media: i, categories: [1] }));

const platform_results_partial = {
  instagram: { status: "success", permalink: "https://ejemplo.test/ig/1" },
  facebook: { status: "partial_success", pages: [{ page_id: "a", status: "success", video_id: "demo1" }, { page_id: "b", status: "failed", error: "La plataforma rechazó la placa" }] },
  whatsapp: { status: "failed", error: "Grupo sin respuesta" },
};
const videos = [
  { job_id: "v-1001", status: "ready", title: LONG_TITLE, caption: LONG_CAPTION, created_at: iso(90), updated_at: iso(20), preview_url: "/placeholder/clip.mp4", preview_upload_status: "ready", preview_revision: 2, render_revision: 2 },
  { job_id: "v-1002", status: "processing", title: "Demo: video en preparación", caption: "", created_at: iso(30), updated_at: iso(1), render_progress_percent: 46 },
  { job_id: "v-1003", status: "ready", title: "Demo: título cambiado, falta nueva versión", caption: "Texto de ejemplo", created_at: iso(300), updated_at: iso(50), rerender_pending: true, preview_url: "/placeholder/clip.mp4", preview_upload_status: "ready", preview_revision: 1, render_revision: 2 },
  { job_id: "v-1004", status: "completed", title: "Demo: video publicado parcialmente", caption: "Texto de ejemplo", created_at: iso(900), updated_at: iso(400), platform_results: platform_results_partial },
  { job_id: "v-1005", status: "failed", title: "Demo: falló la descarga", caption: "", created_at: iso(1300), updated_at: iso(1200), error_code: "download_blocked", error: "download_blocked" },
  { job_id: "v-1006", status: "queued", title: "", caption: "", created_at: iso(5), updated_at: iso(5) },
  { job_id: "v-1007", status: "created", error_code: "text_review", text_review: "pending", title: "Demo: vecinos rescatan a un perro atrapado en un canal de barrio Solidaridad", caption: "🚨 Demo: vecinos rescataron a un perro que quedó atrapado en un canal. Así fue el momento.\n\n#Salta #HolaSalta", created_at: iso(3), updated_at: iso(2), thumbnail_url: img(7), source_url: "https://x.com/demo/status/1" },
  { job_id: "v-1008", status: "queued", title: "", caption: "", created_at: iso(60 * 24 * 20), updated_at: iso(60 * 24 * 20) },
  ...Array.from({ length: 14 }, (_, i) => ({ job_id: "extra-" + i, title: "Demo de video " + (i+1), status: "ready", thumbnail_url: img(i), updated_at: iso(100+i) })),
];
const pending = [
  { id: "p1", titulo: "Demo: nota pendiente de Instagram", caption: "Texto demo", reason: "rate_limited", attempts: 2, created_at: iso(200), imagenes: [img(2)] },
];
const queue = { news: { items: [
  { id: "q1", estado: "manual", media: "lista", imagenes: [img(1)], fuente: "Demo", titulo: "Demo: nota en cola de Instagram", caption: LONG_CAPTION, posicion: 1, motivo: "La tomaste para publicarla a mano", tomada: iso(10) },
  { id: "q2", estado: "en_cola", media: "lista", imagenes: [img(3), img(4)], fuente: "eltribuno", categoria: "Salta", puntaje: 82, titulo: "Demo: segunda nota en cola con un título bastante largo para ver cómo se corta en el teléfono", caption: LONG_CAPTION, posicion: 2, motivo: "Espera su turno", estimado: { desde: iso(-40), hasta: iso(-70) }, web: "https://ejemplo.test/nota-2" },
  { id: "q3", estado: "en_cola", media: "falta_texto", imagenes: [img(5)], fuente: "tn", titulo: "Demo: tercera nota que podría vencer", caption: "Texto provisorio", posicion: 3, puede_vencer: true, motivo: "Espera su turno" } ], proxima_corrida: iso(-25) }, manager: { items: [] } };

const snap = (key, payload, ageMin = 1) => ({ key, revision: 1, schemaVersion: 1, payload, contentHash: "h" + key, capturedAt: iso(ageMin), updatedAt: iso(ageMin), fresh: true });
const snapshots = [
  snap("automation.status", { status: "running", mode: "local", runtime_started: true, runtime_heartbeat: iso(0.2), platforms: { whatsapp: { enabled: true, worker_status: "running", session_status: "ready", queue: { pending: 2, processing: 1, dead: 0 } }, x: { enabled: false, worker_status: "stopped", queue: { pending: 0, processing: 0, dead: 0 } } } }),
  snap("automation.jobs", { jobs: [{ id: "j1", type: "news_publish", status: "running", current_stage: "publish_web", progress_percent: 40, created_at: iso(3), updated_at: iso(1) }, { id: "j2", type: "x_video_publish", status: "failed", error_message: "Instagram rechazó el video: formato no admitido", created_at: iso(500), updated_at: iso(480) }] }),
  snap("news.current", [...imports, ...articles, ...editorials]),
  snap("whatsapp.groups", { grupos: groups }),
  snap("whatsapp.group_sets", { sets: [{ id: "s1", nombre: "Conjunto demo principal", default: true, grupos: groups.slice(0, 6) }] }),
  snap("wordpress.posts", { posts: wpPosts }),
  snap("xvideo.jobs", { jobs: videos }),
  snap("instagram.pending", { pending }),
  snap("instagram.queue", queue),
  snap("system.health", { status: "running" }),
];

const cmd = (n, type, status, minAgo, extra = {}) => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, type, status, payload: {}, priority: 0, requiredCapability: "core", resourceKey: null, currentStage: null, progressPercent: status === "completed" ? 100 : 0, localJobId: null, result: null, errorCode: null, errorMessage: null, retryable: false, attemptCount: 1, maxAttempts: 3, createdAt: iso(minAgo), updatedAt: iso(minAgo - 1), completedAt: status === "running" ? null : iso(minAgo - 1), ...extra });
const commands = [
  cmd(1, "xvideo.update", "running", 4, { currentStage: "Preparando video", progressPercent: 35, payload: { jobId: "v-1003", title: "Demo", caption: "x" } }),
  cmd(2, "xvideo.batch.create", "running", 12, { currentStage: "Descargando", progressPercent: 20 }),
  cmd(3, "xvideo.publish", "partial_success", 400, { payload: { jobId: "v-1004", platforms: ["instagram", "facebook", "whatsapp"] }, result: { ...videos[3], status: "ready", publish_status: "partial_success" } }),
  cmd(4, "news.publish", "completed", 130, { payload: { platforms: ["web", "instagram", "facebook"] } }),
  cmd(5, "instagram.manual", "requires_attention", 220, { errorMessage: "No se pudo confirmar el estado de la publicación", payload: { origin: "news", id: "q1", action: "tomar" } }),
  cmd(6, "xvideo.batch.create", "failed", 1300, { errorCode: "download_blocked", errorMessage: "download_blocked" }),
  cmd(7, "scraper.all.titles", "completed", 180, { payload: { maxArticlesPerSource: 10 }, result: { articles } }),
  cmd(8, "news.publish", "completed_unverified", 260, { errorMessage: "No pudimos confirmar la publicación en Facebook" }),
  cmd(9, "xvideo.create_upload", "completed", 700),
  cmd(10, "snapshot.refresh", "completed", 30),
  cmd(11, "scraper.details", "completed", 25, { payload: { source: "nuevodiariodesalta", urls: [] }, result: { articles: editorials.slice(0, 5) } }),
  cmd(13, "instagram.manual", "failed", 70, { errorCode: "local_api_error", errorMessage: "Local API 409: Esa nota ya está en el feed: https://www.instagram.com/p/DEMO123/", payload: { origin: "news", id: "q9", action: "publicada" } }),
  cmd(14, "xvideo.update", "failed", 300, { errorMessage: "fetch failed", payload: { jobId: "v-1001", title: "Demo título nuevo" } }),
  cmd(12, "news.publish", "partial_success", 15, { payload: { platforms: ["web", "instagram"], directNewsItems: [editorials[0], editorials[1], editorials[2]] },
    result: { items: [
      { news_index: 1, platform_results: { web: { status: "success" }, instagram: { status: "partial_success" } } },
      { news_index: 0, platform_results: { web: { status: "success" }, instagram: { status: "success" } } },
      { news_index: 2, platform_results: { web: { status: "failed" }, instagram: { status: "skipped" } } },
    ] } }),
];
const sev = ["warning", "critical", "info"];
const notifications = { unread: 3, monitor: { lastSyncAt: iso(3), silent: false }, items: [
  { id: hex(1), key: "agent", kind: "condition", severity: "critical", title: "Agente sin conexión con el panel", detail: "El agente no consulta al servidor desde hace 18 minutos. Los trabajos iniciados pueden continuar en la PC.", status: "open", count: 4, firstAt: iso(40), lastAt: iso(2), resolvedAt: null, read: false },
  { id: hex(2), key: "ig", kind: "condition", severity: "warning", title: "Cupo de Instagram agotado", detail: "Las notas esperan en cola. Se retoman cuando se renueve el cupo.", status: "open", count: 2, firstAt: iso(300), lastAt: iso(60), resolvedAt: null, read: false },
  { id: hex(3), key: "disk", kind: "event", severity: "info", title: "Se limpiaron archivos de video publicados", detail: "3 videos publicados en todos sus destinos perdieron sus archivos locales.", status: "resolved", count: 1, firstAt: iso(900), lastAt: iso(900), resolvedAt: iso(890), read: true },
] };
const audit = Array.from({ length: 16 }, (_, i) => ({ id: `au${i}`, createdAt: iso(i * 137), actorType: i % 3 ? "user" : "anonymous", action: ["command.create", "auth.login", "commands.clear_failed", "command.create"][i % 4], targetType: "command", result: i % 3 ? (i % 4 === 2 ? "deleted" : "created") : "denied", metadata: { type: ["xvideo.publish", "news.publish", "instagram.manual"][i % 3], count: 3 } }));

const dashboard = () => ({ agent: { online: true, status: "running", lastSeenAt: iso(0.1) }, counts: { active: 2, attention: 3 }, commands, snapshots });
const user = { id: "u1", email: "operador@ejemplo.test", role: "admin", totpEnabled: true };

const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".mp4": "video/mp4", ".png": "image/png" };
const json = (res, data, code = 200) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(data)); };

const manualImages = new Map();
http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;
  if (process.env.MOCK_CSP) res.setHeader("Content-Security-Policy", process.env.MOCK_CSP);
  if (p === "/api/manual-news/images" && req.method === "POST") {
    // Única escritura del entorno de capturas: guarda en memoria la foto de la nota manual, como el servidor.
    const chunks = []; req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = JSON.parse(Buffer.concat(chunks).toString() || "{}");
      const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(body.dataUrl || "");
      if (!m) return json(res, { error: "INVALID_IMAGE", message: "La imagen debe ser JPG, PNG o WebP y pesar hasta 3 MB." }, 400);
      const bytes = Buffer.from(m[2], "base64");
      if (bytes.length > 3 * 1024 * 1024) return json(res, { error: "INVALID_IMAGE", message: "La imagen debe ser JPG, PNG o WebP y pesar hasta 3 MB." }, 400);
      const id = `img${manualImages.size + 1}.jpg`; manualImages.set(id, { bytes, type: m[1] });
      console.log("subida", id, body.fileName, bytes.length);
      json(res, { id, url: `/api/manual-news/images/${id}`, mimeType: m[1], sizeBytes: bytes.length }, 201);
    });
    return;
  }
  const stored = p.match(/^\/api\/manual-news\/images\/([^/]+)$/);
  if (stored && manualImages.has(stored[1])) { const f = manualImages.get(stored[1]); res.writeHead(200, { "Content-Type": f.type }); return res.end(f.bytes); }
  if (p.startsWith("/api/")) {
    if (req.method !== "GET") return json(res, { error: "READ_ONLY_CAPTURE", message: "Entorno de capturas: solo lectura" }, 405);
    if (p === "/api/auth/me") return json(res, { user });
    if (p === "/api/auth/csrf") return json(res, { csrfToken: "demo" });
    if (p === "/api/dashboard") return json(res, dashboard());
    if (p === "/api/commands" || p === "/api/commands/mine") return json(res, { items: commands });
    let m = p.match(/^\/api\/commands\/([^/]+)\/events$/);
    if (m) return json(res, { items: [{ id: "e1", eventType: "created", level: "info", message: "Comando recibido", createdAt: iso(10) }, { id: "e2", eventType: "started", level: "info", message: "El agente comenzó a ejecutarlo", createdAt: iso(9) }] });
    m = p.match(/^\/api\/commands\/([^/]+)$/);
    if (m) return json(res, { command: commands.find((c) => c.id === m[1]) ?? commands[0] });
    if (p === "/api/notifications") return json(res, notifications);
    if (p === "/api/audit") return json(res, { items: audit });
    return json(res, { error: "NOT_FOUND" }, 404);
  }
  if (p.startsWith("/placeholder/")) {
    const f = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\//, "")), p);
    if (fs.existsSync(f)) { res.writeHead(200, { "Content-Type": mime[path.extname(f)] ?? "application/octet-stream" }); return fs.createReadStream(f).pipe(res); }
    const n = p.match(/(\d+)/)?.[1] ?? "0";
    const hues = ["#3b4a63", "#5a3b4f", "#3b5a4a", "#5a523b", "#4a3b5a"];
    res.writeHead(200, { "Content-Type": "image/svg+xml" });
    return res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="${hues[Number(n) % 5]}"/><text x="320" y="190" font-family="sans-serif" font-size="28" fill="#fff" text-anchor="middle">Imagen demo ${n}</text></svg>`);
  }
  let f = path.join(ROOT, p === "/" ? "index.html" : p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(ROOT, "index.html");
  res.writeHead(200, { "Content-Type": mime[path.extname(f)] ?? "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
}).listen(PORT, "127.0.0.1", () => console.log("mock listo", PORT));
