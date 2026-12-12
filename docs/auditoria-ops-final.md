# HolaSalta Ops V2 — Auditoría final de calidad

La implementación de feat/ops-v2-quality está terminada en 89ccf68. Manager tiene el cambio complementario a52121d.

Actuá como auditor crítico de tu propia implementación y del trabajo anterior de Claude. No repitas la auditoría histórica ni inicies otro rediseño. Conservá lo que funciona y corregí exclusivamente problemas comprobados.

## 1. Calidad visual

Revisar personalmente las capturas generadas, no limitarse a las métricas automáticas. Comprobar coherencia de colores, iconos, tipografías y componentes; aprovechamiento real del espacio; legibilidad de titulares y captions; tamaño consistente de tarjetas; imágenes; navegación y regreso al inicio; jerarquía de acciones y comodidad desde el celular.

En escritorio, evaluar aprovechar el espacio lateral mediante lista y detalle cuando resulte útil, evitando filas excesivamente anchas con grandes espacios vacíos. En el formulario de videos, evaluar compactar las opciones de generación de texto sin perder claridad. No introducir otro sistema visual.

## 2. Noticias

Auditar news-identity.ts, Prepared, Found y Published. Verificar identificación de la tanda recién preparada, separación de importaciones de WordPress, identidades estables, imágenes accesibles al navegador, restauración de filtros, búsqueda y selección, y conservación de borradores.

Detecté que filterPrepared, para el filtro pending, devuelve todas las noticias editoriales. Comprobar si incluye noticias ya publicadas y corregir su clasificación utilizando evidencia real disponible. No ocultar publicaciones parciales que todavía necesiten atención. No asumir que una noticia está pendiente solo porque no aparece en el historial reciente.

Revisar publishHistory: actualmente asigna el estado general del comando a las noticias incluidas en su payload. Comprobar los resultados individuales y por destino. No marcar todas las piezas como exitosas o fallidas cuando un lote tuvo resultados diferentes. Si no existe evidencia suficiente, mostrar un estado desconocido. No borrar registros ni modificar el archivo histórico.

## 3. Videos

Auditar alta consecutiva sin recargar, enlaces individuales y múltiples, archivos propios, contexto editorial, título y caption definitivos, generación automática, guardado, renderizado, publicación y descarga.

Revisar particularmente VideoJobCard.tsx y el seguimiento de saveCommand, publishCommand y exportCommand. Comprobar que un comando terminado o fallido no deje bloqueada permanentemente una operación posterior legítima. Preservar las protecciones contra duplicados y publicaciones inciertas. Verificar que la vista previa corresponda a la versión correcta.

## 4. Contexto editorial de videos propios

Comprobar el recorrido real del campo editorialContext: Frontend → contratos → servidor → MySQL → agente → Manager → redactor de News.

Validar contexto sin título ni caption, con título definitivo, con caption definitivo, ambos textos definitivos, archivo propio sin contexto suficiente, diferentes contextos para un mismo material e identidad de caché, y compatibilidad con trabajos anteriores.

El contexto aporta información factual a la IA, pero no debe copiarse automáticamente como caption definitivo. No incorporar nuevas llamadas, búsquedas, transcripciones ni motores. Utilizar dobles de prueba para evitar gastos.

## 5. Instagram

Verificar el flujo completo desde el celular: tomar publicación, revisar, copiar caption, descargar placas, abrir Instagram, confirmar publicada o devolver. Comprobar errores, expiraciones, publicaciones retiradas y pendientes automáticos. Mantener las validaciones existentes.

## 6. Calidad técnica

Revisar los cambios respecto de main. Buscar regresiones, estados inconsistentes, carreras entre polling y edición, código duplicado, componentes innecesarios, CSS obsoleto, problemas de permisos, posibles envíos duplicados, exposición de información sensible y cambios de contratos incompatibles. No perseguir reducciones artificiales de líneas ni crear abstracciones adicionales.

## 7. Preparación del despliegue

Revisar la migración aditiva de MySQL, compatibilidad del nuevo servidor con el agente anterior y del nuevo agente con Manager, subida temporal de archivos mediante R2, conservación de trabajos existentes, procedimiento de rollback y automatización del despliegue de Hostinger.

Probar la migración en un entorno aislado si es posible. Ejecutar las suites completas de Ops y Manager, no solamente las pruebas específicas de Videos. Ejecutar typecheck, lint y build.

## 8. Entrega

Corregí los problemas comprobados dentro del alcance autorizado. Actualizar las capturas únicamente de las pantallas modificadas.

Entregar un informe breve con problemas encontrados, correcciones realizadas, pruebas, capturas finales, riesgos restantes, commits, orden definitivo de despliegue y veredicto: apto o no apto para producción.

No tocar producción, no realizar publicaciones reales, no fusionar con main y no modificar funcionalidades ajenas al rediseño. No generar otra lista interminable de mejoras hipotéticas. Quiero cerrar el rediseño y dejar una versión realmente utilizable.

Comenzar directamente por la revisión crítica del código y las capturas existentes.
