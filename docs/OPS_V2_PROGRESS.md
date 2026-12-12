# Ops V2: progreso (rama `feat/ops-v2`)

| Etapa | Estado | Commit | Pruebas |
|---|---|---|---|
| 1 Flujos de video | lógica lista (`lib/`, `features/videos/video-intake.ts`); falta conectar la interfaz | - | `ops-v2-results`, `ops-v2-videos` |
| 2-10 | pendientes | - | - |

Pendiente inmediato: reemplazar el formulario y `VideoJobCard` de `App.tsx` por componentes que usen esa lógica.
Restricción del servidor (no es del frontend): todos los altas de video comparten el recurso `video:pipeline`; un pedido
nuevo se acepta pero espera al anterior. La interfaz lo muestra como "En cola, espera el anterior".
