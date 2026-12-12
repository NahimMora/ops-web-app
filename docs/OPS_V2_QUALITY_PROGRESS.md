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
| 1 Visual | en curso: `components/Icon.tsx` (54 íconos Lucide ISC, generador `docs/ops-ux-audit/herramientas/gen-icons.mjs`), `styles/tokens.css` con la paleta nueva y Barlow normal. Falta: aplicar en componentes, sacar Condensed de `base.css`, reemplazar `components/Icons.tsx` viejo | ver git log |
| 2 Navegación | pendiente | |
| 3 Noticias | en curso: lógica lista y probada en `features/news/news-identity.ts` (isWordpressImport, newsImage, latestBatch, publishHistory, filterPrepared) y `lib/news-image.ts` (ya usada por `articleImage`: arregla las fotos de las preparadas). Falta toda la interfaz: NewsCard/NewsList, Encontradas con barra compacta + FilterSheet + barra contextual, Preparadas lista + editor al abrir + filtros Esta tanda/Pendientes/Importadas, Publicadas, dividir content.tsx | ver git log |
| 4 Videos (+ contexto editorial) | pendiente | |
| 5 Instagram | pendiente | |
| 6 Inicio/operación | pendiente | |
| 7 Código/CSS | pendiente | |
| 8 Validación | pendiente | |
