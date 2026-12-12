# Ops V2 · Revisión del 12 de diciembre de 2026

[Comparación antes y después](index.html) · [320 px](panel320.png) · [390 px](panel390.png) · [Escritorio](panel1440.png) · [Métricas](metricas.json)

## Cambios verificados

- 80aca24 conecta el alta desde Inicio y Videos, la selección explícita y el seguimiento de comandos del editor.
- 63463a5 separa Instagram manual y pendientes. Descargar o copiar no confirma la publicación.
- 3a32d96 compacta la cola y corrige las pestañas que desaparecían al reducir la altura de la hoja.
- de05a6b limita la selección de noticias a la vista filtrada, ajusta controles de publicación y adapta Trabajos a pantallas angostas.

## Evidencia

TypeScript y ESLint correctos. Vitest con dos procesos pasó 164 pruebas en 26 archivos. La compilación de servidor, agente, monitor y web pasó el control del punto de entrada de Hostinger. En Manager pasaron 108 pruebas de contexto, redactor y procesamiento de videos con pytest. El recorrido se probó por tramos con dobles de prueba. Sin IA, almacenamiento remoto, MySQL real ni publicaciones.

Se midieron 16 vistas en 320, 390, 430, 768 y 1440 px con Chrome y datos ficticios. Se revisó visualmente una selección móvil y de escritorio. Se corrigieron las pestañas de origen, los nombres partidos de plataformas, los controles de cola y las columnas de trabajos. Se verificó la vuelta del editor a la lista de 20 videos. En Preparadas se pasó de 5 piezas recientes a 6 de una fuente entre 35 editoriales, después a 200 importadas y de vuelta a las 5 recientes. La clasificación depende del historial disponible. Las imágenes de muestra son ilustrativas. Falta validar teclado y descarga en teléfonos físicos.

## Despliegue pendiente de aprobación

1. Registrar versiones previas y respaldar la base. Con la cola común vacía, integrar primero el cambio de Manager a52121d sobre su base ea4c829 y reiniciar mediante el supervisor según su guía. Verificar que acepte el contexto opcional.
2. Coordinar una pausa de altas. Confirmar que main siga en 981ba5a y que admita avance rápido. La integración de Ops despliega Hostinger automáticamente. Comprobar la migración aditiva temporary_media_uploads_editorial_context y el estado del servidor.
3. Actualizar agente y monitor con la misma revisión de Ops según LOCAL_AGENT_RUNBOOK.md. Verificar conexión y vistas antes de reabrir altas. Un agente anterior podría omitir el contexto.
4. Si falla, pausar altas y revertir los cambios de Ops hasta recuperar el contenido de 981ba5a con un nuevo commit. Restaurar la versión anterior del agente y, si corresponde, Manager. Conservar la columna nullable y los datos. Revisar envíos inciertos antes de cualquier acción manual.
