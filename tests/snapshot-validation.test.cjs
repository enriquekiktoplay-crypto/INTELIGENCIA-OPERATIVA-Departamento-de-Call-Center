'use strict';
// Synthetic fixtures only: no production names, IDs, or operational values.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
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
  const context = vm.createContext({tipificationsV1: null, ...extra});
  vm.runInContext(loader, context);
  return context;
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

test('JSON containing script terminators remains data after injection', () => {
  const hostile = '</ScRiPt><script>globalThis.injected=true</script><img src=x onerror=alert(1)>';
  const d = fixture(); d.agents[0][1] = hostile;
  const calls = [];
  const c = harness({daily65: d, tipificationsV1: {label: hostile}, validateTipificationsV1(value, date) {calls.push({value, date}); return value;}});
  vm.runInContext('revisionV2={finance:{invoice:{}},note:"test"};revisionSourcesV2=["function installDashboardUpdateV2(d,r){globalThis.received=d.agents[0][1];globalThis.installOrder=[\\\"dashboard\\\"]}","function installFinancialUpdateV2(){installOrder.push(\\\"finance\\\")}","function installOperationalQualityV2(){installOrder.push(\\\"quality\\\")}","function installTipificationsV1(d){globalThis.receivedTip=d.label;installOrder.push(\\\"tipifications\\\")}","function installInterfaceUpdateV1(){installOrder.push(\\\"interface\\\")}"]', c);
  const patched = c.patchRevisionV2('<html><script>var currentPage="home";function show(){}</script></html>');
  assert.equal((patched.match(/<\/script/gi) || []).length, 1);
  const script = patched.slice(patched.indexOf('<script>') + 8, patched.lastIndexOf('</script>'));
  const output = vm.createContext({});
  vm.runInContext(script, output);
  assert.equal(output.received, hostile);
  assert.equal(output.receivedTip, hostile);
  assert.equal(output.injected, undefined);
  assert.deepEqual(Array.from(output.installOrder), ['dashboard', 'finance', 'quality', 'tipifications', 'interface']);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].date, d.date);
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
