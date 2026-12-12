# Ops V2 calidad (rama `feat/ops-v2-quality`, desde main 981ba5a)

Registro breve para retomar tras compactación.

## Hallazgos verificados (datos reales leídos en FERNANDO, solo lectura)
- `Noticias_completas.json`: 231 piezas, 200 importadas de WordPress (`wordpress_imported`, `source: web`), 31 editoriales.
- En las editoriales, `imagen`/`imagen_optimizada` son rutas locales de Windows (no sirven en el navegador); `imagenes_url` llega a veces
  como texto con formato de lista de Python; `preview_image_url` (R2) solo en 9 de 31. Por eso faltaban fotos.
- Ops publica en modo directo (`directNewsItems`): el Manager no marca la nota guardada como publicada. Lo publicado se sabe por el
  historial de comandos `news.publish` (ventana reciente).
- `scraper.details` / `scraper.all.details` devuelven las piezas preparadas (`articles`): identidad real de la tanda.

## Etapas
| # | Estado | Commit |
|---|---|---|
| 0 Traspaso | `continuar-codex.md` en la raíz con todo el plan | ver git log |
| 1 Visual | Icon central, paleta, tarjetas, Barlow, revisión móvil de hojas | ver historial |
| 2 Navegación | Inicio, menú Más, barra móvil y alertas críticas | 0db92e4 |
| 3 Noticias | hecha (falta solo validación final a 5 anchos): `features/news/{found,prepared,published,manual,editor}/`, `news-identity.ts`, `components/news/NewsCard.tsx`, `components/publishing/{PublishSheet,WhatsAppSelector}.tsx`, `components/ui/*`, `lib/list-memory.ts` (estado de cada lista en sessionStorage), `content.tsx` borrado. Preparadas: filtros Recién preparadas / Para revisar / Traídas de WordPress; editor al abrir; borradores por cuenta en localStorage (`ops.draft.v1:<user>:prepared:all`). Encontradas: barra compacta + hoja de filtros + barra contextual + "Ver las noticias que acabás de preparar". Publicadas: lista común + compartir en diálogo. Limpiezas e importación a Mantenimiento | 075785c, 7b36f97, 4b87496 |
| 4 Videos (+ contexto editorial) | Alta conectada, selección explícita y comandos en detalle. Manager a52121d, 9 pruebas de contexto correctas. | 80aca24 |
| 5 Instagram | Manual y pendientes con acceso directo, placas, texto, descarga y prioridad por intervención | 63463a5 |
| 6 Inicio/operación | implementado | 0db92e4 |
| 7 Código/CSS | Separados estilos de Videos e Instagram y hook de avisos, retiradas reglas de listas anteriores. Se conserva CSS compartido aún usado. | ver historial |
| 8 Validación | Auditoría final. Ops 172 correctas. Manager 628 correctas y un error de colección en el scraper El Once Salta. Se midieron 75 combinaciones de vista y ancho. Ver [informe](ops-v2/calidad/README.md). | be371f5, b6362d1, 5c0f276 |

## Notas para seguir
- Capturas: `node docs/ops-ux-audit/herramientas/capturar.mjs <puerto> 390x844,1440x900 "noticias/preparadas,lugar!js-a-ejecutar" [--full]`
  (desde una carpeta temporal: escribe en `./shots`). El mock usa imágenes con URL absoluta (`img()`), editoriales con rutas locales,
  200 importadas en `news.current`, 100 posts y un `scraper.details` terminado.
- Las reglas globales de `button` de legacy.css/base.css están envueltas en `:where()` (especificidad cero) para que los componentes
  nuevos (`.btn`, `.icon-btn`, `.news-card-main`, `.segmented button`) no se pisen. Al borrar legacy.css, conservar un reset neutro.
