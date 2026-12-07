# Motor de X en Ops

Rama `feat/x-engine`, desde `7ddea45`. Sin desplegar. Probado con datos simulados. Sin dependencias ni migraciones nuevas.

## Monitor

Las alertas de X salen de `platforms.x.engine` en `/health`, no de cada trabajo o evento.

| Situación | Mail |
|---|---|
| Funcionando, publicando, sin trabajos, desactivado o sesión sin validar | No |
| Post sin confirmar, o publicado en otra cuenta | Enseguida |
| Sin sesión o cuenta restringida | Enseguida, uno solo con la cantidad de trabajos afectados |
| Red, servidores de X o límite corto | Solo si sigue abierto 30 minutos |
| Cupo diario | Solo si dura más de 36 horas |
| Sigue sin resolver | Un recordatorio por día |
| Se resolvió | Uno, si antes se había avisado |

Un trabajo que falló en X por un incidente abierto no genera otro mail. Sigue en el reporte. Si falló por otra causa, avisa como siempre. WhatsApp, WordPress y el resto no cambian. Sin `engine` en `/health` (backend anterior) rigen las reglas viejas.

## Panel: Automatización > Motor de X

Motor, estado, sesión, última validación, trabajos en curso, próximo intento (aclara si lo informó X o es una pausa propia), incidentes, últimos posts con enlace y posts para resolver.

**Resolver** usa el comando `x.resolve` por el agente local. El backend sigue sin exponerse a internet.

- Solo administradores, con confirmación.
- "Está publicado" exige el enlace; el backend comprueba en X que sea de la cuenta.
- "No salió" se rechaza durante los primeros minutos, mientras el post todavía podría aparecer.
- Queda en la auditoría de Ops y en la del backend, unidas por el id del comando.

## Scripts

`supervisor.ps1` no asume ningún navegador de X: sin cambios. `deploy.ps1` espera hasta 2 minutos si hay un post en curso antes de reiniciar el backend.

## Pruebas

94 pasan (11 nuevas en `tests/x-engine.test.ts`), con lint, tipos y build correctos. El panel se probó generando su HTML, no en un navegador.

Despliegue: primero Ops, después el backend. Para volver atrás alcanza con el commit anterior.
