# Motor de X en Ops

Rama `feat/x-engine`, desde `7ddea45`. Sin desplegar. Probado con datos simulados. Sin dependencias ni migraciones nuevas.

## Monitor

Las alertas de X salen de `platforms.x.engine` en `/health`, no de cada trabajo o evento.

| Situación | Mail |
|---|---|
| Funcionando, publicando, sin trabajos, desactivado o sesión sin validar | No |
| Post manual sin confirmar, o cualquiera publicado en otra cuenta | Enseguida |
| Falla suelta o post sin confirmar del publicador automático | No. Desde tres fallas seguidas cuenta como problema de X |
| Sin sesión o cuenta restringida | Enseguida, uno solo con la cantidad de trabajos afectados |
| Red, servidores de X o límite corto | Solo si sigue abierto 30 minutos |
| Cupo diario | Nunca |
| Sigue sin resolver | Un recordatorio por día |
| Se resolvió | Uno, si antes se había avisado |

Un trabajo que falló en X por un incidente abierto no genera otro mail. Sigue en el reporte. Si falló por otra causa, avisa como siempre. WhatsApp, WordPress y el resto no cambian. Sin `engine` en `/health` (backend anterior) rigen las reglas viejas.

## Panel: Automatización > Motor de X

Motor, estado, sesión, última validación, trabajos en curso, próximo intento (aclara si lo informó X o es una pausa propia), incidentes, últimos posts con enlace y posts para resolver.

**Resolver** usa el comando `x.resolve` por el agente local. El backend sigue sin exponerse a internet.

- Solo administradores, con confirmación.
- "Está publicado" exige el enlace; el backend comprueba en X la cuenta, el contenido y la hora.
- "No salió" se rechaza mientras el post todavía podría aparecer, o si el backend lo encuentra en la cuenta.
- Si el backend rechaza la respuesta, el panel muestra el motivo.
- Los automáticos sin confirmar aparecen una semana, como opcionales.
- Queda en la auditoría de Ops y en la del backend, unidas por el id del comando.

## Scripts

`supervisor.ps1` no asume ningún navegador de X: sin cambios. `deploy.ps1` espera hasta 2 minutos si hay un post en curso antes de reiniciar el backend.

## Pruebas

106 pasan, con lint, tipos y build correctos. Incluyen:

- Un problema compartido que afecta a muchos trabajos manda un solo mail.
- Con un incidente de X abierto siguen llegando las demás alertas: backend, agente, supervisor, panel, disco, WhatsApp, Baileys, WordPress, Instagram y descargas.

El panel se probó en Chromium con el servidor y el agente compilados (`backend/tests/test_x_ops_panel.py` del backend): estados, enlaces, resolución, rechazos, cupo, sesión vencida y un operador sin permiso.

Despliegue: primero Ops, después el backend. Para volver atrás alcanza con el commit anterior.
