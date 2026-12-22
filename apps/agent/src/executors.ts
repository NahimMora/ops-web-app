import { Readable } from "node:stream";
import { DeleteObjectCommand, HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import type { CommandRecord, CommandStatus } from "../../../packages/contracts/src/index.js";
import { agentConfig } from "./config.js";
import { LocalApi, LocalApiError } from "./local-api.js";
import type { TemporaryMediaUpload } from "./ops-client.js";

export type ExecutionResult = { status: CommandStatus; result: unknown; localJobId?: string };
export type ExecutionContext = {
  progress(stage: string, percent: number, localJobId?: string): Promise<void>;
  sideEffect(): Promise<void>;
  refreshSnapshots(keys?: string[], onProgress?: (key: string, current: number, total: number) => Promise<void> | void): Promise<void>;
  getTemporaryMediaUpload(id: string): Promise<TemporaryMediaUpload>;
  completeTemporaryMediaUpload(id: string, received: boolean, errorMessage?: string): Promise<unknown>;
  // The Ops command id, reused as the end-to-end trace_id for this job (Ops
  // -> Agent -> backend -> common_queue -> platform worker -> Baileys) —
  // see WebApp_HolaSalta/CLAUDE.md's observability section. Not a new id:
  // command.id was already unique per job, this just threads it down to
  // handlers that couldn't see `command` directly before.
  traceId: string;
};
const scraperRoutes: Record<string, string> = { minutouno: "/api/scraper", tn: "/api/scraper-tn", na: "/api/scraper-na", ambito: "/api/scraper-ambito", aries: "/api/scraper-ariesonline", justicia: "/api/scraper-justiciasalta", fiscales: "/api/scraper-fiscales", gendarmeria: "/api/scraper-gendarmeria", nuevodiario: "/api/scraper-nuevodiario", elonce: "/api/scraper-elonce", eloncesalta: "/api/scraper-eloncesalta", eltribuno: "/api/scraper-eltribuno", infobae: "/api/scraper-infobae", quepasasalta: "/api/scraper-quepasasalta", informatesalta: "/api/scraper-informatesalta" };

export async function executeCommand(command: CommandRecord, api: LocalApi, context: ExecutionContext): Promise<ExecutionResult> {
  const p = command.payload as Record<string, any>; await context.progress("dispatching", 2);
  switch (command.type) {
    case "snapshot.refresh": {
      const keys = Array.isArray(p.keys) ? p.keys : undefined;
      await context.refreshSnapshots(keys, async (key, current, total) => {
        await context.progress(`snapshot:${key}`, Math.max(5, Math.round((current / total) * 90)));
      });
      return ok({ refreshed: true, keys: keys ?? "all" });
    }
    case "scraper.titles": return ok(await api.post(`${scraperRoutes[p.source]}/titles`, { max_articles: p.maxArticles }, 5 * 60_000));
    case "scraper.details": return ok(await prepareArticles(
      await api.post(`${scraperRoutes[p.source]}/details`, { urls: p.urls }, 20 * 60_000),
      api,
    ));
    case "scraper.clear": return ok(await api.post("/api/scraper-all/clear", { source: p.source }, 30_000));
    case "scraper.all.titles": return ok(await api.post("/api/scraper-all/titles", { max_articles_per_source: p.maxArticlesPerSource }, 10 * 60_000));
    case "scraper.all.details": return ok(await prepareArticles(
      await api.post("/api/scraper-all/details", { items: p.items }, 30 * 60_000),
      api,
    ));
    case "news.load_wordpress": {
      // Importing used to eagerly run the AI editorial-prep pipeline
      // (caption + preview image) for every wordpress_imported post in
      // storage — up to 100 OpenAI calls and R2 uploads even though a
      // typical session only ever shares a handful of the imported posts.
      // shareWordPress() below already prepares a post on demand, right
      // before publishing it, so importing only needs to fetch and store
      // the raw posts.
      await context.progress("wordpress_fetching", 10);
      const result = await api.post(`/api/news/load-from-wordpress?per_page=${Number(p.perPage)}`, {}, 45_000);
      await context.progress("wordpress_imported", 90);
      return ok(result);
    }
    case "news.save": return ok(await api.post("/api/news/save", p.items, 5 * 60_000));
    case "news.clear_cache": return ok(await api.delete("/api/news/clear-cache"));
    case "publish.clear": return ok(await api.post("/api/publish/jobs/clear"));
    case "automation.start": return ok(await api.post("/api/automation/start"));
    case "automation.stop": return ok(await api.post("/api/automation/stop"));
    case "automation.restart": return ok(await api.post("/api/automation/restart", {}, 5 * 60_000));
    case "automation.job.cancel": return ok(await api.post(`/api/automation/jobs/${encodeURIComponent(p.jobId)}/cancel`));
    case "automation.jobs.clear": return ok(await api.post("/api/automation/jobs/clear"));
    case "instagram.manual": return ok(await api.post(`/api/instagram/queue/${p.origin}/${encodeURIComponent(p.id)}`, { action: p.action, by: `Ops ${context.traceId}` }, 7 * 60_000));
    case "instagram.pending.retry": await context.sideEffect(); return ok(await api.post(`/api/automation/ig-pending/${encodeURIComponent(p.pendingId)}/retry`, {}, 10 * 60_000));
    case "instagram.pending.delete": return ok(await api.delete(`/api/automation/ig-pending/${encodeURIComponent(p.pendingId)}`));
    case "whatsapp.groups.extract": return ok(await api.post("/api/whatsapp/groups/extract", {}, 5 * 60_000));
    case "whatsapp.group_set.save": await context.sideEffect(); return ok(await api.post("/api/whatsapp/group-sets", { id: p.id, nombre: p.nombre, grupos: p.grupos }));
    case "news.publish": return publishNews(p, api, context);
    case "wordpress.share": return shareWordPress(p, api, context);
    case "xvideo.create_url": return createVideo(p, api, context);
    case "xvideo.create_upload": return createUploadedVideo(p, api, context);
    case "xvideo.update": return updateVideo(p, api, context);
    case "xvideo.share_test": await context.sideEffect(); return ok(await api.post(`/api/x-video/jobs/${encodeURIComponent(p.jobId)}/share-test-group`, {}, 10 * 60_000));
    case "xvideo.publish": return publishVideo(p, api, context);
    case "xvideo.batch.create": return createVideoBatch(p, api, context);
    case "xvideo.batch.publish": return publishVideoBatch(p, api, context);
    case "xvideo.clear_cache": return ok(await api.post("/api/x-video/cache/clear"));
    case "xvideo.clear_jobs": return clearVideoJobs(api, context);
    case "xvideo.confirm_text": return confirmVideoText(p, api, context);
    case "xvideo.delete": return deleteVideoJobs(p, api, context);
    // Instagram > Videos (21/12): subido a mano o descartado. No publica; el backend lo anota en el registro común.
    case "xvideo.instagram": return ok(await api.post(`/api/x-video/jobs/${encodeURIComponent(p.jobId)}/instagram`, { action: p.action, link: p.link || null, by: `Ops ${context.traceId}` }, 2 * 60_000));
    case "xvideo.export_r2": return exportVideo(p, api, context);
    default: throw new Error(`Unsupported command type: ${command.type}`);
  }
}

async function publishNews(p: Record<string, any>, api: LocalApi, ctx: ExecutionContext) {
  // "Preparar" no longer runs the full editorial rewrite (just uploads the
  // raw image to R2 so the card preview loads), so re-POSTing to
  // prepare-editorial here would only re-check that same image for no
  // reason. /api/publish/ now always runs the full editorial identity pass
  // itself before dispatching to any platform (see routes/publishing.py's
  // run_legacy_scripts), so publish can go straight there with whatever's
  // in Preparadas (raw title/body/image, untouched by AI).
  const directNewsItems = p.directNewsItems;
  await ctx.sideEffect();
  const queued = await api.post("/api/publish/", { selected_indices: p.selectedIndices, direct_news_items: directNewsItems, platforms: p.platforms, whatsapp_groups: p.whatsappGroups, whatsapp_group_set: p.whatsappGroupSet, force_resend: Boolean(p.forceResend), requested_by: `Ops ${ctx.traceId}`, trace_id: ctx.traceId }, 60_000);
  const jobId = String(queued.job_id); await ctx.progress("local_job_queued", 5, jobId);
  const job = await pollPublishJob(api, jobId, ctx);
  return { status: mapStatus(job.status), result: job, localJobId: jobId } as ExecutionResult;
}

async function shareWordPress(p: Record<string, any>, api: LocalApi, ctx: ExecutionContext) {
  let post = p.post ?? {};
  if (post.id) {
    post = await api.get(`/api/wordpress/posts/${encodeURIComponent(String(post.id))}`, 30_000);
  }
  // /api/publish/ runs the full editorial identity pass itself (title,
  // body, Instagram caption, preview image) before publishing — no need to
  // pre-warm it via prepare-editorial, which is now just a raw-image upload.
  await ctx.sideEffect();
  const queued = await api.post("/api/publish/", {
    selected_indices: [],
    direct_news_items: [{
      ...post,
      url_wordpress: post.url_wordpress,
      web_url: post.web_url || post.url_wordpress,
    }],
    platforms: p.platforms,
    whatsapp_groups: p.whatsappGroups,
    whatsapp_group_set: p.whatsappGroupSet,
    force_resend: Boolean(p.forceResend), requested_by: `Ops ${ctx.traceId}`, trace_id: ctx.traceId,
  });
  const jobId = String(queued.job_id); const job = await pollPublishJob(api, jobId, ctx);
  return { status: mapStatus(job.status), result: job, localJobId: jobId } as ExecutionResult;
}

// Cancelling a publish job goes through /api/automation/jobs/:id/cancel,
// which sets status "cancelled" -- a status the legacy /api/publish/jobs/:id
// terminal list didn't include, so a cancelled-out-from-under-it poll would
// never notice and would keep polling for up to 4h (or until the agent
// process died), leaving the Ops command orphaned in "claimed" forever. If
// polling itself throws (network hiccup, timeout) we still try one direct
// read of the job so whatever platform_results it reached are preserved on
// the command instead of being lost behind a bare error message -- that's
// what lets a retry later be scoped to only the platforms that didn't
// succeed (see the server's /api/commands/:id/retry).
async function pollPublishJob(api: LocalApi, jobId: string, ctx: ExecutionContext) {
  const path = `/api/publish/jobs/${encodeURIComponent(jobId)}`;
  try {
    return await poll(api, path, (data) => data?.job ?? data, ["success", "partial_success", "failed", "cancelled"], ctx, jobId, 4 * 60 * 60_000);
  } catch (error) {
    const last = await api.get(path, 15_000).then((data) => data?.job ?? data).catch(() => null);
    if (last?.status) return last;
    throw error;
  }
}

async function prepareArticles(result: any, api: LocalApi) {
  const articles = Array.isArray(result?.articles) ? result.articles : [];
  if (!articles.length) return result;
  const prepared = await api.post(
    "/api/news/prepare-editorial",
    { items: articles, persist: true },
    45 * 60_000,
  );
  return { ...result, articles: prepared.articles, count: prepared.count };
}

async function createVideo(p: Record<string, any>, api: LocalApi, ctx: ExecutionContext) {
  const form = new FormData(); form.set("source_url", p.sourceUrl); form.set("title", p.title); form.set("caption", p.caption); form.set("quality", p.quality); form.set("text_mode", p.textMode); form.set("editorial_context", String(p.editorialContext ?? "")); form.set("review_text", p.reviewText ? "true" : "false");
  const created = await api.form("/api/x-video/jobs", form); const jobId = String(created.job_id); await ctx.progress("video_queued", 5, jobId);
  // "created" = espera la revisión del texto o el título: el pedido terminó (antes se esperaba hasta 4 h sin motivo).
  const job = await poll(api, `/api/x-video/jobs/${encodeURIComponent(jobId)}`, (data) => data, ["ready", "failed", "created"], ctx, jobId, 4 * 60 * 60_000);
  const published = await publishAfterIntake(job, p, { title: p.title, caption: p.caption }, api, ctx);
  if (published) return published;
  const result = job.status === "ready" ? await ensureVideoPreview(job, api, ctx) : job;
  return { status: intakeStatus(job), result, localJobId: jobId } as ExecutionResult;
}

// Esperar la revisión del texto o el título es el final esperado del alta, no una falla (21/12: cada alta con revisión
// figuraba "fallida" en Trabajos). El panel lee el texto de este resultado para confirmarlo en la misma hoja.
export const waitsForPerson = (job: Record<string, any>) => job.status === "created" && ["text_review", "title_required"].includes(String(job.error_code ?? ""));
const intakeStatus = (job: Record<string, any>): CommandStatus => job.status === "ready" || waitsForPerson(job) ? "completed" : "failed";

/**
 * Publicar al terminar el alta (21/12): con título y texto definitivos escritos por una persona y destinos elegidos al
 * cargar, se publica apenas el video queda armado, por el mismo camino que "Publicar" (registro común, sin forzar). Sin
 * esos textos, o si el video no quedó listo, no se publica nada: queda para revisar como siempre.
 */
async function publishAfterIntake(job: Record<string, any>, p: Record<string, any>, text: { title?: unknown; caption?: unknown }, api: LocalApi, ctx: ExecutionContext): Promise<ExecutionResult | null> {
  const platforms = Array.isArray(p.platforms) ? p.platforms.map(String) : [];
  if (!platforms.length || job.status !== "ready" || !String(text.title ?? "").trim() || !String(text.caption ?? "").trim()) return null;
  return publishVideo({ jobId: String(job.job_id), platforms, whatsappGroups: p.whatsappGroups ?? [], whatsappGroupSet: p.whatsappGroupSet ?? null }, api, ctx);
}

async function createUploadedVideo(p: Record<string, any>, api: LocalApi, ctx: ExecutionContext) {
  const uploadId = String(p.uploadId);
  await ctx.progress("upload_downloading", 8);
  const temporary = await ctx.getTemporaryMediaUpload(uploadId);
  let receivedLocally = false;
  try {
    const source = await fetch(temporary.downloadUrl, { signal: AbortSignal.timeout(15 * 60_000) });
    if (!source.ok) throw new Error(`R2 temporary download failed with HTTP ${source.status}`);
    const blob = await source.blob();
    const contentType = String(blob.type || source.headers.get("content-type") || "").split(";")[0]!.trim().toLowerCase();
    const declaredSize = Number(temporary.upload.sizeBytes);
    if (!Number.isFinite(declaredSize) || declaredSize <= 0 || blob.size !== declaredSize || blob.size > 250 * 1024 * 1024) {
      throw new Error("Temporary video size does not match its validated metadata");
    }
    if (contentType !== temporary.upload.contentType) throw new Error("Temporary video MIME does not match its validated metadata");
    await ctx.progress("upload_sending_local", 30);
    const form = new FormData();
    form.set("video_file", blob, temporary.upload.fileName);
    form.set("title", temporary.upload.title);
    form.set("caption", temporary.upload.caption);
    form.set("quality", temporary.upload.quality);
    form.set("text_mode", temporary.upload.textMode);
    form.set("editorial_context", String(temporary.upload.editorialContext ?? ""));
    const created = await api.form("/api/x-video/jobs", form, 20 * 60_000);
    const jobId = String(created.job_id);
    receivedLocally = true;
    let cleanupWarning: unknown = null;
    try {
      const cleanup = await ctx.completeTemporaryMediaUpload(uploadId, true) as any;
      cleanupWarning = cleanup?.warning ?? null;
    } catch (error) {
      cleanupWarning = `No se pudo confirmar la limpieza temporal: ${safeMessage(error)}`;
    }
    await ctx.progress("video_queued", 38, jobId);
    // "created": un video propio que espera el título o la revisión. Antes no se esperaba ese estado y el pedido quedaba
    // corriendo hasta 4 h en "Pedidos en curso" (21/12).
    const job = await poll(api, `/api/x-video/jobs/${encodeURIComponent(jobId)}`, (data) => data, ["ready", "failed", "created"], ctx, jobId, 4 * 60 * 60_000);
    const published = await publishAfterIntake(job, p, temporary.upload, api, ctx);
    if (published) return { ...published, result: { ...(published.result as Record<string, any>), temporary_upload_cleanup_warning: cleanupWarning } };
    const previewed = job.status === "ready" ? await ensureVideoPreview(job, api, ctx) : job;
    return {
      status: intakeStatus(job),
      result: { ...previewed, temporary_upload_cleanup_warning: cleanupWarning },
      localJobId: jobId,
    } as ExecutionResult;
  } catch (error) {
    if (!receivedLocally) {
      await ctx.completeTemporaryMediaUpload(uploadId, false, safeMessage(error)).catch(() => undefined);
    }
    throw error;
  }
}

async function updateVideo(p: Record<string, any>, api: LocalApi, ctx: ExecutionContext) {
  // 12/12: con un titulo nuevo el Manager responde enseguida ("queued") y vuelve a renderizar en su cola comun; antes
  // renderizaba dentro de la peticion y el fetch de Node la cortaba a los 300 s ("fetch failed"), aunque el Manager
  // terminara. Se consulta el trabajo hasta que el render termina (listo, fallido o esperando titulo).
  const path = `/api/x-video/jobs/${encodeURIComponent(p.jobId)}`;
  let job = await api.patch(path, { title: p.title, caption: p.caption }, 2 * 60_000);
  if (["queued", "processing", "enhancing"].includes(String(job?.status))) {
    job = await poll(api, path, (data) => data, ["ready", "failed", "created"], ctx, String(p.jobId), 4 * 60 * 60_000);
  }
  const result = String(job?.status) === "ready" ? await ensureVideoPreview(job, api, ctx) : job;
  return { status: String(job?.status) === "failed" ? "failed" : "completed", result, localJobId: String(p.jobId) } as ExecutionResult;
}

async function publishVideo(p: Record<string, any>, api: LocalApi, ctx: ExecutionContext) {
  await ctx.sideEffect(); const jobId = String(p.jobId);
  await api.post(`/api/x-video/jobs/${encodeURIComponent(jobId)}/publish`, { platforms: p.platforms, title: p.title, caption: p.caption, whatsapp_groups: p.whatsappGroups, whatsapp_group_set: p.whatsappGroupSet }, 60_000);
  const job = await poll(api, `/api/x-video/jobs/${encodeURIComponent(jobId)}`, (data) => data, ["ready", "failed"], ctx, jobId, 4 * 60 * 60_000, (data) => !["queued", "publishing"].includes(String(data.publish_status)));
  const result = job.status === "ready" ? await ensureVideoPreview(job, api, ctx) : job;
  return { status: mapStatus(job.publish_status), result, localJobId: jobId } as ExecutionResult;
}

async function confirmVideoText(p: Record<string, any>, api: LocalApi, ctx: ExecutionContext) {
  const jobId = String(p.jobId); const platforms = Array.isArray(p.platforms) ? p.platforms : [];
  if (platforms.length) await ctx.sideEffect();
  await api.post(`/api/x-video/jobs/${encodeURIComponent(jobId)}/confirm-text`, { title: p.title, caption: p.caption, platforms, whatsapp_groups: p.whatsappGroups ?? [], whatsapp_group_set: p.whatsappGroupSet }, 60_000);
  const job = await poll(api, `/api/x-video/jobs/${encodeURIComponent(jobId)}`, (data) => data, ["ready", "failed", "created"], ctx, jobId, 4 * 60 * 60_000,
    (data) => !platforms.length || !["queued", "publishing"].includes(String(data.publish_status)));
  const result = job.status === "ready" ? await ensureVideoPreview(job, api, ctx) : job;
  if (job.status === "failed") return { status: "failed", result, localJobId: jobId } as ExecutionResult;
  return { status: platforms.length ? mapStatus(job.publish_status) : "completed", result, localJobId: jobId } as ExecutionResult;
}

/** Un trabajo que figura en curso pero no cambió en horas quedó huérfano (su pedido se perdió): se puede borrar. */
export const STALE_VIDEO_MS = 6 * 60 * 60_000;
export function isStaleVideoJob(job: Record<string, any>, now = Date.now()): boolean {
  const updated = Date.parse(String(job.updated_at ?? job.created_at ?? ""));
  return String(job.status) === "queued" && Number.isFinite(updated) && now - updated > STALE_VIDEO_MS;
}

async function deleteVideoJobs(p: Record<string, any>, api: LocalApi, ctx: ExecutionContext): Promise<ExecutionResult> {
  const ids = [...new Set((p.jobIds as unknown[]).map(String))];
  const deleted: string[] = []; const skippedActive: string[] = []; const missing: string[] = [];
  const retained: Array<{ jobId: string; error: string }> = [];
  for (const [index, jobId] of ids.entries()) {
    await ctx.progress("video_delete", Math.min(95, 5 + Math.round(((index + 1) / ids.length) * 90)), jobId);
    let job: Record<string, any>;
    try { job = await api.get(`/api/x-video/jobs/${encodeURIComponent(jobId)}`, 30_000); }
    catch (error) {
      if (error instanceof LocalApiError && error.status === 404) { missing.push(jobId); continue; }
      retained.push({ jobId, error: safeMessage(error) }); continue;
    }
    const active = ["queued", "processing", "enhancing", "publishing"].includes(String(job.status)) || ["queued", "publishing"].includes(String(job.publish_status));
    if (active && !isStaleVideoJob(job)) { skippedActive.push(jobId); continue; }
    const objectKey = String(job.preview_object_key ?? "").trim();
    try {
      if (objectKey) { await configuredR2Client().send(new DeleteObjectCommand({ Bucket: agentConfig.r2.bucket, Key: objectKey })); await deleteVideoCover(jobId); }
      await api.delete(`/api/x-video/jobs/${encodeURIComponent(jobId)}`, 60_000);
      deleted.push(jobId);
    } catch (error) {
      retained.push({ jobId, error: safeMessage(error) });
    }
  }
  const status = retained.length || skippedActive.length ? (deleted.length || missing.length ? "partial_success" : "failed") : "completed";
  const problems = [skippedActive.length ? `${skippedActive.length} siguen trabajando y no se tocaron` : "", ...retained.map((item) => `${item.jobId.slice(0, 8)}: ${item.error}`)].filter(Boolean);
  return { status, result: { deleted, count: deleted.length, missing, skippedActive, retained, ...(problems.length ? { error_code: "video_delete_incomplete", error_message: problems.join(" · ") } : {}) } } as ExecutionResult;
}

async function createVideoBatch(p: Record<string, any>, api: LocalApi, ctx: ExecutionContext) {
  if (p.action === "publish") await ctx.sideEffect();
  const result = await api.post("/api/x-video/batches", { source_urls: p.sourceUrls, quality: p.quality, text_mode: p.textMode, review_text: Boolean(p.reviewText), action: p.action, platforms: p.platforms, whatsapp_groups: p.whatsappGroups, whatsapp_group_set: p.whatsappGroupSet });
  const batchId = String(result.batch?.job_id ?? ""); if (!batchId) return ok(result);
  const batch = await poll(api, `/api/automation/jobs/${encodeURIComponent(batchId)}`, (data) => data?.job ?? data, ["completed", "completed_unverified", "partial_success", "failed", "cancelled"], ctx, batchId, 8 * 60 * 60_000);
  const previews = await ensureBatchPreviews(api, ctx, (job) => String(job.parent_batch_id ?? "") === batchId);
  return { status: mapStatus(batch.status), result: { ...result, final: batch, previews }, localJobId: batchId } as ExecutionResult;
}

async function publishVideoBatch(p: Record<string, any>, api: LocalApi, ctx: ExecutionContext) {
  await ctx.sideEffect(); const result = await api.post("/api/x-video/jobs/publish-batch", { job_ids: p.jobIds, platforms: p.platforms, whatsapp_groups: p.whatsappGroups, whatsapp_group_set: p.whatsappGroupSet });
  const batchId = String(result.batch?.job_id ?? ""); if (!batchId) return resultStatus(result);
  const batch = await poll(api, `/api/automation/jobs/${encodeURIComponent(batchId)}`, (data) => data?.job ?? data, ["completed", "completed_unverified", "partial_success", "failed", "cancelled"], ctx, batchId, 8 * 60 * 60_000);
  const selected = new Set((p.jobIds as unknown[]).map(String));
  const previews = await ensureBatchPreviews(api, ctx, (job) => selected.has(String(job.job_id)));
  return { status: mapStatus(batch.status), result: { ...result, final: batch, previews }, localJobId: batchId } as ExecutionResult;
}

async function ensureBatchPreviews(api: LocalApi, ctx: ExecutionContext, select: (job: any) => boolean) {
  const listed = await api.get("/api/x-video/jobs?limit=100", 30_000);
  const jobs = Array.isArray(listed?.items) ? listed.items.filter((job: any) => select(job) && job.status === "ready") : [];
  const results = [];
  for (const job of jobs) results.push(await ensureVideoPreview(job, api, ctx));
  return results;
}

// Portada de la plantilla (cover.jpg) junto a la vista previa en R2 (21/12): la usan la lista de Videos, su detalle e Instagram › Videos.
// Se sube una vez por versión del video; sin portada (render ffmpeg) no se vuelve a pedir hasta reiniciar.
const covers = new Map<string, string>();
export async function attachVideoCovers(payload: any, api: LocalApi, budget = 5): Promise<any> {
  const items = Array.isArray(payload?.items) ? payload.items : null;
  if (!items || !agentConfig.r2?.bucket || !agentConfig.r2?.publicBaseUrl) return payload;
  const out = [];
  for (const job of items) {
    const jobId = String(job?.job_id ?? ""); const revision = Number(job?.render_revision ?? 0);
    if (!jobId || !(revision > 0) || job?.rerender_pending) { out.push(job); continue; }
    const key = `${jobId}@${revision}`;
    if (!covers.has(key) && budget > 0) {
      budget -= 1;
      try { covers.set(key, await uploadVideoCover(api, jobId, revision)); }
      catch (error) { if (error instanceof LocalApiError && error.status === 404) covers.set(key, ""); }
    }
    const url = covers.get(key);
    out.push(url ? { ...job, cover_url: url } : job);
  }
  return { ...payload, items: out };
}

const coverKeyOf = (jobId: string) => `${agentConfig.r2.previewPrefix}/${jobId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 128)}/cover.jpg`;
async function uploadVideoCover(api: LocalApi, jobId: string, revision: number) {
  const objectKey = coverKeyOf(jobId);
  const url = `${agentConfig.r2.publicBaseUrl}/${objectKey}?v=${revision}`;
  // Ya subida para esta versión (por ejemplo antes de reiniciar el agente): no se vuelve a bajar ni a subir.
  try { const head = await configuredR2Client().send(new HeadObjectCommand({ Bucket: agentConfig.r2.bucket, Key: objectKey })); if (head.Metadata?.revision === String(revision)) return url; } catch { /* no está */ }
  const response = await api.download(`/api/x-video/jobs/${encodeURIComponent(jobId)}/cover`);
  const body = Buffer.from(await response.arrayBuffer());
  await new Upload({ client: configuredR2Client(), params: { Bucket: agentConfig.r2.bucket, Key: objectKey, Body: body, ContentLength: body.length, ContentType: "image/jpeg", CacheControl: "public, max-age=31536000, immutable", Metadata: { revision: String(revision) } } }).done();
  return url;
}

/** La portada vive al lado de la vista previa: se borra con ella. */
async function deleteVideoCover(jobId: string) {
  try { await configuredR2Client().send(new DeleteObjectCommand({ Bucket: agentConfig.r2.bucket, Key: coverKeyOf(jobId) })); } catch { /* puede no existir */ }
}

let previewClient: S3Client | null = null;
function configuredR2Client(): S3Client {
  const r2 = agentConfig.r2;
  if (!r2.endpoint || !r2.bucket || !r2.publicBaseUrl || !r2.accessKeyId || !r2.secretAccessKey) {
    throw new Error("R2 preview storage is not configured");
  }
  previewClient ??= new S3Client({
    region: r2.region,
    endpoint: r2.endpoint,
    maxAttempts: 4,
    credentials: { accessKeyId: r2.accessKeyId, secretAccessKey: r2.secretAccessKey },
  });
  return previewClient;
}

async function ensureVideoPreview(job: any, api: LocalApi, ctx: ExecutionContext) {
  const jobId = String(job?.job_id ?? "");
  const revision = Number(job?.render_revision ?? 0);
  if (!jobId || !Number.isInteger(revision) || revision <= 0) return job;
  if (job.preview_upload_status === "ready" && Number(job.preview_revision) === revision && job.preview_url) return job;
  try {
    await ctx.progress("preview_uploading", 90, jobId);
    await patchVideoPreview(api, jobId, {
      status: "uploading",
      revision,
      error: null,
    });
    const response = await api.download(`/api/x-video/jobs/${encodeURIComponent(jobId)}/download`);
    const safeJobId = jobId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 128);
    const objectKey = `${agentConfig.r2.previewPrefix}/${safeJobId}/preview.mp4`;
    const length = Number(response.headers.get("content-length") || 0) || undefined;
    const upload = new Upload({
      client: configuredR2Client(),
      params: {
        Bucket: agentConfig.r2.bucket,
        Key: objectKey,
        Body: Readable.fromWeb(response.body as any),
        ContentLength: length,
        ContentType: "video/mp4",
        CacheControl: "public, max-age=31536000, immutable",
      },
      queueSize: 3,
      partSize: 8 * 1024 * 1024,
    });
    await upload.done();
    const previewUrl = `${agentConfig.r2.publicBaseUrl}/${objectKey}?v=${revision}`;
    return await patchVideoPreview(api, jobId, {
      status: "ready",
      revision,
      preview_url: previewUrl,
      object_key: objectKey,
      error: null,
    });
  } catch (error) {
    const warning = safeMessage(error);
    await patchVideoPreview(api, jobId, {
      status: "error",
      revision,
      error: warning,
    }).catch(() => undefined);
    return { ...job, preview_upload_status: "error", preview_error: warning, preview_warning: true };
  }
}

async function patchVideoPreview(api: LocalApi, jobId: string, payload: Record<string, unknown>) {
  const path = `/api/x-video/jobs/${encodeURIComponent(jobId)}/preview`;
  for (let attempt = 1; attempt <= 8; attempt++) {
    try {
      return await api.patch(path, payload);
    } catch (error) {
      const transientLock = error instanceof LocalApiError
        && error.status === 409
        && error.message.toLowerCase().includes("operacion preview-update en curso");
      if (!transientLock || attempt === 8) throw error;
      await delay(Math.min(3_000, 250 * 2 ** (attempt - 1)));
    }
  }
  throw new Error("Preview update retry policy exhausted");
}

async function clearVideoJobs(api: LocalApi, ctx: ExecutionContext): Promise<ExecutionResult> {
  const listed = await api.get("/api/x-video/jobs?limit=100", 30_000);
  const jobs = Array.isArray(listed?.items) ? listed.items : [];
  const deleted: string[] = [];
  const retained: Array<{ jobId: string; objectKey: string | null; error: string }> = [];
  const skippedActive: string[] = [];
  for (const [index, job] of jobs.entries()) {
    const jobId = String(job.job_id ?? "");
    if (!jobId) continue;
    if (["queued", "processing", "enhancing", "publishing"].includes(String(job.status))) {
      skippedActive.push(jobId);
      continue;
    }
    await ctx.progress("preview_cleanup", Math.min(90, 5 + Math.round(((index + 1) / Math.max(1, jobs.length)) * 80)), jobId);
    const objectKey = String(job.preview_object_key ?? "").trim();
    try {
      if (objectKey) {
        await configuredR2Client().send(new DeleteObjectCommand({ Bucket: agentConfig.r2.bucket, Key: objectKey }));
        await deleteVideoCover(jobId);
      }
      await api.delete(`/api/x-video/jobs/${encodeURIComponent(jobId)}`, 60_000);
      deleted.push(jobId);
    } catch (error) {
      const message = safeMessage(error);
      retained.push({ jobId, objectKey: objectKey || null, error: message });
      const revision = Number(job.render_revision ?? 0);
      if (Number.isInteger(revision) && revision >= 0) {
        await api.patch(`/api/x-video/jobs/${encodeURIComponent(jobId)}/preview`, {
          status: String(job.preview_upload_status || "error"),
          revision,
          error: message,
          cleanup_status: "cleanup_error",
        }).catch(() => undefined);
      }
    }
  }
  return {
    status: retained.length ? (deleted.length ? "partial_success" : "failed") : "completed",
    result: { deleted, count: deleted.length, retained, skippedActive, retryable: retained.length > 0 },
  };
}

async function exportVideo(p: Record<string, any>, api: LocalApi, ctx: ExecutionContext) {
  const r2 = agentConfig.r2; if (!r2.endpoint || !r2.bucket || !r2.publicBaseUrl || !r2.accessKeyId || !r2.secretAccessKey) throw new Error("R2 video export is not configured in the local backend environment");
  await ctx.progress("video_download_local", 15, p.jobId); const response = await api.download(`/api/x-video/jobs/${encodeURIComponent(p.jobId)}/download`);
  const safeName = String(p.filename || "video.mp4").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120); const key = `${r2.prefix}/${encodeURIComponent(String(p.jobId))}/${safeName}`;
  const client = new S3Client({ region: r2.region, endpoint: r2.endpoint, maxAttempts: 4, credentials: { accessKeyId: r2.accessKeyId, secretAccessKey: r2.secretAccessKey } });
  await ctx.progress("r2_upload", 35, p.jobId);
  const body = Readable.fromWeb(response.body as any); const length = Number(response.headers.get("content-length") || 0) || undefined;
  const upload = new Upload({ client, params: { Bucket: r2.bucket, Key: key, Body: body, ContentLength: length, ContentType: response.headers.get("content-type") || "video/mp4", CacheControl: "public, max-age=86400" }, queueSize: 3, partSize: 8 * 1024 * 1024 });
  upload.on("httpUploadProgress", (event) => { if (event.total && event.loaded) void ctx.progress("r2_upload", Math.min(95, 35 + Math.floor((event.loaded / event.total) * 60)), p.jobId); });
  await upload.done(); return { status: "completed", localJobId: String(p.jobId), result: { jobId: p.jobId, objectKey: key, downloadUrl: `${r2.publicBaseUrl}/${key}`, sizeBytes: length ?? null } } as ExecutionResult;
}

async function poll(api: LocalApi, path: string, unwrap: (data: any) => any, terminals: string[], ctx: ExecutionContext, jobId: string, timeoutMs: number, extraDone?: (data: any) => boolean) {
  const start = Date.now(); let attempt = 0;
  while (Date.now() - start < timeoutMs) { const value = unwrap(await api.get(path, 60_000)); const status = String(value?.status ?? ""); const percent = Number(value?.progress_percent ?? Math.min(95, 10 + attempt)); await ctx.progress(String(value?.current_stage ?? status ?? "processing"), Number.isFinite(percent) ? Math.min(95, percent) : 20, jobId); if (terminals.includes(status) && (!extraDone || extraDone(value))) return value; attempt++; await delay(2000); }
  throw new Error(`Local job ${jobId} did not reach terminal status before timeout`);
}
/** Incidente 2026-12-10: un resultado local fallido se cerraba con "complete" y el servidor (que solo acepta exitos
 * en complete) lo guardaba como completed, sin codigo ni motivo. Devuelve lo que hace falta para cerrarlo con "fail":
 * el codigo y el motivo del trabajo local (el lote ya trae los de su video fallido). */
export function failureOf(execution: ExecutionResult): { status: CommandStatus; errorCode: string; errorMessage: string } | null {
  if (execution.status !== "failed" && execution.status !== "waiting_manual_retry") return null;
  const result = (execution.result ?? {}) as Record<string, any>;
  const final = (result.final ?? result) as Record<string, any>;
  const errorCode = String(final.error_code || "local_job_failed").slice(0, 100);
  const errorMessage = String(final.error_message || final.error || "El trabajo local termino con error.").slice(0, 2000);
  return { status: execution.status, errorCode, errorMessage };
}
function ok(result: unknown): ExecutionResult { return { status: "completed", result }; }
function resultStatus(result: any): ExecutionResult { const failed = Number(result?.failed ?? 0); const success = Number(result?.success ?? 0); return { status: failed && success ? "partial_success" : failed ? "failed" : "completed", result }; }
function mapStatus(value: unknown): CommandStatus { const status = String(value ?? ""); if (["success", "completed", "ready"].includes(status)) return "completed"; if (status === "partial_success") return "partial_success"; if (status === "completed_unverified") return "completed_unverified"; if (status === "waiting_manual_retry") return "waiting_manual_retry"; if (status === "cancelled") return "cancelled"; return "failed"; }
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
function safeMessage(error: unknown): string {
  return (error instanceof Error ? error.message : String(error))
    .replace(/(Bearer|token|secret|password)[^\s,;]*/gi, "$1=[REDACTED]")
    .slice(0, 1000);
}
