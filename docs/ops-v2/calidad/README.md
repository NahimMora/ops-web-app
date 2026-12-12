# Ops V2 · Auditoría final del 12 de diciembre de 2026

**Veredicto: apto para producción con despliegue coordinado.** Revisión de la rama desde 71f5b29 contra main 981ba5a. Sin despliegue, envíos ni cambios en producción.

[Antes y después](index.html) · [320 px](panel320.png) · [390 px](panel390.png) · [Escritorio](panel1440.png) · [Mediciones finales](metricas-final.json)

## Problemas corregidos

- **b6362d1 · Noticias.** Un lote podía asignar el mismo resultado a todas las piezas. El panel cruza el índice de cada resultado de Manager con la noticia enviada y conserva evidencia por destino. El resumen solo se usa para una pieza. Una tanda de prueba de cinco notas se recuperó por identidad. Entre 35 editoriales quedaron dos para revisar, seis confirmadas y 27 sin datos suficientes. Las 200 importadas tienen su propio filtro. Se verificaron borradores, selección y vuelta a Inicio.
- **5c0f276 · Operación.** Al reabrir Publicar, un comando terminado podía ocultar los destinos. Se permite elegir otro destino y se protegen los confirmados e inciertos. Se distinguen revisiones de render y descarga. Las respuestas de consultas anteriores ya no pisan la última. Videos combina lista y editor en escritorio. En el teléfono se compactaron las opciones de texto. Instagram muestra incidencias de la cola y bloquea acciones repetidas durante el pedido.
- **be371f5 · Migración.** Tras un corte entre ALTER y el registro de v4, el arranque fallaba por columna duplicada. Se comprobó la recuperación validando tipo y nulabilidad. La prueba en MariaDB 10.4.32 temporal sin TCP cubrió esquema v3, fila antigua, migración repetida, corte simulado y lectura de contexto nuevo con Unicode.

## Evidencia y límites

Ops pasó 172 pruebas en 26 archivos, TypeScript, ESLint, build completo y control de entrada de Hostinger. En Manager a52121d se ejecutó pytest completo con continuación ante errores de colección. Pasaron 628 pruebas. No se cargó test_scraper_eloncesalta.py porque faltan eloncesalta_debug.html y eloncesalta_noticia_debug.html. El módulo es ajeno al cambio y no se alteró.

Las pruebas por tramos cubrieron contexto solo, título o caption propios, ambos, archivo sin datos y compatibilidad anterior. Con el redactor de News simulado, dos contextos diferentes sobre el mismo material produjeron dos entradas y al repetir el primero se reutilizó la caché. El contexto se envía como material separado. Se probaron carga, reclamo y limpieza de R2 con dobles.

En Chrome se midieron 15 estados en cinco anchos sin desborde horizontal y se inspeccionaron capturas de teléfono y escritorio. Instagram se verificó con cola simulada, aviso de vencimiento, rechazo, toma, copia, enlace de descarga, apertura por enlace, devolución, confirmación, retiro y reintento. No se abrió la app externa ni se validó la descarga en un teléfono físico. Las imágenes y el reproductor son de demostración. El historial limitado puede dejar noticias sin clasificar.

## Despliegue y reversión

1. Registrar versiones, respaldar la base, pausar altas y esperar la cola vacía. Integrar Manager a52121d y reiniciar mediante el supervisor. Validar el campo opcional.
2. Verificar la configuración de despliegue automático de Hostinger para main. Solo tras autorización, integrar Ops por avance rápido. Comprobar build, migración v4 y salud del servidor. GitHub Actions valida el código, el despliegue depende de hPanel y no se activó durante la auditoría.
3. Actualizar agente y monitor a la misma revisión según LOCAL_AGENT_RUNBOOK.md. El agente anterior puede omitir contexto y el nuevo tolera archivos previos sin el campo. Mantener las altas pausadas hasta comprobar conexión, lecturas y compatibilidad. El motor exacto del hosting y R2 reales quedan para esa verificación.
4. Para revertir, pausar altas, recuperar el contenido de 981ba5a con un commit de reversión y restaurar el agente anterior. Revertir Manager al final si hiciera falta. Mantener la columna nullable y los trabajos. Comprobar envíos inciertos antes de actuar.
