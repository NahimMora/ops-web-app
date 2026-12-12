# Arquitectura

## Decisión

La alternativa más factible y rentable es una arquitectura híbrida. Cloud Startup ya está pagado y soporta Node.js/Fastify, React, GitHub y Node 22; por eso aloja sólo el plano de control. La PC ya preparada conserva el plano de ejecución. No hace falta VPS, túnel entrante, Redis administrado ni migrar Playwright.

## Responsabilidades

| Componente | Ejecuta | No ejecuta |
|---|---|---|
| Hostinger | login, SPA, validación, MySQL, cola, leases, auditoría, snapshots y firma de PUT temporales R2 | Playwright, ffmpeg, scraping, render de imágenes/video, publicación |
| Agente local | polling, heartbeats, adaptación de comandos, seguimiento, stream a R2 | interfaz pública, almacenamiento de sesiones web |
| Backend actual | lógica existente, navegadores (X, y WhatsApp en modo Playwright), scraping, media, redes | exposición pública |
| Servicio Baileys (WhatsApp, opcional) | protocolo WhatsApp directo vía Node/TS local, PM2-supervisado, sin navegador — alternativa a Playwright para WhatsApp, seleccionable por config (`WHATSAPP_ENGINE`), sigue siendo ejecución local, no VPS | exposición pública, lógica de otras plataformas |
| MySQL | usuarios, sesiones hasheadas, agentes, comandos, eventos, locks, snapshots | secretos operativos locales |
| R2 | imágenes y videos terminados | ejecución, cola o credenciales web |

## Frontend (Ops V2)

La SPA no tiene router: `app/sections.ts` define cinco secciones y sub-vistas, y el hash (`#/noticias/preparadas`) conserva el lugar y
el botón Atrás del teléfono. Lo que no es de pantalla vive en `lib/` (resultados por destino, borradores, destinos) y en módulos
`*-intake.ts`/`*-list.ts` con pruebas sin DOM. El contrato con el servidor y el agente no cambió: los mismos comandos y payloads.

## Flujo de un comando

1. La interfaz valida el formulario y genera una clave de idempotencia.
2. Fastify vuelve a validar el esquema y persiste `queued` en MySQL.
3. El agente hace `claim`; MySQL bloquea la fila y, si corresponde, el recurso exclusivo.
4. El agente recibe una lease de 60 segundos y la renueva cada 20 segundos.
5. El adaptador llama a `http://127.0.0.1:8000` con timeout explícito.
6. Si la API local crea un job, el agente guarda `localJobId` y consulta hasta estado terminal.
7. Resultado, progreso y eventos vuelven a Hostinger; el navegador sólo lee Hostinger.

Para una carga local de Videos X, el navegador pide a Hostinger una URL PUT
prefirmada, sube el archivo directamente a R2 y finaliza la carga. Hostinger
guarda un token R2 separado y limitado al bucket; nunca recibe el binario.

## Semántica de fallos

| Momento de la falla | Resultado |
|---|---|
| Antes de reclamar | permanece `queued` |
| Scraping/proceso seguro antes de agotar intentos | vuelve a `queued` |
| Proceso seguro sin intentos restantes | `failed` |
| Después de marcar una publicación/efecto externo | `requires_attention` |
| Destino confirma parte del lote | `partial_success` |
| API local no puede verificar el resultado | `completed_unverified` o `requires_attention` |
| El trabajo local termina en `failed`/`waiting_manual_retry` (ej. un video que no se pudo descargar) | ese estado, con el `error_code` y el motivo del backend |

El agente cierra con `complete` solo los éxitos (`completed`, `partial_success`, `completed_unverified`); un resultado
local fallido va por `fail` con su código y su motivo (`failureOf` en `apps/agent/src/executors.ts`). Antes del
10/12/2026 se cerraba con `complete` y el servidor lo guardaba como `completed` sin motivo.

`requires_attention` nunca se reintenta solo. Un operador debe verificar Facebook/Instagram/X/WhatsApp/WordPress antes de usar Reintentar.

## Idempotencia y concurrencia

- Índice único `(type, idempotency_key)`.
- Hash del payload: reutilizar la misma clave con otro contenido devuelve conflicto.
- `SELECT ... FOR UPDATE` para un solo claim.
- Locks por `resource_key` para publicación global, video, WhatsApp, Instagram y runtime.
- Token de lease hasheado; sólo el agente que posee la lease puede mutar el comando.
- La exportación R2 usa una key determinista `ops/videos/{jobId}/{filename}`; repetirla reemplaza el mismo objeto, no crea duplicados.
- El `claim` no tiene retry de red: una respuesta perdida podría contener una lease válida. Lecturas y heartbeats sí usan backoff.

## Datos sincronizados

El agente envía snapshots de baja frecuencia: salud, automatización, jobs, pendientes, noticias, videos, grupos y WordPress. Los binarios nunca se sincronizan. Cada snapshot lleva revisión, hash, versión de esquema y fecha; la web marca datos viejos.

## Escalabilidad realista

Una instancia Hostinger y una PC son suficientes. MySQL y los locks permiten más instancias web sin duplicar claims. Antes de agregar una segunda PC hay que asignar capacidades/recursos y probar la semántica de cada integración externa; no debe agregarse otro agente con todas las capacidades por defecto.

## Límites conscientes

- Si la PC está apagada, el panel funciona pero no ejecuta; la cola espera.
- Si Windows no inicia sesión, una tarea `Interactive` no puede usar perfiles Playwright. Debe mantenerse el inicio de sesión automático previsto para esa PC.
- MySQL de Hostinger es el estado autoritativo del panel; las publicaciones externas siguen siendo autoritativas en cada plataforma.
- El sistema actual permanece separado. Sólo se ajustó su binding a loopback para no exponer el puerto 8000.

## Contexto de videos en Ops V2

El alta de un archivo admite `editorialContext` opcional de hasta 2000 caracteres. El servidor lo conserva en `temporary_media_uploads.editorial_context` y se lo entrega al agente al reclamar el archivo. Para enlaces individuales viaja en `xvideo.create_url`. El agente envía `editorial_context` en el formulario de Manager, separado de `title` y `caption`. Manager lo conserva en el trabajo y lo usa como material de `video_texto` de News. El campo ausente equivale a texto vacío. Ver [compatibilidad y despliegue](ops-v2/calidad/README.md).
