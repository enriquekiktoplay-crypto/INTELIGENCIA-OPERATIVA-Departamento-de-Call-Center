'use strict';
// Synthetic data only. The public tests contain no company codes, queues, or counts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const {normalizeTipificationsV1, validateTipificationsV1} = require('../automation/tipifications-data-v1.js');

const TZ = 'America/Caracas';
const CUT = '2026-12-02';
const CAPTURE = '2026-12-03T12:00:00Z';
const p = (from, to = from) => ({from, to, tz: TZ});
const copy = value => JSON.parse(JSON.stringify(value));

function row(id, n, handled = n, channel = 'voice') {
  const missing = id === null;
  return {tipificacion_id: id, tipificacion: missing ? 'Sin código' : 'Synthetic ' + id,
    tipo_codigo: missing ? 'sin_codigo' : 'configurada', nombre_resuelto: true,
    cola_id: 'synthetic-queue', cola: 'Synthetic queue', canal: channel,
    cierres: n, tramos_manejados: handled,
    metricas: {...(n === null ? {} : {tAcw: {count: n, sum_s: n * 5}}),
      ...(handled === null ? {} : {tHandle: {count: handled, sum_s: handled * 20}})}};
}
function genesysReport(from, to, rows, channel) {
  const observed = rows.reduce((n, r) => n + (r.cierres ?? 0), 0);
  const missing = rows.filter(r => r.cierres === null).length;
  const until = new Date(Date.parse(to + 'T00:00:00-04:00') + 86400000).toISOString();
  return {fuente: 'Genesys Cloud', inicio: from + 'T00:00:00-04:00', fin_exclusivo: until,
    zona_horaria: TZ, unidad_conteo: 'tramos_de_atencion_con_ACW', unidad_duraciones: 'segundos', granularidad: 'intervalo_completo',
    ...(channel ? {canal: channel} : {}), disponible: true, estado: missing ? 'parcial' : 'disponible',
    catalogo: {disponible: true, total: 2}, advertencias: missing ? ['Synthetic missing ACW metric.'] : [],
    resumen: {cierres_acw: missing ? null : observed, cierres_acw_observados: observed,
      filas_sin_conteo_acw: missing, tipificaciones_distintas: new Set(rows.filter(r => r.tipificacion_id !== null).map(r => r.tipificacion_id)).size,
      tramos_manejados: rows.some(r => r.tramos_manejados === null) ? null : rows.reduce((n, r) => n + r.tramos_manejados, 0)}, datos: rows};
}
function thorReport(from, to, eligible, tagged, rows) {
  return {period: p(from, to), flowId: null, conversations: eligible,
    coverage: {key: 'support_item', conversations: tagged, coveragePct: Math.round(tagged / eligible * 1000) / 10, distinctValues: rows.length},
    distribution: {status: 'ok', dim: 'support_item', conversations: rows.reduce((n, r) => n + r.count, 0),
      transferred: rows.reduce((n, r) => n + r.transferred, 0), top: rows}};
}
function nativeThorReport(report, keepLegacy = false) {
  const native = copy(report);
  native.availableOutputs = [
    {key: 'synthetic_other_output', conversations: 1, coveragePct: 1, distinctValues: 1},
    copy(native.coverage),
    {key: 'support_item_origen', conversations: 1, coveragePct: 1, distinctValues: 1}
  ];
  if (!keepLegacy) delete native.coverage;
  return native;
}
function fixture() {
  const g = {schemaVersion: 1, source: 'Genesys Cloud', cutoff: CUT,
    catalogue: {fuente: 'Genesys Cloud', datos: ['a', 'b'].map(id => ({tipificacion_id: id, tipificacion: 'Synthetic ' + id}))},
    queues: {datos: [{cola_id: 'synthetic-queue', cola: 'Synthetic queue'}]},
    monthToDate: genesysReport('2026-12-01', CUT, [row('a', 4), row('b', 2), row(null, null, 3)]),
    daily: [
      {date: '2026-12-01', report: genesysReport('2026-12-01', '2026-12-01', [row('a', 2), row('b', null), row(null, null, 1)])},
      {date: CUT, report: genesysReport(CUT, CUT, [row('a', 2), row('b', 2), row(null, null, 2)])}
    ], chat: genesysReport('2026-12-01', CUT, [], 'chat')};
  const t = {schemaVersion: 1, source: 'DAKSO THOR', period: p('2026-12-01', CUT), limitations: ['Synthetic scope limitation.'],
    mtd: thorReport('2026-12-01', CUT, 10, 6, [{value: 'synthetic_a', count: 4, transferred: 1}, {value: 'synthetic_b', count: 3, transferred: 2}]),
    daily: [
      thorReport('2026-12-01', '2026-12-01', 4, 2, [{value: 'synthetic_a', count: 2, transferred: 0}, {value: 'synthetic_b', count: 1, transferred: 1}]),
      thorReport(CUT, CUT, 6, 4, [{value: 'synthetic_a', count: 2, transferred: 1}, {value: 'synthetic_b', count: 2, transferred: 1}])
    ]};
  return {g, t};
}
function normalize(f = fixture()) { return normalizeTipificationsV1(CUT, f.g, f.t, CAPTURE); }

function novemberFixture() {
  const f = fixture(), cutoff = '2026-11-30';
  const days = Array.from({length: 30}, (_, i) => '2026-11-' + String(i + 1).padStart(2, '0'));
  const unresolved = n => ({...row('synthetic-unknown-code', n),
    tipificacion: 'synthetic-unknown-code', tipo_codigo: 'no_resuelto', nombre_resuelto: false});
  const report = (from, to, n) => {
    const value = genesysReport(from, to, [row('a', n * 2), unresolved(n)]);
    value.estado = 'parcial';
    value.advertencias = ['Synthetic code name is unavailable; its ID is preserved.'];
    value.resumen.codigos_sin_nombre = 1;
    return value;
  };
  f.g.cutoff = cutoff;
  f.g.monthToDate = report(days[0], cutoff, days.length);
  f.g.daily = days.map(day => ({date: day, report: report(day, day, 1)}));
  f.g.chat = genesysReport(days[0], cutoff, [], 'chat');
  f.t.period = p(days[0], cutoff);
  f.t.mtd = thorReport(days[0], cutoff, days.length * 4, days.length * 2,
    [{value: 'synthetic_november', count: days.length * 2, transferred: days.length}]);
  f.t.daily = days.map(day => thorReport(day, day, 4, 2,
    [{value: 'synthetic_november', count: 2, transferred: 1}]));
  return f;
}
const normalizeNovember = f => normalizeTipificationsV1('2026-11-30', f.g, f.t, CAPTURE);

test('normalizes all thirty November days and preserves unresolved IDs without changing December scope', () => {
  const s = normalizeNovember(novemberFixture());
  assert.equal(validateTipificationsV1(s, '2026-11-30'), s);
  assert.deepEqual(s.period, p('2026-11-01', '2026-11-30'));
  assert.equal(s.genesys.daily.length, 30);
  assert.equal(s.thor.daily.length, 30);
  assert.equal(s.genesys.daily[0].date, '2026-11-01');
  assert.equal(s.genesys.daily.at(-1).date, '2026-11-30');
  const unresolved = s.genesys.mtd.rows.find(r => r.kind === 'no_resuelto');
  assert.equal(unresolved.name, unresolved.id);
  assert.equal(unresolved.id, 'synthetic-unknown-code');
  assert.equal(unresolved.count, 30);
  assert.equal(s.genesys.catalog.some(r => r.id === unresolved.id), false);
  assert.equal(s.genesys.mtd.coverage.status, 'partial');
  assert.match(s.genesys.mtd.coverage.notes.join(' '), /identificador original/);
  assert.ok(s.genesys.daily.every(d => d.coverage.status === 'partial'));
  assert.deepEqual(s.genesys.reconciliation, {observedMtd: 90, observedDaily: 90, difference: 0, reconciled: true});
  const december = normalize();
  assert.equal(december.date, CUT);
  assert.deepEqual(december.period, p('2026-12-01', CUT));
  assert.equal(december.genesys.daily.length, 2);
  assert.equal(december.genesys.mtd.totals.count, null);
});

test('unresolved source codes cannot acquire invented names, catalog entries, or complete coverage', () => {
  for (const mutate of [
    f => { f.g.monthToDate.datos[1].tipificacion = 'Invented synthetic name'; },
    f => { f.g.monthToDate.datos[1].nombre_resuelto = true; },
    f => {
      f.g.catalogue.datos.push({tipificacion_id: 'synthetic-unknown-code', tipificacion: 'synthetic-unknown-code'});
      for (const report of [f.g.monthToDate, f.g.chat, ...f.g.daily.map(d => d.report)]) report.catalogo.total++;
    }
  ]) { const f = novemberFixture(); mutate(f); assert.throws(() => normalizeNovember(f), /sin nombre|catálogo/); }
  for (const mutate of [
    s => { s.genesys.mtd.rows[1].name = 'Invented synthetic name'; },
    s => { s.genesys.catalog.push({id: 'synthetic-unknown-code', name: 'synthetic-unknown-code'}); },
    s => { s.genesys.mtd.coverage.status = 'ok'; },
    s => { s.genesys.daily[0].coverage.status = 'ok'; }
  ]) { const s = normalizeNovember(novemberFixture()); mutate(s); assert.throws(() => validateTipificationsV1(s)); }
});

test('November requires valid local dates and complete daily coverage; other months remain rejected', () => {
  for (const mutate of [
    f => { f.g.daily.pop(); },
    f => { f.t.daily.pop(); },
    f => { f.g.daily[29] = copy(f.g.daily[28]); },
    f => { f.g.monthToDate.fin_exclusivo = '2026-12-01T00:00:00Z'; }
  ]) { const f = novemberFixture(); mutate(f); assert.throws(() => normalizeNovember(f)); }
  const f = novemberFixture();
  for (const cutoff of ['2026-11-31', '2026-10-30', '2027-01-30']) {
    assert.throws(() => normalizeTipificationsV1(cutoff, f.g, f.t, CAPTURE));
    const s = normalizeNovember(f); s.date = cutoff;
    assert.throws(() => validateTipificationsV1(s));
  }
});

test('preserves independent partial periods, missing metrics, and different Thor count units', () => {
  const s = normalize();
  assert.equal(validateTipificationsV1(s, CUT), s);
  assert.deepEqual(s.genesys.mtd.totals, {count: null, observedCount: 6, missingCountRows: 1, distinctCodes: 2, handled: 9});
  assert.equal(s.genesys.daily[0].totals.missingCountRows, 2);
  assert.equal(s.genesys.daily[0].rows.find(r => r.id === 'b').count, null);
  assert.equal(s.genesys.mtd.rows.find(r => r.id === 'b').count, 2);
  assert.equal(s.genesys.mtd.rows.find(r => r.kind === 'sin_codigo').id, '__sin_codigo__');
  assert.equal(s.genesys.mtd.rows.find(r => r.kind === 'sin_codigo').acwSeconds, null);
  assert.equal(s.genesys.mtd.coverage.status, 'partial');
  assert.deepEqual(s.genesys.mtd.coverage.chat, {status: 'verified-empty', observedCount: 0, missingCountRows: 0});
  assert.deepEqual(s.genesys.reconciliation, {observedMtd: 6, observedDaily: 6, difference: 0, reconciled: true});
  assert.equal(s.thor.mtd.totals.count, 7);
  assert.equal(s.thor.mtd.totals.taggedConversations, 6);
  assert.equal(s.thor.mtd.totals.eligibleConversations, 10);
  assert.equal(s.thor.mtd.totals.coveragePct, 60);
  assert.equal(s.thor.mtd.totals.transferred, 3);
  assert.equal(s.thor.channelAvailable, false);
  assert.equal(s.thor.mtd.coverage.status, 'partial');
});

test('native Dakso availableOutputs normalize November and December without changing source values', () => {
  for (const [make, run] of [[fixture, normalize], [novemberFixture, normalizeNovember]]) {
    const f = make(), legacy = run(f);
    f.t.mtd = nativeThorReport(f.t.mtd);
    f.t.daily = f.t.daily.map(report => nativeThorReport(report));
    const before = copy(f);
    const native = run(f);
    assert.deepEqual(native, legacy);
    assert.deepEqual(f, before, 'normalization must not add coverage or rewrite native responses');
    assert.equal(validateTipificationsV1(native), native);
  }
});

test('matching native and legacy Thor metadata remain compatible and preserve an explicit unknown percentage', () => {
  const f = fixture(), legacy = normalize(f);
  f.t.mtd = nativeThorReport(f.t.mtd, true);
  f.t.daily = f.t.daily.map(report => nativeThorReport(report, true));
  assert.deepEqual(normalize(f), legacy);
  f.t.mtd.coverage.coveragePct = null;
  f.t.mtd.availableOutputs[1].coveragePct = null;
  const result = normalize(f);
  assert.equal(result.thor.mtd.totals.coveragePct, null);
  assert.equal(result.thor.mtd.totals.taggedConversations, 6);
  assert.equal(result.thor.mtd.totals.count, 7);
  assert.equal(result.thor.mtd.coverage.status, 'partial');
});

test('native Thor metadata must identify exactly one support_item and contain the required metrics', () => {
  for (const mutate of [
    report => { delete report.availableOutputs; },
    report => { report.availableOutputs = null; },
    report => { report.availableOutputs = {}; },
    report => { report.availableOutputs.push(copy(report.availableOutputs[1])); },
    report => { report.availableOutputs.splice(1, 1); },
    report => { report.availableOutputs[1].key = 'Support_Item'; },
    report => { delete report.availableOutputs[1].conversations; },
    report => { report.availableOutputs[1].conversations = null; },
    report => { delete report.availableOutputs[1].coveragePct; },
    report => { delete report.availableOutputs[1].distinctValues; },
    report => { report.availableOutputs[1].distinctValues = '2'; },
    report => { report.availableOutputs.push(null); }
  ]) {
    for (const daily of [false, true]) {
      const f = fixture(), report = nativeThorReport(daily ? f.t.daily[0] : f.t.mtd);
      mutate(report);
      if (daily) f.t.daily[0] = report; else f.t.mtd = report;
      assert.throws(() => normalize(f), /Thor|support_item/);
    }
  }
});

test('native and legacy Thor coverage cannot conceal conflicting or incomplete metadata', () => {
  for (const mutate of [
    report => { report.coverage.key = 'synthetic_other_output'; },
    report => { report.coverage.conversations++; },
    report => { report.coverage.coveragePct++; },
    report => { report.coverage.distinctValues++; },
    report => { delete report.coverage.coveragePct; },
    report => { report.availableOutputs[1].highCardinality = true; report.coverage.highCardinality = false; },
    report => { report.availableOutputs.splice(1, 1); },
    report => { report.availableOutputs.push(copy(report.availableOutputs[1])); },
    report => { report.availableOutputs = null; },
    report => { report.coverage = null; }
  ]) {
    const f = fixture(); f.t.mtd = nativeThorReport(f.t.mtd, true); mutate(f.t.mtd);
    assert.throws(() => normalize(f), /contradictorios|support_item|Thor/);
  }
});

test('empty Thor distributions require explicit coverage and never infer missing output as zero', () => {
  const f = fixture();
  f.t.mtd = nativeThorReport(thorReport('2026-12-01', CUT, 4, 0, []));
  f.t.daily = [nativeThorReport(thorReport('2026-12-01', '2026-12-01', 2, 0, [])), nativeThorReport(thorReport(CUT, CUT, 2, 0, []))];
  const result = normalize(f);
  assert.deepEqual(result.thor.mtd.totals, {count: 0, transferred: 0, taggedConversations: 0, eligibleConversations: 4, coveragePct: 0});
  assert.equal(result.thor.mtd.coverage.status, 'partial');
  assert.equal(result.thor.reconciliation.reconciled, true);
  const missing = copy(f);
  missing.t.mtd.availableOutputs.splice(1, 1);
  assert.throws(() => normalize(missing), /support_item ausente.*no equivale a cero/);
  missing.t.mtd.coverage = copy(f.t.mtd.availableOutputs[1]);
  assert.throws(() => normalize(missing), /support_item ausente.*no equivale a cero/);
});

test('preserves nonreconciled observed series without changing either source', () => {
  const f = fixture();
  f.g.daily[1].report = genesysReport(CUT, CUT, [row('a', 3), row('b', 2), row(null, null, 2)]);
  f.t.daily[1] = thorReport(CUT, CUT, 6, 4, [{value: 'synthetic_a', count: 3, transferred: 1}, {value: 'synthetic_b', count: 2, transferred: 1}]);
  const s = normalize(f);
  assert.deepEqual(s.genesys.reconciliation, {observedMtd: 6, observedDaily: 7, difference: 1, reconciled: false});
  assert.deepEqual(s.thor.reconciliation, {observedMtd: 7, observedDaily: 8, difference: 1, reconciled: false});
  assert.equal(s.genesys.mtd.totals.count, null);
  assert.match(s.genesys.mtd.coverage.notes.join(' '), /difiere/);
  assert.equal(validateTipificationsV1(s), s);
});

test('rejects failed, incomplete, truncated, or channel-filtered source queries', () => {
  const mutations = [
    f => { f.g.monthToDate.disponible = false; },
    f => { f.g.monthToDate.estado = 'error'; },
    f => { f.g.monthToDate.catalogo.disponible = false; },
    f => { f.g.catalogue.datos.pop(); },
    f => { delete f.g.chat; },
    f => { f.g.chat.disponible = false; },
    f => { f.g.monthToDate.canal = 'voice'; },
    f => { f.g.daily[0].report.canal = 'voice'; },
    f => { f.t.mtd.distribution.status = 'partial'; },
    f => { f.t.mtd.flowId = 'synthetic-filtered-flow'; },
    f => { delete f.t.daily[0].flowId; },
    f => { f.t.mtd.distribution.top.pop(); },
    f => { f.t.mtd.distribution.top.pop(); f.t.mtd.coverage.distinctValues--; },
    f => { f.g.monthToDate.datos.pop(); },
    f => { f.g.monthToDate.advertencias = null; }
  ];
  for (const mutate of mutations) { const f = fixture(); mutate(f); assert.throws(() => normalize(f)); }
});

test('requires every exact local day, correct end-exclusive interval, and matching timezone', () => {
  for (const mutate of [
    f => { f.g.daily.pop(); },
    f => { f.g.daily[1] = copy(f.g.daily[0]); },
    f => { f.t.daily[1] = copy(f.t.daily[0]); },
    f => { f.t.daily[1].period.to = '2026-12-03'; },
    f => { f.g.daily[0].report.fin_exclusivo = '2026-12-02T00:00:00Z'; },
    f => { f.g.monthToDate.zona_horaria = 'UTC'; },
    f => { f.t.period.tz = 'UTC'; },
    f => { f.g.cutoff = '2026-12-03'; }
  ]) { const f = fixture(); mutate(f); assert.throws(() => normalize(f)); }
  const f = fixture();
  assert.throws(() => normalizeTipificationsV1('2026-12-32', f.g, f.t, CAPTURE));
  assert.throws(() => normalizeTipificationsV1('2027-01-02', f.g, f.t, CAPTURE), /mes.*no compatible/);
  assert.throws(() => normalizeTipificationsV1(CUT, f.g, f.t, '2026-12-03T12:00:00'));
});

test('checks catalog identities, queue names, duplicates, units, and metric denominators', () => {
  for (const mutate of [
    f => { f.g.monthToDate.datos[0].tipificacion = 'Unverified name'; },
    f => { f.g.monthToDate.datos[0].cola = 'Unverified queue'; },
    f => { f.g.catalogue.datos.push(copy(f.g.catalogue.datos[0])); },
    f => { f.g.monthToDate.datos.push(copy(f.g.monthToDate.datos[0])); },
    f => { f.g.monthToDate.datos[0].metricas.tAcw.count++; },
    f => { f.g.monthToDate.datos[0].metricas.tHandle.count++; },
    f => { f.g.monthToDate.unidad_duraciones = 'milisegundos'; },
    f => { f.g.monthToDate.datos[0].canal = 'sms'; },
    f => { f.g.monthToDate.datos[0].metricas.tAcw.sum_s = -1; },
    f => { f.t.mtd.conversations = 100; },
    f => { f.t.mtd.distribution.top[0].transferred = 20; },
    f => { f.t.mtd.distribution.top[0].count = NaN; }
  ]) { const f = fixture(); mutate(f); assert.throws(() => normalize(f)); }
});

test('explicit chat with records must match the same MTD groups', () => {
  const f = fixture();
  const chatRow = row('a', 2, 2, 'chat');
  f.g.monthToDate = genesysReport('2026-12-01', CUT, [...f.g.monthToDate.datos, chatRow]);
  f.g.chat = genesysReport('2026-12-01', CUT, [chatRow], 'chat');
  const s = normalize(f);
  assert.equal(s.genesys.mtd.coverage.chat.status, 'verified-with-records');
  assert.equal(s.genesys.mtd.coverage.chat.observedCount, 2);
  f.g.chat = genesysReport('2026-12-01', CUT, [row('a', 3, 3, 'chat')], 'chat');
  assert.throws(() => normalize(f), /chat no concilia/);
});

test('validator rejects tampering and fabricated completeness after normalization', () => {
  for (const mutate of [
    s => { s.genesys.mtd.rows.find(r => r.count === null).count = 0; },
    s => { s.genesys.mtd.totals.count = 6; },
    s => { s.genesys.mtd.coverage.status = 'ok'; },
    s => { s.genesys.mtd.coverage.notes = []; },
    s => { delete s.genesys.mtd.coverage.chat; },
    s => { s.genesys.mtd.coverage.chat.observedCount = 1; },
    s => { s.genesys.daily[1].date = s.genesys.daily[0].date; },
    s => { s.genesys.mtd.rows[0].name = 'Wrong'; },
    s => { s.genesys.mtd.rows[0].handled = Infinity; },
    s => { s.genesys.reconciliation.reconciled = false; },
    s => { s.thor.reconciliation.difference = 1; },
    s => { s.thor.channelAvailable = true; },
    s => { s.date = '2027-01-02'; },
    s => { s.thor.mtd.totals.coveragePct = 70; },
    s => { s.thor.mtd.coverage.status = 'ok'; },
    s => { s.thor.daily[0].rows.push(copy(s.thor.daily[0].rows[0])); }
  ]) { const s = normalize(); mutate(s); assert.throws(() => validateTipificationsV1(s)); }
  assert.throws(() => validateTipificationsV1(normalize(), '2026-12-01'), /corte/);
});

test('normalizer and validator expose browser globals without requiring Node', () => {
  const code = fs.readFileSync(path.join(__dirname, '../automation/tipifications-data-v1.js'), 'utf8');
  const context = vm.createContext({});
  vm.runInContext(code, context);
  const f = fixture();
  const s = context.normalizeTipificationsV1(CUT, f.g, f.t, CAPTURE);
  assert.equal(context.validateTipificationsV1(s, CUT), s);
  assert.equal(s.genesys.mtd.totals.count, null);
});
