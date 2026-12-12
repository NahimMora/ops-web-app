# Ops V2: progreso (rama `feat/ops-v2`)

| Etapa | Estado | Commit | Pruebas |
|---|---|---|---|
| 1 Flujos de video | hecha: `features/videos/*` conectado en App.tsx; 137+ pruebas, typecheck y lint sin errores | - | `ops-v2-results`, `ops-v2-videos` |
| 3 Sistema visual | hecho: tokens, fuentes Barlow/Anton propias (`public/fonts`), logo oficial, sin degradados/violeta, objetivos 44 px | ver git log | validar-v2.mjs |
| 4 Navegacion | hecho: Hoy/Videos/Noticias/Instagram/Mas (hash), bandeja de trabajos, borradores locales por cuenta | ver git log | sections, drafts |
| 5 Videos | hecho: lista compacta + filtros + busqueda + carga de 20 en 20 + detalle | ver git log | video-list |
| 6-8 | Noticias reunidas en una seccion (Encontradas/Preparadas/Publicadas/Nueva), Instagram, Hoy, Mas, Mantenimiento, Cuenta: estructura hecha; falta pulido interno de Scrapers/Preparadas | - | - |
| 9-10 | pendientes: textos, accesibilidad, manifest, pruebas finales, docs, informe | - | - |

Siguiente: etapa 2 (reestructurar App.tsx en `app/` y `features/`, mover Scrapers/Preparadas/Instagram).
Restricción del servidor (no es del frontend): todos los altas de video comparten el recurso `video:pipeline`; un pedido
nuevo se acepta pero espera al anterior. La interfaz lo muestra como "En cola, espera el anterior".
