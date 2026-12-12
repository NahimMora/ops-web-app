# HolaSalta Ops — resumen independiente de la auditoría

12/12/2026. Investigación de solo lectura; no se implementó el rediseño ni se operó producción.

Ops tiene las capacidades de una mesa editorial, pero obliga al operador a relacionar noticias/videos, comandos remotos, trabajos locales y resultados externos. La prioridad es dar continuidad al trabajo y claridad al resultado, además de renovar el aspecto visual.

## Hallazgos principales

- **Ediciones frágiles:** los borradores viven en estado React y las secciones se desmontan al navegar. Preparadas protege frente a refrescos de snapshots, pero no equivale a persistencia al cambiar de pantalla o recargar.
- **Resultados poco editoriales:** Videos oculta resultados por destino en JSON. Éxito parcial, publicación incierta y archivo local eliminado necesitan una explicación visible.
- **Seguimiento desactualizado:** el detalle de un comando conserva el objeto que se abrió mientras el listado sigue actualizándose.
- **Guardado/render confusos:** el backend ya corrigió el cambio de título para renderizar en segundo plano. La tarjeta debe explicar esa espera y diferenciarla de un cambio de caption, que no renderiza.
- **Publicación desigual:** noticias tienen revisión final; videos, lotes y redistribución web no ofrecen una revisión equivalente.
- **Salud sobregeneralizada:** agente desconectado no demuestra que News o un proceso local iniciado estén detenidos.
- **Edición estrecha:** títulos de una línea y captions dentro de tarjetas dificultan trabajar con textos largos.
- **Estética comprobable:** CSS usa fondos violetas oscuros, degradados fucsia-violeta, muchas tarjetas y textos auxiliares de 9–11 px. Hay reglas responsive, pero falta validación en navegador real.

## Uso real: qué sabemos

Se accedió en lectura a FERNANDO. El monitor conserva 361 registros con finalizaciones entre el 2 y el 12 de diciembre UTC:

| Tipo | Registros |
|---|---:|
| Procesar video | 171 |
| Lotes de video | 151 |
| Publicar video | 23 |
| Publicar noticias | 16 |

Hay 319 completed, 25 failed, 15 partial_success y 2 cancelled. Lotes e hijos se superponen; los registros no equivalen a piezas únicas ni acciones humanas. La retención y la limpieza sesgan la muestra. No se calcularon tasas mensuales ni rankings de pantallas.

La documentación registra incidentes previos de cambios de título, URL rechazadas, duplicados bloqueados e IDs eliminados. Los dos primeros tienen correcciones documentadas del 12/12: no se presentan como defectos técnicos pendientes.

No hay evidencia suficiente para contar visitas, todas las ediciones, revisiones o descargas efectivas. Hace falta agregado de comandos/auditoría de MySQL y observación de sesiones. No hacen falta credenciales en el informe.

## Organización propuesta

- **Noticias:** fuentes, en preparación/listas y nueva noticia.
- **Videos:** URL/archivo/lote y detalle con texto, preview, destinos y descarga.
- **Publicaciones:** resultados y redistribución con registros existentes.
- **Atención:** incidentes, parciales, incertidumbre e intervención de Instagram.
- **Estado del sistema:** diagnóstico, comandos, trabajos, mantenimiento y administración.
- **Cuenta:** seguridad.

Conservar capacidades, permisos y acciones manuales de Instagram. No crear una bandeja única sin correlación fiable de piezas.

## Identidad y dirección visual

El logo inspeccionado y los recursos de marca respaldan fucsia #ED1666, blanco, tinta y grises, con Anton y Barlow. El monograma HS y el violeta del panel no reproducen el logo real.

Evaluar tres alternativas: redacción clara, mesa audiovisual oscura y mixta por tarea. Compararlas usando noticia larga, video en preparación, publicación parcial y alerta. No se eligió una dirección definitiva.

## Orden recomendado

1. Resultados por destino y tratamiento de incertidumbre.
2. Seguimiento vivo y guardado/render explícitos.
3. Continuidad de borradores y prevención de descarte.
4. Revisión contextual antes de publicar.
5. Editor amplio, legibilidad y accesibilidad.
6. Reorganización editorial e identidad visual.

El rediseño base puede conservar APIs y motores. Borradores entre dispositivos, concurrencia y nuevos indicadores de frescura podrían necesitar contratos adicionales y deben discutirse aparte.

## Decisiones pendientes

Cantidad de operadores y uso móvil; qué significa guardar; texto borrador frente a final con reescritura; revisión de lotes; dirección visual; avisos que interrumpen; presentación de X suspendido; alcance futuro de limpieza frente al historial.

No hubo capturas autenticadas ni prueba visual responsive: no había navegador interactivo disponible. Tampoco se inspeccionó el feed visual reciente de Instagram ni MySQL de Hostinger.

El [informe completo](OPS_UX_AUDIT.md) incluye inventario de 11 secciones más acceso y subcomponentes, mapas actual/propuesto, flujos con conteos estáticos, 20 problemas con evidencia/impacto/solución/prioridad, riesgos y archivos de futura implementación. Ambos documentos están disponibles en docs/ de este repositorio.
