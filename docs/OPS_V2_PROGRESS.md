# Ops V2: progreso (rama `feat/ops-v2`)

| Etapa | Estado | Commit | Pruebas |
|---|---|---|---|
| 1 Flujos de video | hecha: `features/videos/*` conectado en App.tsx; 137+ pruebas, typecheck y lint sin errores | - | `ops-v2-results`, `ops-v2-videos` |
| 2-10 | pendientes | - | - |

Siguiente: etapa 2 (reestructurar App.tsx en `app/` y `features/`, mover Scrapers/Preparadas/Instagram).
Restricción del servidor (no es del frontend): todos los altas de video comparten el recurso `video:pipeline`; un pedido
nuevo se acepta pero espera al anterior. La interfaz lo muestra como "En cola, espera el anterior".
