/* Public normalizer and validator. No production data, credentials, or network access.
 * Genesys counts ACW records, Thor counts support_item distribution records.
 * Missing source metrics remain null. The two units are never added together.
 */
(function (root) {
  'use strict';
  const TZ = 'America/Caracas';
  const NO_CODE = '__sin_codigo__'; // Stable representation of a source null wrapUpCode.
  const CHANNELS = ['voice', 'message', 'chat', 'email'];
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const check = (ok, message) => { if (!ok) throw new Error('Tipificaciones: ' + message); };
  const object = (v, label) => { check(v && typeof v === 'object' && !Array.isArray(v), label); return v; };
  const array = (v, label) => { check(Array.isArray(v), label); return v; };
  const string = (v, label) => { check(typeof v === 'string' && v.trim().length > 0, label); return v; };
  function number(v, label, nullable, integer) {
    check((nullable && v === null) || (Number.isFinite(v) && v >= 0 && (!integer || Number.isSafeInteger(v))), label);
    return v;
  }
  const count = (v, label, nullable = false) => number(v, label, nullable, true);
  const sum = (rows, key) => rows.reduce((n, r) => n + (r[key] === null ? 0 : r[key]), 0);
  const completeSum = (rows, key) => rows.some(r => r[key] === null) ? null : sum(rows, key);
  const uniqueNotes = notes => [...new Set(notes.filter(x => typeof x === 'string' && x.trim()))];
  function date(value) {
    check(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), 'fecha ISO requerida');
    const epoch = Date.parse(value + 'T00:00:00Z');
    check(Number.isFinite(epoch) && new Date(epoch).toISOString().slice(0, 10) === value, 'fecha inválida');
    return value;
  }
  function timestamp(value) {
    check(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value)), 'captura ISO con zona requerida');
  }
  const period = (from, to) => ({from, to, tz: TZ});
  const monthPeriod = cutoff => period(cutoff.slice(0, 7) + '-01', cutoff);
  function checkPeriod(p, expected) {
    object(p, 'período requerido');
    check(p.from === expected.from && p.to === expected.to && p.tz === TZ, 'período o zona no coincide');
  }
  function expectedDays(cutoff) {
    date(cutoff);
    return Array.from({length: Number(cutoff.slice(8))}, (_, i) => cutoff.slice(0, 8) + String(i + 1).padStart(2, '0'));
  }
  function exactDays(records, cutoff, readDate) {
    const days = expectedDays(cutoff);
    array(records, 'serie diaria requerida');
    check(records.length === days.length, 'cobertura diaria incompleta');
    const found = new Set(records.map(readDate));
    check(found.size === records.length && days.every(d => found.has(d)), 'fechas diarias ausentes o duplicadas');
    return days;
  }
  function coverage(v) {
    object(v, 'cobertura requerida');
    check(['ok', 'partial'].includes(v.status), 'estado de cobertura inválido');
    array(v.notes, 'notas de cobertura requeridas').forEach(n => string(n, 'nota inválida'));
    check(v.status !== 'partial' || v.notes.length > 0, 'cobertura parcial sin explicación');
  }
  function identities(rows, key, label) {
    const found = new Set();
    for (const row of rows) {
      const id = key(row);
      check(!found.has(id), label + ' duplicado');
      found.add(id);
    }
  }
  function catalogMap(catalog) {
    array(catalog, 'catálogo requerido');
    const map = new Map();
    for (const item of catalog) {
      object(item, 'entrada de catálogo inválida');
      string(item.id, 'ID de catálogo requerido'); string(item.name, 'nombre de catálogo requerido');
      check(item.id !== NO_CODE && !map.has(item.id), 'ID de catálogo duplicado o reservado');
      map.set(item.id, item.name);
    }
    return map;
  }
  function checkGenesysRows(rows, map) {
    array(rows, 'filas Genesys requeridas');
    for (const r of rows) {
      object(r, 'fila Genesys inválida');
      for (const key of ['id', 'name', 'queueId', 'queue']) string(r[key], 'Genesys ' + key + ' requerido');
      check(['configurada', 'sistema', 'sin_codigo', 'no_resuelto'].includes(r.kind), 'tipo de código inválido');
      check(CHANNELS.includes(r.channel), 'canal Genesys inválido');
      if (r.kind === 'configurada') check(map.get(r.id) === r.name, 'código configurado o nombre no coincide con catálogo');
      if (r.kind === 'no_resuelto') check(!map.has(r.id) && r.name === r.id, 'código sin nombre debe conservar su ID original sin inventar catálogo');
      check((r.id === NO_CODE) === (r.kind === 'sin_codigo'), 'marcador Sin código inconsistente');
      count(r.count, 'cierres inválidos', true); count(r.handled, 'tramos manejados inválidos', true);
      number(r.acwSeconds, 'segundos ACW inválidos', true); number(r.handleSeconds, 'segundos de manejo inválidos', true);
    }
    identities(rows, r => JSON.stringify([r.id, r.kind, r.queueId, r.channel]), 'grupo Genesys');
  }
  function checkGenesysReport(r, expected, map) {
    object(r, 'reporte Genesys requerido'); checkPeriod(r.period, expected); coverage(r.coverage);
    checkGenesysRows(r.rows, map);
    const t = object(r.totals, 'totales Genesys requeridos');
    count(t.count, 'total ACW inválido', true); count(t.observedCount, 'total observado inválido');
    count(t.missingCountRows, 'filas sin conteo inválidas'); count(t.distinctCodes, 'códigos distintos inválidos');
    count(t.handled, 'total de tramos inválido', true);
    const missing = r.rows.filter(x => x.count === null).length;
    check(t.missingCountRows === missing && t.observedCount === sum(r.rows, 'count'), 'cierres observados o ausentes no concilian');
    check(t.count === completeSum(r.rows, 'count') && t.handled === completeSum(r.rows, 'handled'), 'totales Genesys no concilian o imputan nulos');
    check(t.distinctCodes === new Set(r.rows.filter(x => x.kind !== 'sin_codigo').map(x => x.id)).size, 'catálogo observado no concilia');
    const absent = r.rows.some(x => x.count === null || x.handled === null || x.acwSeconds === null || x.handleSeconds === null || x.kind === 'no_resuelto');
    check(!absent || r.coverage.status === 'partial', 'métrica ausente sin cobertura parcial');
  }
  function checkThorReport(r, expected) {
    object(r, 'reporte Thor requerido'); checkPeriod(r.period, expected); coverage(r.coverage);
    array(r.rows, 'filas Thor requeridas');
    for (const row of r.rows) {
      string(row.id, 'etiqueta Thor requerida'); string(row.name, 'nombre Thor requerido');
      count(row.count, 'conteo Thor inválido'); count(row.transferred, 'transferidos Thor inválidos');
      check(row.transferred <= row.count, 'transferidos Thor superan el conteo de etiqueta');
    }
    identities(r.rows, x => x.id, 'etiqueta Thor');
    const t = object(r.totals, 'totales Thor requeridos');
    for (const key of ['count', 'transferred', 'taggedConversations', 'eligibleConversations']) count(t[key], 'total Thor ' + key + ' inválido');
    number(t.coveragePct, 'cobertura Thor inválida', true);
    check(t.count === sum(r.rows, 'count') && t.transferred === sum(r.rows, 'transferred'), 'distribución Thor truncada o totales inconsistentes');
    check(t.taggedConversations <= t.eligibleConversations && (t.coveragePct === null || t.coveragePct <= 100), 'cobertura Thor fuera de rango');
    if (t.eligibleConversations > 0 && t.coveragePct !== null) check(Math.abs(t.coveragePct - t.taggedConversations / t.eligibleConversations * 100) <= 0.051, 'denominador de cobertura Thor incorrecto');
    check(!(t.taggedConversations < t.eligibleConversations || t.count !== t.taggedConversations || t.coveragePct === null) || r.coverage.status === 'partial', 'alcance Thor parcial sin aviso');
  }
  function reconciliation(mtd, daily, key) {
    const observedMtd = mtd.totals[key];
    const observedDaily = daily.reduce((n, d) => n + d.totals[key], 0);
    return {observedMtd, observedDaily, difference: observedDaily - observedMtd, reconciled: observedDaily === observedMtd};
  }
  function checkReconciliation(source, key) {
    const expected = reconciliation(source.mtd, source.daily, key);
    const actual = object(source.reconciliation, 'conciliación requerida');
    for (const field of Object.keys(expected)) check(actual[field] === expected[field], 'conciliación declarada incorrecta');
    check(actual.reconciled || source.mtd.coverage.notes.length > 0, 'serie no conciliada sin aviso');
  }
  function validateTipificationsV1(snapshot, expectedDate, targetMonth) {
    const s = object(snapshot, 'snapshot requerido'); date(s.date); timestamp(s.queriedAt);
    check(targetMonth===undefined ? /^2026-(11|12)-/.test(s.date) : typeof targetMonth==='string' && targetMonth===s.date.slice(0,7), 'mes de tipificaciones no compatible: noviembre o diciembre 2026 sin destino explícito');
    check(s.kind === 'tipifications' && s.schemaVersion === 1 && s.timezone === TZ, 'esquema no compatible');
    check(expectedDate === undefined || s.date === expectedDate, 'corte distinto del operativo');
    const p = monthPeriod(s.date); checkPeriod(s.period, p);
    const g = object(s.genesys, 'fuente Genesys requerida');
    check(g.source === 'Genesys Cloud' && g.unit === 'tramos_de_atencion_con_ACW', 'unidad o fuente Genesys incorrecta');
    const map = catalogMap(g.catalog); checkGenesysReport(g.mtd, p, map);
    exactDays(g.daily, s.date, d => d.date);
    g.daily.forEach(d => checkGenesysReport(d, period(d.date, d.date), map));
    const chat = object(g.mtd.coverage.chat, 'evidencia explícita de chat requerida');
    const chatRows = g.mtd.rows.filter(r => r.channel === 'chat');
    check(chat.status === (chatRows.length ? 'verified-with-records' : 'verified-empty'), 'cobertura de chat inconsistente');
    check(chat.observedCount === sum(chatRows, 'count') && chat.missingCountRows === chatRows.filter(r => r.count === null).length, 'totales de chat inconsistentes');
    checkReconciliation(g, 'observedCount');
    const t = object(s.thor, 'fuente Thor requerida');
    check(t.source === 'Thor / Dakso' && t.unit === 'conteo_distribucion_support_item' && t.dimension === 'output.support_item' && t.channelAvailable === false, 'fuente, dimensión o alcance de canal Thor inválido');
    checkThorReport(t.mtd, p); exactDays(t.daily, s.date, d => d.date);
    t.daily.forEach(d => checkThorReport(d, period(d.date, d.date)));
    checkReconciliation(t, 'count');
    return s;
  }
  function sourceGenesysReport(raw, expected, map, queues, size) {
    const r = object(raw, 'respuesta Genesys requerida');
    check(r.disponible === true && ['disponible', 'parcial'].includes(r.estado), 'consulta Genesys fallida o incompleta');
    check(r.fuente === 'Genesys Cloud' && r.zona_horaria === TZ && r.unidad_conteo === 'tramos_de_atencion_con_ACW' && r.unidad_duraciones === 'segundos' && r.granularidad === 'intervalo_completo', 'metadatos Genesys inválidos');
    const start = Date.parse(expected.from + 'T00:00:00-04:00');
    const until = Date.parse(expected.to + 'T00:00:00-04:00') + 86400000;
    check(Date.parse(r.inicio) === start && Date.parse(r.fin_exclusivo) === until, 'intervalo Genesys incorrecto');
    check(r.catalogo?.disponible === true && r.catalogo.total === size, 'catálogo Genesys incompleto');
    array(r.advertencias, 'advertencias Genesys requeridas').forEach(n => string(n, 'advertencia inválida'));
    const rows = array(r.datos, 'datos Genesys requeridos').map(row => {
      object(row, 'fila fuente Genesys inválida');
      check(queues.get(row.cola_id) === row.cola, 'cola o nombre no coincide con catálogo');
      if (row.tipo_codigo === 'configurada') check(row.nombre_resuelto === true, 'nombre configurado sin resolver');
      if (row.tipo_codigo === 'no_resuelto') check(row.nombre_resuelto === false && row.tipificacion === row.tipificacion_id, 'código sin nombre debe conservar la identificación original');
      if (row.tipo_codigo === 'sin_codigo') check(row.tipificacion_id === null, 'código ausente debe ser null en fuente');
      const metrics = object(row.metricas, 'métricas Genesys requeridas');
      const result = {id: row.tipificacion_id === null ? NO_CODE : row.tipificacion_id, name: row.tipificacion, kind: row.tipo_codigo,
        queueId: row.cola_id, queue: row.cola, channel: row.canal, count: row.cierres, handled: row.tramos_manejados,
        acwSeconds: metrics.tAcw?.sum_s ?? null, handleSeconds: metrics.tHandle?.sum_s ?? null};
      check((metrics.tAcw?.count ?? null) === result.count && (metrics.tHandle?.count ?? null) === result.handled, 'conteos fuente y métricas Genesys difieren');
      if (own(r, 'canal')) check(r.canal === result.channel, 'filtro de canal Genesys inconsistente');
      return result;
    });
    const total = object(r.resumen, 'resumen Genesys requerido');
    const partial = r.estado === 'parcial' || rows.some(x => x.count === null || x.handled === null || x.acwSeconds === null || x.handleSeconds === null || x.kind === 'no_resuelto');
    const unresolved = new Set(rows.filter(x => x.kind === 'no_resuelto').map(x => x.id)).size;
    const notes = uniqueNotes([
      'Cierres = tAcw.count: tramos con ACW, no clientes ni conversaciones únicas. TMO usa tHandle.sum_s / tHandle.count.',
      'La conciliación diaria compara únicamente los conteos observados totales; no certifica igualdad por categoría, cola ni otras métricas.',
      'Sin código conserva el ID estable __sin_codigo__ para el wrapUpCode null de la fuente. No se infiere por diferencia.',
      ...r.advertencias,
      unresolved ? unresolved + ' código(s) no tienen nombre disponible en el catálogo accesible. Se conserva su identificador original y sus métricas; no se inventa una denominación.' : '',
      partial ? 'Las métricas ausentes permanecen N/D (null). MTD y días conservan sus propios grupos y denominadores; no se imputan valores entre períodos.' : ''
    ]);
    const out = {period: {...expected}, rows, totals: {count: total.cierres_acw, observedCount: total.cierres_acw_observados,
      missingCountRows: total.filas_sin_conteo_acw, distinctCodes: total.tipificaciones_distintas, handled: total.tramos_manejados},
      coverage: {status: partial ? 'partial' : 'ok', notes}};
    checkGenesysReport(out, expected, map);
    return out;
  }
  function sourceThorCoverage(r) {
    // Native Dakso reports expose coverage in availableOutputs. Legacy bundles
    // copied the support_item entry to coverage; neither shape may imply zeros.
    const legacy = own(r, 'coverage') ? object(r.coverage, 'cobertura fuente Thor inválida') : null;
    let native = null;
    if (own(r, 'availableOutputs')) {
      const matches = array(r.availableOutputs, 'availableOutputs Thor requerido').filter(output =>
        object(output, 'entrada availableOutputs Thor inválida').key === 'support_item');
      check(matches.length > 0, 'cobertura support_item ausente en availableOutputs; no equivale a cero');
      check(matches.length === 1, 'cobertura support_item duplicada en availableOutputs');
      native = matches[0];
    }
    check(native || legacy, 'cobertura fuente Thor requerida');
    if (native && legacy) {
      for (const field of ['key', 'conversations', 'coveragePct', 'distinctValues']) {
        check(native[field] === legacy[field], 'metadatos de cobertura Thor contradictorios: ' + field);
      }
      if (own(native, 'highCardinality') && own(legacy, 'highCardinality')) {
        check(native.highCardinality === legacy.highCardinality, 'metadatos de cobertura Thor contradictorios: highCardinality');
      }
    }
    return native || legacy;
  }
  function sourceThorReport(raw, expected, limitations) {
    const r = object(raw, 'respuesta Thor requerida'); checkPeriod(r.period, expected);
    check(r.flowId === null, 'Thor debe consultar la organización completa, sin filtro de flujo');
    const d = object(r.distribution, 'distribución Thor requerida');
    const c = sourceThorCoverage(r);
    check(d.status === 'ok' && d.dim === 'support_item' && c.key === 'support_item', 'distribución Thor fallida o incompleta');
    const rows = array(d.top, 'distribución Thor requerida').map(row => ({id: row.value, name: row.value, count: row.count, transferred: row.transferred}));
    check(c.distinctValues === rows.length, 'distribución Thor truncada');
    const partial = c.conversations < r.conversations || d.conversations !== c.conversations || c.coveragePct === null;
    const out = {period: {...expected}, rows,
      totals: {count: d.conversations, transferred: d.transferred, taggedConversations: c.conversations,
        eligibleConversations: r.conversations, coveragePct: c.coveragePct},
      coverage: {status: partial ? 'partial' : 'ok', notes: uniqueNotes([
        'Los conteos y transferidos corresponden a la distribución support_item. La cobertura usa conversaciones etiquetadas / elegibles de outcome_variables_breakdown.',
        'La conciliación diaria compara únicamente los conteos observados totales de la distribución; no certifica igualdad por categoría ni de conversaciones de cobertura.',
        'Thor no devuelve canal para esta dimensión. Las etiquetas no se atribuyen a canales del reporte de volumen.',
        ...limitations,
        c.conversations < r.conversations ? 'support_item no está presente en todas las conversaciones elegibles; la distribución sólo cubre etiquetas registradas.' : '',
        d.conversations !== c.conversations ? 'Distribución y cobertura tienen conteos distintos en la fuente; ambos se conservan sin ajuste ni imputación.' : ''
      ])}};
    checkThorReport(out, expected);
    return out;
  }
  function normalizeTipificationsV1(cutoff, genesysBundle, thorBundle, queriedAt, targetMonth) {
    date(cutoff); timestamp(queriedAt);
    check(targetMonth===undefined ? /^2026-(11|12)-/.test(cutoff) : typeof targetMonth==='string' && targetMonth===cutoff.slice(0,7), 'mes de tipificaciones no compatible: noviembre o diciembre 2026 sin destino explícito');
    const p = monthPeriod(cutoff), g = object(genesysBundle, 'bundle Genesys requerido'), t = object(thorBundle, 'bundle Thor requerido');
    check(g.schemaVersion === 1 && g.source === 'Genesys Cloud' && g.cutoff === cutoff, 'bundle Genesys incompatible');
    check(g.catalogue?.fuente === 'Genesys Cloud', 'fuente del catálogo incorrecta');
    const catalog = array(g.catalogue.datos, 'catálogo fuente requerido').map(r => ({id: r.tipificacion_id, name: r.tipificacion}));
    const map = catalogMap(catalog), queues = new Map();
    for (const row of array(g.queues?.datos, 'catálogo de colas requerido')) {
      string(row.cola_id, 'ID de cola requerido'); string(row.cola, 'nombre de cola requerido');
      check(!queues.has(row.cola_id), 'cola duplicada'); queues.set(row.cola_id, row.cola);
    }
    const normalizeGenesys = (r, expected) => sourceGenesysReport(r, expected, map, queues, catalog.length);
    check(g.monthToDate && !own(g.monthToDate, 'canal'), 'MTD Genesys debe consultar todos los canales');
    const gm = normalizeGenesys(g.monthToDate, p);
    const days = exactDays(g.daily, cutoff, r => r.date);
    const gd = days.map(day => {
      const source = g.daily.find(r => r.date === day).report;
      check(source && !own(source, 'canal'), 'consulta diaria Genesys debe incluir todos los canales');
      return {date: day, ...normalizeGenesys(source, period(day, day))};
    });
    check(g.chat?.canal === 'chat', 'consulta explícita de chat requerida');
    const chat = normalizeGenesys(g.chat, p), mtdChat = gm.rows.filter(r => r.channel === 'chat');
    const identity = r => JSON.stringify([r.id, r.kind, r.queueId, r.channel]);
    const chatMap = new Map(chat.rows.map(r => [identity(r), r]));
    check(chatMap.size === mtdChat.length && mtdChat.every(r => JSON.stringify(chatMap.get(identity(r))) === JSON.stringify(r)), 'consulta chat no concilia con MTD');
    gm.coverage.chat = {status: chat.rows.length ? 'verified-with-records' : 'verified-empty', observedCount: chat.totals.observedCount, missingCountRows: chat.totals.missingCountRows};
    gm.coverage.notes.push(chat.rows.length ? 'Chat consultado explícitamente y conciliado con el reporte MTD.' : 'Chat consultado explícitamente: sin registros en el intervalo.');
    check(t.schemaVersion === 1 && t.source === 'DAKSO THOR', 'bundle Thor incompatible');
    checkPeriod(t.period, p);
    const limitations = array(t.limitations, 'limitaciones Thor requeridas');
    limitations.forEach(n => string(n, 'limitación Thor inválida'));
    const tm = sourceThorReport(t.mtd, p, limitations);
    exactDays(t.daily, cutoff, r => r.period?.from);
    const td = days.map(day => ({date: day, ...sourceThorReport(t.daily.find(r => r.period?.from === day), period(day, day), limitations)}));
    const genesys = {source: 'Genesys Cloud', unit: 'tramos_de_atencion_con_ACW', catalog, mtd: gm, daily: gd, reconciliation: reconciliation(gm, gd, 'observedCount')};
    const thor = {source: 'Thor / Dakso', unit: 'conteo_distribucion_support_item', dimension: 'output.support_item', channelAvailable: false,
      mtd: tm, daily: td, reconciliation: reconciliation(tm, td, 'count')};
    for (const source of [genesys, thor]) if (!source.reconciliation.reconciled) {
      source.mtd.coverage.status = 'partial';
      source.mtd.coverage.notes.push('La suma diaria observada difiere del acumulado mensual. Se conservan ambas consultas sin ajustar ni imputar valores.');
    }
    return validateTipificationsV1({kind: 'tipifications', schemaVersion: 1, date: cutoff, timezone: TZ, queriedAt, period: p, genesys, thor}, cutoff, targetMonth);
  }
  root.normalizeTipificationsV1 = normalizeTipificationsV1;
  root.validateTipificationsV1 = validateTipificationsV1;
  if (typeof module === 'object' && module.exports) module.exports = {normalizeTipificationsV1, validateTipificationsV1};
})(typeof globalThis !== 'undefined' ? globalThis : this);
