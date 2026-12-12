# HolaSalta Ops — auditoría UX/UI previa al rediseño

Fecha: 12/12/2026. Investigación de solo lectura. Documento de investigación para consulta en el repositorio. No constituye un diseño aprobado ni una instrucción de implementación.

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
