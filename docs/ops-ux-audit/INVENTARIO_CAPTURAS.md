# Inventario de capturas — auditoría visual de Ops (R2, 12/12/2026)

## Qué son estas capturas (leer antes de usarlas)

- Son la **interfaz real y actual de Ops**: el código de `apps/web` de la rama `main`/`release/v4-rc1` (SHA de árbol
  `2eb6a52`), compilado con `vite build` hacia una carpeta temporal y servido en `127.0.0.1`.
- Los **datos son ficticios** ("Demo", `operador@ejemplo.test`, "Grupo demo 3", imágenes grises generadas). No se leyó
  ninguna noticia, video, grupo, correo ni URL real. Por eso **no hace falta anonimizar**: no hay datos reales en las
  imágenes. La tarea de recorrido solo envió pedidos `GET`; el servidor de capturas responde 405 a cualquier otro método.
- **No son capturas del sitio ops.holasalta.com autenticado.** No había extensión de Chrome conectada ni se puede entrar
  con contraseña y 2FA desde la sesión de Claude. Se usó Chrome headless en FERNANDO (unos segundos de CPU, sin
  Remotion, sin backend, sin agente, sin red externa). Qué NO sustituye: lo que dependa de datos reales (longitud real
  de títulos, formas reales de `platform_results`, volumen de listas), de un celular físico (teclado virtual real,
  barra del navegador, gestos, safe-area) y de Safari/iOS.
- Emulación móvil: 390×844 y 768×1024 con `mobile=true`, factor de píxeles 2 (las imágenes de 390 miden 780 px de
  ancho). Escritorio: 1440×900, factor 1.
- "Teclado virtual simulado" = se recortó la altura de la ventana a 520 px y se enfocó el campo. Aproxima el espacio
  que queda con teclado, no el comportamiento real del navegador del celular.
- Los datos ficticios incluyen casos de estrés a propósito: un título de 181 caracteres, un caption largo con emojis,
  un video parcial, uno con título cambiado y nueva versión pendiente, uno fallido, uno sin título, comando
  `requires_attention`, `completed_unverified`, notificación crítica con agente sin conexión.
- Herramientas para reproducirlas: `docs/ops-ux-audit/herramientas/` (Node 22 sin dependencias nuevas). Mediciones
  crudas: `docs/ops-ux-audit/datos/metrics.json` e `interaction*.json`.

## A. Páginas completas (33)

Ruta: `docs/ops-ux-audit/capturas/pagina-completa/<ancho>-<nn>-<sección>.png`. Una por sección y ancho
(390, 768, 1440 × 11 secciones). Sirven para ver largo de página y orden del contenido; en 390 las más altas
(Videos 9.378 px, Preparadas 10.428 px) se ven reducidas: para leer, usar las de la sección B.

| nn | Sección (pestaña actual) | 390 | 768 | 1440 |
|---|---|---|---|---|
| 01 | Resumen | `390-01-resumen` | `768-01-resumen` | `1440-01-resumen` |
| 02 | Scrapers | `390-02-scrapers` | `768-02-scrapers` | `1440-02-scrapers` |
| 03 | Preparadas | `390-03-preparadas` | `768-03-preparadas` | `1440-03-preparadas` |
| 04 | Publicación manual | `390-04-manual` | `768-04-manual` | `1440-04-manual` |
| 05 | WordPress | `390-05-wordpress` | `768-05-wordpress` | `1440-05-wordpress` |
| 06 | Videos | `390-06-videos` | `768-06-videos` | `1440-06-videos` |
| 07 | Automatización | `390-07-automatizacion` | `768-07-automatizacion` | `1440-07-automatizacion` |
| 08 | Cola de trabajos | `390-08-cola` | `768-08-cola` | `1440-08-cola` |
| 09 | Notificaciones | `390-09-notificaciones` | `768-09-notificaciones` | `1440-09-notificaciones` |
| 10 | Auditoría | `390-10-auditoria` | `768-10-auditoria` | `1440-10-auditoria` |
| 11 | Seguridad | `390-11-seguridad` | `768-11-seguridad` | `1440-11-seguridad` |

(Todas `.png`.) Alto de página en 390: Resumen 1.989 px, Scrapers 2.963, Preparadas 5.214, Manual 1.943, WordPress
1.284, Videos 4.689, Automatización 2.424, Cola 1.503, Notificaciones 844, Auditoría 1.051, Seguridad 844
(pantalla de 844 px de alto).

## B. Pantalla visible e interacciones (23)

Ruta: `docs/ops-ux-audit/capturas/interaccion/`. Qué mirar en cada una:

| Archivo | Viewport | Estado | Qué mirar |
|---|---|---|---|
| `m01-resumen-pliegue` | 390 | Resumen, primera pantalla | Aviso sticky de Instagram ocupa ~110 px (13 % del pliegue); 4 métricas antes de las acciones |
| `m02-menu-abierto` | 390 | Menú lateral abierto | 11 ítems en 3 grupos, botones de 41 px, estado de la PC al pie |
| `m03-preparadas-pliegue` | 390 | Preparadas, sin selección | Los destinos (5, con X marcada) ocupan toda la primera pantalla; las noticias empiezan en y=1.430 |
| `m04-preparadas-revision-publicacion` | 390 | Confirmación final | "5 destinos", sin detalle por destino/texto final; X aparece como destino; casilla de reenvío |
| `m05-videos-tarjeta` | 390 | Tarjeta de video lista | Preview vertical 302×360, título y caption en la misma tarjeta, 4 botones |
| `m06-videos-titulo-teclado-simulado` | 390×520 | Título largo enfocado | Campo de una línea (se ve ~29 % del texto); el **aviso sticky tapa el preview** |
| `m07-videos-caption-teclado-simulado` | 390×520 | Caption enfocado | Caption de 82 px de alto (16 % de la pantalla con teclado); botones fuera de vista |
| `m08-manual-pliegue` | 390 | Publicación manual | Formulario; botón de revisión recién en y=1.786 |
| `m09-manual-titulo-teclado-simulado` | 390×520 | Título manual enfocado | Mismo problema de título de una línea |
| `m10-cola-pliegue` | 390 | Cola de trabajos | Tabla con scroll horizontal interno |
| `m11-cola-detalle` | 390 | Detalle de un video parcial | Insignia "Éxito parcial" arriba y cada destino en "Pendiente" abajo; etiquetas en inglés |
| `m12-notificaciones` | 390 | Centro de notificaciones | Críticas/avisos/informativas; leer ≠ resolver |
| `m13-automatizacion-pliegue` | 390 | Automatización | Texto técnico de runtime/sesiones |
| `m14-wordpress-pliegue` | 390 | WordPress | Lista con miniatura |
| `m15-scrapers-pliegue` | 390 | Scrapers | Primer artículo en y=832 |
| `t01-videos-pliegue` | 768 | Videos | Dos columnas de tarjetas |
| `t02-preparadas-pliegue` | 768 | Preparadas | Misma estructura que móvil |
| `t03-menu-abierto` | 768 | Menú | Sigue siendo hamburguesa en tablet |
| `d01-preparadas-revision` | 1440 | Confirmación final | Mismo modal que en móvil |
| `d02-videos-pliegue` | 1440 | Videos | Formularios de entrada antes de los videos |
| `d03-videos-parcial` | 1440 | Videos, tarjetas lista/parcial/fallido/en cola | Aviso sticky translúcido **superpuesto sobre los botones**; "Ver resultados por plataforma" en letra de 9–10 px |
| `d04-cola-detalle` | 1440 | Detalle de un video parcial | Igual que m11 con campos en inglés ("Job Id", "Platform Results") |
| `d05-automatizacion` | 1440 | Automatización | Referencia de escritorio |

## C. Capturas que faltan (no se pudieron obtener)

Sitio real autenticado; Safari/iOS y Chrome en un teléfono; teclado virtual real; un título largo real; el flujo
completo de subida de archivo (no se cargó ningún archivo); el estado "publicando" con barra indeterminada; el feed
actual de Instagram y las placas publicadas (sin acceso; ver el informe, sección 18).
