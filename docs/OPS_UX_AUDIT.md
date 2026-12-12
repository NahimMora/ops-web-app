# HolaSalta Ops — auditoría UX/UI previa al rediseño

**Documento en dos partes.**
- **Parte I (secciones 1–16): informe original de Codex, 12/12/2026**, conservado. Los hallazgos siguen vigentes salvo
  las precisiones marcadas **[R2-CORR]** en la Parte II sección 17.
- **Parte II (secciones 17–29): revisión R2 de Claude, 12/12/2026**: uso real ampliado, auditoría visual y móvil con
  capturas, identidad visual, navegación revisada, flujos prioritarios, matriz de funcionalidades, riesgos y decisiones.

Etiquetas: **[CODEX]** original · **[R2]** observación nueva · **[R2-CORR]** corrección. Evidencia: C comprobado, D
documentado, I inferencia, P propuesta. Recursos: `docs/ops-ux-audit/` (capturas, datos agregados, consultas, herramientas).
Resumen para compartir: [OPS_UX_AUDIT_RESUMEN.md](OPS_UX_AUDIT_RESUMEN.md). Inventario de capturas:
[ops-ux-audit/INVENTARIO_CAPTURAS.md](ops-ux-audit/INVENTARIO_CAPTURAS.md).

Investigación de solo lectura y diseño conceptual. No es un diseño aprobado ni una instrucción de implementación.

## 1. Resumen ejecutivo

Ops reúne las capacidades de un centro de operaciones editoriales: buscar y preparar noticias, redactar manualmente, redistribuir publicaciones web, preparar videos y distribuirlos, intervenir en Instagram y supervisar ejecuciones. El principal problema es la continuidad: una misma pieza aparece como contenido, comando remoto, trabajo local, resultado externo y notificación. El operador debe relacionar esas representaciones.

Prioridades fundamentadas:

1. Mostrar resultados por destino y página sin JSON, distinguiendo éxito parcial, fallo y resultado incierto.
2. Preservar ediciones pendientes y explicar si un cambio está guardado, en cola o preparando una nueva versión.
3. Ofrecer un editor amplio para títulos, captions y noticias; las tarjetas actuales estrechan el trabajo de redacción.
4. Corregir estados engañosos, actualizaciones del detalle y acciones de publicación sin revisión equivalente.
5. Reorganizar la navegación alrededor de tareas editoriales y atención, conservando diagnóstico y mantenimiento.
6. Recuperar la marca real: fucsia, neutrales, logotipo y lenguaje periodístico; evaluar claro, oscuro y mixto sin elegir todavía.

Se accedió en lectura a FERNANDO. El monitor conserva 361 registros de trabajos con finalizaciones entre el 2 y el 12 de diciembre UTC: 319 completed, 25 failed, 15 partial_success y 2 cancelled. No representan 361 acciones humanas ni una tasa mensual del sistema. No hay telemetría comprobada suficiente para ordenar pantallas por visitas, contar todas las ediciones o medir clicks reales.

> **[R2]** Esta limitación se cerró parcialmente: ver §17 (capturas con datos ficticios, 56 imágenes y mediciones).

La percepción visual del operador tiene respaldo en CSS: fondos violetas oscuros, degradados fucsia-violeta, tarjetas repetidas y texto auxiliar de 9–11 px. La calidad responsive y la apariencia renderizada no se verificaron con navegador interactivo. No se incluyen capturas simuladas como evidencia.

El rediseño base puede conservar motores y APIs. Persistencia entre dispositivos, conflictos simultáneos, frescura por fuente o una bandeja completamente unificada podrían necesitar cambios de contrato: deben separarse de las mejoras visuales.

## 2. Comprensión funcional y método

### Fuentes y trazabilidad

Lecturas: CLAUDE.md de los tres repositorios, AGENTS.md de Manager, documentación canónica docs/ARQUITECTURA.md de Manager y docs/ARCHITECTURE.md de Ops; árbol remoto de los tres repositorios; código de todas las secciones web, helpers de borradores, API, notificaciones, cola IG, snapshots, esquema SQL y package.json; recursos gráficos y registros locales seleccionados.

| Repositorio | Árbol remoto consultado |
|---|---|
| NahimMora/ops-web-app | 2eb6a527cf4dcacdafd44fe456a390dbbdcba12d |
| NahimMora/HolaSaltaManager | ea4c82961d679fd89d0f329612fd5388b7f867cf |
| NahimMora/news-auto-publisher | 91db6ff8bc9aebd2bb3a1b53dcdcb5973d84cd28 |

El HEAD local de Ops apunta a release/v4-rc1 con el mismo SHA remoto. No se verificó el SHA desplegado de los otros dos motores ni el bundle servido por Hostinger. Documentación histórica y comentarios no prueban que una falla siga vigente.

Convenciones de evidencia: C = comprobado en código o agregado leído; D = antecedente documentado; I = inferencia; P = propuesta. P1 = riesgo de publicación, pérdida de trabajo o interpretación operativa; P2 = fricción importante; P3 = refinamiento.

No se ejecutaron servicios, publicaciones, comandos del panel, cargas, migraciones, instalaciones, cambios de dependencias, ramas, commits ni despliegues. La investigación original solo generó el informe y su resumen; posteriormente el operador pidió incorporarlos a este repositorio. Se consultaron bases y JSON existentes en lectura; no se modificaron datos. No se incluyen credenciales, grupos, personas, URLs firmadas ni payloads crudos.

La consola PowerShell falló al iniciar; se utilizó cmd/Python para lecturas. Se confirmó que el equipo es FERNANDO. La apertura pública de Ops mediante web no fue accesible y no hay herramienta de navegador interactivo. No se autenticó ni se operó la interfaz. Las observaciones de CSS/JSX no sustituyen capturas, mediciones de layout ni pruebas de accesibilidad. La portada de holasalta.com fue accesible como documento web; el PNG local del logo sí fue inspeccionado visualmente.

### Responsabilidades y fuentes de verdad

| Capa | Responsabilidad | Información útil al operador |
|---|---|---|
| Ops React | Edición, selección, pedidos y consulta | Pieza, versión, destinos y próxima acción |
| Ops Fastify/MySQL | Identidad, roles, comandos, eventos, auditoría, snapshots | Pedido recibido y estado remoto |
| Agente en FERNANDO | Reclamar comandos, llamar al backend e informar resultados | Conectividad y actualización de datos |
| Manager FastAPI | Cola común, manuales, trabajos de video, WhatsApp | Preparación y publicación de cada pieza |
| News | Fuentes, editor, redacción, WordPress, Meta, registro común, automatizaciones | Qué salió solo, qué espera y qué requiere revisión |
| Plataformas externas | Publicación efectiva | Resultado confirmado, identificación y enlace |

Manager ya no tiene frontend propio: la interfaz real es Ops. La guía canónica mantiene una excepción: publicación Meta de Videos todavía vive en Manager. No se propone trasladarla. WhatsApp envía por Baileys; el bot de recepción de News tiene sesión diferente. X está suspendido por decisión operativa, aunque aparece en opciones de la web.

```mermaid
flowchart LR
  U[Operador] --> W[Ops React]
  W --> S[Ops servidor y MySQL]
  A[Agente en FERNANDO] -->|consulta saliente y resultados| S
  A --> M[Manager en loopback]
  M --> N[News: capacidades compartidas]
  M --> E[WordPress y redes]
  N --> E
  N -->|automatizaciones propias| E
  A -->|snapshots| S
```

El navegador consulta Hostinger, sin acceso directo al puerto local. Un comando encolado no es una publicación. Un comando completado puede ser solo preparación o exportación. La pérdida de conexión del agente no demuestra que los procesos locales se hayan detenido.

Decisiones humanas: seleccionar y verificar noticias, editar texto e imágenes disponibles, aprobar destinos/grupos, ordenar publicación, verificar incertidumbre, confirmar publicación manual de IG y solicitar reenvíos expresos. Automatismos: fuentes, preparación editorial según configuración, colas, reservas/deduplicación, render, sincronización, monitoreo y limpieza audiovisual tras éxito total.

El operador necesita: qué pieza y versión está viendo; origen humano/automático cuando conste; última actualización; etapa actual; por qué espera; resultado por destino; disponibilidad del archivo; acción segura siguiente. No necesita conocer nombres de motores para publicar.

## 3. Inventario completo de interfaz

App mantiene Tab en useState y monta 11 secciones condicionales. No hay router declarado en package.json. Login es otra superficie. Un enlace especial a una nota de Instagram abre Automatización. No se comprobó ruta URL independiente por tab.

Archivos de referencia, fijados a revisión:
- [App.tsx](https://github.com/NahimMora/ops-web-app/blob/2eb6a527cf4dcacdafd44fe456a390dbbdcba12d/apps/web/src/App.tsx)
- [content.tsx](https://github.com/NahimMora/ops-web-app/blob/2eb6a527cf4dcacdafd44fe456a390dbbdcba12d/apps/web/src/content.tsx)
- [ui.tsx](https://github.com/NahimMora/ops-web-app/blob/2eb6a527cf4dcacdafd44fe456a390dbbdcba12d/apps/web/src/ui.tsx)
- [styles.css](https://github.com/NahimMora/ops-web-app/blob/2eb6a527cf4dcacdafd44fe456a390dbbdcba12d/apps/web/src/styles.css)

Los nombres de función identifican ubicación dentro de esos archivos. La matriz incluye información, acciones, dependencias y estados; las observaciones responsive son reglas declaradas, sin prueba de navegador.

| Superficie / archivo-función | Propósito, información y acciones | Flujo habitual / dependencias | Carga, vacío, error, éxito y usabilidad | Responsive |
|---|---|---|---|---|
| Login / App.Login | Email, contraseña, código 2FA; ingresar | Bootstrap → sesión o formulario | Loader global, busy y error propio; TOTP requerido traducido. Presenta código incluso sin saber si es necesario | Tarjeta hasta 390 px adaptable; etiquetas pequeñas |
| Shell / App | Navegación por rol, conexión, activos, cuenta, actualizar y salir | Acceso a todas las tabs permitidas | Error/aviso global; mezcla conexión y salud; encabezados reiteran sección/marca. Admin ve todo; operator restringido solo manual y comandos propios | Sidebar 244 px, contraíble; bajo 860 menú lateral; oculta email y agente |
| Resumen / Dashboard | Agente, activos, completados, atención, salud y últimos comandos; buscar, manual, preparadas, sincronizar, reiniciar | Puerta editorial y operativa | Sin datos puede aparentar desconexión/cero. Completados se calcula sobre comandos recibidos, sin período visible. Reiniciar junto a tareas editoriales | Stats 2 columnas bajo 1180; grilla a una bajo 860 |
| Scrapers / content.Scrapers | Fuente, máximo, búsqueda, tarjetas/compacta, selección, preparar, editar y publicar | Buscar → seleccionar → preparar → revisar → publicar; comparte preparadas y WA | Progress/ResultSummary, vacíos por etapa, errores globales. Duplica editor de Preparadas; permite completar todo sin salir | ArticleList 3/2/1 columnas; toolbar colapsa |
| Preparadas / content.Prepared | Fuentes, filtros, solo con imagen, selección, edición de título/extracto/cuerpo/caption, guardar, vaciar, limpiar historial y publicar | Snapshot de noticias → edición → guardado o revisión | Dirty count; overlays preservan durante polling. No borrador durable ni editor de imágenes en ArticleList. Limpieza compite con redacción | Misma grilla; compacta mantiene columna de imagen |
| Publicación manual / content.ManualNews | Título 240, cuerpo 50.000, categoría, reescritura, texto IG 2200, imagen y destinos | Redactar/pegar → imagen → destinos → revisar → confirmar | Validación, carga imagen, errores locales y progreso. IA activada por defecto. Limpiar formulario sin confirmación. Draft en memoria | Cuerpo 16 filas; título una línea; layouts adaptables |
| WordPress / WordPressShare, WordPressArchive | Importar 100 posts, buscar, elegir destinos/grupos, reenvío expreso, compartir | Snapshot/importación → post → redistribuir | Progreso de importación. Vacío mezcla falta de posts y falta de coincidencias. Compartir sin ReviewModal | Lista con miniatura y truncamiento; comprobar móvil |
| Videos / App.Videos | URL o archivo, título/caption, calidad/modo texto; lote hasta 100, procesar/descargar/publicar | Crear → preparación → tarjeta → publicar o exportar | Upload/progreso/error propios; comparte calidad/texto/destinos entre lote e individual; muchas acciones visibles | Entrada y videos 2 columnas; una bajo 860 |
| VideoJobCard / App | Estado, fecha, render, preview, título 180, caption 2200; guardar, prueba WA, publicar, exportar | Snapshot xvideo.jobs; destinos y grupos definidos arriba | Preview solo con revisión coincidente, positivo. Caption 4 filas; guardar sin dirty/busy específico. Resultados por destino en JSON. No explica archivos purgados | Campos en tarjetas estrechas; controles nativos de video |
| Descargas / Videos | Exportaciones completadas con enlace Descargar | export_r2 → comando terminal → downloadUrl | Se basa en comandos retenidos, no catálogo completo ni prueba de descargas; identifica por jobId | Lista adaptable, nombre largo a probar |
| Automatización / App.Automation | Runtime, sesiones/colas, trabajos locales, cola IG y pendientes; iniciar/reiniciar/detener, cancelar, limpiar | Diagnóstico → intervención | Varios arrays ausentes se vuelven vacíos. Copy habla de workers de navegador pese a Baileys. No es editor de horarios News | Grillas a una; tablas con overflow |
| Cola IG / instagram-queue.tsx | Origen News/Manager, posición, motivo, estimación, vencimiento, texto/placas; tomar, confirmar publicada, devolver | Entrar o enlace a nota → tomar → publicar fuera → confirmar | Busy/rechazo propio, confirmaciones específicas. Si falta payload.news retorna null: puede parecer que no existe | Tarjetas/imágenes, auxiliares de 27 px |
| Pendientes IG / InstagramPendingCard | Razón, intentos, fechas, caption/placas; reintentar, eliminar, copiar/descargar | Recuperación de publicaciones diferidas | Error visible, retrying y confirmación de eliminación; requiere distinguirlo de la cola anterior | Scroll largo; texto de 9–11 px |
| WhatsApp / content.WhatsAppSelector | Conjuntos/grupos, filtro, editar, actualizar y guardar conjunto | Insertado en noticias, WordPress y Videos; aplica conjunto predeterminado | Sin sets explica creación. Sin coincidencias dice actualizar aunque existan grupos. Revisar miembros del conjunto importa | Grupos 2 columnas bajo 860, 1 bajo 560 |
| Cola de trabajos / Commands, CommandTable | Tabla, filtros, conteos, detalle/eventos, cancelar, reintentar, limpiar | Comando remoto → resultado → intervención | Filas clickables sin control equivalente de teclado. Filtro incompleto. Modal conserva objeto viejo. Limpieza incluye requires_attention | Tabla horizontal; modal 720 px / 90vh |
| Notificaciones / notifications.tsx | Activas/historial/informativas, gravedad, recurrencia, fechas/detalle; marcar leídas | Poll 60 s; abrir marca leída; resolución del monitor | Error propio. Feed ausente puede parecer sin problemas. Leer no resuelve, hay que reforzarlo | Summary wrap y pre envuelto |
| Auditoría / App.Audit | Fecha, tipo de actor, acción, tipo de destino, resultado | Lee al entrar | Sin busy explícito, inicia vacío. No muestra pieza ni filtro temporal en esa superficie | Tabla horizontal con texto pequeño |
| Seguridad / App.Settings | Estado 2FA, setup, clave y código; activar | Configuración de cuenta | Sin catch/busy local de setup/enable. No capturar clave en evidencia | Dos tarjetas a una; clave envuelve |

Componentes transversales: Card, Field, Empty, Badge, StatusDot, Stat, ArticleList, PlatformChooser, WhatsAppSelector, ReviewModal, Progress, MiniProgressBar, ResultSummary, PublishPlatformSummary, TechnicalDetails, ReadableData y CopyButton.

Ventanas: ReviewModal de noticias/manual; detalle Commands; confirmaciones nativas para detener, limpiar/borrar y decisiones IG; alert nativo en error de retry; selector de archivos y reproductor nativos. TechnicalDetails es expansión inline. No se identificaron pantallas propias de Facebook, WhatsApp o Descargas: son destinos/subcomponentes. No hay configuración integral de motores ni calendario de automatización en esas tabs.

Estados de éxito «encolado» acreditan recepción, no publicación. La revisión debe conservar esa distinción.

## 4. Evidencia del uso real

### Datos medidos

Filtro de fechas ISO representativo: 13/11 inclusive a 13/12 exclusive. No equivale a ventana móvil exacta de 720 horas. Las fechas de origen conservan UTC; análisis diario futuro debe convertir a Argentina.

| Fuente y universo | Medición | Interpretación válida |
|---|---|---|
| Ops/agent-state/monitor-state.json, jobs | 361 entradas; finalizaciones 02/12 05:33:56 a 12/12 00:34:43 UTC | Resultados retenidos del monitor; cobertura incompleta de 30 días |
| Mismo archivo | 171 x_video_process, 151 x_video_batch, 23 x_video_publish, 16 news_publish | Video tiene peso operativo en la muestra. Lotes e hijos se superponen |
| Mismo archivo | 319 completed, 25 failed, 15 partial_success, 2 cancelled | Parciales y recuperación merecen tratamiento visible; no tasa general del sistema |
| Procesar video | 166 completed, 5 failed | Separar preparación de publicación |
| Lotes video | 139 completed, 11 failed, 1 cancelled | Resultado de lote no sustituye el de sus hijos |
| Publicar video | 8 completed, 9 failed, 5 partial_success, 1 cancelled | Importancia de resultado por destino; muestra limitada |
| Publicar noticias | 6 completed, 10 partial_success | Estado general no describe suficiente el resultado editorial |
| Manager/data/automation_common_jobs.json | 12 jobs: 7 video publish completed, 1 lote completed, 3 noticias partial_success, 1 noticias completed | Estado retenido corto; no historial mensual |
| Manager/data/automation_jobs.json | 16 entradas | Tampoco exhaustivo |
| automation_common_events.json | 5.000 eventos, 31/10 a 12/12 UTC | Ventana truncada y múltiples eventos por trabajo |
| automation_events.json | 3.657 eventos | Runtime, no navegación |
| Videos job.json retenidos | 9 archivos: 7 ready, 2 queued; creados entre 29/09 y 11/12 | Inventario sesgado por limpieza; ready no certifica pendiente de publicación |
| Ops/agent-state/incidents.json | 21 incidentes: 4 abiertos (3 warning, 1 critical), 17 resueltos | Estado retenido al leer; no verificación externa de cada incidente |

Monitor también conserva 2.860 muestras y 61 entradas de failures: no se interpretan como 61 incidentes únicos ni acciones humanas.

### Evidencia documental e indirecta

ARQUITECTURA §7 documenta una revisión del 11/12 de 136 comandos fallidos desde el 22/10: 27 cambios de título con fetch failed, 13 conflictos por actualización en curso, 52 validaciones de URL de lote, 8 protecciones contra repetición, 14 referencias a objetos eliminados, 10 timeouts históricos de noticias y otros casos. Son cifras documentadas, no un recuento nuevo ni estadísticas de últimos 30 días.

El cambio de título en segundo plano y la normalización de /status/id/video/n figuran corregidos el 12/12. No deben presentarse como defectos técnicos pendientes. Sí hay fricción residual de interfaz: guardado sin estado explícito, errores históricos que parecen fallas vigentes, repetición de clicks.

La documentación registra que Limpiar trabajos eliminó 42 trabajos de video el 11/12, conservándose el registro común. Esto sesga el inventario presente. Los logs históricos contienen muchas líneas por comando; no se usaron frecuencias de nombres como conteos de operaciones.

> **[R2]** Ampliado en la sección 18 con 53 días de pedidos del agente (2.653) y tendencias por semana y hora. MySQL de Hostinger sigue sin leerse (consultas listas en `ops-ux-audit/datos/consultas_mysql_solo_lectura.sql`). El dispositivo no es medible: el servidor no guarda user-agent ni IP.

### Preguntas de uso todavía sin respuesta fiable

| Pregunta | Evidencia disponible / límite |
|---|---|
| Operaciones humanas más frecuentes | Requiere commands MySQL por created_by y correlación; no se leyó esa base autenticada |
| Pantallas más visitadas o poco usadas | No hay page-view comprobado; tab en memoria no genera navegación HTTP propia |
| Tipos de publicaciones manuales | Payload distingue manual, pero falta agregado humano y clasificación editorial |
| Cambios de título/caption | Estado final no conserva cada cambio; xvideo.update también puede recuperar preview |
| Descargas de videos | export_r2 mide preparación de exportación; no click ni descarga terminada |
| Revisiones editoriales | Abrir ReviewModal no está medido como revisión completa |
| Errores y reintentos | Muestra de estados y antecedentes; faltan intentos íntegros y denominador homogéneo |
| Uso de notificaciones | Existe notification_reads, no se consultaron filas; incidentes no prueban lectura |
| Saltos entre pantallas | Recorridos posibles en código; sin sesiones observadas no hay frecuencia real |

created_by acredita cuenta solicitante, no una persona única. origin=x_video/publish_queue indica subsistema, no intervención humana. Bot y panel comparten trabajos. Heartbeats/snapshots son automáticos y deben excluirse del uso editorial. No existe base para afirmar que una pantalla no se usa.

Extracción posterior mínima: agregados diarios de commands por tipo/estado/intento/error y cuenta seudonimizada; command_events por command_id/fecha; local_job_id/trace_id para correlación; audit_log por actor/acción/resultado; notification_reads agregadas. Conservar retry frente a forceResend explícito. Para contenido: booleanos de origen manual, campos presentes/cambiados, longitudes y cantidad de piezas/destinos, sin cuerpos, grupos ni URLs firmadas. Para visitas, tiempo y revisión, observar 3–5 sesiones representativas o acordar instrumentación futura. No iniciar servidor ni migraciones para extraer datos.

## 5. Flujos principales del operador

Conteos estáticos de acciones mínimas desde Resumen; no clicks observados. Excluyen escritura, scroll y espera. Destinos no predeterminados, grupos y menú móvil añaden acciones.

| Flujo | Recorrido y clicks mínimos | Cambios de pantalla, decisiones y fricción | Simplificación propuesta |
|---|---|---|---|
| Noticia de fuente | Abrir Scrapers (1), buscar (2), seleccionar (3), preparar (4), revisar publicación (5), confirmar (6); revisar selección preparada | Puede resolverse en una sección. Pasar a Preparadas es opcional y añade navegación/selección. Editor estrecho y destinos al final | Bandeja de fuentes → editor amplio → revisión de destinos; mantener preparación y selección visible |
| Preparada | Abrir, seleccionar, editar, revisar y confirmar: 4 clicks base; guardar antes añade uno | Edición/selección mezcladas, larga lista; guardado y publicación son decisiones distintas | Lista con inspector/editor y estado de guardado; resultados en la pieza |
| Manual | Abrir, redactar, revisar, confirmar: 3 base; imagen agrega selector/elección | Cuerpo amplio pero título una línea; destinos aparte; revisión no garantiza texto final si se reescribe después | Editor de noticia, preview según capacidad real y explicación de versión aprobada |
| Video URL | Abrir Videos, pegar, procesar, esperar, editar, guardar si necesita preview nuevo, reproducir, publicar: 4–5 base | Todo en Videos; resultados requieren detalle técnico. Cambiar título implica render; caption solo no | Detalle de video con texto/preview, aviso de nueva preparación y resultados visibles |
| Video para descargar | Abrir, procesar, esperar, exportar, esperar, descargar: 4–5 base | Exportar y descargar están en zonas distintas; jobId como nombre | Preparar descarga con enlace en contexto, usando mecanismo actual |
| Redistribuir web | Abrir WordPress, importar opcional, buscar, compartir: 2–3 base | Destinos globales y fuerza de reenvío lejos de la fila | Publicadas → revisar destinos → compartir; mantener historial existente |
| Supervisar | Leer Resumen, Automatización/Notificaciones, incidente, comandos y detalle: 0–5 antes de resolver | Remoto, local y externo dispersos; alertas sin enlace de pieza | Atención → pieza → resultado → acción |
| Recuperar incertidumbre | Abrir detalle, verificar plataforma externa y decidir; variable | Retry genérico puede inducir a insistir sin verificar | Destino, hora y enlace, instrucción de verificación y acción permitida por backend |

Reducir cambios de contexto es más importante que minimizar clicks. No quitar revisión final necesaria. Un lote «procesar y publicar» debe distinguirse claramente de «solo procesar», conservando su capacidad deliberada. La edición de imágenes de preparadas no está resuelta en ArticleList; no inventar un paso existente de recorte o galería.

## 6. Problemas UX identificados

| ID / prioridad | Evidencia y superficie | Impacto | Solución posible y aceptación |
|---|---|---|---|
| UX01 P1 | C: draft de ManualNews, campos Videos y usePreparedDrafts en useState; App desmonta por tab | Pérdida de texto al navegar/recargar | Preservar entre secciones y avisar descarte. Definir si sobrevive recarga/dispositivo; no prometer persistencia compartida sin API |
| UX02 P1 | C: VideoJobCard usa TechnicalDetails para platform_results | Parcial o incierto invisible sin JSON | Filas por destino/página con motivo y enlace; éxitos visibles y preservados |
| UX03 P1 | C: Commands.open guarda objeto selected; refresh cambia items | Modal viejo y acciones desactualizadas | Guardar id y derivar versión actual; running→terminal actualiza modal y botones |
| UX04 P1 | C: Videos/lotes/WordPress llaman run directo; noticias usan revisión | Publicación accidental o destinos equivocados | Revisión contextual proporcional, preservando idempotencia y payload |
| UX05 P1 | C: Guardar texto sin dirty/busy específico; D: rerender_pending y 409 recientes | Doble guardado y espera opaca | Título guardado/en cola/preparando/listo; bloquear como backend; caption solo no promete render |
| UX06 P1 | C: computeOpsAlerts afirma que nada se prepara/publica si agente offline | Reintentos de trabajo aún activo | Informar pérdida de consulta y última señal; no inferir detención global |
| UX07 P1 | C: clearFailed incluye requires_attention; D: clear_jobs borró historial | Pérdida de contexto de revisión | Mantenimiento separado y alcance explícito; cambio de retención requiere decisión posterior |
| UX08 P1 | C: retry genérico para requires_attention | Confundir incierto con fallido y repetir envío | Mostrar qué verificar antes; no cambiar reservas/reintentos del backend |
| UX09 P2 | C: VideoJobCard inicializa title/caption de props solo al montar | Texto viejo frente a edición externa/bot | Reconciliar si no hay dirty; conflicto visible si lo hay; probar dos sesiones |
| UX10 P2 | C: títulos input en manual, tarjetas y videos | Títulos largos difíciles de leer/editar | Multilinea autoexpandible; contador; separar máximo técnico de recomendación editorial |
| UX11 P2 | C: ArticleList role checkbox con inputs y key basada en título/url e índice | Teclas de edición pueden seleccionar; remount al cambiar título | Selección separada e identidad estable; espacio/Enter en campo no cambia selección |
| UX12 P2 | C: ReviewModal muestra títulos/destinos, no pieza final; manual aiRewrite=true | Se aprueba algo distinto del resultado posible | Distinguir preparar de aprobar texto final. Si API redacta al publicar, declarar límite |
| UX13 P2 | C: X en defaults y selector; D: suspendido | Expectativas falsas | Mostrar destino deshabilitado y motivo; preservar histórico sin reactivarlo |
| UX14 P2 | C: filtro Commands omite parciales/inciertos/retry manual | Cuesta aislar lo que requiere atención | Filtros por necesidad humana, sin cambiar estados internos |
| UX15 P2 | C: arrays vacíos antes de carga; Audit sin busy; feed ausente | Desconocido parece cero problemas | Cargando/sin datos/no disponible/sin coincidencias separados |
| UX16 P2 | C: runtime/workers de navegador/R2/pipeline/Operations | Jerga y copy obsoleto | Lenguaje editorial, detalle técnico expandible |
| UX17 P2 | C: ArticleList sin editor de imagen; dropzone manual no muestra la imagen como preview | Revisión visual incompleta | Inspector real; elegir/reemplazar si API permite. Recorte necesita análisis separado |
| UX18 P2 | C: api.request sin AbortSignal/timeout propio | Esperas indeterminadas y errores poco orientados | Timeout de lectura/estado de sesión; nunca retry automático de publicación incierta |
| UX19 P2 | C: Settings sin catch/busy y error de eventos Commands se vuelve [] | Falla silenciosa o sin eventos aparente | Error local y recuperación de lectura; evitar setup repetido |
| UX20 P2 | C: snapshots solo envía cambios de hash | capturedAt no prueba último chequeo exitoso | Separar último cambio de última comprobación; dato nuevo puede requerir contrato |

No confundir problemas históricos corregidos con deficiencias vigentes. El render asíncrono ya está documentado como corregido; se audita cómo lo representa el frontend.

## 7. Problemas visuales y accesibilidad

C: color-scheme dark; fondo #100d14, superficies #1d1724/#251d2d, borde #3a2c46, violeta #9b5cff; botones y marca con degradados pink→purple. Esto confirma oscuridad/violeta como decisiones del panel. No demuestra por sí solo mala accesibilidad ni obliga a pasar a claro.

| Área | Evidencia | Impacto / propuesta | Prioridad |
|---|---|---|---|
| Tipografía | Labels 11 px, ayudas 10, cuerpo tarjeta 10, badges/eyebrows/headers 9, títulos 13 | Jerarquía editorial débil; probar edición 16–18 y metadatos 12–14, validando densidad | P2 |
| Contraste | Grupo nav #746a7b sobre sidebar oscura; blanco en degradado brillante | Medir pares y puntos del degradado; texto normal 4,5:1 y grande 3:1 como referencia de evaluación, sin declarar conformidad | P2 |
| Tarjetas | Card repetida; ArticleList tres columnas con campos largos; videos dos | Marcos y campos compiten; lista/inspector y editor amplio | P2 |
| Botones | General 38 px, auxiliares 27–30, sombras y degradados | Separar primario/secundario/mantenimiento; medir área táctil y espaciado real | P2 |
| Formularios | Field reusable, título input, textarea resize | Base útil, necesita tamaños por tarea y caption cómodo | P2 |
| Tablas | 11 px, headers 9, fila clicable | Lectura/teclado difíciles; botón de detalle accesible | P2 |
| Modales | Backdrop/section sin dialog, aria-modal, trap, Escape ni restauración explícitos | Riesgo en confirmación con teclado; resolver foco completo | P1 |
| Selección | PlatformChooser solo active sin aria-pressed; checkbox conteniendo editores | Estado no comunicado y conflicto de teclas | P2 |
| Estados | Badge texto+color y progresos existentes | Base positiva; no inventar porcentaje de espera ni ETA | P2 |
| Animación | Loader infinito, progreso/hover/transiciones; sin reduced-motion identificado | Respetar preferencia de movimiento reducido | P3 |
| Iconos | SVG simples propios, símbolos y HS | Reutilizar trazos, añadir nombres accesibles y logo real | P3 |

Responsive declarado: 1180/860/560, body mínimo 320, menú móvil, grillas a una columna, grupos adaptables, tablas con overflow y modales con scroll. Hay adaptación real; no afirmar que carece de responsive. Falta verificar teclado virtual, orientación, zoom 200 %, foco del menú, título largo, sticky alerts y carga real de tablas. Bajo 560 se oculta Actualizar vista; bajo 860 se oculta el indicador de agente: conservar alguna señal de frescura y recuperación.

## 8. Identidad de HolaSalta

> **[R2]** Completada en la sección 20 (tokens, contrastes medidos, tipografía y marca compacta).

El PNG local data/logo_HolaSalta.png se inspeccionó: palabra HolaSalta.com inclinada, blanco/fucsia y sombra gris. No coincide con el monograma HS construido con CSS. Hay logo cuadrado, Anton y recursos de marca en News y Manager.

Se leyó remotion/src/brand.ts solo como referencia:
- pink #ED1666; panel #2D2D2D; fade #141414;
- white #FFFFFF; light #F6F4F5; ink #1B1B1B;
- título Anton; UI Barlow; condensada Barlow Condensed.
- Recursos remotion/public/brand y remotion/public/fonts contienen esas familias y variantes de logo/web.

Manager conserva template JSON con Montserrat ExtraBold, título en mayúsculas, hasta seis líneas y fondo negro translúcido. Es un recurso presente, no prueba de que sea la plantilla activa para todos los videos. No se modificó ni ejecutó Remotion.

La [portada de HolaSalta](https://holasalta.com/) muestra Salta, Policiales, Nacionales, Deportes, Espectáculos, Internacionales, ¿Sabías que? y Columnas, además de servicios locales. Las categorías coinciden con opciones de manuales. Trasladar protagonismo de titular, imagen y categorías es más útil que copiar la portada.

Transferible a Ops: logo oficial adecuado al fondo, fucsia puntual, neutrales, lenguaje de redacción y tipografía operativa relacionada con Barlow. Anton para piezas previsualizadas o encabezados puntuales, no para cuerpos y tablas. El material periodístico debe ser protagonista, sin aplicar estética de placa a todos los contenedores.

Pendiente: feed reciente de Instagram, placas y tres videos de layouts actuales; variantes oficiales de logo para claro/oscuro; tipografía efectiva del sitio. No se verificó visualmente el feed ni todo el CSS público. No se deduce del sitio una paleta exacta ni una identidad uniforme sin esas muestras.

## 9. Arquitectura de información actual

```text
Acceso
└─ Ops
   ├─ Inicio: Resumen
   ├─ Contenido
   │  ├─ Scrapers → titulares → preparar → editar/publicar
   │  ├─ Preparadas → editar → guardar/publicar/limpiar
   │  ├─ Publicación manual → redactar → revisión
   │  ├─ WordPress → importar → compartir
   │  └─ Videos → URL/archivo/lote → tarjetas → publicar/exportar → descargas
   ├─ Operación
   │  ├─ Automatización → runtime + sesiones + jobs + Instagram
   │  ├─ Cola de trabajos → comandos remotos/eventos/retry
   │  ├─ Notificaciones
   │  └─ Auditoría
   └─ Cuenta: Seguridad
```

Ya existe agrupación contenido/operación. Persisten etiquetas que reflejan implementación y dos clases de trabajos. Instagram se esconde en Automatización. La repetición de editor entre Scrapers/Preparadas puede ser útil para completar el recorrido sin navegar; el problema es conservar contexto y texto al cambiar.

## 10. Propuesta de reorganización

> **[R2-CORR]** Revisada con datos de uso en la sección 21: cuatro destinos (Hoy, Videos, Noticias, Instagram) más «Más». La propuesta de Codex que sigue se conserva como referencia.

```mermaid
flowchart TD
  O[Inicio: pendientes y actividad] --> N[Noticias]
  O --> V[Videos]
  O --> P[Publicaciones]
  O --> A[Atención]
  N --> F[Fuentes]
  N --> B[En preparación y listas]
  N --> E[Editor / nueva noticia]
  V --> I[URL, archivo o lote]
  V --> D[Detalle: texto, preview y destinos]
  P --> H[Resultados y redistribución]
  A --> IG[Instagram: cola y revisión]
  A --> X[Fallos e incertidumbre]
  O --> S[Estado del sistema]
  S --> T[Comandos, trabajos y diagnóstico avanzado]
  S --> AU[Auditoría y administración]
```

Propuesta gradual: Noticias conserva Fuentes / En preparación / Listas y Nueva; Videos conserva lote, prueba WA, descarga y carga local; Publicaciones presenta registros existentes y redistribución, sin construir ni tocar archivo histórico; Atención reúne acceso a incidentes y revisión, sin fusionar estados o acciones diferentes.

Mapeo para no perder funciones:
- Scrapers y Preparadas → Noticias, manteniendo búsqueda/preparación/guardado.
- Manual → Nueva noticia, visible a operator restringido.
- WordPress → Publicaciones web y redistribución.
- Instagram cola/manual/reintentos → Atención, conservando tomar/devolver/confirmar.
- Grupos/conjuntos → selector compartido y administración contextual.
- Descargas/exportación → detalle de video.
- Comandos y trabajos locales → Estado del sistema, enlazados desde la pieza.
- Limpiar caché/trabajos/historial → mantenimiento avanzado con alcance explícito.
- Auditoría → administración; 2FA → cuenta.
- Notificaciones → Atención conservando leídas frente a resueltas.

Alternativa conservadora: mantener once tabs, renombrar y sumar detalle compartido; menor alcance, pero descubrimiento de IG sigue débil. Alternativa de bandeja única de piezas: gran continuidad, pero requiere correlación fiable entre news, comandos y jobs; no inventar identificadores o duplicar piezas. Preferir agrupación/contexto primero y validar bandeja única después.

## 11. Estados, lenguaje y alternativas visuales

### Representación operativa propuesta

Tres niveles: preparación de la pieza, ejecución del pedido, resultado por destino. Añadir frescura como señal independiente. No usar «Listo» para los tres.

| Situación de origen | Texto sugerido | Acción segura |
|---|---|---|
| created/title_required | Falta completar título / necesita revisión | Completar sin publicar |
| queued/claimed | En cola / pedido recibido | Esperar; última información visible |
| Espera de turno | Esperando turno para preparar el video | Sin fallo ni ETA inventados |
| Descarga | Descargando material | Ver etapa; no repetir |
| processing/render | Preparando video | Progreso si existe |
| rerender_pending | Título guardado; falta preparar nueva versión | Publicar cuando backend lo permita |
| ready | Listo para revisar | Ver texto y revisión del preview |
| publishing | Publicando | Resultado por destino en progreso |
| partial_success | Publicado parcialmente | Separar confirmados/fallidos/inciertos |
| completed | Pedido completado | Interpretar según tipo de pedido |
| completed_unverified/unverified | No pudimos confirmar la publicación | Verificar destino antes de reintentar |
| requires_attention | Necesita revisión | Motivo y verificación concreta |
| failed | No se pudo completar [etapa] | Recuperación autorizada por backend |
| Duplicado bloqueado | Ya estaba publicado / pedido repetido omitido | Enlace conocido, sin sugerir force |
| Éxito total y limpieza local | Publicado. Archivos locales eliminados automáticamente | Conservar texto/enlaces; no prometer republicar archivo inexistente |

No inferir limpieza de status ready; usar datos disponibles como cleanup_status y resultados efectivos. Facebook debe distinguir páginas si el payload ya lo hace. No se publicó y no se pudo confirmar son situaciones diferentes.

La UI ya compara preview_revision con render_revision antes de mostrar video: conservarlo y explicar espera de nueva versión. Guardar caption no renderiza; cambiar título sí. Se debe comunicar antes de solicitarlo. El envío incierto no se reintenta automáticamente. Éxito parcial no borra éxitos previos. Bloqueo de duplicados es protección, no siempre incidente operativo.

Lenguaje argentino consistente: Fuentes por Scrapers; Publicaciones web por WordPress para tarea cotidiana; Texto para redes por Caption; Vista previa por Preview; Preparar video por renderizar en acciones; Estado del sistema por runtime. Voseo: elegí, revisá, guardá, probá. Códigos técnicos en detalle.

Ejemplos: «Se publicó en Instagram. Facebook necesita revisión»; «El título se guardó. Estamos preparando una nueva versión»; «Cambiar solo el texto para redes no vuelve a preparar el video»; «No podemos consultar la PC. Los trabajos iniciados pueden continuar».

### Direcciones visuales sin decisión definitiva

| Alternativa | Tratamiento | Ventaja | Riesgo a validar |
|---|---|---|---|
| Redacción clara | Neutros claros, tinta, fucsia puntual, editor amplio | Lectura y protagonismo periodístico | Brillo/fatiga nocturna |
| Mesa audiovisual oscura | Grises neutros, preview protagonista, acento sobrio | Revisión de videos e imágenes | Lectura larga y contraste |
| Mixta por tarea | Chrome estable, editor claro, área audiovisual oscura | Ajuste a tareas distintas | Cambios de luminancia y consistencia |

Comparar con la misma noticia larga, video en rerender, parcial y alerta. No elegir a partir de un dashboard vacío.

### Referencias investigadas y aplicación concreta

- [Linear](https://linear.app/): jerarquía de espacios/listas/detalle. Propuesta: lista con detalle persistente; no copiar estética ni funciones de IA.
- [Ghost editor](https://ghost.org/help/using-the-editor/): foco en redactar y bloques de contenido. Propuesta: editor amplio, herramientas secundarias discretas; no obliga a biblioteca nueva.
- [Buffer Publish](https://buffer.com/publish): publicaciones organizadas por canales y planificación. Propuesta: selección y resultado de destinos en contexto; calendario condicionado a necesidad real.
- [Lightroom workspace](https://helpx.adobe.com/lightroom/web/get-set-up/learn-the-basics/tour-the-workspace.html): inspección de material y filtrado por tipo/selección. Propuesta: grilla para explorar y vista grande para revisar; no copiar estrellas ni funciones fotográficas.
- [Vercel deployments](https://vercel.com/docs/deployments): listado y detalle de ejecuciones. Propuesta: resumen operativo y acceso a etapa/eventos, sin convertir redacción en consola técnica.

Son patrones generales, no pruebas de eficiencia en Ops. No se contrataron servicios ni se proponen costos recurrentes.

## 12. Frontend y componentes reutilizables

Stack declarado: React/React DOM 19.1, TypeScript 5.8, Vite 7, CSS propio; Fastify 5/MySQL/Zod en servidor; Node >=22 <23; Esbuild, ESLint, Vitest/jsdom. Versiones de manifiesto, no comprobación de instalación. Sin router, framework visual ni gestor de estado externo declarado.

App concentra usuario/dashboard/comandos/avisos con hooks. Abundan any y normalizaciones. Web consulta cada 2 s con activos y 10 s sin ellos; notificaciones 60 s. Snapshots: salud/automatización 20 s; noticias/videos 30 s; cola IG 60 s; grupos 2 min; WordPress 10 min. Polling más rápido no hace fresco el dato local. Actualizar vista y Sincronizar estado son acciones distintas.

api.ts centraliza cookies/CSRF, endpoints, errores, mapa inflight y cargas. No se usaron cargas ni se propone tocar almacenamiento. prepared-drafts.ts usa overlays por identidad: conserva escritura durante snapshots y ediciones posteriores a guardar. Es una mejora que debe preservarse; no sustituir por copia de lista. No es persistencia durable ni control de concurrencia entre operadores.

| Base reutilizable | Evolución |
|---|---|
| Field/Empty/Badge/Card | Tokens, tamaños, accesibilidad; Card no debe dictar cada layout |
| ArticleList y extractores | Separar selección/lectura/edición; conservar normalización |
| prepared-drafts | Mantener identidad y overlays; definir continuidad |
| PlatformChooser/WhatsAppSelector | Estado accesible, grupos claros, capacidades suspendidas |
| ReviewModal | Foco/teclado, versión revisada y coherencia entre acciones |
| Progress/MiniProgressBar | Espera frente a avance conocido |
| ResultSummary/PublishPlatformSummary | No interpretar falta de error como confirmación; ampliar video/páginas |
| TechnicalDetails y redacción sensible | Diagnóstico secundario, nunca sustituto del resultado editorial |
| Notificaciones/InstagramQueue | Ciclo de incidente y toma/devolución/confirmación |

Duplicación comprobada por composición: destinos/grupos en varios flujos; wrappers de run/ID/progreso; normalización en App/content; backdrops de ventanas separados. Permite compartir presentación durante rediseño, sin refactorizar motores.

Rendimiento: inferencia a validar, no medición. Muchos artículos montan cuerpo completo y textareas; hasta 100 videos pueden pedir metadata. Polling global puede re-renderizar árboles grandes. Medir con volúmenes reales antes de agregar virtualización; considerar lista/inspector y paginación. No se justifican nuevas dependencias para CSS, copy y layout.

Existen pruebas de UI, borradores, manuales, estados, IG, uploads y retitle. No equivalen a E2E de operación real ni accesibilidad. No se ejecutaron suites porque no se modificó implementación.

## 13. Riesgos técnicos

1. P1: cambiar retry/deduplicación por simplificar. Conservar idempotency_key, reservas, localJobId, trace_id y forceResend solo expreso.
2. P1: traducir estados alterando semántica. Capa de presentación sin convertir incierto a fallido o parcial a éxito total.
3. P1: limpieza como organización visual. Puede borrar historial; separar mantenimiento y no cambiar retención sin decisión.
4. P1: preview anterior aprobado como actual. Mantener comparación de revisiones y bloqueos de rerender.
5. P1: borradores persistentes con texto sensible. Definir cuenta, retención y descarte; compartir entre dispositivos necesita soporte aprobado.
6. P2: roles. «Operador editorial» no equivale al role operator restringido; mantener permisos backend.
7. P2: ausente presentado como cero. No inferir salud global de agente o arrays vacíos.
8. P2: correlación incompleta y jobs reutilizados. Un video vuelve a terminar con mismo id; no deduplicar su nuevo resultado solo por id.
9. P2: referencias a trabajos eliminados. Explicar no disponible y actualizar lista; no repetir con objeto viejo.
10. P2: archivo purgado. Mantener resultados y explicar límites de descarga/republicación.

Solo frontend: tokens, tipografía, layouts, copy, navegación visual, resultados existentes y accesibilidad. Frontend con diseño de estado: borradores entre tabs, detalle vivo, reconciliación y URLs. Potencial contrato: borrador compartido, versión/ETag para concurrencia, última comprobación por fuente, correlación integral o preview final antes de publicar si no existe. Separar esos alcances.

## 14. Mejoras por impacto y dificultad

> **[R2]** Reordenada y ampliada en la sección 26.

| Orden | Mejora | Impacto | Dificultad relativa | Condición |
|---|---|---|---|---|
| 1 | Resultados de video por destino/página e incertidumbre | Muy alto | Media | Forma real de platform_results |
| 2 | Modal vivo, guardado/render explícitos y bloqueos | Muy alto | Baja–media | Preservar retitle reciente |
| 3 | Borradores entre tabs y aviso de descarte | Muy alto | Media | Definir alcance de persistencia |
| 4 | Revisión contextual de video/lote/redistribución | Alto | Media | Mantener capacidad de lote y payload |
| 5 | Salud/conexión, carga/vacío/error y copy | Alto | Baja | Frescura disponible, sin inventarla |
| 6 | Editor amplio, título multilinea y preview | Alto | Media | Escritorio/móvil y texto largo |
| 7 | Atención, acceso a IG y agrupación editorial | Alto | Media | Mantener roles y acciones |
| 8 | Tipografía, neutrales, logo, foco/modales | Alto | Media | Elegir dirección con tareas reales |
| 9 | Mantenimiento separado y alcance explícito | Alto | Baja–media | Sin cambio de retención |
| 10 | URL por sección y continuidad al volver | Medio | Media | Mantener enlace IG; no obliga a dependencia |
| 11 | Estudio observado o instrumentación mínima | Medio | Media | Aprovechar primero agregados existentes |
| 12 | Concurrencia/borradores entre dispositivos | Alto si hay varios | Alta | Necesidad humana y contrato aprobado |

## 15. Archivos de futura implementación

No son archivos modificados.

| Ruta en Ops | Motivo posible |
|---|---|
| apps/web/src/App.tsx | Shell, navegación, resumen, video, comandos, auditoría y seguridad |
| apps/web/src/content.tsx | Noticias/fuentes/WordPress y WA |
| apps/web/src/ui.tsx | Lista/editor, revisión, estados/resultados y foco |
| apps/web/src/styles.css | Tokens, tamaños y responsive |
| apps/web/src/prepared-drafts.ts | Continuidad/reconciliación manteniendo overlays |
| apps/web/src/manual-news.ts | Validación/modelo sin cambiar política editorial por accidente |
| apps/web/src/instagram-queue.tsx | Atención y enlaces de nota |
| apps/web/src/notifications.tsx | Carga/lectura/resolución y contexto |
| apps/web/src/api.ts | Lecturas, errores/abort y sesión; preservar CSRF |
| apps/web/src/linked-note.ts, command-result.ts | Compatibilidad de enlaces/resultados |
| tests/ui-content.test.ts, ui-alerts.test.ts, prepared-drafts.test.ts, manual-news.test.ts | Regresiones afectadas |
| tests/xvideo-retitle.test.ts, instagram-queue.test.ts, xvideo-upload.test.ts | Contratos/correcciones con fakes |
| packages/contracts/src/index.ts | Solo si se aprueba dato nuevo |
| apps/server/src/app.ts, repository.ts, mysql-repository.ts | Solo consulta/persistencia nueva aprobada |

Manager y News: sin cambios previstos para rediseño base; referencias de contrato y marca. No modificar Remotion, LVR, R2, almacenamiento, limpieza ni archivo histórico. No actualizar dependencias.

## 16. Información faltante y decisiones del operador

> **[R2]** Estado actualizado en las secciones 28 (decisiones D1–D14) y 29 (límites y cómo cerrarlos).

- Observar noticia manual desde texto recibido, selección de fuentes, cambio de título de video, descarga y recuperación de parcial.
- Confirmar número de personas/cuentas, uso de cuenta compartida y proporción escritorio/celular. No inferirlo del rol técnico.
- Definir guardar: sobrevivir cambio de tab, recarga, otro día o continuar en otro dispositivo.
- Acordar diferencia entre borrador y texto final cuando reescritura está activa. La revisión actual de títulos no equivale a aprobar un texto aún no generado.
- Decidir revisión del lote «procesar y publicar» sin quitar una capacidad posiblemente necesaria.
- Comparar claro/oscuro/mixto con las mismas tareas y piezas.
- Acordar cuáles avisos interrumpen y cuáles van a Atención; leído no equivale a resuelto.
- Definir presentación de X suspendido sin reactivarlo.
- Decidir a futuro el alcance de Limpiar trabajos frente al historial; esta auditoría no lo cambia.
- Obtener agregados MySQL y muestras gráficas recientes. No hace falta enviar credenciales al informe/chat.
- Validar accesibilidad y responsive con navegador real, incluyendo 320/390/768/1440 px, zoom y teclado; no se hicieron esas mediciones aquí.
- Confirmar soporte actual para editar imágenes, preview de texto reescrito y control de versión antes de especificar funciones nuevas.

### Criterios de aceptación del diseño posterior

El operador debe responder sin JSON: qué pieza es, qué versión edita, si se guardó, por qué espera, qué destino salió, qué resultado es incierto y cuál es la acción segura. Cambiar de sección no descarta texto sin aviso. Un título largo se edita completo en móvil. Un parcial conserva sus éxitos al recuperarse. Un video purgado conserva texto/enlaces y explica ausencia local. Los flujos funcionan con teclado/zoom y distinguen carga, ausencia y error.

### Límites del entregable

Inventario y auditoría estática del frontend completados para las superficies identificadas, con muestra operativa real y propuestas. No se completó validación visual autenticada, observación de sesiones humanas, análisis de visitas por pantalla, lectura de MySQL de Hostinger ni feed visual reciente de Instagram. No se inventan estadísticas para cubrir esos faltantes. La especificación de implementación para Claude Code debe redactarse después de resolver las decisiones anteriores.


---

# PARTE II — Revisión R2 (Claude, 12/12/2026)

Esta parte **agrega y corrige** la auditoría de Codex (Parte I, secciones 1–16). Nada de la Parte I se borró.
Convenciones de origen: **[CODEX]** hallazgo original; **[R2]** observación nueva de esta revisión; **[R2-CORR]**
corrección o precisión a Codex. Evidencia: **C** comprobado (código, registro o medición), **D** documentado,
**I** inferencia, **P** propuesta. Prioridad: P1 riesgo de publicación/pérdida/interpretación; P2 fricción importante;
P3 refinamiento.

Alcance respetado: solo lectura y diseño conceptual. No se implementó el rediseño, no se modificó código de la
aplicación, no se tocó producción, motores, Remotion, LVR, R2 ni archivos históricos, no se publicó nada y no se
agregaron dependencias. Lo único escrito en este repositorio son documentos, capturas, datos agregados y herramientas
de captura (carpeta `docs/ops-ux-audit/`).

## 17. Qué cambió respecto de la Parte I

### 17.1 Límites de Codex que R2 pudo cerrar, y los que no

| Límite declarado por Codex | Estado en R2 |
|---|---|
| Sin capturas ni prueba responsive | **Cerrado con salvedad**: 56 capturas y mediciones en 390/768/1440 de la interfaz real con **datos ficticios** (`INVENTARIO_CAPTURAS.md`). No son del sitio autenticado ni de un celular físico |
| Sin análisis de uso por tipo de operación | **Cerrado en gran parte**: bitácora del agente de FERNANDO, 53 días (20/10–11/12), 2.653 pedidos (sección 18). Sigue sin ser navegación por pantalla |
| Sin MySQL de Hostinger | **Parcialmente cerrado en la sección 30** (lectura autenticada de los últimos 500 pedidos y auditoría). MySQL directo sigue sin leerse: FERNANDO no guarda credenciales de MySQL (solo las del agente) y entrar al panel exige contraseña + 2FA, que Claude no ingresa. Se dejó `datos/consultas_mysql_solo_lectura.sql` con 10 consultas de agregados para correr en phpMyAdmin |
| Sin feed de Instagram ni placas recientes | **No cerrado**: sin acceso a Instagram ni a Chrome. Se revisaron los recursos de marca del repositorio de News (sección 20) |
| Sin sesiones observadas | **No cerrado** (requiere al operador; protocolo en 29) |
| Dispositivo móvil | **No se puede medir con los datos actuales**: ni `sessions` ni `audit_log` guardan user-agent ni IP (C: migraciones y servidor). Ver 18.5 |

### 17.2 Correcciones y precisiones a la Parte I

| Ref. | Parte I decía | R2 |
|---|---|---|
| [R2-CORR] §1/§4 | Uso solo por 361 registros del monitor (2–12/12) | Se amplía a 53 días con otra fuente (bitácora del agente). Ambas coinciden en que **Videos pesa más** que el resto. La bitácora cuenta **pedidos creados desde el panel/API** y no distingue persona ni dispositivo |
| [R2-CORR] §7 responsive | "No afirmar que carece de responsive" | **Confirmado**: 0 desbordes horizontales de página en las 33 combinaciones sección×ancho. Lo que falla en móvil no es que "se rompa" sino la **ergonomía** (secciones 19–23) |
| [R2-CORR] UX13 (X) | X en defaults y selector | **Verificado visualmente**: X viene marcada de fábrica y figura en la confirmación final (`m03`, `m04`) |
| [R2-CORR] UX15 | Ausencia presentada como cero | Se agrega un caso **concreto y más serio** (R2-01): el detalle de un pedido de publicación de video muestra "Pendiente" en cada destino aunque el estado sea éxito parcial |
| [R2-CORR] §7 modales | Sin `role=dialog`, `aria-modal`, Escape | **Verificado en ejecución**: no hay `role`, `aria-modal`, y la tecla Escape **no cierra** la confirmación final |
| [R2-CORR] §7 tipografía | Labels 11, ayudas 10, tarjetas 10, badges 9 | **Medido**: los campos de texto de Manual y Videos son de **11 px** y los de edición en Preparadas de **10–12 px**. Más de la mitad de los textos visibles en móvil son menores de 12 px (sección 19) |
| [R2-CORR] §10 Instagram | "Instagram se esconde en Automatización" | Con datos: Instagram es **17,2 % de todos los pedidos** y **35 % de los de la última semana**. Pasa de "escondido" a candidato de primer nivel (sección 21) |
| [R2-CORR] §8 identidad | "El violeta no reproduce el logo real" | Se concreta con tokens, contrastes medidos y un uso de cada tipografía (sección 20). El rosa del panel es `#ff2d8d`, el de la marca `#ED1666` |
| Ratifica [CODEX] | UX01–UX20 | Ninguna quedó refutada. R2 reconfirmó por ejecución UX02/UX04/UX13/UX15 y el §7 de modales; el resto sigue siendo lectura de código |

## 18. Uso real ampliado

### 18.1 Fuentes y cómo leerlas

| Fuente (lectura, sin modificar) | Qué contiene | Qué NO prueba |
|---|---|---|
| `Ops/agent-state/agent.stdout.log(.history)` | Cada pedido que el agente **reclamó** (`claimed <id> (<tipo>)`) del 20/10 al 11/12, 53 días con actividad, hora local de Argentina | Quién lo pidió, desde qué dispositivo, ni el resultado de negocio (solo "completed" del pedido). Los fallos se ven en otras fuentes |
| `Ops/agent-state/agent.stderr.log.history` | 14.749 líneas de errores del agente (red hacia Hostinger) | Duración de cada corte |
| `Ops/agent-state/monitor-state.json`, `incidents.json` | Ver Parte I §4 | — |
| `Scrapping_HolaSalta/data/autopub_v2.sqlite3` (abierta `mode=ro`) | Tabla `publications` del registro común: lo **automático** | Acciones humanas; el registro de WordPress/Facebook empieza el 7/12 |
| `ARQUITECTURA.md` §7 | 136 comandos fallidos desde el 22/10, clasificados | Es una cifra documentada del 11/12, no recontada |

Una cuenta suele crear varios pedidos por acción (ej.: un lote genera `xvideo.batch.create` y sus hijos corren
dentro). **Un pedido no es una acción humana ni una pieza**. 2.653 reclamos corresponden a 2.617 pedidos distintos (36
reclamos repetidos por reintentos). Las tablas de 18.2 cuentan **reclamos**. 2.489 figuran "completed" en la bitácora del agente; los ~128 restantes (≈5 %)
coinciden en orden de magnitud con los 136 fallidos documentados el 11/12 (cortes de fecha distintos: no se afirma
identidad).

Datos crudos agregados: `datos/uso_por_tipo_comando.csv`, `datos/uso_semanal_por_grupo.csv`,
`datos/uso_por_hora_argentina.csv`.

### 18.2 Qué hace el operador (53 días, 2.653 pedidos)

| Grupo | Pedidos | % | Tipos principales |
|---|---:|---:|---|
| **Videos** | 1.043 | 39,3 | lote `batch.create` 521, publicar 182, **cambiar título/caption 162**, subir archivo 139, publicar lote 36, prueba WA 1, URL suelta **2** |
| Noticias: publicar | 518 | 19,5 | `news.publish` 515 |
| Instagram: pendientes | 397 | 15,0 | `pending.delete` 397 |
| Limpieza | 302 | 11,4 | `xvideo.clear_jobs` 89, `scraper.clear` 66, `news.clear_cache` 54, `publish.clear` 53, `automation.jobs.clear` 28, `xvideo.clear_cache` 12 |
| Fuentes (buscar/preparar) | 268 | 10,1 | `scraper.all.titles` 88, `all.details` 71, `titles` 64, `details` 45 |
| Instagram: manual | 60 | 2,3 | `instagram.manual` (tomar/publicada/devolver) |
| Automatización | 29 | 1,1 | iniciar 15, reiniciar 13, cancelar 1 |
| Redistribuir web | 28 | 1,1 | `wordpress.share` |
| Importar de WordPress | 8 | 0,3 | `news.load_wordpress` |

### 18.3 Cómo cambió el trabajo (pedidos por semana, lunes de inicio)

| Semana | Videos | Noticias: publicar | Instagram (pend.+manual) | Fuentes | Limpieza | Total |
|---|---:|---:|---:|---:|---:|---:|
| 19/10 | 81 | 82 | 76 | 47 | 62 | 364 |
| 26/10 | 95 | 130 | 96 | 79 | 79 | 482 |
| 2/11 | 171 | 120 | 114 | 71 | 58 | 560 |
| 9/11 | 174 | 89 | 73 | 35 | 50 | 427 |
| 16/11 | 117 | 65 | 22 | 11 | 22 | 245 |
| 23/11 | 141 | 20 | 15 | 18 | 19 | 217 |
| 30/11 | 172 | 4 | 0 | 3 | 6 | 185 |
| 7/12 (5 días) | 92 | 8 | 61 | 4 | 6 | 173 |

Lectura **[R2, I]**: desde fines de noviembre el trabajo humano en Ops pasó de **noticias, fuentes e Instagram a
Videos**; en diciembre reaparece Instagram, ahora como `instagram.manual` (60 pedidos en una semana). La coincidencia
con la cadena automática de News y con V4 es temporal, no probada como causa. Implicación de diseño: **un rediseño
organizado alrededor de "buscar y preparar noticias" sirve a lo que se hacía en octubre, no a lo que se hace hoy**.
Pero nada de lo poco usado se elimina (sección 25): la automatización puede fallar y el operador volver a mandar.

### 18.4 Rutinas y horarios (hora de Argentina, 2.653 pedidos)

- **Mañana 8–10 h: 600 pedidos (22,6 %)**; **noche 20–23 h: 712 (26,8 %)**; **madrugada 0–3 h: 364 (13,7 %)**; el
  mínimo es 4–6 h. Hay un tercer pico a las 14 h (178).
- **Fin de semana: 429 pedidos (16,2 %)**. Miércoles y viernes son los días más cargados.
- **[I]** El uso nocturno prolongado respalda la preferencia por interfaz oscura y la necesidad de lectura sin
  brillo; no demuestra el dispositivo. Los lotes pueden ser pedidos de noche para correr solos.

### 18.5 Lo que dicen los datos sobre el diseño

1. **La edición de texto de videos es parte central del flujo, no una excepción**: 162 cambios de título/caption por
   182 publicaciones (0,9 por publicación). De los pedidos únicos de cambio, 117 de 157 figuran completados; los problemas de espera/`fetch failed`
   están **documentados y corregidos el 12/12** (§5 de ARQUITECTURA), por lo que esa tasa histórica no debe leerse
   como el estado actual.
2. **Hay tres formularios de alta para una misma tarea y uno solo se usa de verdad**: lote 521 pedidos, archivo 139,
   URL suelta 2. El formulario "Procesar URL" casi no se usa; el operador pega URL en el lote. Se ve en `m05`/`390-06-videos`.
3. **La limpieza es 1 de cada 9 pedidos**, repartida en **6 comandos en 4 pantallas** (Scrapers, Preparadas, Videos,
   Automatización) con tres ámbitos distintos (lista de trabajo, historial, caché). Es una señal de que las listas se
   ensucian y el operador las "resetea" a mano. No justifica tocar retención ni historial (decisión del operador).
4. **Borrar pendientes de Instagram de a uno fue muy frecuente en octubre–noviembre** (397, casi todos antes del 16/11)
   y desapareció. No prioriza una acción masiva; sí confirma que el modo "manual de Instagram" vuelve a importar.
5. **Reiniciar la automatización se usa** (28 arranques/reinicios en 53 días, uno cada ~2 días). Hoy es un botón de
   "Acciones rápidas" junto a tareas editoriales (`m01`): debe seguir accesible, con confirmación y fuera del camino editorial.
6. **Dispositivo: sin datos.** El servidor no guarda user-agent ni IP (C), así que "usás Ops desde el celular y la
   computadora" es una **declaración del operador**, no medible hoy. Dos vías sin código: (a) estadísticas/registros de
   acceso de hPanel de Hostinger (agregan agentes de usuario) y (b) observar 3–5 sesiones. Instrumentar el
   user-agent exigiría un cambio de servidor y una decisión de privacidad.

### 18.6 Lo automático frente a lo humano

El registro común de News (`publications`, solo lectura) muestra lo que sale **sin intervención del panel**:

| Destino | Registros completados | Desde |
|---|---:|---|
| Historias de Instagram | 701 | 9/11 |
| Reels de Instagram | 420 | 9/11 |
| Videos de WhatsApp | 422 | 16/11 |
| Facebook (dos páginas) | 469 + 469 | 7/12 (inicio del registro común para notas) |
| WordPress | 224 | 7/12 |
| Videos de Facebook / Instagram | 13 / 8 | 7/12 |

Reels, historias y videos de WhatsApp suman unos 85–170 por semana y por tipo en semanas completas, **por cadena automática**. El panel está para
intervenir sobre una cadena que corre sola: corregir, publicar a mano lo retenido, recuperar fallos y sumar videos
que el operador elige. Eso sustenta la propuesta de que la **pantalla de inicio sea "qué necesita mi atención"**
(sección 21) y no un panel de accesos directos.

### 18.7 Errores y conectividad

- **[R2, C]** El agente registró en `stderr` ~1.770 consultas fallidas a la cola (978 `fetch failed` + 792
  `timeout`), ~540 latidos fallidos y **294 respuestas `403 Forbidden` en HTML** desde el
  alojamiento (no JSON de la API). Son líneas de log, no episodios ni minutos.
- **Consecuencia de diseño**: el estado "Agente desconectado" será frecuente y transitorio; UX06 sube de importancia:
  no afirmar que "nada se prepara ni se publica" sino "no podemos consultar la PC (última señal hace X); lo ya iniciado
  puede seguir". Coincide con el pendiente 11 de ARQUITECTURA (cortes de red con Hostinger).
- Del monitor (Parte I §4): 15 publicaciones de video parciales + 9 fallidas de 23; 10 de 16 publicaciones de
  noticias parciales. Reafirma la prioridad de resultados por destino.

## 19. Auditoría visual y móvil real (R2)

Método y límites: `INVENTARIO_CAPTURAS.md`. Mediciones en `datos/metrics.json`, `interaction.json`, `interaction2.json`.

### 19.1 Mediciones objetivas (390 px)

| Sección | Alto de página | Interactivos | Menores de 44 px (alto o ancho) | Texto visible menor de 12 px | Desborde de página |
|---|---:|---:|---:|---:|---|
| Resumen | 1.989 | 21 | 16 | 92 de 131 | No (tabla con scroll interno) |
| Scrapers | 2.963 | 34 | 34 (13 con menos de 32 px de alto) | 51 de 85 | No |
| Preparadas | 5.214 | 67 | 47 (19 < 32 px) | 71 de 111 | No |
| Manual | 1.943 | 30 | 22 | 30 de 68 | No |
| WordPress | 1.284 | 26 | 18 | 26 de 64 | No |
| Videos | 4.689 | 77 | 65 | 62 de 125 | No |
| Automatización | 2.424 | 24 | 24 | 91 de 133 | No (tablas) |
| Cola de trabajos | 1.503 | 17 | 16 | 82 de 108 | No (tabla) |
| Notificaciones | 844 | 19 | 19 | 19 de 49 | No |
| Auditoría | 1.051 | 15 | 15 | 78 de 100 | No |
| Seguridad | 844 | 15 | 15 | 20 de 45 | No |

44 px es una referencia de uso táctil cómodo, no un criterio de conformidad (WCAG 2.2 AA pide 24 px mínimo). Los
valores de 768 y 1440 son casi iguales (el diseño no cambia de comportamiento entre tablet y celular).

### 19.2 Hallazgos nuevos [R2]

| ID | Prio. | Evidencia | Hallazgo e impacto | Mejora conceptual |
|---|---|---|---|---|
| R2-01 | **P1** | C: `executors.ts` `publishVideo` devuelve el job completo como `result`; `PublishPlatformSummary` lee `result.summary[plataforma]` y, si falta, muestra "Pendiente". Captura `m11`, `d04` (con forma de job ficticia) | En el detalle de un pedido de **publicar video**, **cada destino aparece "Pendiente"** aunque el pedido sea "Éxito parcial"; además "Queued 0 %", "Job Id" y "Platform Results: 3 propiedades" en inglés. Un parcial se lee como "no salió nada" | Resultado por destino con datos del job (`platform_results`); sin dato → "Sin información", nunca "Pendiente". **Frontend** si el job trae la forma esperada; verificar con un `platform_results` real |
| R2-02 | **P1** | C: ejecución: Escape no cierra, sin `role=dialog` (`m04`) | La confirmación final de publicar no se maneja con teclado ni lector de pantalla | Hoja modal accesible (foco, Escape, cierre por fondo, retorno de foco). Frontend |
| R2-03 | P2 | C: campos de 11 px (Manual, Videos) y 10–12 px (Preparadas) | Se edita todo en letra diminuta; en iOS Safari un campo menor de 16 px hace **zoom automático** al enfocarlo [I: comportamiento conocido, no probado acá] | Campos de 16 px en móvil; metadatos mínimo 12–13 px. Frontend |
| R2-04 | P2 | C: `m06`, `m07`, `interaction.json` | Título de video = input de **una línea**: un título de 181 caracteres muestra ~29 % (276 de 955 px). Caption = 4 filas / 82 px (16 % de la pantalla con teclado). El botón "Guardar texto" queda fuera de vista | Título multilínea autoexpandible; editor de caption a pantalla completa con "Listo". Frontend |
| R2-05 | P2 | C: `.alert`/`.ops-alert-stack` sticky `top:74px`, fondo `rgba(255,202,92,.12)` (`d03`, `m06`) | El aviso fijo es **translúcido y se superpone al contenido**: tapa botones en escritorio (`d03`) y el preview con teclado abierto (`m06`) | Avisos no superpuestos: una franja colapsable de una línea con contador, fondo opaco. Frontend |
| R2-06 | P2 | C: `interaction2.json` (390) | **El contenido principal queda lejos**: en Preparadas la primera noticia empieza en y=1.430 (1,7 pantallas) tras la elección de destinos; en Videos la primera tarjeta en y=1.989 (2,4 pantallas) y su botón **Publicar en y=2.721 (3,2 pantallas)** tras tres formularios de alta; en Manual el botón de revisión en y=1.786 | Lista primero, acciones de alta en una hoja; destinos dentro de la confirmación. Frontend |
| R2-07 | **P1** (ver R2-16) | C: `m03`, `m04`; sección 30: X falló en 25 de 25 pedidos | X (suspendido) marcado por defecto y listado en "5 destinos" de la confirmación | Destino visible pero deshabilitado con motivo ("Pausado por decisión operativa"); sin marcar. Frontend (conserva histórico) |
| R2-08 | P2 | C: no hay navegación inferior; menú lateral oculto (`left:-304`); botones del menú de 41 px | Todo cambio de sección exige abrir la hamburguesa y llegar arriba; ninguna acción frecuente a un toque | Navegación inferior (sección 21–23). Frontend |
| R2-09 | P2 | C: 0 reglas `:focus-visible`, 0 `prefers-reduced-motion`, 0 `safe-area-inset`; `theme-color` `#07111f` ≠ fondo `#100d14` | Sin indicador de foco propio; en teléfonos con barra/gestos inferior los controles pueden quedar tapados; el color de la barra del navegador no coincide | Tokens de foco, movimiento reducido, `env(safe-area-inset-*)`, `theme-color` de marca. Frontend |
| R2-10 | P3 | C: `font-family: Inter…` sin `@font-face` | La fuente declarada no se entrega con el sitio: cada dispositivo cae a su fuente del sistema. Barlow/Anton no están en Ops | Tipografía propia autoalojada (licencia OFL en `remotion/public/fonts`). Frontend, copiando archivos de fuente sin tocar Remotion |
| R2-11 | P2 | C: 72 elementos pasan el borde derecho en Resumen y Cola a 390 px | Las tablas se desplazan de lado dentro de su contenedor: leíble pero ineficiente | Filas como tarjetas en móvil (pieza, estado, hora, acción). Frontend |
| R2-12 | P2 | C: `m01`: "Reiniciar runtime" junto a acciones editoriales | Una acción de mantenimiento a un toque, sin confirmación visible, al lado de "Buscar noticias" | Moverla a Estado del sistema con confirmación. Frontend |
| R2-13 | P2 | C: 6 comandos de limpieza en 4 pantallas | Limpieza dispersa, con alcances distintos y sin explicación de qué se conserva | "Mantenimiento" único con alcance explícito. Frontend; **la retención no cambia sin decisión** |
| R2-14 | P3 | C: `index.html` (`theme-color`), sin `manifest` | Ops no se puede instalar como app en el celular (pantalla completa, ícono propio) | PWA mínima: `manifest.webmanifest` + íconos; sin service worker ni offline. Frontend estático; decisión del operador |
| R2-15 | **Positivo** | C: 33 combinaciones sin desborde de página; `mobile-menu`, grillas a una columna | La base responsive existe y no hay que "arreglar rotos" sino reorganizar | Conservar puntos de corte y la lógica de grillas |

### 19.3 Qué mirar en el celular físico (pendiente)

Teclado virtual real (la ventana recortada solo lo aproxima), zoom automático de iOS, barra de navegador que aparece y
desaparece, gesto "atrás" dentro de modales, subida de archivo desde galería, reproducción de video vertical a pantalla
completa y descarga de un video exportado. Con el celular del operador se pueden validar en 15 minutos.

## 20. Identidad visual: punto de partida definitivo

Dirección acordada: **oscura, superficies neutras, fucsia de HolaSalta como acento, mobile-first, sin estética de
tablero genérico ni de herramienta de IA.**

### 20.1 Recursos reales revisados

- `remotion/public/brand/`: `logo_HolaSalta.png` (922×138, **transparente**, rótulo manuscrito fucsia con sombra gris
  y contorno blanco), `www_white.png` y `social_white.png` (blancos, transparentes), `www.HolaSalta.com.png`
  (franja fucsia 1080×100) y `logo_cuadrado.png` (**tres fichas: rosa `#F06277`, turquesa `#5CC6D0`, amarillo `#FFF688`**).
  Capturado sobre `#141414`: `capturas/marca/logos_sobre_oscuro.png` → el rótulo y los blancos **se ven bien sobre fondo oscuro**.
- `remotion/src/brand.ts`: fucsia `#ED1666`, panel `#2D2D2D`, fondo `#141414`, blanco `#FFFFFF`, claro `#F6F4F5`,
  tinta `#1B1B1B`; fuentes Anton (títulos), Barlow (UI) y Barlow Condensed. Licencia OFL incluida.
- Portada de holasalta.com (Parte I §8): categorías y jerarquía de titulares. La tipografía efectiva del sitio **no
  se pudo determinar** (tema de WordPress; el HTML no declara una fuente propia que se haya identificado).
- **No revisado**: feed reciente de Instagram y placas publicadas (sin acceso). Se recomienda que el operador pase 4–6
  capturas de placas y un fotograma de cada layout de reel para cerrar este punto antes del prototipo.

### 20.2 Tokens propuestos (punto de partida, no aprobados)

| Token | Valor | Uso | Contraste medido |
|---|---|---|---|
| `--bg` | `#141414` | Fondo (el `fade` de la marca) | — |
| `--surface-1` / `-2` / `-3` | `#1B1B1B` / `#242424` / `#2D2D2D` | Superficies; `#2D2D2D` es el panel de la marca | — |
| `--line` | `#3A3A3A` / `#2A2A2A` | Bordes | — |
| `--text` | `#F6F4F5` | Texto principal | 16,8 : 1 sobre `#141414` |
| `--muted` | `#A8A3A6` | Texto secundario | 6,7 : 1 sobre `#1E1E1E`; 4,8 : 1 sobre `#2D2D2D` con `#9C9799` |
| `--brand` | `#ED1666` | **Relleno** de la acción primaria, estado activo, foco | Blanco sobre `#ED1666` = **4,28 : 1** (solo texto grande/negrita ≥ 18,7 px). Con `#E3105F`: 4,66 : 1 (texto normal) |
| `--brand-text` | `#FF4D8D` | Fucsia como **texto** pequeño sobre oscuro | 5,9 : 1 sobre `#141414`. `#ED1666` como texto da 4,3 : 1: no usar para texto chico |
| `--info` | `#5CC6D0` (turquesa de la ficha) | "En curso", información | 9,2 : 1 |
| `--ok` / `--warn` / `--bad` | `#37D49A` / `#FFCA5C` / `#FF667D` | Estados (ya existentes; se conservan) | 9,7 / 12,2 / 6,5 : 1 |

Reglas: **una sola acción fucsia por pantalla**; sin degradados fucsia→violeta; el violeta del panel actual
(`#9b5cff`) desaparece; el rosa del panel actual (`#ff2d8d`) se reemplaza por el de marca; estado = texto + ícono + color
(nunca solo color); el amarillo de la ficha se reserva para marca, no para "advertencia".

### 20.3 Tipografía

| Familia | Dónde | Dónde NO |
|---|---|---|
| **Barlow** (Medium/SemiBold/Bold) | Todo texto de interfaz y de lectura: 16 px campos y cuerpo; 14 px listas; 12–13 px metadatos | — |
| **Barlow Condensed** (SemiBold/Bold) | Números, etiquetas de estado, encabezados de sección y navegación inferior (rótulos cortos) | Párrafos |
| **Anton** | Momentos de marca: título de pantalla ≥ 24 px en mayúsculas, vacíos ilustrados, y la **vista previa de la placa** de una pieza | Tablas, botones, captions, campos de edición, texto que alguien deba corregir |
| Rótulo manuscrito (logo) | Cabecera: ancho mínimo ~120 px (≈18 px de alto); versión compacta pendiente | Como texto |

Pesos y tamaño: 6 archivos TTF de ~104–110 KB y Anton 158 KB (≈0,8 MB sin comprimir). Autoalojar copia de los archivos
OFL; costo $0; no toca las plantillas de Remotion. **Decisión D5**: confirmar el costo de carga en datos móviles (subconjunto
latino en WOFF2 reduce mucho; requiere una herramienta de conversión, no una dependencia de ejecución).

### 20.4 Marca compacta (ítem abierto)

El rótulo "HolaSalta.com" es horizontal y largo; en un teléfono ocupa casi un tercio del ancho. `logo_cuadrado.png` son
tres fichas de color, no una marca reconocible por sí sola. El monograma "HS" actual del panel **no existe en la
marca**. **Decisión D4**: qué marca compacta usar para el ícono de la app, la pestaña y la barra (ej.: una "H" del
rótulo, o las tres fichas). No inventar un logo sin aprobación.

### 20.5 Qué hace propio a HolaSalta (y no genérico)

1. Voz de redacción: títulos en voseo argentino, lenguaje periodístico ("Salió en Instagram. Facebook necesita
   revisión"), sin jerga de motores.
2. La pieza como protagonista: titular, imagen/preview vertical y categoría (Salta, Policiales, Nacionales,
   Deportes, Espectáculos, Internacionales, ¿Sabías que?, Columnas) como etiquetas de color sobrio.
3. Fucsia como señal de decisión humana ("tu acción"), no como decoración.
4. Placa y preview con el tratamiento real de las piezas (Anton, panel `#2D2D2D`, franja fucsia) dentro del
   editor: lo que se edita se ve como saldrá.
5. Sin tarjetas por todos lados: listas planas con separadores y un único contenedor elevado por pantalla.

## 21. Navegación revisada

### 21.1 Veredicto sobre la propuesta de Codex

Codex propuso 7 destinos (Inicio, Noticias, Videos, Publicaciones, Atención, Estado del sistema, Configuración). Con
los datos de uso **no es la mejor organización para el celular**: tiene demasiados destinos para una barra inferior,
separa "Publicaciones" de "Noticias" y "Atención" de "Inicio", y no tiene lugar para Instagram, que hoy es 17 % del
trabajo. Se conserva su idea central (agrupar por tarea y sacar lo técnico del camino) con esta variante.

### 21.2 Propuesta R2 (cuatro destinos + Más)

| Destino | Contenido | Reemplaza (hoy) |
|---|---|---|
| **Hoy** | "Necesita tu atención" (publicaciones parciales o inciertas, pendientes/cola de Instagram, título faltante, incidentes abiertos), "En curso" (trabajos vivos con etapa) y "Últimos resultados" por pieza; accesos "Nuevo video" y "Nueva noticia" | Resumen, Notificaciones (activas), parte de Automatización y Cola |
| **Videos** | Lista de piezas por estado → detalle (preview, título, caption, destinos, resultados, descarga); hoja "Nuevo" (pegar links / subir archivo / lote) | Videos, Descargas |
| **Noticias** | Segmentos: *Preparadas* · *Fuentes* · *Nueva* · *Publicadas* (WordPress y redistribución) | Scrapers, Preparadas, Manual, WordPress |
| **Instagram** | Cola de publicación manual (tomar / copiar texto / descargar placas / ya la publiqué / devolver) y pendientes | Cola IG y Pendientes IG dentro de Automatización |
| **Más** | Estado del sistema (comandos, trabajos, runtime, reiniciar con confirmación), Notificaciones (historial), Mantenimiento (limpieza con alcance), Auditoría, Cuenta y seguridad | Automatización (técnico), Cola de trabajos, Auditoría, Seguridad, botones de limpieza |

Escritorio: barra lateral con los mismos destinos y, al pie, Estado del sistema / Auditoría / Cuenta; indicador de
conexión siempre visible. **Instagram como destino propio es una hipótesis [I]**: la publicación manual probablemente
se hace con la app de Instagram del celular (se copia texto y se bajan las placas). **D2**: confirmar que ese flujo es
desde el celular; si no, Instagram pasa a ser un bloque de "Hoy" y quedan tres destinos + Más.

### 21.3 Mapa de equivalencias (nada se pierde)

| Hoy | Dónde queda |
|---|---|
| Resumen | Hoy |
| Scrapers | Noticias › Fuentes |
| Preparadas | Noticias › Preparadas |
| Publicación manual | Noticias › Nueva (visible al rol `operator`) |
| WordPress (importar, buscar, compartir) | Noticias › Publicadas |
| Videos (alta, lote, tarjetas, prueba WA, publicar, R2) | Videos (hoja Nuevo + detalle) |
| Descargas | Videos › detalle (exportar y descargar juntos) |
| Automatización (runtime, sesiones, trabajos) | Más › Estado del sistema |
| Automatización (cola IG, pendientes) | Instagram |
| Cola de trabajos | Más › Estado del sistema › Comandos; también enlazada desde cada pieza |
| Notificaciones | Hoy (activas) y Más › Notificaciones (historial) |
| Auditoría | Más › Auditoría |
| Seguridad | Más › Cuenta |
| Grupos y conjuntos de WhatsApp | Selector de destinos (hoja de publicación) con administración dentro |
| Limpiar caché/trabajos/historial (6 comandos) | Más › Mantenimiento |

## 22. Flujos prioritarios (ordenados por uso real)

Conteo de toques en 390 px, sin escribir ni esperar. "Hoy" = estado actual medido; "Propuesto" = objetivo conceptual.

| # | Flujo | Base de uso | Hoy | Propuesto |
|---|---|---|---|---|
| F1 | **Video: pegar links → revisar → publicar** | 39 % de los pedidos | Abrir menú, Videos, scroll ~2,4 pantallas hasta la primera tarjeta, ~3,2 hasta Publicar; destinos y grupos arriba, lejos del botón | Videos → **Nuevo** (hoja con campo de links y botón "Pegar") → el trabajo aparece en la lista con progreso → tocar → detalle → **Publicar…** (hoja de destinos) → confirmar. 5 toques |
| F2 | **Cambiar título o caption de un video** | 162 pedidos / 182 publicaciones | Campos de una línea y 82 px; guardar sin estado; el título implica render | Detalle con título multilínea, caption en editor completo, indicador *Sin guardar / Guardado / Preparando nueva versión (solo el título)* y bloqueo de publicar hasta que esté listo |
| F3 | **Instagram manual** | 60 pedidos en la última semana | Dentro de Automatización | Instagram → tomar → copiar texto / descargar placas → abrir Instagram → "Ya la publiqué" o "Devolver" |
| F4 | **Publicar una noticia preparada** | 19 % histórico, hoy bajo | Destinos arriba, noticias a 1,7 pantallas | Lista de preparadas → editor → Publicar… (hoja de destinos y resumen por destino) |
| F5 | **Recuperar un parcial/incierto** | 15 parciales + 25 fallidos en la muestra del monitor | Cola → modal → destinos en "Pendiente" (R2-01) | Hoy → pieza → resultado por destino → qué verificar → acción permitida |
| F6 | Nueva noticia manual | Bajo | Formulario largo, título de una línea | Editor completo con borrador local |
| F7 | Supervisar / reiniciar | 1 % | Resumen/Automatización | Más › Estado del sistema |
| F8 | Descargar un video | Bajo | Exportar y descargar en lugares separados | En el detalle del video |

## 23. Experiencia móvil: patrones recomendados y cómo cambian en escritorio

| Necesidad (pedida) | Móvil (primero) | Escritorio |
|---|---|---|
| Navegación inferior | 4 destinos + Más, 56 px + safe-area, rótulos en Barlow Condensed | Barra lateral compacta con los mismos destinos |
| Seguimiento al cambiar de sección | **Bandeja "En curso"** fija sobre la barra inferior (ej. "2 trabajos · Preparando video 46 %"): un toque abre la lista. Usa los datos que `App` ya consulta (`counts.active`, comandos) | Panel lateral derecho o chip en la barra superior |
| Acciones a una mano | Acción primaria en una **barra inferior pegada** al detalle (Publicar / Guardar); secundarias en una hoja | Acciones en el encabezado del detalle |
| Editores de pantalla completa | Título y caption se editan en una vista completa con "Listo"; el teclado no tapa la acción | Edición en el panel central |
| Títulos multilínea | Campo autoexpandible con contador y aviso de largo (el aviso actual de "máx. 6 líneas" se conserva) | Igual |
| Previsualización vertical | Preview 9:16 de hasta ~55 % de la altura, plegable; mismo marco de placa que la pieza real | Preview a la derecha, fijo mientras se edita |
| Selección de plataformas | **Chips con estado** (activo/pausado/sin permiso) dentro de la hoja de publicar; recuerda la última selección por tipo de pieza; X deshabilitado con motivo | Misma hoja como diálogo |
| Conservación de borradores | Autoguardado local por pieza y versión; chip *Borrador sin guardar* y aviso al salir | Igual + restaurar al volver |
| Resultados por destino | Lista de filas: destino · resultado · hora · enlace; parcial e incierto separados | Igual en columna lateral |
| Confirmación de publicación | Hoja inferior con resumen (cantidad, destinos, grupos, texto final); un toque; "volver a publicar" solo si ya salió | Diálogo |
| Listas | Tarjetas apiladas con una línea de estado, un titular y una imagen (no tablas) | Tabla/lista densa + panel de detalle |
| Notificaciones | Un contador en "Hoy"; las críticas arriba; nada de avisos fijos que tapen contenido | Igual |

Qué **no** se traslada del escritorio a móvil: tablas con scroll horizontal, modales centrados, cuatro columnas de
tarjetas, menús que requieren puntero. Qué **no** se traslada de móvil a escritorio: barra inferior, hojas a pantalla
completa, bandeja flotante de trabajos.

## 24. Seguridad editorial y continuidad: qué es frontend y qué necesita API

Se preservan las correcciones de V4: render de título en segundo plano con un solo render, un cambio de caption que no
renderiza, comparación `preview_revision` vs `render_revision` antes de mostrar el video, destinos por página de
Facebook, envío incierto que no se reintenta solo, `forceResend` solo por pedido expreso, limpieza que borra archivos
solo tras éxito total, y el registro común. El rediseño solo **representa** esto; no lo cambia.

| Tema | Solo frontend | Requiere contrato/API (decidir aparte) |
|---|---|---|
| Pérdida de borradores al navegar | Mantener el estado fuera de las secciones y autoguardar en el navegador por cuenta, pieza y versión; borrar al cerrar sesión | Borrador compartido entre dispositivos |
| Snapshots y frescura | Mostrar "última señal" y no inferir detención | Fecha de **último chequeo exitoso** por fuente (hoy solo cambia `capturedAt` al cambiar el hash) |
| Guardar / renderizar | Chip de estado de guardado y de "nueva versión"; bloquear publicar como ya bloquea el backend | — |
| Resultados parciales/inciertos | Filas por destino con `platform_results` o `summary`; sin dato = "Sin información" (R2-01) | Forma única y estable de resultado por destino para todos los tipos de pedido |
| Previsualizaciones desactualizadas | Conservar la comparación de revisiones y explicar la espera | — |
| Confirmaciones | Hoja con resumen proporcional también para videos, lotes y redistribución web (UX04) | Mostrar el **texto final** cuando hay reescritura al publicar (UX12) si el backend no lo expone antes |
| Deduplicación | Mostrar "Ya estaba publicado" con enlace, sin ofrecer `force` | — |
| Limpieza | Mantenimiento con alcance y conteos explícitos | Que "Limpiar trabajos" **conserve el historial** (pendiente 10 de ARQUITECTURA; decisión del operador) |
| Estado real de servicios | "Sin conexión con la PC (última señal hace X)" separado de "proceso detenido" | Estado de News/runtime reportado por el agente aun sin conexión |
| Concurrencia entre operadores | — | ETag/versión por pieza (solo si hay más de una persona; D1) |
| Dispositivo | — | Guardar user-agent (cambio de servidor + decisión de privacidad) |
| Instalación como app | `manifest.webmanifest` + íconos | Notificaciones push (servidor y claves; no se propone) |

Prioridad: todo lo de la columna izquierda se puede entregar **sin tocar motores ni servidor**.

## 25. Matriz de funcionalidades que deben conservarse

Nada se elimina por "poco uso". El uso se ordena por pedidos en 53 días (referencia, no permiso para quitar).

| Capacidad | Uso (pedidos) | Debe conservarse | Notas de rediseño |
|---|---:|---|---|
| Lote de videos desde URL (hasta 100), acción al terminar | 521 | Sí | Entrada principal de Videos |
| Subir archivo de video | 139 | Sí | Hoja "Nuevo" |
| URL suelta de video | 2 | Sí (capacidad), pero **unificar** con lote | Un solo campo que acepta 1 o N links |
| Publicar video / lote a Instagram, Facebook, WhatsApp | 182 + 36 | Sí | Hoja de destinos; X pausado |
| Cambiar título / caption | 162 | Sí | Editor amplio; el título implica nueva versión |
| Prueba en grupo de WhatsApp | 1 | Sí | Acción secundaria en el detalle |
| Exportar a R2 y descargar | n/d (no figura en la bitácora ni en el período) | Sí | En el detalle; no se modifica R2 |
| Publicar noticias (multi-destino, grupos, reenvío expreso) | 515 | Sí | `forceResend` solo con casilla explícita |
| Buscar y preparar noticias por fuente / todas | 268 | Sí | Segmento Fuentes |
| Editar preparadas (título, extracto, cuerpo, caption) | n/d (se guarda con `news.save`: 0 en la bitácora) | Sí | Editor amplio + borrador |
| Publicación manual (texto, imagen, categoría, reescritura IA) | incluida en `news.publish` | Sí | Visible al rol `operator` |
| Redistribuir posts de WordPress | 28 | Sí | Noticias › Publicadas |
| Importar posts de WordPress (hasta 100) | 8 | Sí | Acción dentro de Publicadas |
| Cola de Instagram: tomar / publicada / devolver | 60 | Sí | Destino propio |
| Pendientes de Instagram: reintentar / eliminar / copiar / descargar | 397 | Sí | Dentro de Instagram |
| Grupos y conjuntos de WhatsApp (editar, guardar, extraer) | n/d | Sí | Selector de destinos |
| Iniciar / reiniciar / detener la automatización; cancelar trabajo | 29 | Sí | Más › Estado, con confirmación |
| Cola de comandos: filtros, detalle, eventos, cancelar, reintentar | n/d | Sí | Más › Estado y enlace desde la pieza |
| Notificaciones (leídas, resueltas, informativas) | n/d | Sí | Hoy + historial |
| Limpieza de caché, historial, trabajos, scrapers | 302 | Sí (reubicada) | Más › Mantenimiento; alcance explícito |
| Auditoría | n/d | Sí (admin) | Más |
| 2FA | n/d | Sí | Más › Cuenta |
| Roles `admin` / `operator` | — | Sí | Permisos siguen en el backend |

## 26. Mejoras ordenadas por impacto (R2, integra y reordena la sección 14)

Se marca el origen de cada ítem: [CODEX] ya estaba en la sección 14; [R2] nuevo o reordenado por evidencia.

| Orden | Mejora | Impacto | Dificultad | Alcance | Origen |
|---|---|---|---|---|---|
| 1 | Resultado por destino confiable (corregir "Pendiente" en pedidos de video; filas por destino; incierto ≠ fallido) | Muy alto | Baja–media | Frontend (validar forma real del job) | [CODEX] 1 + [R2] R2-01 |
| 2 | Editor de video móvil: título multilínea, caption completo, estado *Sin guardar / Guardado / Preparando nueva versión*, barra de acción inferior | Muy alto | Media | Frontend | [R2] sobre [CODEX] 2 y 6; 162 cambios de texto |
| 3 | Lista primero: Videos con alta en hoja y detalle; destinos dentro de la hoja de publicar | Muy alto | Media | Frontend | [R2] R2-06; F1 |
| 4 | Borradores locales y aviso de descarte | Muy alto | Media | Frontend | [CODEX] 3 |
| 5 | Navegación inferior + bandeja "En curso" | Alto | Media | Frontend | [R2] |
| 6 | Hoy = atención (parciales, inciertos, IG, incidentes) con "sin conexión con la PC" honesta | Alto | Media | Frontend | [CODEX] 5/7 + [R2] |
| 7 | Hoja de confirmación proporcional también en videos, lotes y redistribución | Alto | Media | Frontend | [CODEX] 4 |
| 8 | Instagram como destino con acciones de copiar/descargar | Alto | Media | Frontend | [R2] (hipótesis D2) |
| 9 | Tokens de marca, Barlow/Barlow Condensed, 16 px en campos, foco visible, modales accesibles | Alto | Media | Frontend | [CODEX] 8 + [R2] R2-02/03/09/10 |
| 10 | Avisos no superpuestos; cortes de conexión como estado normal | Medio | Baja | Frontend | [R2] R2-05; UX06 |
| 11 | Mantenimiento único con alcance explícito | Medio | Baja | Frontend | [CODEX] 9 + [R2] R2-13 |
| 12 | PWA mínima (instalable) | Medio | Baja | Frontend estático | [R2] R2-14 |
| 13 | URL por sección y retorno | Medio | Media | Frontend | [CODEX] 10 |
| 14 | Observación de sesiones y agregados MySQL | Medio | Baja | Fuera del código | [CODEX] 11 |
| 15 | Concurrencia / borradores entre dispositivos / user-agent / último chequeo | Alto si hay varias personas | Alta | **Contratos y servidor** | [CODEX] 12 |

## 27. Riesgos técnicos adicionales [R2]

1. **P1 — Reinterpretar `result` de videos.** La corrección de R2-01 depende de la forma real del job; una
   suposición equivocada reproduce "Pendiente". Validar con un `platform_results` real antes de implementar.
2. **P1 — Borradores locales con texto editorial** en el navegador: aislar por cuenta, borrar al cerrar sesión, no
   usarlos en dispositivos compartidos sin aviso. No sustituyen un borrador del servidor.
3. **P2 — Bandeja "En curso"** sobre polling existente: no debe disparar consultas nuevas ni reintentos; solo leer.
4. **P2 — Tipografía autoalojada** aumenta la carga inicial en datos móviles; medir antes de aprobar.
5. **P2 — 16 px en campos** reduce la densidad de las listas de edición en Preparadas; probar con textos reales.
6. **P2 — Barra inferior fija** compite con el teclado y con la barra de acción; requiere `safe-area` y ocultarse con teclado.
7. **P3 — Datos ficticios**: algunos hallazgos visuales (largos, formas de resultado) deben reconfirmarse con datos reales.

## 28. Decisiones que requieren aprobación del operador

| ID | Decisión | Recomendación R2 |
|---|---|---|
| D1 | ¿Cuántas personas usan Ops y desde qué dispositivo cada una? (se sabe que hay **una sola cuenta**) | Responder; define si hay concurrencia y borradores compartidos |
| D2 | ¿La publicación manual de Instagram se hace desde el celular? | Si sí, Instagram como destino propio |
| D3 | ¿Aprobás 4 destinos + Más (Hoy, Videos, Noticias, Instagram) en lugar de los 7 de Codex? | Sí |
| D4 | Marca compacta para ícono y cabecera | Elegir (sección 20.4); no inventar |
| D5 | Tipografía propia (Barlow/Condensed/Anton) autoalojada; costo de datos | Sí, con subconjunto latino |
| D6 | Fucsia: `#ED1666` para rellenos y `#FF4D8D` para texto chico (o `#E3105F` si se quiere texto blanco normal) | Aprobar uno |
| D7 | ¿Los borradores locales alcanzan (sobreviven al cambio de sección y a recargar en el mismo navegador) o se necesitan en el servidor? | Empezar local |
| D8 | ¿Qué significa "guardar" cuando hay reescritura al publicar (UX12)? | Mostrar el texto final antes si el backend puede |
| D9 | ¿Hoja de confirmación para videos, lotes y redistribución? ¿También para "procesar y publicar"? | Sí; el lote que publica con confirmación explícita |
| D10 | Alcance futuro de "Limpiar trabajos" frente al historial | Decidir; no se toca en el rediseño |
| D11 | Cómo mostrar X suspendido | Deshabilitado con motivo |
| D12 | ¿Qué avisos interrumpen? | Solo críticos |
| D13 | PWA instalable | Sí (sin offline) |
| D14 | Permitir instrumentación mínima (user-agent) | Por separado, con privacidad |

## 29. Límites de R2 y cómo cerrarlos

- Capturas con **datos ficticios** sobre la interfaz real; no del sitio autenticado, ni de un teléfono, ni de Safari.
- Uso: pedidos creados, no acciones ni personas; no hay dispositivo; sin MySQL.
- Sin feed de Instagram ni placas; sin tipografía efectiva del sitio.
- Pasos para cerrar: (1) el operador corre `consultas_mysql_solo_lectura.sql` en phpMyAdmin y pega solo los
  resultados agregados; (2) revisar en el celular real las capturas del 19.3; (3) enviar 4–6 placas recientes y un
  fotograma por layout de reel; (4) observar 3–5 sesiones (empezar con F1, F2, F3 y F5); (5) pasar a ChatGPT el
  resumen ejecutivo y `INVENTARIO_CAPTURAS.md` para definir los prototipos.
- Restricción vigente: **esta etapa es solo de investigación y diseño conceptual**; nada de lo aquí propuesto está
  aprobado ni autoriza implementar, fusionar con `main` ni desplegar.

## 30. Lectura con sesión autenticada (R2b, 12/12/2026)

Después de la Parte II el operador abrió una sesión en ops.holasalta.com y se leyó el panel **solo con GET desde esa
sesión** (`/api/commands?limit=500`, `/api/audit`, `/api/dashboard` y su listado de snapshots), devolviendo únicamente
conteos y formas de datos: ningún texto, URL, grupo ni correo, y no se hizo clic en nada que publique, guarde, limpie,
cancele o reintente. No es MySQL directo (el servidor limita la consulta a los últimos 500 registros), pero reemplaza
la parte que importaba de las consultas que no se habían podido correr. No se guardaron capturas del sitio real (muestra
nombres de personas y noticias); las del repositorio siguen siendo con datos ficticios.

### 30.1 Qué responde y qué corrige

| Tema | Resultado [R2b, C] | Efecto en el informe |
|---|---|---|
| Ventana disponible | Últimos **500 pedidos: 25/11–12/12 (17 días)** y 500 registros de auditoría: 27/11–12/12. Más atrás solo vale la bitácora local de la sección 18 | Ambas fuentes se complementan; la del servidor es la que ve el panel |
| Cuentas | **Una sola cuenta** creó los 500 pedidos y todo el actor de auditoría es `user` | D1 queda parcialmente respondida: se usa **una cuenta**; no se sabe cuántas personas ni dispositivos la comparten |
| Estados | 456 completados, **26 éxito parcial**, 18 fallidos | Los parciales son 5 % de los pedidos pero casi todos son noticias (ver abajo) |
| **Publicar noticias** | **24 de 28 terminaron en "Éxito parcial"** y **X falló en los 25 pedidos que lo incluyeron**; Web 28/28, Facebook 25/25, WhatsApp 24 (1 con error), Instagram 22 (4 sin ítems) | **Hallazgo P1 nuevo (R2-16)**: con X marcado por defecto y suspendido, **casi toda publicación de noticias sale "parcial" por culpa de X**. Un parcial real queda enterrado en el ruido. R2-07 sube de P2 a P1 |
| Publicar video | 15 pedidos de publicar video/lote: **todos "completed"**; su `result` es el **job completo** (claves `job_id, parent_batch_id, status, publish_status…`), **sin `summary`** | Confirma con datos reales la causa de R2-01 (destinos en "Pendiente" en el detalle) |
| Forma real de `platform_results` | Por destino: `{status: success\|failed, error_code, pages{…}, targets_*…}`. Un video con `publish_status: success` trae `x: failed (x_rate_limited)` | **R2-01 es solo frontend**: el listado de videos ya trae el resultado por destino y por página de Facebook. Además un job "exitoso" puede tener X fallido: el estado global no alcanza |
| Instagram manual | 72 pedidos en el período, 8 rechazados (protecciones documentadas: ya salió/ya no está en la cola) | Uso alto y reciente: respalda D2/Instagram como destino |
| Duraciones (mediana, de pedido a cierre) | Lote de videos **28 min**; subir archivo **11 min**; publicar video **6 min**; publicar noticias **3 min**; cambiar título/caption **24 s**; Instagram manual 5 s; buscar noticias (todas) 64 s | Las esperas son largas: la **bandeja "En curso"** deja de ser un lujo. El cambio de título en 24 s confirma la corrección del 12/12 |
| Ingresos | **36 inicios de sesión en 15 días** (≈2,4 por día). El TTL por defecto de la sesión es 12 h; **no se verificó el valor de producción** | Cada ingreso pide contraseña y 2FA: en el celular es una fricción frecuente. Evaluar sesión más larga o "recordar este dispositivo" (decisión de seguridad, no solo UX) |
| Horas (Argentina, 17 días) | Picos a las 9–10 h, 14 h, 16 h y **22–23 h** (74 pedidos); 0–3 h: 72 | Se mantiene el patrón de la sección 18.4 |
| Por semana | 23/11: 154 · 30/11: 158 · 7/12: 188 | Uso estable y creciente en Videos e Instagram |
| Frescura de datos | De 12 snapshots, **7 figuran `fresh:false`**, uno de ellos (`wix.unpinned`) con **145 días**; Resumen muestra "**Datos sincronizados 11/12**" porque cuenta payloads disponibles, no frescos. `news.current`, `instagram.pending`, grupos y `wix.unpinned` solo cambian cuando cambia su contenido | Confirma UX20 con datos reales: `fresh` y la fecha mezclan "sin cambios" con "sin chequeo". Hace falta el contrato de "último chequeo" (sección 24); mientras tanto, no mostrar "X/Y sincronizados" ni "hace N horas" como si fueran frescura |
| Snapshot obsoleto | `wix.unpinned` (145 días) sigue contando en el resumen | Candidato a limpiar del cómputo (frontend) o retirar (decisión) |

### 30.2 Parámetros reales para el diseño (datos reales, solo longitudes)

| Dato | Valor real | Implicación |
|---|---|---|
| Títulos de video | mediana **72**, p90 84, **máx. 89** caracteres (13 videos; 2 sin título) | El caso de 181 de las capturas es extremo. Aun así **72 caracteres no entran en una línea** en el celular: el título multilínea sigue siendo necesario |
| Caption de video | mediana **235**, p90 **1.052**, **máx. 2.100** (límite 2.200) | Hace falta un editor de caption amplio y contador, no 4 filas |
| Noticias preparadas | **130** en la lista; título mediana 83, p90 95, máx. 108 | La lista de Preparadas necesita búsqueda, filtros y paginación o carga progresiva en el celular |
| Videos en pantalla | 13 tarjetas (11 listas, 2 en cola) | Con 13 tarjetas la página real mide **10.272 px** en un ancho de 500 px (≈ 15 pantallas). La primera tarjeta empieza a 1.918 px y su **Publicar a 2.526 px**. Confirma R2-06 con datos reales |
| Campos de texto | 11 px también en el sitio real | Confirma R2-03 |
| Vista previa real | Video vertical que ocupa casi toda la pantalla; el título se corta en una línea (`…fallecimiento de r`) | Confirma R2-04 |

Chrome no deja abrir ventanas de menos de 500 px: las medidas de 390 siguen siendo las del emulador de la sección 19.

### 30.3 Nuevo hallazgo y prioridad

| ID | Prio. | Hallazgo | Mejora conceptual |
|---|---|---|---|
| **R2-16** | **P1** | X (suspendido) viene seleccionado y hace fallar el 100 % de los pedidos que lo incluyen; **86 % de las publicaciones de noticias figuran "Éxito parcial"** | Destino X deshabilitado con motivo y **fuera del cómputo** de resultado. Con X fuera, "parcial" volvería a significar algo. Frontend (no reactiva X) |
| R2-17 | P2 | 36 ingresos en 15 días, cada uno con contraseña y 2FA | Estudiar duración de sesión / dispositivo recordado (decisión D15) |
| R2-18 | P2 | "Datos sincronizados 11/12" y `fresh` no miden frescura | No usar ese contador; mostrar "última señal del agente" y esperar el contrato de último chequeo |

Decisión nueva **D15**: duración de la sesión y "recordar dispositivo" para el celular (afecta seguridad; no se cambia sin tu orden).

### 30.4 Qué sigue abierto

Sigue sin saberse el dispositivo (el servidor no lo guarda), cuántas personas usan la cuenta, y qué significa el 0,9 cambios de
texto por publicación en tiempo real. Para cerrar: observar 3–5 sesiones y probar las capturas en el celular físico.
