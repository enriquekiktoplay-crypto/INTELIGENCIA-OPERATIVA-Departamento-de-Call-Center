# Actualización operativa del dashboard

Este flujo actualiza el corte operativo de **diciembre de 2026** y conserva las fuentes históricas. El normalizador operativo rechaza otros meses para impedir que una ejecución de enero sobrescriba diciembre. Las tipificaciones admiten noviembre y diciembre de 2026 como archivos separados. Antes del cambio de mes hay que implementar y validar el nuevo período.

Los datos de empresa se consultan y validan en un directorio privado **fuera del repositorio**. Solo se publican las envolturas cifradas. La ejecución ordinaria actualiza de forma atómica `daily-2026-12.enc.json`, `tipificaciones-2026-12.enc.json` y `presence-daily-2026-12.enc.json` con el mismo corte, y preserva `tipificaciones-2026-11.enc.json`, el histórico del 1 al 30 de noviembre. La contraseña del dashboard y las claves privadas no forman parte de este flujo de publicación.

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

## 7. Tipificaciones de Thor y Genesys

La autorización expresa del usuario del 07/12/2026 incluye consultar, validar, cifrar y publicar las tipificaciones en el mismo repositorio público y en la actualización diaria existente. La integración inicial conserva el archivo operativo ya validado y añade el archivo de tipificaciones para su mismo corte. En las siguientes ejecuciones, publicar los tres archivos del corte en **un solo commit**, sin mezclar fechas. Un fallo de consulta o una respuesta truncada impide reemplazar el corte válido; una parcialidad de métricas documentada por la fuente se conserva como `null` con su cobertura, sin imputación.

### Consultas requeridas

Genesys:

- `listar_tipificaciones({})` y `listar_colas({})` como catálogos independientes.
- `reporte_tipificaciones({inicio, fin})`, sin filtro de canal, para el MTD completo: primer día a las 00:00 `-04:00` hasta el día siguiente al corte, fin exclusivo. El endpoint admite un máximo de 31 días.
- Una consulta del mismo reporte por cada día cerrado, conservando los intervalos originales.
- Una consulta MTD adicional con `canal: "chat"` para verificar explícitamente ese canal, incluso si no tiene registros.

Thor / Dakso:

- `outcome_variables_breakdown({from_date, to_date, row: "support_item", tz: "America/Caracas"})` para el MTD completo y para cada día cerrado. Las fechas son inclusivas y `flow_id` se omite para consultar toda la organización (`flowId: null`).
- Conservar `period`, `conversations`, `coverage` para `support_item` y `distribution` completos. Verificar que la suma de todas las filas de `distribution.top` coincide con su total y que su longitud coincide con `coverage.distinctValues`. Un resultado top-N truncado no es una distribución completa.
- Esta dimensión no ofrece un filtro o desglose nativo por canal. No etiquetarla como WhatsApp ni repartir sus valores entre canales. `support_item` es distinto de `intents`, motivos de transferencia, estados y desenlaces; no sustituirlo por esos campos.

### Construcción del archivo de tipificaciones

`automation/tipifications-data-v1.js` es código público sin acceso a red. Expone `normalizeTipificationsV1(cutoff, genesysBundle, thorBundle, queriedAt)` y `validateTipificationsV1(snapshot, expectedDate)`, tanto en Node como en el cliente. Antes de ejecutarlo, revisar el SHA fijado en la automatización y cualquier cambio posterior.

Preparar los bundles **fuera del repositorio**, a partir de las respuestas reales sin su envoltura de transporte:

```js
const genesysBundle = {
  schemaVersion: 1, source: 'Genesys Cloud', cutoff,
  catalogue: respuestaListarTipificaciones,
  queues: respuestaListarColas,
  monthToDate: respuestaTipificacionesMTD,
  daily: [{date: dia, report: respuestaTipificacionesDelDia}], // todos los días
  chat: respuestaTipificacionesChatMTD
};
const thorBundle = {
  schemaVersion: 1, source: 'DAKSO THOR',
  period: {from: primerDia, to: cutoff, tz: 'America/Caracas'},
  mtd: respuestaSupportItemMTD,
  daily: respuestasSupportItemDeTodosLosDias,
  limitations: notasDeAlcanceDeLaFuente
};
const {normalizeTipificationsV1, validateTipificationsV1} = require('./automation/tipifications-data-v1.js');
const tips = normalizeTipificationsV1(cutoff, genesysBundle, thorBundle, instanteISORealDeFinDeRecopilacion);
validateTipificationsV1(tips, snapshotOperativo.date);
```

El normalizador sólo conserva los agregados necesarios: identificadores y nombres de categorías y colas, canal Genesys, conteos, sumas de duración, distribución y metadatos de cobertura. No incorpora conversaciones individuales, teléfonos, contratos, referencias de pago ni transcripciones. Los datos se publican únicamente cifrados. El catálogo de Genesys también permanece dentro del archivo cifrado.

El payload tiene `kind: "tipifications"`, `schemaVersion: 1`, `date`, `period`, `timezone`, `queriedAt` y dos fuentes independientes, `genesys` y `thor`. Cada fuente contiene `mtd`, `daily` y `reconciliation`. El validador comprueba el corte, el intervalo, todos los días sin duplicados, los catálogos, filas, totales, unidades, nulos y la consulta explícita de chat. El normalizador de tipificaciones admite noviembre y diciembre de 2026; el normalizador operativo mantiene su alcance de diciembre. No trasladar un payload de un mes al archivo del otro.

### Definiciones y tratamiento de ausencias

Genesys cuenta **tramos con ACW** mediante `tAcw.count`, que no equivale a clientes o conversaciones únicas. `count` es el total estricto y queda `null` cuando falta un conteo; `observedCount` conserva la suma de los conteos conocidos, con esa etiqueta. Una fila sin código se conserva como `kind: "sin_codigo"` e ID estable `__sin_codigo__` a partir del ID `null` original. No calcular esa categoría por diferencia. El TMO se obtiene de `handleSeconds / handled` (`tHandle.sum_s / tHandle.count`), con su propio denominador. No promediar porcentajes ni TMO de filas, y no dividir duraciones de manejo entre cierres ACW.

Un código histórico puede no tener un nombre en el catálogo accesible actual. Si Genesys lo devuelve como `tipo_codigo: "no_resuelto"`, con `nombre_resuelto: false` y su ID como nombre, el normalizador conserva ese identificador y sus métricas, y añade la nota de cobertura. No inventar una denominación ni incluirlo como entrada validada del catálogo. Sí cuenta como código observado; es distinto de `sin_codigo`.

Thor conserva por separado el **conteo de distribución**, sus transferidos, las **conversaciones con variable según cobertura** y las **conversaciones elegibles**. La cobertura usa estos dos últimos valores. Si la distribución y la cobertura difieren, conservar ambos y mostrar la discrepancia sin atribuir una causa no documentada. La distribución completa puede cubrir sólo una parte de las conversaciones elegibles; su porcentaje por categoría usa el total de distribución, no el volumen operativo ni un supuesto total de clientes. Los nombres originales se conservan.

`reconciliation` compara la suma diaria de **conteos observados** con el MTD, conservando `observedMtd`, `observedDaily`, `difference` y `reconciled`. Esa igualdad no acredita por sí sola la igualdad de otros indicadores o de las bases de conversaciones. Si las consultas son válidas pero difieren, conservar la observación original y su aviso. No ajustar días ni sustituir un conteo ausente por cero.

### Cifrado, publicación y cliente

Usar el mismo sellador nativo y la misma clave pública receptora del dashboard. El sellador valida el tipo de tipificaciones antes de cifrar:

```bash
node automation/seal-snapshot.cjs ../private-data/tipifications.snapshot.json ../private-data/tipificaciones.next.enc.json index.html
```

No modificar claves ni pedir la contraseña para publicar. `automation/secure-loaders-v1.js` abre las envolturas sólo después de la autenticación habitual. El cliente valida que el corte de tipificaciones de diciembre coincide con el operativo; un error de carga, manipulación o fecha distinta deja ese mes sin datos e identifica la ausencia. Noviembre se carga de forma independiente y exige el corte exacto del 30/11/2026, del primer día al último, con sus 30 días. Un fallo de un archivo no sustituye sus datos por los del otro mes. El respaldo operativo y los controles administrativos existentes se conservan.

La vista **Tipificaciones** separa fuentes, rango de fechas, ranking, tabla y tendencia diaria. Genesys permite filtros de canal y cola. Thor presenta su alcance organizacional sin un canal inferido. El período completo usa las filas MTD; un subrango usa sus observaciones diarias. El selector global **Noviembre** carga el histórico completo; **Diciembre** carga el corte diario. En **Acumulado disponible**, un selector propio permite consultar uno de los meses disponibles sin sumar sus bases. Los filtros se conservan por mes y fuente. Los meses sin fuente incorporada se identifican como no disponibles.

### Histórico de noviembre

La carga histórica autorizada por el usuario usa Genesys desde `2026-11-01T00:00:00-04:00` hasta `2026-12-01T00:00:00-04:00`, fin exclusivo, y Thor del `2026-11-01` al `2026-11-30`, inclusivo. Ambos requieren las 30 consultas diarias, catálogos y comprobaciones descritas antes. Normalizar con `cutoff = "2026-11-30"`, validar ese corte y cifrar con el mismo sellador:

```bash
node automation/seal-snapshot.cjs ../private-data/tipifications-november.snapshot.json ../private-data/tipificaciones-2026-11.enc.json index.html
```

Publicar el archivo histórico exclusivamente cifrado. Conservar cualquier discrepancia entre el MTD y los diarios, incluso de una sola unidad, sin modificar una categoría o un día para hacerlos coincidir. Esta carga no reemplaza diciembre ni requiere volver a consultar presencia o métricas operativas ajenas a las tipificaciones. Las siguientes ejecuciones diarias preservan noviembre; sólo se modifica ese archivo si se solicita actualizar el histórico o hay una corrección autorizada y validada.

Después de modificar los módulos públicos de validación o carga, sincronizar las copias integradas del HTML y comprobar que sólo cambió código público:

```bash
node automation/sync-client.cjs
node --test tests/tipifications-data.test.cjs tests/tipifications-ui.test.cjs tests/secure-loaders.test.cjs tests/snapshot-validation.test.cjs
node tests/seal-snapshot.test.cjs
```

Las pruebas públicas usan exclusivamente fixtures y claves sintéticas. Validar además el payload real de forma privada y verificar tras publicar el commit exacto, estado `READY`, alias de producción y hashes de los archivos servidos. Conservar la distinción entre estas comprobaciones y una sesión real del dashboard abierta con contraseña.

## 8. Estados de usuarios por jornada

Consultar `estados_agentes` para cada día cerrado desde el día 1 al corte, en America/Caracas, con fin exclusivo a medianoche del día siguiente. Usar el catálogo de usuarios del mismo corte operativo y reducir los lotes ante límites de páginas. Guardar fuera del repositorio el bundle con `{cutoff, roster, reports: [{date, batches: [{chunk, r}]}]}`, donde chunk contiene los IDs solicitados y r la respuesta de Genesys. Mantener independientes las consultas del acumulado y las de cada día.

Ejecutar `node automation/daily-presence.cjs bundle-privado.json presencia-privada.json` y sellar su salida con `node automation/seal-snapshot.cjs presencia-privada.json presence-daily-2026-12.enc.json index.html`. Validar el mismo corte y catálogo en el acumulado y detalle diario. Publicar los tres archivos cifrados juntos y comparar sus hashes con los servidos por producción. Para recuperar únicamente una jornada pendiente de presencia, verificar primero que los otros dos archivos ya estén publicados para el corte solicitado.
