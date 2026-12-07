# Actualización operativa del dashboard

Este flujo actualiza el corte operativo de **diciembre de 2026** y conserva las fuentes históricas. El normalizador rechaza otros meses para impedir que una ejecución de enero sobrescriba diciembre. Antes del cambio de mes hay que implementar y validar el nuevo período.

Los datos de empresa se consultan y validan en un directorio privado **fuera del repositorio**. Solo se publica la envoltura cifrada. La contraseña del dashboard y las claves privadas no forman parte de este flujo de publicación.

La actualización diaria validada y su publicación están autorizadas por el usuario. La tarea existente debe recuperar el código del `main` vigente y usar los conectores disponibles; no depende de que sobrevivan archivos temporales ni de una sesión abierta del dashboard. La comprobación visual con login complementa las validaciones de datos, cifrado y despliegue cuando ese acceso está disponible. No se necesita pedir de nuevo la contraseña ni la aprobación rutinaria de publicación. Esta autorización no elimina los controles de acceso de la plataforma: un bloqueo real debe informarse con su motivo exacto y sin desactivar por iniciativa propia los siguientes intentos programados.

## 1. Definir el corte

Usar la fecha de Venezuela (`America/Caracas`). El corte es el día anterior a la ejecución; las consultas de Genesys abarcan desde el primer día del mes a las 00:00 `-04:00` hasta las 00:00 del día siguiente al corte, con límite final exclusivo.

DAKSO usa fechas inclusivas: `from` = primer día del mes, `to` = corte, `tz` = `America/Caracas`. El normalizador contrasta ambas convenciones, incluyendo el número de días. `dataAsOf: null` no acredita una hora de actualización adicional.

## 2. Consultar Genesys y comprobar cobertura

Guardar las respuestas originales, sin sustituir nulos ni redondear tiempos antes de la normalización. Obtener primero `listar_usuarios` como catálogo independiente.

Los ocho elementos de entrada de Genesys deben conservar este orden:

| Índice | Consulta | Canal | Dirección |
|---:|---|---|---|
| 0 | `reporte_colas` | `voice` | — |
| 1 | `reporte_colas` | `message` | — |
| 2 | `reporte_colas` | `email` | — |
| 3 | `rendimiento_agentes` | `voice` | `inbound` |
| 4 | `rendimiento_agentes` | `voice` | `outbound` |
| 5 | `rendimiento_agentes` | `message` | `inbound` |
| 6 | `rendimiento_agentes` | `email` | `inbound` |
| 7 | `estados_agentes`, lotes unidos | — | — |

Consultar también `reporte_colas` y `rendimiento_agentes` para `chat`, con dirección `inbound` en agentes. Una respuesta válida con `datos: []` demuestra ausencia de registros de ese canal en el intervalo; omitir la consulta no demuestra lo mismo.

### Presencia: lotes de 25 IDs

Dividir los IDs del catálogo en lotes de **25 usuarios** y consultar cada lote con el mismo intervalo. Enviar muchos IDs juntos puede producir una respuesta truncada sin error explícito.

Para cada lote, comparar el conjunto solicitado con el recibido: sin faltantes, extras ni duplicados. Después comparar la unión completa con el catálogo independiente. Ante `limite_paginas` o una respuesta truncada, reducir el número de IDs del lote y volver a consultar el intervalo MTD completo, hasta consultar un usuario individual si hace falta. Validar los IDs, fechas y unidades de cada respuesta; nunca declarar cobertura completa basándose solo en su longitud.

La validación del 07/12/2026 detectó que las consultas de estados por ventanas temporales no siempre equivalen al reporte MTD. Por eso el payload operativo debe conservar las filas originales del intervalo completo; las ventanas más cortas sirven como diagnóstico y no deben sumarse como sustituto. Si incluso la consulta MTD de un usuario queda bloqueada, conservar la última publicación válida e informar el límite concreto. Las ausencias y los nulos no se imputan como cero, y los tiempos inconsistentes se conservan identificados como incidencias de la fuente.

La presencia combinada conserva `inicio`, `fin_exclusivo`, `zona_horaria`, `unidad_duraciones` y `datos`. Puede incluir esta evidencia de procedencia:

```js
{
  usuarios_consultados: roster.datos.length,
  cobertura_verificada: {
    fuente: "listar_usuarios",
    ids_esperados: roster.datos.map(r => r.agente_id),
    lotes: [{ ids_solicitados: [...], ids_recibidos: [...] }]
  }
}
```

Es preferible pasar también el catálogo original en `evidence.presenceRoster`. `usuarios_consultados` por sí solo no demuestra cobertura.

### Unidades y definición de las métricas

El esquema actual tiene `datos` y `unidad_duraciones: "segundos"`; las sumas aparecen como `sum_s`. El adaptador convierte segundos a milisegundos una sola vez. El esquema anterior, con `colas`/`agentes` y `metricas.*.sum` en milisegundos, continúa admitido.

En agentes, el conector puede entregar `contestadas_acd` y `llamadas_salientes` fuera de `metricas`. El adaptador las incorpora como `tAnswered.count` y `nOutbound.count`. Si ambas representaciones existen y discrepan, la actualización se detiene. `nOutbound` cuenta llamadas salientes; `tHandle.count` cuenta tramos manejados. No son intercambiables.

Los promedios de tiempo se calculan con suma de duraciones dividida entre la suma de conteos válidos. El SLA agregado usa numeradores y denominadores, sin promediar porcentajes de colas. Un dato ausente se conserva como `null`; un cero explícito permanece cero.

Presencia general (`P`) y enrutamiento (`R`) son dimensiones independientes. No se suman entre sí. Las presencias personalizadas no se renombran a partir de UUID desconocidos. Usuarios sin registros y sumas de enrutamiento superiores al intervalo quedan identificados en `state.consistency`; estos casos no justifican una conclusión sobre desempeño o jornada laboral.

## 3. Consultar y validar DAKSO

El noveno elemento de `raw` es el reporte MTD completo de DAKSO, objeto `{success, data}`. Las secciones consumidas son `volume`, `outcomes`, `cost`, `customers` y `dimensions`.

- Cada sección debe tener datos y estado `ok` o `partial`.
- `partial` requiere una razón, que se conserva en `thor.source.sections`.
- `unavailable`, un error de consulta o fechas diferentes impiden normalizar.
- Una sección no consumida, como calidad, puede estar no disponible sin convertir sus métricas en ceros.

Conservar separados conversaciones, conversaciones de prueba, desenlaces y resoluciones. `noNeed` no se contabiliza como resolución confirmada. Mantener la tasa publicada por DAKSO identificada con su denominador; cualquier tasa adicional de resolución confirmada debe especificar su propia fórmula.

El vector `volume.byDay` del **mismo reporte MTD** debe cubrir todas las fechas y sumar exactamente `volume.conversations`. No sustituirlo por la suma de consultas independientes si sus universos no coinciden.

### WhatsApp diario y agregado mensual

Consultar secuencialmente las observaciones de cada día del canal `whatsapp_genesys` y compararlas con el total de ese canal en el reporte MTD. No depender de copias temporales de ejecuciones anteriores. Cuando coinciden, `whatsappDaily` contiene la serie utilizable y `whatsapp.reconciled` es `true`.

Si las consultas diarias son válidas pero su suma difiere, el normalizador conserva el total MTD en `whatsapp.total`, guarda las observaciones originales en `whatsapp.observedDaily` y emite:

```js
{
  whatsappDaily: null,
  whatsapp: {
    dailyStatus: "not-reconciled",
    reconciled: false,
    total: /* agregado MTD de la fuente */,
    observedDaily: /* observaciones sin alterar */,
    observedSum: /* suma observada */,
    difference: /* suma observada menos agregado MTD */,
    note: /* explicación de la discrepancia */
  }
}
```

La interfaz presenta **N/D** en la serie diaria no conciliada y conserva el agregado mensual con su nota. Nunca ajustar el último día, prorratear la diferencia ni mostrar una reconciliación inexistente. Una consulta diaria faltante o malformada detiene la actualización.

## 4. Normalizar y validar

`operational-update-v1.js` es un cuerpo de función revisable, sin acceso a red ni efectos secundarios. Devuelve `{normalize, seal, selfTest}`. Antes de evaluarlo, comparar su SHA de blob Git con el SHA fijado en la automatización; no ejecutar una versión remota sin esa comprobación.

```js
const { normalize } = new Function(reviewedSource)();
const snapshot = normalize(cutoff, [...genesysEightReports, daksoReport], whatsappObservations, {
  presenceRoster: roster,
  chatQueues: chatQueueReport,
  chatAgents: chatInboundAgentReport,
  queriedAt: queryCompletedAt // instante ISO real en que terminó la recopilación
});
```

Las respuestas pueden ser objetos directos, envolturas MCP `structuredContent` o una respuesta textual JSON. Se rechazan los errores del conector.

Se conserva la estructura de consumo existente: `q` tiene 14 columnas y `agents` tiene 8. `agentDetail` añade métricas separadas por canal y sentido; `state.verification`, `state.consistency`, `thor.source`, `thor.coverage` y `whatsapp` documentan cobertura y excepciones. El período y la cobertura THOR se toman de la consulta actual, sin reutilizar los del respaldo. `queriedAt` acredita la extracción, no sustituye `dataAsOf` ni demuestra una hora de actualización que la fuente no informa. Las evidencias completas permanecen privadas.

Ejecutar los controles de regresión:

```bash
node tests/genesys-normalizer.test.js
node tests/seal-snapshot.test.cjs
```

Con las respuestas reales, comprobar además conteos por canal y agente, conversión de cada duración, IDs de presencia y conciliaciones. No trasladar estos datos a las pruebas públicas. Preservar los datos históricos y financieros que no pertenecen al corte; cualquier factura añadida debe conservar su referencia y evitar duplicados.

## 5. Cifrar con la clave pública del dashboard

El sellador nativo obtiene la clave pública receptora del `dailyConfig65` del `index.html` revisado. Genera una clave efímera ECDH P-256, sal de 16 bytes e IV de 12 bytes con criptografía nativa, deriva AES-256-GCM mediante HKDF-SHA256 y usa la etiqueta de contexto `thundernet-operational-v1`.

Desde la raíz del repositorio:

```bash
node automation/seal-snapshot.cjs ../private-data/snapshot.json ../private-data/daily.next.enc.json index.html
```

La CLI imprime ruta, corte, tamaño y SHA-256 del archivo cifrado. No imprime datos empresariales, contraseña ni claves. El archivo de entrada y el dashboard no pueden ser el destino de salida. Cada ejecución genera material criptográfico nuevo; no reutilizar claves o IVs de pruebas.

La prueba automatizada usa claves sintéticas y verifica compatibilidad tanto con criptografía nativa como con WebCrypto, rechazo de manipulación y separación de rutas. Comprobar también la forma de la envoltura, la clave pública destinataria y el hash del archivo producido. Cuando esté disponible el acceso autorizado para descifrar, validar la apertura real con el mecanismo del dashboard y comprobar que coincide con el snapshot aprobado. No pedir una contraseña ni una intervención diaria solo para repetir esa comprobación opcional; distinguir en el informe las verificaciones efectivamente realizadas.

## 6. Integrar y publicar

Después de validar, copiar **solo la envoltura cifrada** al archivo operativo de la aplicación. Revisar el diff y los archivos preparados para commit: código público, pruebas sintéticas y datos cifrados. El snapshot legible, respuestas de conectores, catálogos, informes privados y claves permanecen fuera del repositorio.

Para una actualización exclusivamente de datos, validar el snapshot real con el validador de la aplicación y las pruebas de compatibilidad de cifrado antes de publicar. Comprobar después el commit exacto desplegado, `READY`, el alias de producción y la correspondencia del archivo cifrado. Cuando esté disponible el acceso habitual, comprobar además la apertura real, el corte, las cifras y las notas de cobertura. En cambios de interfaz, validar también navegación y filtros. Un despliegue `READY` por sí solo no acredita una validación funcional. No crear enlaces temporales de Vercel: el usuario los rechazó expresamente.

Actualizar la automatización existente con el SHA revisado del normalizador, los controles de cobertura y la ruta del sellador. Conservar su horario y evitar crear una tarea duplicada.
