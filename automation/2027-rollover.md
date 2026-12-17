# Preparación de cambio de mes y año

El cierre activo continúa siendo diciembre de 2026. No se activa enero automáticamente ni se modifica el horario de la tarea diaria.

- Operación: pasar evidence.targetMonth al normalizador.
- Presencia: pasar targetMonth en el bundle privado.
- Tipificaciones: pasar targetMonth como quinto argumento del normalizador y tercero del validador.
- Sellado: añadir --target-month YYYY-MM después de index.html al comando habitual. El contrato rechaza archivos de salida correspondientes a otro mes.
- Conservar los archivos de diciembre y publicar únicamente envolturas cifradas.
- Antes de activar enero, adaptar el manifiesto de corte común de operación, presencia y tipificaciones, los selectores multianuales y los históricos del cliente. Validar los tres primeros archivos de enero antes de modificar la tarea existente.

El histórico de duración de THOR es un agregado cifrado independiente. Las alertas de esta entrega son reglas basadas en evidencia de las fuentes, no metas nuevas. El build ejecuta las pruebas públicas con datos sintéticos.
