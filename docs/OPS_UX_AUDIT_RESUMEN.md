# HolaSalta Ops — resumen ejecutivo de la auditoría (actualizado R2)

12/12/2026. Investigación de solo lectura y diseño conceptual: no se implementó el rediseño, no se tocó producción
ni los motores, no se publicó nada. Para compartir con ChatGPT: este resumen + [INVENTARIO_CAPTURAS](ops-ux-audit/INVENTARIO_CAPTURAS.md)
+ las imágenes de `ops-ux-audit/capturas/`. Detalle completo: [OPS_UX_AUDIT.md](OPS_UX_AUDIT.md) (Parte I = Codex,
Parte II = R2). Etiquetas: **[CODEX]** original · **[R2]** nuevo · **[R2-CORR]** corrección.

## Actualización R2b — lectura con sesión autenticada (12/12/2026)

Con tu sesión abierta se leyeron, solo con GET y solo como conteos, los últimos 500 pedidos (25/11–12/12) y la auditoría.
Ver sección 30 del informe. Lo nuevo:

- **P1: X (suspendido) viene marcado y falla en el 100 % de los pedidos que lo incluyen: 24 de 28 publicaciones de
  noticias figuran "Éxito parcial"** solo por eso. El parcial real queda tapado. Destino X deshabilitado y fuera del resultado.
- **Una sola cuenta** usa Ops; no se sabe cuántas personas ni dispositivos. **36 ingresos en 15 días**, cada uno con
  contraseña y 2FA: fricción en el celular (decisión D15 sobre duración de sesión).
- **El "Pendiente" por destino en videos se confirma con datos reales** y es **solo frontend**: el listado ya trae el
  resultado por destino y por página de Facebook; un video "exitoso" puede traer X fallido.
- **Esperas largas** (mediana): lote de videos 28 min, subida de archivo 11 min, publicar video 6 min, publicar noticias 3 min,
  cambiar título 24 s: la bandeja "En curso" es necesaria.
- **Datos reales de diseño**: títulos de video 72 caracteres de mediana (máx. 89), captions hasta 2.100, 130 noticias
  preparadas; la página de Videos mide ~10.000 px en un ancho de 500 px (Publicar a 2.526 px).
- "Datos sincronizados 11/12" no mide frescura (7 de 12 datos figuran no frescos, uno de 145 días).
- Sigue pendiente: dispositivo real (celular), observar 3–5 sesiones y placas/feed de Instagram.

## 1. Decisiones del operador (punto de partida)

Uso frecuente desde **celular y computadora** · interfaz **oscura** · **mobile-first** · identidad **propia de
HolaSalta** (no tablero genérico ni "herramienta de IA") · menos pasos, tarjetas, texto chico y complejidad.

## 2. Cómo se usa Ops de verdad [R2]

Bitácora del agente, 20/10–11/12 (53 días, 2.653 pedidos; son **pedidos, no personas ni piezas**):

| Qué | % de pedidos |
|---|---:|
| **Videos** (lote 521, subir archivo 139, publicar 182, **cambiar título/caption 162**) | **39,3** |
| Publicar noticias | 19,5 |
| Instagram (borrar pendientes 397, **manual 60**) | 17,2 |
| Limpieza (6 comandos en 4 pantallas) | 11,4 |
| Buscar/preparar noticias | 10,1 |
| Automatización, redistribuir web, importar WP | 2,5 |

- **El trabajo se movió**: en octubre dominaban noticias, fuentes e Instagram; desde fines de noviembre domina **Videos**
  (~170 pedidos/semana) y en diciembre vuelve **Instagram manual** (60 en una semana). Las noticias bajaron de ~130 a ~4–8
  por semana mientras la cadena automática publica por su cuenta (reels, historias y videos de WhatsApp: ~85–170/semana).
- **Horarios (Argentina)**: 22,6 % entre 8 y 10 h; **26,8 % entre 20 y 23 h**; 13,7 % de 0 a 3 h; 16 % en fin de semana.
- El formulario de **URL suelta casi no se usa (2)**: se usa el lote (521) y la subida de archivo (139).
- **Dispositivo: no medible hoy.** El servidor no guarda user-agent ni IP. Falta MySQL de Hostinger (sin acceso desde
  FERNANDO); se dejaron 10 consultas de agregados para correr en phpMyAdmin.
- La conexión PC↔Hostinger se corta seguido (~1.770 consultas fallidas y 294 respuestas 403 en el período): "agente
  desconectado" será frecuente y no significa que todo esté detenido.

## 3. Qué se vio en la interfaz real [R2]

56 capturas de la interfaz **actual** en 390/768/1440 px, con **datos ficticios** (sin datos reales, sin ejecutar
nada; no es el sitio autenticado ni un celular físico). Lo más importante:

- **No hay desbordes de página** (base responsive correcta). Lo que falla es la ergonomía móvil.
- **Lo principal queda lejos**: en Videos, la primera tarjeta empieza a 2,4 pantallas y su botón **Publicar a 3,2**;
  en Preparadas, los destinos ocupan la primera pantalla y las noticias empiezan a 1,7.
- **Texto diminuto**: campos de edición de **10–11 px**; más de la mitad del texto visible en móvil es menor de 12 px.
- **Título de video de una línea** (un título largo muestra ~29 %); caption de 82 px; con teclado, el botón queda fuera de vista.
- **Aviso fijo translúcido tapa contenido** (botones en escritorio, el preview con teclado abierto).
- **P1 — Resultado de un video publicado**: el detalle del pedido muestra **"Pendiente" en cada destino** aunque el
  estado sea "Éxito parcial" (y rótulos en inglés). Un parcial se lee como "no salió nada".
- **P1 — Confirmación final**: no cierra con Escape ni es accesible; muestra "5 destinos" con **X (suspendido) marcada**.
- Sin barra inferior, sin foco visible propio, sin `safe-area`; botones de 41 px; 65 de 77 controles de Videos < 44 px.

## 4. Hallazgos de Codex que se conservan [CODEX]

Borradores solo en memoria y secciones que se desmontan · resultados por destino ocultos en JSON · detalle de comando
desactualizado · guardado/render opaco · publicación sin revisión equivalente en videos/lotes/redistribución · salud
sobregeneralizada · edición estrecha · estética violeta/fucsia con 9–11 px · "Limpiar trabajos" puede borrar historial.
Ninguno fue refutado; R2 los reconfirmó por ejecución donde pudo (modales, X por defecto, resultados).

## 5. Identidad visual: punto de partida [R2]

Oscura y neutra, con el fucsia de marca como señal de **decisión humana**:

- Fondo `#141414`, superficies `#1B1B1B/#242424/#2D2D2D`, texto `#F6F4F5` (16,8:1), apagado `#A8A3A6` (6,7:1).
- **Fucsia `#ED1666`** para rellenos (blanco encima = 4,28:1, solo texto grande/negrita; `#E3105F` da 4,66:1); **`#FF4D8D`** como
  texto chico (5,9:1). Una sola acción fucsia por pantalla; sin degradados ni violeta. Turquesa `#5CC6D0` (de la ficha de
  marca) para "en curso".
- **Barlow** para toda la interfaz (campos 16 px), **Barlow Condensed** para números/etiquetas/navegación, **Anton** solo
  en momentos de marca y en la vista previa de la placa. El rótulo manuscrito funciona sobre oscuro; falta una **marca compacta** aprobada.
- No revisado: feed de Instagram y placas recientes (sin acceso).

## 6. Navegación revisada [R2-CORR]

La propuesta de Codex (7 destinos) tiene demasiados para el celular. Propuesta: **Hoy · Videos · Noticias · Instagram · Más**
(barra inferior).

- **Hoy** = qué necesita tu atención + trabajos en curso + últimos resultados por pieza (reemplaza Resumen, Notificaciones activas, Atención).
- **Videos** = lista → detalle (preview vertical, título multilínea, caption completo, destinos, resultados, descarga); alta en una hoja "Nuevo" (links o archivo).
- **Noticias** = Preparadas · Fuentes · Nueva · Publicadas (WordPress/redistribuir).
- **Instagram** = cola manual (tomar/copiar/descargar/ya la publiqué/devolver) y pendientes. *Hipótesis: se hace desde el celular (D2).*
- **Más** = Estado del sistema, Mantenimiento (limpieza con alcance), Notificaciones (historial), Auditoría, Cuenta.

Bandeja "En curso" fija sobre la barra para seguir trabajos al cambiar de sección. En escritorio: barra lateral y
lista + editor + vista previa en paneles. Ninguna capacidad se elimina (matriz en la sección 25 del informe).

## 7. Mejoras por impacto (casi todas solo frontend)

1. Resultado por destino confiable; incierto ≠ fallido (corrige el "Pendiente").
2. Editor de video móvil: título multilínea, caption completo, estado *Sin guardar / Guardado / Preparando nueva versión*.
3. Lista primero; destinos dentro de la hoja de publicar.
4. Borradores locales y aviso de descarte.
5. Barra inferior + bandeja "En curso"; Hoy como atención honesta ("sin conexión con la PC").
6. Confirmación proporcional también en videos, lotes y redistribución.
7. Instagram como destino; tokens de marca, tipografía, 16 px, foco y modales accesibles.
8. Avisos no superpuestos; Mantenimiento único; PWA mínima.

**Requieren contrato/servidor (decidir aparte):** borradores entre dispositivos, concurrencia, último chequeo por fuente,
user-agent, estado real de News sin conexión. **No se toca** ningún motor ni las correcciones de V4.

## 8. Riesgos principales

Reinterpretar mal el `result` de videos (validar con un `platform_results` real) · borradores locales con texto
editorial en el navegador · barra inferior vs teclado · costo de cargar tipografías en datos móviles · hallazgos
visuales con datos ficticios que conviene reconfirmar con reales.

## 9. Decisiones que necesito de vos

D1 cuántas personas y desde qué dispositivo · **D2 Instagram manual ¿desde el celular?** · **D3 4 destinos + Más** ·
D4 marca compacta · D5 tipografía propia autoalojada · D6 fucsia exacto · D7 borradores locales o en servidor ·
D8 qué significa "guardar" con reescritura · D9 confirmación en videos/lotes · D10 alcance de "Limpiar trabajos" ·
D11 X suspendido (ahora P1) · D15 duración de sesión · D12 qué avisos interrumpen · D13 PWA · D14 instrumentación de dispositivo. Detalle y
recomendaciones: sección 28 del informe.

## 10. Para cerrar lo que falta

(1) Correr `ops-ux-audit/datos/consultas_mysql_solo_lectura.sql` en phpMyAdmin (solo agregados). (2) Mirar las capturas
en el celular real (teclado, zoom de iOS, barra del navegador). (3) Pasar 4–6 placas recientes y un fotograma de cada
layout de reel. (4) Observar 3–5 sesiones. (5) Llevar este resumen e inventario a ChatGPT para definir prototipos.
No se empieza a implementar hasta aprobar el diseño.
