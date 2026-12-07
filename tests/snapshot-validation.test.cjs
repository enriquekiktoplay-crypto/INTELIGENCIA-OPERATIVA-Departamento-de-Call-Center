'use strict';
// Synthetic fixtures only: no production names, IDs, or operational values.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const {validateTipificationsV1} = require('../automation/tipifications-data-v1.js');
const loader = fs.readFileSync(path.join(__dirname, '../automation/load-update-v2.js'), 'utf8');
const quality = fs.readFileSync(path.join(__dirname, '../automation/quality-update-v2.js'), 'utf8');

function fixture() {
  return {
    date: '2026-12-02',
    q: [['Voz', 'Synthetic queue', 4, 3, 1, 4, 1000, 3, 3000, 2, 3, 0, 600, 3]],
    agents: [['synthetic-1', 'Synthetic agent', 'Voz', 3, 1, 500, 0, 1]],
    state: {
      users: 2,
      rows: [['synthetic-1', 'Synthetic agent', [['P', 'Disponible', 1000]]], ['synthetic-2', 'No records', []]],
      verification: {source: 'independent-roster', exactIdMatch: true, expectedUsers: 2, returnedUsers: 2, batches: 1},
      consistency: {withoutGeneral: 1, withoutRouting: 2, routingOverInterval: []}
    },
    thor: {total: 10, days: [4, 6], resolved: 5, resolvedConfirmed: 3, resolvedUnconfirmed: 2, transferred: 2, abandoned: 1, failed: 1, noNeed: 1, outcomesTotal: 10, rate: 62.5, messages: 30, credit: 12.5, recontacts: 1, preview: 1, cityCoverage: null, hour: [['08:00', 3]], cities: [], motives: [], transfers: []},
    whatsapp: {total: 8, observedDaily: [4, 5], observedSum: 9, difference: 1, reconciled: false, dailyStatus: 'not-reconciled'},
    whatsappDaily: null,
    coverage: {chat: 'verified-empty'}
  };
}
function harness(extra = {}) {
  const context = vm.createContext({tipificationsV1: null, tipificationsHistoryV1: {}, validateTipificationsV1, ...extra});
  vm.runInContext(loader, context);
  return context;
}

function tipificationsFixture(date = '2026-11-30') {
  const from = date.slice(0, 8) + '01';
  const period = (first, last) => ({from: first, to: last, tz: 'America/Caracas'});
  const p = period(from, date);
  const days = Array.from({length: Number(date.slice(8))}, (_, i) => date.slice(0, 8) + String(i + 1).padStart(2, '0'));
  const genesys = period => ({period, rows: [], totals: {count: 0, observedCount: 0, missingCountRows: 0, distinctCodes: 0, handled: 0}, coverage: {status: 'ok', notes: []}});
  const thor = period => ({period, rows: [], totals: {count: 0, transferred: 0, taggedConversations: 0, eligibleConversations: 0, coveragePct: 0}, coverage: {status: 'ok', notes: []}});
  const reconcile = () => ({observedMtd: 0, observedDaily: 0, difference: 0, reconciled: true});
  const mtd = genesys(p);
  mtd.coverage.chat = {status: 'verified-empty', observedCount: 0, missingCountRows: 0};
  return {kind: 'tipifications', schemaVersion: 1, date, timezone: 'America/Caracas', queriedAt: '2026-12-03T12:00:00Z', period: p,
    genesys: {source: 'Genesys Cloud', unit: 'tramos_de_atencion_con_ACW', catalog: [], mtd,
      daily: days.map(d => ({date: d, ...genesys(period(d, d))})), reconciliation: reconcile()},
    thor: {source: 'Thor / Dakso', unit: 'conteo_distribucion_support_item', dimension: 'output.support_item', channelAvailable: false,
      mtd: thor(p), daily: days.map(d => ({date: d, ...thor(period(d, d))})), reconciliation: reconcile()}};
}

function installStubs(context) {
  vm.runInContext('revisionV2={finance:{invoice:{}},note:"test"};revisionSourcesV2=["function installDashboardUpdateV2(){globalThis.dailyInstalled=true}","function installFinancialUpdateV2(){}","function installOperationalQualityV2(){}","function installTipificationsV1(d,h){globalThis.receivedTip=d;globalThis.receivedHistory=h}","function installInterfaceUpdateV1(){}"]', context);
}

test('accepts explicit nonreconciled series and preserves missing states', () => {
  const d = fixture();
  assert.equal(harness().validateDailySnapshotV2(d), d);
  assert.deepEqual(d.state.rows[1][2], []);
  assert.equal(d.thor.cityCoverage, null);
});

test('rejects independent roster coverage mismatch and duplicate IDs', () => {
  for (const mutate of [d => d.state.verification.expectedUsers--, d => d.state.users--, d => d.state.rows[1][0] = d.state.rows[0][0], d => d.state.verification.exactIdMatch = 'true']) {
    const d = fixture(); mutate(d);
    assert.throws(() => harness().validateDailySnapshotV2(d), /Cobertura de estados/);
  }
});

test('rejects invalid dates, nonfinite metrics, and inconsistent outcomes', () => {
  for (const mutate of [d => d.date = '2026-12-32', d => d.date = '2027-01-01', d => d.q[0][6] = NaN, d => d.agents[0][5] = Infinity, d => d.thor.rate = NaN, d => d.thor.resolvedConfirmed++, d => d.thor.outcomesTotal++, d => d.thor.hour[0][1] = NaN]) {
    const d = fixture(); mutate(d);
    assert.throws(() => harness().validateDailySnapshotV2(d));
  }
});

test('rejects absent or falsely reconciled WhatsApp evidence', () => {
  for (const mutate of [d => delete d.whatsapp.reconciled, d => delete d.whatsapp.dailyStatus, d => d.whatsapp.reconciled = true, d => d.whatsappDaily = [4, 5]]) {
    const d = fixture(); mutate(d);
    assert.throws(() => harness().validateDailySnapshotV2(d), /WhatsApp|conciliada/);
  }
  const reconciled = fixture();
  Object.assign(reconciled.whatsapp, {total: 9, difference: 0, reconciled: true, dailyStatus: 'reconciled'});
  reconciled.whatsappDaily = [4, 5];
  assert.equal(harness().validateDailySnapshotV2(reconciled), reconciled);
});

test('current and November JSON containing script terminators remain data after injection', () => {
  const hostile = '</ScRiPt><script>globalThis.injected=true</script><img src=x onerror=alert(1)>';
  const d = fixture(); d.agents[0][1] = hostile;
  const calls = [];
  const current = {...tipificationsFixture(d.date), label: hostile}, historical = {...tipificationsFixture(), label: hostile};
  const validator = validateTipificationsV1;
  const c = harness({daily65: d, tipificationsV1: current, tipificationsHistoryV1: {'2026-11': historical},
    validateTipificationsV1(value, date) {calls.push({value, date}); return validator(value, date);},
    syntheticModules: [
      'function installDashboardUpdateV2(d,r){globalThis.received=d.agents[0][1];globalThis.installOrder=["dashboard"]}',
      'function installFinancialUpdateV2(){installOrder.push("finance")}',
      'function installOperationalQualityV2(){installOrder.push("quality")}',
      'function installTipificationsV1(d,h){globalThis.receivedTip=d.label;globalThis.receivedHistory=h["2026-11"].label;installOrder.push("tipifications")}',
      'function installInterfaceUpdateV1(){installOrder.push("interface")}'
    ]});
  vm.runInContext('revisionV2={finance:{invoice:{}},note:"test"};revisionSourcesV2=syntheticModules;', c);
  const patched = c.patchRevisionV2('<html><script>var currentPage="home";function show(){}</script></html>');
  assert.equal((patched.match(/<\/script/gi) || []).length, 1);
  const script = patched.slice(patched.indexOf('<script>') + 8, patched.lastIndexOf('</script>'));
  const output = vm.createContext({});
  vm.runInContext(script, output);
  assert.equal(output.received, hostile);
  assert.equal(output.receivedTip, hostile);
  assert.equal(output.receivedHistory, hostile);
  assert.equal(output.injected, undefined);
  assert.deepEqual(Array.from(output.installOrder), ['dashboard', 'finance', 'quality', 'tipifications', 'interface']);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].date, d.date);
  assert.equal(calls[1].date, '2026-11-30');
});

test('missing tipifications stay null while the operational dashboard installs', () => {
  const c = harness({daily65: fixture()});
  vm.runInContext('revisionV2={finance:{invoice:{}},note:"test"};revisionSourcesV2=["function installDashboardUpdateV2(){globalThis.dailyInstalled=true}","function installFinancialUpdateV2(){}","function installOperationalQualityV2(){}","function installTipificationsV1(d){globalThis.receivedTip=d}","function installInterfaceUpdateV1(){}"]', c);
  const patched = c.patchRevisionV2('<html><script>var currentPage="home";function show(){}</script></html>');
  const output = vm.createContext({});
  vm.runInContext(patched.slice(patched.indexOf('<script>') + 8, patched.lastIndexOf('</script>')), output);
  assert.equal(output.dailyInstalled, true);
  assert.equal(output.receivedTip, null);
});

test('a validated November snapshot installs independently while December tips are absent', () => {
  const november = tipificationsFixture();
  const c = harness({daily65: fixture(), tipificationsHistoryV1: {'2026-11': november}});
  installStubs(c);
  const patched = c.patchRevisionV2('<html><script>var currentPage="home";function show(){}</script></html>');
  const output = vm.createContext({});
  vm.runInContext(patched.slice(patched.indexOf('<script>') + 8, patched.lastIndexOf('</script>')), output);
  assert.equal(output.dailyInstalled, true);
  assert.equal(output.receivedTip, null);
  assert.deepEqual(JSON.parse(JSON.stringify(output.receivedHistory)), {'2026-11': november});
  assert.equal(output.receivedHistory['2026-11'].genesys.daily.length, 30);
});

test('revision injection rejects mismatched archive keys, incomplete November, and December content in November', () => {
  const incomplete = tipificationsFixture(); incomplete.genesys.daily.pop();
  const wrongPeriod = tipificationsFixture(); wrongPeriod.period.from = '2026-11-02';
  for (const history of [
    {'2026-10': tipificationsFixture()},
    {'2026-11': tipificationsFixture('2026-11-29')},
    {'2026-11': tipificationsFixture('2026-12-02')},
    {'2026-11': incomplete},
    {'2026-11': wrongPeriod}
  ]) {
    const c = harness({daily65: fixture(), tipificationsHistoryV1: history});
    installStubs(c);
    assert.throws(() => c.patchRevisionV2('<html><script>function show(){}</script></html>'));
  }
});

test('quality notice escapes source text and does not duplicate itself', () => {
  const d = fixture();
  d.whatsapp.difference = '<img src=x onerror=alert(1)>';
  const nodes = new Map();
  const listeners = [], timers = [];
  const host = {prepend(el) {nodes.set(el.id, el);}};
  const c = vm.createContext({
    currentPage: 'Dirección ejecutiva', period: {value: 'Diciembre', addEventListener(event, fn) {if(event==='change')listeners.push(fn);}}, show() {},
    setTimeout(fn) {timers.push(fn);},
    card: (title, content) => title + content, table: () => '', note: s => s,
    document: {getElementById: id => id === 'content' ? host : nodes.get(id), createElement: () => ({style: {}, setAttribute() {}})}
  });
  vm.runInContext(quality, c);
  c.installOperationalQualityV2(d); c.show('Dirección ejecutiva'); c.show('Dirección ejecutiva');
  assert.equal(nodes.size, 1);
  const html = nodes.get('quality-notice-v2').innerHTML;
  assert.ok(html.includes('&lt;img'));
  assert.ok(!html.includes('<img'));
  nodes.clear(); // A prior month listener re-rendered the host directly.
  listeners[0](); listeners[0]();
  assert.equal(timers.length, 1);
  timers.shift()();
  assert.equal(nodes.size, 1);
});
