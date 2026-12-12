# Ops V2: progreso (rama `feat/ops-v2`)

Estado: etapas 1 a 10 hechas en lo estructural; pulido interno de Scrapers/Preparadas pendiente (ver Límites). Sin fusionar con `main`, sin desplegar.

| Etapa | Qué quedó | Pruebas |
|---|---|---|
| 1 Videos | Un campo de enlaces (1..100); aceptar y mandar otro sin recargar; se limpia solo lo aceptado; si falla se conserva; pedidos en espera visibles; modos de texto "Generar automáticamente / Escribir manualmente / Sin generación automática"; campos vacíos no viajan como edición; `VideoJobCard` con protección frente al polling, aviso de conflicto y 7 estados; no se publica una versión sin guardar; destinos por publicación con X deshabilitado; resultado real por destino y página | `ops-v2-results`, `ops-v2-videos`, `ops-v2-render` |
| 2 Estructura | `App.tsx` (~1000 líneas) a `app/` + una carpeta por área + `lib/` | las 113 previas siguen verdes |
| 3 Visual | Tokens, Barlow/Anton propias, logo oficial, sin degradados/violeta, texto >= 13 px, objetivos >= 44 px | `validar-v2.mjs` |
| 4 Navegación | Hoy/Videos/Noticias/Instagram/Más con hash, barra inferior (móvil) y riel (ancho), bandeja de trabajos, borradores locales por cuenta | `sections`, `drafts` |
| 5 Videos | Lista compacta, filtros, búsqueda, 20 en 20, detalle | `video-list` |
| 6 Noticias | Una sección: Encontradas, Preparadas, Publicadas, Nueva noticia; vista compacta por defecto; X deshabilitado | render |
| 7 Instagram | Cola manual + pendientes en una sección; nada se marca como publicado desde la interfaz | existentes |
| 8 Hoy/Más | Hoy con atención, en curso y últimos resultados; Estado del sistema; Avisos; Mantenimiento (acciones que borran, con su efecto real); Cuenta con borradores | `Hoy` helpers |
| 9 | Castellano rioplatense en lo nuevo, foco visible, salto al contenido, movimiento reducido, manifest mínimo (sin service worker) | métricas |
| 10 | typecheck, lint (0 errores), 146 pruebas, build; capturas 320/390/430/768/1440 con datos ficticios | ver abajo |

## Validación visual
`docs/ops-ux-audit/herramientas/validar-v2.mjs` (Chrome headless, mock de solo lectura): 13 vistas x 5 anchos, sin desborde horizontal,
sin objetivo táctil < 44 px, fuentes propias cargadas. Es emulación de pantalla, **no** una prueba en un teléfono físico.
Capturas elegidas en `docs/ops-v2/capturas/`; métricas completas en `docs/ops-v2/metricas.json`.

## Hallazgo del servidor (no del frontend, sin tocar)
Todas las altas (`xvideo.create_url`, `xvideo.batch.create`) comparten el recurso `video:pipeline`: la segunda se acepta pero espera a la primera.
Antes eso parecía "hay que recargar". Ahora se ve en "Pedidos en curso". Cambiarlo es una decisión del backend, no se hizo.

## Límites
- Scrapers y Preparadas siguen siendo los componentes de `features/news/content.tsx` (853 líneas) bajo una navegación unificada; falta dividirlos y
  rediseñar sus tarjetas internas. Quedan textos en inglés en algunos mensajes viejos de esas pantallas.
- `styles/legacy.css` sigue vivo (sin degradados ni violeta, pero con el diseño anterior de tarjetas); se reduce de a poco.
- Sin prueba en teléfono real, sin lectura de pantalla probada, sin service worker ni íconos de instalación.
- Verificado solo con datos ficticios: ninguna publicación real ni llamada de IA.

## Despliegue y vuelta atrás
Nada desplegado. Para desplegar: aprobación del operador, fusionar a `main` (Hostinger despliega solo desde `main`) y `scripts\deploy.ps1`.
Vuelta atrás: revertir el commit de fusión; el contrato servidor/agente no cambió, así que no hay migraciones.
