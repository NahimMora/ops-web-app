# /continuar-codex — traspaso de Ops V2 calidad (Claude → Codex)

Fecha: 12/12/2026. Escrito por Claude (Opus 5.5) al quedarse sin cupo. Este archivo es **autosuficiente**: contiene el pedido
completo del operador, lo ya verificado, lo ya hecho, el plan concreto y las reglas. Leerlo entero antes de tocar código.

---

## 0. Cómo retomar (lo primero)

```bash
cd C:\HolaSalta\Ops_xengine           # clon de trabajo de Ops (repo PÚBLICO NahimMora/ops-web-app)
git fetch https://github.com/NahimMora/ops-web-app.git
git checkout feat/ops-v2-quality      # rama de este trabajo (sale de main 981ba5a)
npm ci                                 # si hace falta
npm run typecheck && npm run lint && npx vitest run && npm run build:web
```

- Registro corto de avance: `docs/OPS_V2_QUALITY_PROGRESS.md` (actualizarlo al cerrar cada etapa: estado + commit).
- Reglas del proyecto: `C:\HolaSalta\CLAUDE.md`, `C:\HolaSalta\WebApp_HolaSalta\docs\ARQUITECTURA.md` (canónica),
  `C:\HolaSalta\Ops_xengine\CLAUDE.md`. Resumen en §6 de este archivo.
- **No fusionar con `main`**: `main` despliega solo en Hostinger. El operador aprueba primero las capturas y el funcionamiento.
- Subir la rama con URL explícita (los clones tienen `pushurl` deshabilitado):
  `git push https://github.com/NahimMora/ops-web-app.git feat/ops-v2-quality:feat/ops-v2-quality`
- Commits en castellano, explicando el porqué. Terminan con una línea `Co-Authored-By` de la sesión que los hizo.
- Esta PC (FERNANDO) es **producción**: nada de cargas pesadas innecesarias, no arrancar backend/supervisor, no tocar `.env`.

---

## 1. Estado al momento del traspaso

### Ya desplegado en main (981ba5a, Ops V2 primera entrega)
- Navegación de 5 secciones con hash: `apps/web/src/app/sections.ts` (`hoy|videos|noticias|instagram|mas`, sub-vistas, permisos por rol),
  `app/App.tsx` (armazón, polling 2 s/10 s, `run()` con guardia que nunca envía destinos suspendidos), `app/session.ts` (contexto de cuenta).
- `lib/platforms.ts` (X suspendido: `SUSPENDED_PLATFORMS`), `lib/results.ts` (resultado por destino/página desde `platform_results` y
  `summary`; falta de dato = "Sin información"), `lib/drafts.ts` (borradores locales por cuenta+pieza, reconciliación con polling),
  `lib/format.ts`, `lists.ts`.
- Videos: `features/videos/{Videos,VideoJobCard,VideoRow,DestinationPicker,DestinationResults}.tsx`, `video-intake.ts` (un campo
  para 1..100 URLs → `xvideo.create_url` o `xvideo.batch.create`), `video-list.ts`, `video-helpers.ts`.
- Noticias: `features/news/News.tsx` (sub-vistas) que todavía monta los componentes **viejos** de `features/news/content.tsx` (854 líneas):
  `Scrapers`, `Prepared`, `WordPressShare`, `ManualNews`, `WhatsAppSelector`. `ui.tsx` (701 líneas) aún tiene `ArticleList`,
  `ReviewModal`, `PlatformChooser`, etc.
- Instagram: `features/instagram/{Instagram,InstagramPending,instagram-queue}.tsx`. Más: `features/operations/{Mas,Commands,
  SystemState,Maintenance,Audit,notifications}.tsx`, `features/account/{Cuenta,Settings}.tsx`. Inicio: `features/home/Hoy.tsx`.
- CSS: `styles/legacy.css` (512 líneas, el viejo, solo neutralizado), `tokens.css`, `base.css` (con `!important` para 44 px: **hay que
  sacarlos**), `shell.css`. Fuentes Barlow/Anton en `apps/web/public/fonts` (OFL), logo en `public/brand/logo-holasalta.png`.
- Pruebas: 146 (vitest), incl. `tests/ops-v2-{results,videos,render}.test.ts(x)`; las de render usan jsdom con `// @vitest-environment jsdom`.
- Validación visual: `docs/ops-ux-audit/herramientas/validar-v2.mjs` (Chrome headless + `mock.mjs`, 13 vistas × 5 anchos, métricas).

### En la rama feat/ops-v2-quality
- Este archivo y `docs/OPS_V2_QUALITY_PROGRESS.md` (ahí está el avance por etapa, **mirarlo primero**).
- Hecho: `apps/web/src/components/Icon.tsx` (54 íconos de Lucide 0.555.0 copiados como datos desde un `lucide-react` oficial que ya
  estaba en el disco, licencia en `components/icons/LICENSE-lucide.txt`, generador `docs/ops-ux-audit/herramientas/gen-icons.mjs`;
  uso: `<Icon name="search" />`, con `label` si va sin texto). `styles/tokens.css` reescrito con la paleta del pedido, tintes por
  estado/plataforma, sombras, y Barlow normal como fuente de títulos (`--font-head`), Condensed/Anton solo en `--font-brand`/`--font-display`.
  El viejo `components/Icons.tsx` (6 íconos) sigue en uso por `JobsTray` y `App`: reemplazarlo por `Icon` y borrarlo.
- No hay logos oficiales de plataformas en el disco (no hay `simple-icons`); se usan trazos de Lucide siempre junto al nombre.

---

## 2. Hallazgos verificados (no volver a investigar)

### Noticias (datos reales, lectura de `C:\HolaSalta\WebApp_HolaSalta\backend\data\Noticias_completas.json`)
1. El archivo tiene **231 piezas: 200 importadas de WordPress** (`wordpress_imported: true`, `wordpress_post_id`, `source: "web"`,
   `url_wordpress`/`web_url`/`link`, `content_html`, `imagen` = URL de holasalta.com) y **31 editoriales** (scraping).
   Dos importaciones de 100 se acumularon (`load-from-wordpress` fusiona por `_news_key`). El snapshot `news.current` (agente:
   `GET /api/news/`) devuelve todo eso y `Prepared` lo muestra entero: **esa es la causa de las ~100+ noticias ajenas en Preparadas.**
2. Criterio del propio backend para reconocer una importación: `is_wordpress_import()` en
   `HolaSaltaManager_refactor/backend/pipeline/editorial/identity.py`:
   `wordpress_imported || wordpress_post_id || (source in {web, wordpress} && (url_wordpress || web_url) && content_html !== undefined)`.
   Replicar exactamente esa regla en el frontend (función pura con prueba).
3. **Imágenes de las editoriales**: `imagen` e `imagen_optimizada` son **rutas locales de Windows** (`C:\HolaSalta\...\fotos\...`),
   inservibles en el navegador; el `onError` actual las oculta y queda un hueco. `imagenes_url` llega a veces como **texto con formato
   de lista de Python** (`"['https://…', '…']"`), otras como lista. `preview_image_url` (R2, `https://holasaltamedia.cc/og/…`) solo
   en 9 de 31. Orden correcto para elegir imagen: `preview_image_url` → primera URL http(s) de `imagenes_url` (lista o texto: extraer con
   regex `https?://[^'"\s,\]]+`) → `imagen_optimizada`/`imagen`/`image`/`thumbnail` **solo si empiezan con http(s)**. Nunca rutas locales.
   Corregir `articleImage` en `ui.tsx` (o su reemplazo) y probarlo con fixtures de esas formas.
4. Campos de una editorial: `titulo, extracto, url, slug, imagen, imagen_optimizada, imagenes_secundarias, imagenes_url, parrafos,
   fecha_publicacion, fecha_texto, fecha_scraping, source, videos?, motor?, url_pedida?, preview_image_url?, preview_image_object_key?`.
   Identidad estable: `articleKey()` de `features/news/prepared-drafts.ts` (`source_id ?? id_fuente ?? url ?? source_url ?? titulo`).
5. Ops publica noticias en **modo directo** (`news.publish` con `directNewsItems`): el Manager **no** marca la nota guardada como
   publicada. "Ya publicada" solo se puede saber por el historial de comandos `news.publish` (payload `directNewsItems` + `result.summary`)
   que llega al panel (ventana reciente de `dashboard.commands`) → usar eso, y decir "sin datos" cuando no alcanza.
6. La tanda recién preparada = `result.articles` del comando `scraper.details` / `scraper.all.details` (el agente llama a
   `POST /api/news/prepare-editorial` con `persist: true` y devuelve las piezas). Usar sus `articleKey` como filtro "Esta tanda".
7. `wordpress.posts` (agente: `GET /api/wordpress/posts?per_page=100`, cada 10 min) → `_map_post` en
   `backend/routes/wordpress.py`: `{id, titulo, extracto, url_wordpress, fecha, imagen (featured media medium_large|large|medium|full
   o source_url, puede ser null), featured_media, categories}`. `wordpress.share` re-lee el post por id antes de publicar.
   La importación (`news.load_wordpress`) **no** es necesaria para redistribuir: `wordpress.share` ya trae el post. Mover "Traer de
   WordPress" a una acción discreta (o a Mantenimiento), nunca una tarjeta enorme arriba.

### Videos
8. Todas las altas (`xvideo.create_url`, `xvideo.batch.create`) comparten el recurso `video:pipeline` (`resourceKeyFor` en
   `packages/contracts/src/index.ts`): el servidor **acepta** el pedido enseguida y lo **procesa** cuando termina el anterior.
   No sacar el bloqueo; mostrar "Recibido · espera su turno" (ya existe `pendingIntakes`). `xvideo.create_upload` usa `video-upload:<id>`.
9. Modos de texto (Manager `x_video_pipeline/service.py`): `auto` redacta con IA respetando título/caption escritos (keep_title/keep_caption);
   `manual` y `disabled` **no** llaman a la IA y hoy se comportan igual (parten del texto de la fuente). Para el pedido: mostrar
   "Redactar con IA" (`auto`), "Usar texto definitivo propio" (`manual`, exige título y/o caption) y "Conservar texto de origen"
   (`disabled`). Mantener los valores históricos.
10. **Contexto editorial para videos propios: el redactor de News ya lo soporta sin cambios.** `tools/manager_api.py::video_text`
    (comando `video_texto`) recibe `{"titulo", "texto", "contexto": [...]}`; `contexto` se limpia y se suma al material **y entra en la
    clave de caché** (`key = sha1([title, body])`). Si el material no alcanza → `estado: "requiere_revision"` (no inventa).
    El Manager arma `contexto` en `x_video_pipeline/text_enhancer.py::XVideoTextEnhancer.enhance` solo con metadatos de la fuente.
    **Cambio mínimo y retrocompatible propuesto** (documentarlo aparte, rama con el mismo nombre en Manager):
    - Contratos Ops (`packages/contracts/src/index.ts`): `editorialContext: z.string().max(2000).optional()` en `xvideo.create_url`,
      en el pedido de subida temporal (`TemporaryVideoUploadRequest` y su esquema en `apps/server`) y, si se quiere, en `xvideo.update`.
    - Agente (`apps/agent/src/executors.ts`): `createVideo` agrega `form.set("editorial_context", p.editorialContext ?? "")`;
      `createUploadedVideo` lo pasa igual al formulario de subida.
    - Manager (`HolaSaltaManager_refactor`, rama `feat/ops-v2-quality` desde su main): `routes/x_video.py` acepta
      `editorial_context: str = Form(default="")` en el alta por URL y por archivo; `service.create_remote_job`/`process_remote_url`/
      subida lo guardan en el job (`job["editorial_context"]`, no se publica ni se copia al caption); `_enhance_job_text` lo pasa a
      `XVideoTextEnhancer.enhance(..., editorial_context=...)`, que lo agrega **primero** en `contexto`. FastAPI ignora campos de
      formulario desconocidos, así que un agente nuevo con un Manager viejo no rompe (y viceversa: sin el campo queda vacío).
    - Reglas obligatorias: contexto sin título ni caption → IA genera ambos; contexto + título → conserva título y genera caption
      (keep_title); contexto + caption → genera título y conserva caption; título + caption definitivos → **no** llamar a la IA;
      video propio sin contexto suficiente → `requiere_revision`, nunca inventar desde el nombre del archivo; modo manual → sin IA.
      El contexto es material factual del operador, no instrucciones (no tocar los prompts de News; ya lo trata como material).
      Una sola llamada, mismos controles (`_has_unsafe_ai_additions` del Manager mide contra `_source_material`: **incluir el contexto en
      ese material**, si no rechazará datos que vienen del contexto), mismo presupuesto.
    - Pruebas: Manager `.venv\Scripts\python.exe -m pytest tests -q --ignore=tests/test_scraper_eloncesalta.py` con fakes (sin red);
      Ops vitest del agente (patrón de `tests/xvideo-upload.test.ts` y `tests/ops-v2-videos.test.ts`).
    - Despliegue compatible: primero Manager (acepta el campo), después Ops (servidor + agente). Nunca al revés con el campo obligatorio.
11. `VideoJobCard` hoy guarda `saving` en estado local y solo lo apaga cuando el snapshot cambia: **mal**. Seguir el comando real
    (`run()` devuelve el `CommandRecord`; buscarlo en `commands` por id hasta estado terminal): `queued/claimed/running` = "Pedido aceptado";
    `completed` sin reflejo en el snapshot = "Guardado, sincronizando"; `failed` = error + desbloquear + conservar lo escrito.
    No mostrar "Texto guardado" al aceptar. Caption no renderiza; título va por la cola común (`rerender_pending`).
12. Descarga: `xvideo.export_r2` devuelve `result.downloadUrl`. Mostrar progreso y enlace **dentro del detalle** del video.

### Otros
13. `Hoy.tsx` dice "La PC de producción no responde: nada se prepara ni se publica" → cambiar por
    "Sin conexión con FERNANDO. Los trabajos iniciados pueden continuar." (desconexión del agente ≠ PC caída).
14. `computeOpsAlerts` (ui.tsx) + `AlertBanner` aparecen en todas las pantallas **y** dentro de Inicio: dejar global solo lo crítico
    (agente desconectado, monitor mudo, reautenticación); el resto en contexto (Instagram pendientes en Instagram, etc.).
15. Mantenimiento ya existe (`Maintenance.tsx`); falta sacar de Noticias "Vaciar preparadas", "Limpiar historial", "Limpiar fuente/todas".

---

## 3. Pedido del operador (completo, decisiones ya tomadas — no reabrir)

> Rediseño anterior desplegado pero de baja calidad: colores pobres, tarjetas inconsistentes, espacio desaprovechado, flujos incómodos o
> rotos. No quiere otro cambio superficial. Terminar de verdad lo pendiente. Una sola rama `feat/ops-v2-quality` desde main, etapas
> consecutivas sin pedir aprobación por componente, sin informes intermedios largos, registro breve de progreso. No fusionar con main
> hasta su aprobación de capturas y funcionamiento.

### Etapa 1 — Calidad visual real
- Oscuro con profundidad, contraste y personalidad. Paleta de partida: fondo `#101318`, superficie `#191E26`, elevada `#202630`,
  bordes `#303846`, texto `#F1F5F9`, secundario `#A4ADBA`, fucsia `#ED1666`, fucsia luminoso `#FF4D8D`, info `#60A5FA`,
  procesamiento `#5CC6D0`, éxito `#34D399`, advertencia `#FBBF24`, error `#FB7185`. Ajustar contraste (AA).
- Colores secundarios con **fondos suavemente tintados** para estados, categorías, fuentes y plataformas. No todo fucsia ni gris.
- Profundidad con superficies, sombras discretas, tratamientos sutiles; sin degradados decorativos excesivos; nada de "dashboard de IA".
- Encabezados a la izquierda, jerarquía tipográfica clara, imágenes protagonistas, separadores delicados, listas editoriales,
  controles compactos, espacio aprovechado, estados reconocibles, consistencia entre secciones.
- Tipografía: **Barlow normal** para casi todo; Barlow Condensed y Anton solo en puntos de marca (no en todos los encabezados/botones).
  Tamaños: encabezados 24–28 px; titulares de noticias 16–18; texto de edición ≥16; auxiliar 13–14; metadatos 12–13; botones 14–16.
  Cuidar interlineado, peso y largo de línea. No truncar títulos importantes a una línea.
- Íconos SVG: conjunto coherente, preferentemente **SVG oficiales de Lucide** copiados localmente en un componente central
  (`components/Icon.tsx`) **con su licencia ISC** (agregar `apps/web/src/components/icons/LICENSE-lucide.txt`); sin agregar la
  dependencia. Íconos: inicio, volver, menú, buscar, filtros, ordenar, actualizar, noticias, videos, instagram, facebook, whatsapp,
  wordpress, x, youtube, enlace, subir, descargar, copiar, editar, guardar, publicar, seleccionar, vista previa, historial, reloj,
  calendario, alerta, procesamiento, éxito, fallo, información, configuración, más opciones, expandir/contraer. Para logos de
  plataformas usar recursos de marca apropiados (p. ej. Simple Icons, licencia CC0, copiados localmente) en vez de íconos genéricos.
  No reemplazar textos imprescindibles por íconos ambiguos.

### Etapa 2 — Navegación y espacio
- Cinco secciones: Inicio (renombrar "Hoy"), Videos, Noticias, Instagram, Más. Cabecera con logo oficial que lleva a Inicio y un botón
  reconocible de menú/inicio. En pantallas de detalle, flecha **Volver**. No depender solo de la barra inferior ni del Atrás del navegador.
- Barra inferior móvil siempre accesible (salvo teclado abierto o diálogo).
- Al volver de un detalle, recuperar scroll, filtros, búsqueda, selección, borradores y contexto (guardar estado de lista por sección:
  p. ej. `sessionStorage` + restaurar `scrollY`; el detalle como sub-ruta del hash `#/videos/<id>` y `#/noticias/preparadas/<key>`).
- **Más = pantalla de menú real** (lista organizada: Trabajos, Avisos, Estado del sistema, Mantenimiento, Auditoría, Cuenta), no pestañas.
- Espacio: sin encabezados redundantes; sin tarjetas exteriores alrededor de listas; nada de contenedores anidados. Escritorio: paneles
  adaptativos (lista + detalle), **sin** el tope global de 1100 px. Móvil: una columna, filas compactas, editores dedicados.
  **El primer video/noticia debe verse en la primera pantalla** cuando existen (formularios y filtros no van antes del contenido).

### Etapa 3 — Noticias: flujo completo
- **Preparadas**: no leer `news.current` entero. Separar visualmente: encontradas por scraping; preparadas para revisión; publicadas en
  WordPress; publicaciones web elegidas para redistribución. Usar `wordpress_imported`, `wordpress_post_id`, `source` e ids reales.
  Una importada no necesita nueva publicación web. No borrar ni modificar masivamente el almacenamiento. No ocultar redistribuciones
  pendientes iniciadas por el operador (comandos `wordpress.share` activos). No filtrar "todo lo que tenga URL de WordPress".
  Por defecto: editoriales realmente pendientes de revisión.
- **Continuidad Encontradas → Preparadas**: elegir fuente → buscar → seleccionar → preparar → abrir el resultado. Al terminar una tanda,
  acción visible **"Ver las noticias que acabás de preparar"**, con las identidades reales devueltas por el comando (no inventar ids).
  Esa tanda primero o con filtro propio; otro filtro para "todas las preparadas". Si ya estaba preparada o publicada, avisarlo antes de
  repetir, solo con datos verificables.
- **Encontradas**: eliminar el formulario enorme. Barra superior compacta: selector de fuente, Buscar, ícono de filtros, Actualizar.
  Filtros avanzados en hoja inferior/diálogo (fuente o todas, cantidad máxima, búsqueda textual, opciones pertinentes). Fuentes con
  nombres reconocibles, sin cuadrícula enorme. "Limpiar fuente"/"Limpiar todas" → opciones secundarias o Mantenimiento. Mostrar
  cantidad y selección rápida. **"Preparar seleccionadas" en barra contextual siempre accesible** (fija abajo, sobre la navegación).
- **Componente editorial común** (`NewsCard`/`NewsRow`) para Encontradas, Preparadas y Publicadas: imagen, titular legible, fuente,
  fecha, categoría si existe, estado editorial, selección cuando corresponde, acceso a la pieza. Móvil: miniatura ~100–112 px de ancho,
  4:3, titular hasta 3 líneas, metadatos compactos, alto ~105–145 px, crecer si hace falta. Título completo al abrir. Escritorio:
  lista densa o cuadrícula editorial; nunca editores dentro de las tarjetas. Sin imagen: **fallback SVG elegante** con la fuente; nada de
  fotos aleatorias; no ocultar imágenes rotas dejando huecos (mostrar el fallback en `onError`).
- **Preparadas**: lista compacta; el editor se monta **solo al abrir** una noticia (panel de detalle en escritorio, pantalla dedicada en
  móvil): imagen adecuada, titular completo multilínea, extracto, cuerpo, caption, estado de guardado, opciones de reescritura
  (`skipAi`), publicación, vista previa de recursos. Preservar `prepared-drafts.ts` y sus protecciones; agregar **persistencia local**
  de ediciones al cambiar de sección (usar `lib/drafts.ts` por `articleKey`). Selección por identidad estable.
- **Publicadas**: reemplazar `wp-list` (imágenes 54×42, títulos en una línea) por el componente común. Imagen destacada real cuando
  existe; no descargar todas de golpe (`loading="lazy"`); manejar nulas y errores. Buscar por título, filtrar, abrir en la web, revisar
  contenido, redistribuir (`wordpress.share`, hoja de publicación), destinos conocidos. Sin tarjeta enorme de importación; sincronizar
  es una acción discreta. Las importadas no son "nuevas pendientes".

### Etapa 4 — Videos
- Pantalla principal: encabezado, **Nuevo video**, Buscar, Filtros, Lista (en curso primero o filtro accesible). Miniaturas reales si
  existen (p. ej. `thumbnail_url`/`cover_url`/`preview_poster` del job: verificar campos reales; no generar renders ni subir nada para
  decorar). Sin reproductor por fila. Editor solo para el video abierto. Selección múltiple con un control explícito ("Seleccionar"),
  no casillas permanentes.
- **Nuevo video** en hoja/pantalla dedicada; separar **Enlaces** y **Archivo propio**. Enlaces: uno o varios; lote interno cuando
  corresponda; el operador no elige comandos. Enviar sucesivamente video, otro video, lote, archivo **sin recargar**. Aceptados visibles
  enseguida aunque esperen turno. Conservar límites/concurrencia. Revisar `video:pipeline` (no eliminarlo; distinguir aceptación de
  procesamiento). Sin formularios bloqueados al terminar una carga; bloquear solo el reenvío del mismo pedido; conservar campos si falla;
  **mostrar enlaces inválidos y duplicados antes de confirmar** (hoy se ignoran con un aviso: mostrarlos en lista).
- **Contexto editorial obligatorio** (ver §2.10): campo **"Contexto para la IA"** con ayuda: "Contanos qué sucede en el video, dónde
  ocurrió y qué información es importante. La IA utilizará estos datos para redactar el título y el texto para redes." Ejemplo:
  "Vecinos del barrio San Benito reclaman por la falta de agua desde el lunes." Separado de **"Título definitivo (opcional)"** ("Si lo
  completás, se respeta exactamente lo que escribiste, sujeto a las validaciones de portada.") y **"Texto definitivo para redes
  (opcional)"** ("Si lo completás, se conserva como texto de publicación."). Los tres independientes; casos obligatorios en §2.10.
  No reutilizar caption como contexto. Persistir el contexto con el job; no mostrarlo públicamente ni meterlo en el caption.
  Sin búsquedas externas, multimodal, transcripciones, dependencias ni otro redactor.
- Modo automático: opciones claras (Redactar con IA / Usar texto definitivo propio / Conservar texto de origen) mapeadas a la semántica
  real; compatibles con valores históricos; mostrar solo los campos relevantes al modo; no cambiar la política editorial.
- **Editor de video**: título multilínea ≥16 px; caption amplio y expandible; vista previa plegable/ampliable; conservar
  `preview_revision === render_revision`. Estados: cambios sin guardar, guardando, pedido aceptado, preparando nueva versión, guardado
  confirmado, error, conflicto, vista previa anterior. Seguir el comando real (§2.11). No guardar/publicar repetido mientras está ocupado.
- **Publicación y descarga**: reemplazar el `<details>` por hoja/diálogo real (`PublicationDialog`): qué pieza, qué versión, destinos,
  grupos, resultados anteriores, advertencias. No preseleccionar destinos inesperados. X suspendido. Resultados parciales por página de
  Facebook. Sin reintentos automáticos de inciertos. Descarga con progreso y enlace dentro del detalle.

### Etapa 5 — Instagram
- Dos vistas separadas: **Publicación manual** y **Pendientes**. Primero lo que necesita intervención. Protagonismo de placas y caption.
  Acciones SVG reconocibles: copiar, descargar, abrir Instagram. Conservar: tomar, confirmar publicada, devolver, reintentar, eliminar con
  confirmación. No cambiar reglas/cuotas/validaciones. Descargar una imagen **no** marca como publicada. Estados sin recargar.

### Etapa 6 — Inicio y operación
- Inicio editorial sin tarjetas estadísticas grandes: qué tengo pendiente, qué se procesa, qué se publicó, qué necesita intervención.
  Accesos rápidos elaborados (Nuevo video, Buscar noticias, Nueva noticia, Instagram) que **abren directamente la acción** (p. ej.
  `#/videos/nuevo` abre la hoja). Resultados recientes por pieza con su **título real** cuando hay correlación fiable (payload
  `directNewsItems[].titulo`, job `title`), no "Publicar video".
- Estados/alertas: texto de §2.13; no duplicar alertas globales; solo críticas globales; el resto en contexto; publicaciones parciales
  entre lo que requiere atención cuando necesiten intervención; distinguir ausencia de datos de ausencia de problemas; falta de
  confirmación ≠ fallo.
- Mantenimiento: todas las acciones destructivas fuera de las pantallas editoriales, explicando qué borra cada una. No cambiar retención
  ni automatizaciones.

### Etapa 7 — Código
- Dividir Noticias: `features/news/{found,prepared,published,editor}/…`, `news-identity.ts` (identidad, clasificación import/editorial,
  imagen), selección y filtros. Extraer compartidos: `NewsCard`, `NewsList`, `VideoRow`, `SourcePicker`, `SearchBar`, `FilterSheet`,
  `DestinationPicker`, `WhatsAppSelector` (hoy Videos lo importa de `features/news/content.tsx`: moverlo a `components/publishing/`),
  `PublicationDialog`, `DestinationResults`, `EditorLayout`, `PageHeader`, `Navigation`, `EmptyState`, `LoadingState`, `ErrorState`,
  `Icon`. Solo lo que de verdad se comparte; sin abstracciones de más. Vaciar `content.tsx` y adelgazar `ui.tsx`.
- CSS: eliminar reglas de `legacy.css` reemplazadas (verificar con grep que el selector ya no se usa antes de borrar); **no** sumar otra
  capa de sobrescritura; sin `!important` generalizados (sacar los de `base.css`), sin colores sueltos (todo por tokens), sin reglas
  duplicadas ni responsive repetido. Separar `tokens / base / shell / components / news / videos / instagram / operations`.

### Etapa 8 — Validación obligatoria
- Funcional (fixtures con formas reales, sin publicar nada, sin IA): dos videos seguidos sin recargar; lote y archivo propio; contexto
  editorial independiente; IA y texto definitivo; guardado OK / rechazado / fallo tras aceptar; polling; edición durante snapshots;
  publicación parcial; incierto; deduplicación; descarga desde el detalle; búsqueda y preparación de noticias; identificación de la última
  tanda; separación de las importaciones; imágenes reales en Publicadas; borradores; navegación ida y vuelta; Instagram manual.
- Visual: capturas de **cada sección** en 320/390/430/768/1440, **viewport y página completa** (el viewport debe mostrar navegación y
  controles visibles), con: 100 posts de WordPress, 30 preparadas, una tanda recién preparada, 20 videos, títulos de 100 caracteres,
  captions largos, imágenes faltantes y válidas, publicaciones parciales, trabajos activos. Revisar a ojo: titulares legibles, imágenes
  protagonistas, filtros que no ocupan la pantalla, **sin botones con palabras partidas** ("Ve/r"), volver a Inicio posible, sin tarjetas
  gigantes ni diminutas, una sola identidad, botones principales accesibles, nada tapado por el teclado, navegación disponible,
  aspecto profesional. Una medición automática no alcanza: mirar las capturas antes de entregar.
- Ampliar `mock.mjs` (`docs/ops-ux-audit/herramientas/`) con esos fixtures (100 posts con y sin imagen, 30 editoriales con rutas locales
  y `imagenes_url` como texto, 200 importadas en `news.current`, un `scraper.details` completado con su tanda, 20 videos, parciales).
  Datos ficticios, nada real ni personal (el repo es público).

### Restricciones
- No tocar: Remotion, LVR, políticas de R2, archivo histórico, presupuesto de IA, automatizaciones, fuentes editoriales, reservas y
  deduplicación, autenticación/seguridad. Sin nueva refactorización de motores. Única excepción: el cambio mínimo y retrocompatible del
  contexto editorial (§2.10), documentado aparte. No desplegar versiones incompatibles entre servidor, agente y Manager.

### Entrega
- Tests, typecheck, lint, build, pruebas visuales y regresiones. Documentación con el estado **real** (no marcar etapas completas con
  pendientes; el operador no quiere repetir "falta el rediseño interno de Scrapers/Preparadas").
- Entregar: rama `feat/ops-v2-quality`, commits, capturas antes/después (antes: `docs/ops-v2/capturas/` y
  `docs/ops-ux-audit/capturas/`), evidencia de pruebas, problemas corregidos, limitaciones reales, cambios pendientes de aprobación,
  procedimiento de despliegue y rollback. **No fusionar con main** hasta que el operador apruebe.

---

## 4. Plan de implementación sugerido (orden y archivos)

1. **Base visual** (etapa 1+7 CSS): reescribir `styles/tokens.css` con la paleta nueva + tintes (`--tint-info`, `--tint-ok`, …, y por
   plataforma/fuente); `base.css` sin `!important` (subir alturas en los componentes); crear `styles/components.css`, `news.css`,
  `videos.css`, `instagram.css`, `operations.css`; ir borrando `legacy.css` sección por sección a medida que cada pantalla se rehace.
   Tipografía: `--font-body: Barlow`; títulos de sección en Barlow 700 (no Condensed); Anton solo en el logotipo/acentos.
2. **Íconos**: `components/Icon.tsx` con paths de Lucide (ISC) + `components/BrandIcon.tsx` (Simple Icons CC0: Instagram, Facebook,
   WhatsApp, WordPress, X, YouTube) + archivos de licencia.
3. **Armazón** (`app/App.tsx`, `components/Navigation.tsx`, `PageHeader.tsx`): logo → Inicio, botón Inicio/menú, Volver en detalles,
   `Más` como menú (`#/mas` sin sub = menú), quitar el tope de 1100 px (`.workspace`), paneles lista+detalle ≥1024 px, guardar/restaurar
   estado de lista y scroll por sección. Renombrar Hoy→Inicio (hash `#/inicio`, aceptar `#/hoy` como alias).
4. **Noticias**: `features/news/news-identity.ts` (isWordpressImport, articleImage robusta, newsKind, publishedInfo desde comandos,
   batchKeys desde el último `scraper.details`), `components/news/NewsCard.tsx` + `NewsList.tsx` + `ImageFallback.tsx`,
   `features/news/found/Found.tsx` (barra compacta + `FilterSheet` + barra contextual "Preparar N"), `prepared/Prepared.tsx`
   (filtros: Esta tanda / Pendientes de revisión / Importadas de WordPress; lista + `NewsEditor` al abrir; acciones destructivas fuera),
   `published/Published.tsx` (posts de `wordpress.posts`, búsqueda, abrir, redistribuir con `PublicationDialog`), `editor/NewsEditor.tsx`,
   `ManualNews` a `features/news/manual/`. Borrar `content.tsx` al final. Pruebas puras de identidad/imagen/clasificación/tanda.
5. **Videos**: `Videos.tsx` lista primero; `NewVideoSheet.tsx` (pestañas Enlaces / Archivo; contexto + título + caption + modo; lista de
   inválidos/duplicados); `VideoEditor.tsx` (reemplaza `VideoJobCard`: textarea de título, caption amplio, preview plegable, estado por
   comando real, descarga en el detalle); `PublicationDialog`; selección múltiple con botón "Seleccionar".
   Backend mínimo del contexto (§2.10) en Ops (contratos/servidor/agente) y Manager.
6. **Instagram**: pestañas Publicación manual / Pendientes, tarjetas con placa grande y caption, íconos.
7. **Inicio**: tarjetas de acción, pendientes, en curso, publicado reciente con títulos reales; alertas según §2.13–14.
8. **Validación**: fixtures en `mock.mjs`, `validar-v2.mjs` con capturas viewport + completas, revisar a ojo, pruebas vitest nuevas,
   docs (README, CLAUDE.md, docs/ARCHITECTURE.md, `docs/OPS_V2_QUALITY_PROGRESS.md`), informe final.

---

## 5. Comandos útiles

```bash
# Suite completa (Ops)
npm run typecheck; npm run lint; npx vitest run; npm run build:web; npm run build:server   # build:server incluye check:hostinger

# Validación visual con datos ficticios (desde una carpeta temporal fuera del repo)
npx vite build --config vite.config.ts --outDir <TMP>/build --emptyOutDir
node docs/ops-ux-audit/herramientas/mock.mjs <TMP>/build 5180        # en segundo plano; responde 405 a todo lo que no sea GET
node docs/ops-ux-audit/herramientas/validar-v2.mjs <TMP>/shots 5180  # capturas + metricas.json
# Los módulos ESM se importan con file:///C:/... en Windows.

# Manager (clon de trabajo) — pruebas sin red
cd C:\HolaSalta\HolaSaltaManager_refactor
.venv\Scripts\python.exe -m pytest tests -q --ignore=tests/test_scraper_eloncesalta.py
# News (clon de trabajo), si se tocara (no debería hacer falta)
cd C:\HolaSalta\NewsAutoPublisher_xengine; venv\Scripts\python -m pytest tests -q
```

Notas del entorno: Windows + Git Bash; Node 22; Chrome en `C:/Program Files/Google/Chrome/Application/chrome.exe`.
El clon del Manager estaba en la rama `fix/ops-titulo-y-enlaces` (ya integrada al main local `C:\HolaSalta\WebApp_HolaSalta`);
crear `feat/ops-v2-quality` desde el main del Manager (`git fetch local-main` / `git log local-main/...`), nunca `git checkout main`
a mano en producción.

---

## 6. Reglas que no se negocian (de ARQUITECTURA.md y CLAUDE.md)

- FERNANDO es producción. Se trabaja en clones (`Ops_xengine`, `HolaSaltaManager_refactor`, `NewsAutoPublisher_xengine`), nunca en
  `Ops`, `WebApp_HolaSalta`, `Scrapping_HolaSalta`. No crear repos, worktrees ni copias.
- Nada se despliega, reinicia ni cambia en `.env` sin orden explícita del operador. Nunca arrancar el backend a mano.
- Un solo dueño por capacidad: prompts e IA en News; Ops solo panel/agente. No duplicar código entre repos.
- Repo de Ops **público**: sin secretos, datos de personas ni detalles sensibles (fixtures ficticios).
- Nunca reintentar un envío incierto; `forceResend` solo por pedido explícito de una persona.
- `.ps1` solo ASCII; textos y docs en castellano (rioplatense en la interfaz: voseo).
- No publicar nada real ni llamar a la IA para validar el diseño.
- Despliegue Ops (cuando el operador apruebe): avance rápido de `main` → Hostinger despliega solo. Si cambian agente/contratos:
  en FERNANDO `cd C:\HolaSalta\Ops; git pull; .\scripts\deploy.ps1`. Manager: `git pull` en producción y reinicio vía supervisor según
  ARQUITECTURA §6 (con `common_queue_depth: 0`). Orden: Manager antes que Ops si se agrega `editorial_context`.
- Rollback Ops: etiqueta `pre-ops-v2` (main antes de V2) y `981ba5a` (V2 actual); revertir el merge en `main`.
