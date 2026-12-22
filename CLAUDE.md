# HolaSalta Ops — contexto para Claude

## ⚠️ REGLA DURA: dónde corre el servicio

Producción es **exclusivamente `$env:COMPUTERNAME -eq "FERNANDO"`**. El
agente, el supervisor y el backend solo deben correr ahí. Cualquier otra
máquina (en particular `NAHIM`, la PC de desarrollo) es solo para editar
código y pushear — nunca para arrancar el supervisor ni el backend. Ver el
`CLAUDE.md` del repo backend para el detalle completo de esta regla.

## Qué es esto

El plano de control remoto de HolaSalta: panel web en
[ops.holasalta.com](https://ops.holasalta.com) (desplegado en Hostinger,
Node.js/Fastify + React + MySQL) más un **agente local** que corre en la
PC de producción y ejecuta los comandos contra el backend real. Ver
`docs/ARCHITECTURE.md` y `README.md` para el diseño completo — esto es
solo el resumen operativo.

**Este repo es público en GitHub** (`NahimMora/ops-web-app`). Los secrets
reales viven en `.secrets/` (gitignored, nunca se commitean) — antes de
tocar nada, verificá que ningún cambio exponga tokens/credenciales en
código o docs.

## Cómo encaja con el backend

- `apps/server`: la API/SPA de Hostinger — login, cola de comandos, MySQL,
  auditoría. No ejecuta Playwright ni scraping.
- `apps/agent`: worker que corre en la PC local, hace long-polling saliente
  a Hostinger, y llama a `http://127.0.0.1:8000` — el backend real, en el
  repo hermano **`C:\HolaSalta\WebApp_HolaSalta`**. El agente se autentica
  ahí con usuario/contraseña vía `POST /api/auth/login` (`local-api.ts`).
- El backend de WebApp_HolaSalta sigue siendo la fuente de verdad de
  ejecución (scrapers, Playwright, video, publicación) — este repo nunca
  reemplaza esa lógica, solo agrega una interfaz remota sin exponer el
  puerto 8000 a internet.

## Observabilidad: trace_id

`command.id` (el que ya usa todo `apps/server`/`apps/agent`) se reutiliza
como `trace_id` end-to-end hacia el backend Python y el servicio Baileys —
no hay un id nuevo/paralelo que mantener sincronizado. `apps/agent/src/main.ts`
lo pasa como `traceId` en el `ExecutionContext` que arma por cada comando
(ver `executors.ts`), y `publishNews()` lo manda en el body de
`POST /api/publish/` como campo `trace_id`. Ver el `CLAUDE.md` de
`WebApp_HolaSalta` ("Observabilidad: trace_id, logs estructurados, Sentry")
para la cadena completa. Si agregás un `executor` nuevo que también debería
ser rastreable de punta a punta, sumale `trace_id: ctx.traceId` al payload
que le mandás al backend, siguiendo el mismo patrón que `publishNews`.

`apps/server` ya tenía logging estructurado (pino vía Fastify) y un
`reqId` por request (`requestIdHeader: "x-request-id"`) antes de esta
tarea — no se agregó Sentry acá (fuera del alcance que pidió el usuario:
backend Python + servicio Baileys + frontend Ops si hiciera falta). Sí se
agregó un log explícito en la creación de comandos
(`req.log.info({ commandId, type, resourceKey }, "command created")`,
`app.ts`) porque es el único momento en que `command.id` todavía no
aparece en ningún path de URL que el access log de Fastify ya capture.

## Frontend Ops V2 (rama `feat/ops-v2`)

- Estructura en `apps/web/src`: `app/` (armazón, `sections.ts` con la navegación y los permisos por rol), `features/<area>/`,
  `components/`, `lib/` (lógica pura y probada), `styles/` (`tokens.css` > `base.css` > `shell.css`; `legacy.css` se reduce de a poco).
- X está suspendido: `lib/platforms.ts` lo muestra deshabilitado y `App.run` nunca deja viajar un destino suspendido. Reactivarlo
  es una decisión del operador (quitarlo de `SUSPENDED_PLATFORMS`).
- Resultados de publicación: se leen con `lib/results.ts` (estructura real `platform_results`/`summary`). La falta de dato es
  "Sin información", nunca "Pendiente" ni "Publicado".
- Altas de video: un solo campo de enlaces (`features/videos/video-intake.ts`). Todas las altas comparten el recurso
  `video:pipeline` del servidor: un pedido nuevo se acepta pero espera al anterior (se ve en "Pedidos en curso").
- Borradores locales (`lib/drafts.ts`): por cuenta y pieza, solo texto; se borran al cerrar sesión.
- Identidad de holasalta.com (16/12): claro, negro de cabecera y fucsia `#EC1566`; Inter para el texto y DM Serif Display para
  títulos (archivos en `apps/web/public/fonts`, licencia OFL). Colores y tamaños solo desde `styles/tokens.css`, sin degradados.
  Densidad de escritorio con mouse (36 px), 44 px en teléfono y pantallas táctiles.
- La pieza abierta va en la URL (`#/videos/~<id>`, `#/noticias/preparadas/~<clave>`): "Volver" y el gesto de atrás vuelven a la
  lista de la misma sección. Los avisos de éxito se van solos a los 4 s; los errores quedan.
- Videos: los pasos (descarga, texto, armado, publicación) y lo que falta hacer salen de `videoStep`/`videoNextLabel`
  (`features/videos/video-list.ts`). El alta revisa el texto por defecto (`reviewText`): el video se descarga, la IA escribe y
  espera "Revisá el texto"; `xvideo.confirm_text` arma una sola vez y, con destinos, publica. Destinos por defecto: Instagram y
  Facebook o los últimos elegidos (`video-defaults.ts`, sin WhatsApp). Emojis solo en el texto para redes, nunca en el título.
  Desde el 21/12 el texto de la IA aparece en la misma hoja del alta (`IntakeReview.tsx`, `intakeJobs` en `video-intake.ts`):
  se corrige ahí y "Publicar" manda `xvideo.confirm_text` con destinos (o "Publicar los N" para un lote), sin cerrar la hoja ni
  buscar el video en la lista. La persona tardaba 36 min de mediana entre el texto listo y la confirmación. Un alta que queda
  esperando la revisión cierra `completed` en el agente: antes figuraba como falla en Trabajos.
  Con título y texto definitivos (enlace o archivo propio) la hoja muestra "Publicar al terminar en" con los destinos
  recordados: `xvideo.create_url`/`xvideo.create_upload` llevan `platforms` y el agente publica apenas se arma
  (`publishAfterIntake`, mismo camino que `xvideo.publish`, `sideEffect` antes, sin forzar). Solo si el título y el texto
  son de la persona; sin destinos, solo se arma. Un video propio que espera título ya no deja el pedido 4 h en curso.
- `xvideo.delete`: el agente borra la vista previa en R2 y el trabajo; no borra uno activo salvo que esté trabado (en cola sin
  cambios hace más de 6 h, `isStaleVideoJob`). Lo publicado en redes no se toca.
- Preparadas: sin las importaciones de WordPress (se conservan al guardar), la más nueva arriba, estado por historial del panel o
  por el título en `wordpress.posts` (ya no "Sin datos"). Borrar = `news.save` con el resto.
- Trabajos: `lib/command-explain.ts` traduce cada error; un 409 "ya está en el feed" es "Ya estaba publicada", no una falla.
- Instagram › Videos (21/12): videos que no salieron en Instagram por falta de cupo (100 por día, compartido con las notas).
  Los marca el backend (`instagram_pending` en `xvideo.jobs`, 7 días). Volver a intentar = `xvideo.publish` solo con Instagram,
  sin forzar; "Ya lo publiqué" (enlace opcional) y "No publicar en Instagram" = `xvideo.instagram`, que anota en el registro
  común y no publica. El monitor lo avisa como una sola notificación amarilla (`job:ig_quota`), sin mail.
- Portadas (21/12): el agente sube la portada de la plantilla (`GET /api/x-video/jobs/{id}/cover` del backend) a R2 al lado de
  la vista previa (`<prefix>/<id>/cover.jpg`, metadato `revision`) y la agrega como `cover_url` al snapshot `xvideo.jobs`
  (`attachVideoCovers`, 5 por vuelta, una vez por versión; si ya está en R2 no la baja). La usan la lista de Videos, el detalle
  y Instagram › Videos (video grande con la portada; sin portada, el cuadro del segundo 1). Se borra con la vista previa.
- Sesión (21/12): se renueva con el uso. `OPS_SESSION_TTL_HOURS` es el tiempo sin usar el panel que la cierra (por defecto 168)
  y `OPS_SESSION_MAX_DAYS` el tope desde que se entró (30); la cookie dura el tope. Se escribe en la base como mucho cada
  décima del plazo.
- Bandeja de Trabajos (21/12): usa la hoja común montada en `document.body`. Dentro de la barra de arriba heredaba las letras
  claras (blanco sobre blanco en el celular) y quedaba debajo de la barra de navegación. `--faint` pasó a #6e6d6d (5,1:1).
- `.ps1` solo ASCII, textos en castellano rioplatense.

## Scripts clave (`scripts/`)

- `supervisor.ps1`: corre como tarea de Windows **"HolaSalta Ops Local
  Agent"** (trigger AtLogOn). Chequea `/health` del backend cada 10s
  (si no responde y no hay proceso, lo arranca vía `start_backend.bat`;
  si el proceso existe pero no responde por 180s+, lo mata y lo relanza),
  y mantiene vivo el agente (`dist/agent/main.js`). Lanza el backend con
  `AUTOMATION_AUTOSTART=true` en el entorno del proceso (gana sobre el
  `false` de `backend/.env`, que se carga con `override=False`), así el
  runtime de WhatsApp/X arranca solo con cada reinicio/deploy en vez de
  quedar "stopped" hasta que alguien lo inicie desde Ops. No instalar un segundo
  supervisor de otro lado — si esta tarea ya corre en la máquina, es la
  única fuente de verdad de "quién levanta qué".
- `monitor.ps1` / `install-monitor-task.ps1`: monitor de salud, tarea de
  Windows **"HolaSalta Ops Health Monitor"** (AtLogOn, separada del
  supervisor a propósito: tiene que poder avisar si el supervisor mismo se
  cae). Cada 5 min corre `dist/monitor/main.js` (`apps/monitor/src`), que
  chequea backend/runtime WA-X/agente/supervisor/panel/disco, lee jobs y
  eventos nuevos del backend (`backend/data/automation_*.json`) y las líneas
  nuevas de `supervisor.log`, y manda por Gmail: alerta cuando algo se cae
  (tras 2 chequeos seguidos) o falla, "VIENE FALLANDO" si el mismo error se
  repite 3+ veces en 24h (cada error se re-mailea como mucho cada 6h; el
  cupo diario de X, `x_rate_limited`, nunca se mailea), y un
  reporte de salud completo cada 72h. Credenciales en `.secrets/agent.env`
  (`OPS_ALERT_SMTP_USER`/`OPS_ALERT_SMTP_PASSWORD`/`OPS_ALERT_EMAIL_TO`,
  contraseña de aplicación de Gmail). Estado en
  `agent-state/monitor-state.json`, log en `agent-state/monitor.log`.
  `node dist/monitor/main.js --test-email | --report-now | --dry-run` para
  probar a mano (con `OPS_AGENT_CONFIG_PATH` apuntando a `.secrets\agent.env`).
- **Centro de notificaciones** (panel → Notificaciones): el mismo monitor
  agrupa lo que encuentra (`apps/monitor/src/incidents.ts`, estado en
  `agent-state/incidents.json`) y lo manda a `POST /api/agent/notifications`.
  Una condición que persiste actualiza la misma notificación y se resuelve
  sola; una falla puntual se cierra a las 24 h sin repetirse. Lee además la
  racha sin vista previa del `/health` de Baileys (avisa a las 10) y
  `ops_notices.json` de News (`OPS_NEWS_DATA_DIR`). Los cupos agotados son
  informativos. Si el panel no responde, quedan pendientes y salen después.
  `OPS_ALERT_EMAIL_MODE=all` (por defecto) deja los correos como siempre;
  `ops_only` los limita a caídas del propio Ops. Usar `ops_only` recién
  después de validar el centro.
- `doctor.ps1`: diagnóstico de una pasada — Node, build, config, backend
  local, conexión a Hostinger, estado de la tarea. Correrlo con
  `-ExecutionPolicy Bypass` si la sesión no tiene la política seteada.
- `deploy.ps1`: **usar esto para desplegar cualquier cambio**, en vez de
  editar en vivo sobre la PC de producción. Pull-ea este repo y el
  backend, reconstruye/reinstala solo lo que cambió, reinicia solo el
  proceso correspondiente (el supervisor lo relevanta solo), y termina
  con `doctor.ps1`. Uso: `cd C:\HolaSalta\Ops; git pull; .\scripts\deploy.ps1`.
  Conserva `backend/.env` del backend (ya no está en Git): no actualizar ese repo
  con `git pull` a mano. Los videos usan la instalación de Remotion de News.
- `install-agent-task.ps1`: registra la tarea programada. Usa
  `$env:COMPUTERNAME`, no `$env:USERDOMAIN` (ver Gotchas).
- `init-new-pc.bat`: instalador maestro para una PC nueva/definitiva — clona
  el backend, corre su instalador, compila este repo, y pausa en los pasos
  manuales obligatorios (pepper de Hostinger, QR de WhatsApp, login de X).
  Requiere `gh` CLI autenticado, Node 22, Python 3.10+, ffmpeg/ffprobe/yt-dlp
  en PATH.

## Requisitos de versión

**Node 22 puntual** (`package.json`: `"engines": {"node": ">=22 <23"}`) —
no alcanza con Node 18, que es lo que pide el backend para SU parte
(`frontend/whatsapp` legacy, ya casi sin uso).

## Bugs ya encontrados y arreglados (para no repetirlos)

- **`apps/agent/src/main.ts`, `localHealth()`**: comparaba el `status` del
  `/health` del backend contra el string literal `"healthy"` — el stub
  viejo del backend siempre devolvía eso, pero el `/health` real (ver
  CLAUDE.md del backend) devuelve `"running"`/`"stopped"`/`"needs_auth"`/
  `"degraded"`. Si tocás cualquiera de los dos lados de esta interfaz,
  mantené sincronizado qué valores de `/health` cuentan como "sano" acá.
- **`install-agent-task.ps1`**: usaba `$env:USERDOMAIN`, que en una PC sin
  dominio (workgroup) puede resolver a `"WORKGROUP"` en vez del nombre de
  la máquina en sesiones abiertas por SSH — rompe
  `Register-ScheduledTask` con "No se efectuó ninguna asignación entre
  los nombres de cuenta...". Se corrigió a `$env:COMPUTERNAME`.
- **`supervisor.ps1`, `Get-AgentProcesses`**: `return @(...)` desde una
  función desenrolla un array de UN elemento a un `CimInstance` suelto, cuyo
  `.Count` es `$null` — con exactamente un agente vivo, reiniciar la tarea
  del supervisor lanzaba un segundo agente (dos agentes = comandos de la
  cola ejecutados dos veces). Siempre envolver la llamada: `@(Get-...)`.
- **`deploy.ps1`** no reiniciaba nunca la tarea del supervisor, así que un
  cambio en `supervisor.ps1` no aplicaba hasta reiniciar la PC. Ahora la
  reinicia solo si ese archivo cambió en el pull.
- **Cola de Instagram** (Automatización): muestra los pendientes reales del AutoPublicador y
  del Manager (`instagram.queue`, vía `GET /api/instagram/queue`). `instagram.manual` toma una
  nota, la confirma o la devuelve; quién la gana lo decide el backend. No hay cola propia en Ops.
- **Videos pedidos por el bot de WhatsApp**: aparecen en la sección Videos como cualquier otro trabajo (mismo
  trabajo y misma cola del backend; el bot no tiene cola propia). Se publican desde el panel o desde el bot con
  confirmación; si ya hay una publicación en curso, el backend rechaza la segunda. Sin cambios en Ops.
- **Reenvío a propósito**: la casilla "Volver a publicar…" manda `forceResend`. Sin ella, una nota
  que ya salió en Instagram, Facebook o WhatsApp no se repite. Nunca usarla en un reintento.
- **Monitor y cupo diario de X**: `x_rate_limited` es esperado (X corta los
  posts del día y el backend descarta el resto, ver su CLAUDE.md "X: cupo
  diario...") y no se mailea ni cuenta como falla; los lotes
  `x_video_batch` tampoco (su estado sale de los hijos, que ya alertan con
  el motivo real), ni los videos `source_no_video` (el post no tiene video).
  `download_blocked` sí alerta, con la indicación de configurar cookies.
- **`deploy.ps1`** corre `yt-dlp -U` en cada deploy (sin cortar el deploy
  si falla): un yt-dlp viejo es la causa típica de 403 al descargar.
- **Mails de fallas sin detalle**: listaban cada plataforma como fallida
  sin cantidades ni motivo (07/11: "Web, Instagram, Facebook, X, WhatsApp"
  cuando falló 1 de 21 notas en WordPress y el resto se salteó por eso), y
  a veces con el id del trabajo como único mensaje. Ahora el mail dice
  "N de M fallaron", el error real de cada plataforma, marca aparte las
  salteadas por `web_url_required`, y el error general del trabajo.
  `enrichJobsFromItems` (`collect.ts`) copia ese detalle de
  `automation_jobs.json` en el momento: el backend solo guarda ~20 trabajos.
- **Publicaciones de video invisibles para el monitor**: "Publicar" en la
  sección Videos re-encola el trabajo que bajó/renderizó el video **con el
  mismo id**, y el monitor descartaba todo id ya visto — nunca vio un
  resultado de publicación de video (ni éxito ni falla). `jobStateKey`
  (`evaluate.ts`) trata un id que vuelve a terminar como resultado nuevo
  (`<id>@<finishedAt>`).

- **Falsas caídas de Baileys / supervisor bloqueado (26/11)**: 22 "Baileys no
  responde" en un día con el servicio conectado y logueando — eran `/health`
  lentos (timeout de 4s), cada uno disparaba un `start-pm2.ps1` completo, y el
  `Wait-Job` de 200s congelaba todo el loop (el backend colgado se mató a los
  383s en vez de 180s). Ahora `supervisor.ps1` distingue `refused` (actúa a los
  2 chequeos) de `timeout` (a los 6), no espera la recuperación (la revisa en
  las vueltas siguientes) y rota los logs de PM2 (llegaron a 358 MB) con
  `pm2 flush`. `start-pm2.ps1` (repo backend) hace `pm2 restart` si la app está
  online pero no responde (antes `resurrect`, que no hacía nada), corre cada
  `pm2` con timeout y mata el daemon si `pm2 jlist` no responde en 30s. Ojo:
  `ConvertFrom-Json` de PS 5.1 revienta con `pm2 jlist` (claves de env que solo
  difieren en mayúsculas) — usar `JavaScriptSerializer`.
- **Agotamiento de puertos efímeros**: desde el 14/11 Windows registra casi a
  diario Tcpip 4266 (UDP) / 4231 (TCP) — sin puertos no hay DNS: WhatsApp
  (`ENOTFOUND web.whatsapp.com`), X y los health checks fallan juntos hasta
  reiniciar la PC. Quién los pierde todavía no se sabe: el supervisor ahora
  revisa cada 5 min y loguea `Puertos efimeros agotados/en riesgo ... Top:
  proceso(pid)=N [cmdline]` (el monitor lo mailea), y también al fallar Baileys.

## Segundo Cerebro (gestión de conocimiento personal)

Este repo está trackeado por el "Segundo Cerebro" personal
(`AutoPublicadores/2doCerebro`) bajo el proyecto **HS** (HolaSalta),
módulo **Ops**. La integración se configura con cuatro variables de
entorno (viven en `.env`, gitignored — nunca commitear sus valores ni
imprimirlos):

- `SEGUNDO_CEREBRO_URL` — base de la API (`https://ops.moraapps.com`).
- `SEGUNDO_CEREBRO_TOKEN` — token Bearer de esta integración.
- `SEGUNDO_CEREBRO_PROJECT_CODE` — `HS`.
- `SEGUNDO_CEREBRO_MODULE_SLUG` — `ops`.

Si no están seteadas en la máquina donde corrés, avisá que esta
integración no está disponible en vez de fallar en silencio (y nunca
hardcodees el token en un comando si podés referenciar la variable).

Si el usuario pregunta algo como "¿qué bugs/ideas/incidentes anoté acá?"
(o equivalente), consultá la API en vez de inventar o asumir que no hay
nada pendiente:

```bash
curl -s "$SEGUNDO_CEREBRO_URL/api/shortcuts" \
  -H "Authorization: Bearer $SEGUNDO_CEREBRO_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"action\":\"list_items\",\"projectCode\":\"$SEGUNDO_CEREBRO_PROJECT_CODE\",\"moduleSlug\":\"$SEGUNDO_CEREBRO_MODULE_SLUG\"}"
```

- **Resolviste algo que ya estaba anotado ahí** (id visible en la
  respuesta anterior, formato `HS-BUG-0007`, o porque el usuario te lo
  dijo directamente): marcalo resuelto en vez de dejarlo como pendiente
  fantasma, y referencialo en el commit (`fix: ... [HS-BUG-0007]`):

```bash
curl -s "$SEGUNDO_CEREBRO_URL/api/shortcuts" \
  -H "Authorization: Bearer $SEGUNDO_CEREBRO_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"action":"resolve_item","publicId":"HS-BUG-0007"}'
```

- **Encontraste un bug real que no vas a arreglar ahora, o una idea/mejora
  para más adelante**: anotala en vez de perderla en la conversación:

```bash
curl -s "$SEGUNDO_CEREBRO_URL/api/shortcuts" \
  -H "Authorization: Bearer $SEGUNDO_CEREBRO_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"action\":\"capture\",\"content\":\"texto libre describiendo el bug/idea\",\"mode\":\"interpret\",\"projectCode\":\"$SEGUNDO_CEREBRO_PROJECT_CODE\",\"moduleSlug\":\"$SEGUNDO_CEREBRO_MODULE_SLUG\"}"
```

## Gotchas de Windows

- PowerShell restringido por defecto: `Set-ExecutionPolicy -Scope Process
  -ExecutionPolicy Bypass -Force` una vez por sesión nueva, o
  `-ExecutionPolicy Bypass` explícito en cada invocación.
- Sesión por SSH = sin GUI. El paso de escanear QR de WhatsApp / loguear X
  necesita ver una ventana de navegador real — cambiar a Escritorio Remoto
  o Quick Assist solo para ese paso puntual.
- `dist/` está gitignored (se compila por PC, `npm run build`/`build:agent`)
  — un `git pull` solo no actualiza el agente corriendo, hay que
  reconstruir y reiniciar el proceso (`deploy.ps1` ya lo hace).

## Segundo Cerebro (gestión de conocimiento)

Este repo está trackeado por el "Segundo Cerebro" personal (app aparte,
`AutoPublicadores/2doCerebro`) bajo el proyecto **HS** (HolaSalta), módulo
**Ops**.

- **Documentación**: `README.md`, este archivo y todo `docs/**/*.md`
  (`ARCHITECTURE.md`, `SECURITY_AND_RECOVERY.md`, `PLAN_END_TO_END.md`,
  etc.) se sincronizan de **solo lectura** hacia el Segundo Cerebro — no se
  duplica nada, solo queda buscable desde el dashboard.
- **Pendientes reales**: seguí documentando acá como hasta ahora. Si además
  querés que algo aparezca en el dashboard del Segundo Cerebro, agregalo ahí
  como captura.
- **IDs**: si un ítem del Segundo Cerebro ya existe para lo que estás
  resolviendo (formato `HS-BUG-0014`), referencialo en el commit:
  `fix: ... [HS-BUG-0014]`.
- Esto es solo lectura desde afuera — la regla dura de "dónde corre el
  servicio" (arriba) sigue siendo la autoridad final, el Segundo Cerebro no
  ejecuta ni orquesta nada acá.
