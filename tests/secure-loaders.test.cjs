'use strict';
// Synthetic credentials and data only. Never decrypt a production key or request its password.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');
const assert = require('node:assert/strict');
const test = require('node:test');
const root = path.resolve(__dirname, '..');
const source = name => fs.readFileSync(path.join(root, 'automation', name), 'utf8');
const clone = value => JSON.parse(JSON.stringify(value));
const bytes = value => Uint8Array.from(Buffer.from(value, 'base64'));
const b64 = value => Buffer.from(value).toString('base64');
const dates = cutoff => Array.from({length: Number(cutoff.slice(8))}, (_, i) => cutoff.slice(0, 8) + String(i + 1).padStart(2, '0'));
const period = (from, to) => ({from, to, tz: 'America/Caracas'});

function dailyFixture(date = '2026-12-02') {
  const n = Number(date.slice(8));
  return {
    date,
    q: [['Voz', 'Synthetic queue', 4, 3, 1, 4, 1000, 3, 3000, 2, 3, 0, 600, 3]],
    agents: [['synthetic-agent', 'Synthetic agent', 'Voz', 3, 1, 500, 0, 1]],
    state: {users: 1, rows: [['synthetic-agent', 'Synthetic agent', [['P', 'Disponible', 1000]]]],
      verification: {source: 'independent-roster', exactIdMatch: true, expectedUsers: 1, returnedUsers: 1, batches: 1}},
    thor: {total: n * 4, days: Array(n).fill(4), resolved: n * 2, resolvedConfirmed: n,
      resolvedUnconfirmed: n, transferred: n, abandoned: n, failed: 0, noNeed: 0,
      outcomesTotal: n * 4, rate: 50, messages: n * 12, credit: n * 3.5, recontacts: 0,
      preview: 0, cityCoverage: null, hour: [['08:00', n]], cities: [], motives: [], transfers: []},
    whatsapp: {total: n * 3, observedDaily: Array(n).fill(3), observedSum: n * 3,
      difference: 0, reconciled: true, dailyStatus: 'reconciled'},
    whatsappDaily: Array(n).fill(3), coverage: {chat: 'verified-empty'}
  };
}

function tipificationsFixture(date = '2026-12-02') {
  const days = dates(date), p = period(days[0], date);
  const genesysReport = (p, n) => ({period: p, rows: [{id: 'synthetic-code', name: 'Synthetic disposition',
    kind: 'configurada', queueId: 'synthetic-queue', queue: 'Synthetic queue', channel: 'message',
    count: n * 2, handled: n * 2, acwSeconds: n * 6, handleSeconds: n * 10}],
    totals: {count: n * 2, observedCount: n * 2, missingCountRows: 0, distinctCodes: 1, handled: n * 2},
    coverage: {status: 'ok', notes: []}});
  const thorReport = (p, n) => ({period: p, rows: [{id: 'synthetic-label', name: 'Synthetic label', count: n, transferred: 0}],
    totals: {count: n, transferred: 0, taggedConversations: n, eligibleConversations: n, coveragePct: 100},
    coverage: {status: 'ok', notes: []}});
  const reconcile = n => ({observedMtd: n, observedDaily: n, difference: 0, reconciled: true});
  const g = genesysReport(p, days.length);
  g.coverage.chat = {status: 'verified-empty', observedCount: 0, missingCountRows: 0};
  return {kind: 'tipifications', schemaVersion: 1, date, timezone: 'America/Caracas',
    queriedAt: '2026-12-03T12:00:00Z', period: p,
    genesys: {source: 'Genesys Cloud', unit: 'tramos_de_atencion_con_ACW',
      catalog: [{id: 'synthetic-code', name: 'Synthetic disposition'}], mtd: g,
      daily: days.map(d => ({date: d, ...genesysReport(period(d, d), 1)})), reconciliation: reconcile(days.length * 2)},
    thor: {source: 'Thor / Dakso', unit: 'conteo_distribucion_support_item', dimension: 'output.support_item',
      channelAvailable: false, mtd: thorReport(p, days.length),
      daily: days.map(d => ({date: d, ...thorReport(period(d, d), 1)})), reconciliation: reconcile(days.length)}
  };
}

async function environment(t, baseline = dailyFixture()) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'thundernet-loaders-test-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const recipient = crypto.generateKeyPairSync('ec', {namedCurve: 'prime256v1'});
  const loginBytes = crypto.randomBytes(32), wrapIv = crypto.randomBytes(12);
  const wrapped = crypto.createCipheriv('aes-256-gcm', loginBytes, wrapIv);
  const privateDer = recipient.privateKey.export({format: 'der', type: 'pkcs8'});
  const encryptedPrivateKey = Buffer.concat([wrapped.update(privateDer), wrapped.final(), wrapped.getAuthTag()]);
  privateDer.fill(0);
  const config = {publicKey: b64(recipient.publicKey.export({format: 'der', type: 'spki'})),
    wrapIv: b64(wrapIv), encryptedPrivateKey: b64(encryptedPrivateKey)};
  const key = await crypto.webcrypto.subtle.importKey('raw', loginBytes, {name: 'AES-GCM'}, false, ['decrypt']);
  loginBytes.fill(0);
  const index = path.join(dir, 'index.html');
  fs.writeFileSync(index, 'const dailyConfig65=' + JSON.stringify(config) + ';');
  let sequence = 0;
  function seal(snapshot) {
    const prefix = path.join(dir, String(sequence++));
    fs.writeFileSync(prefix + '.json', JSON.stringify(snapshot), {mode: 0o600});
    const result = spawnSync(process.execPath, [path.join(root, 'automation/seal-snapshot.cjs'), prefix + '.json', prefix + '.enc.json', index], {encoding: 'utf8'});
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(fs.readFileSync(prefix + '.enc.json', 'utf8'));
  }
  const routes = new Map(), requests = [], warnings = [];
  const context = vm.createContext({
    dailyConfig65: config, crypto: crypto.webcrypto, TextEncoder, TextDecoder, URL, AbortSignal,
    structuredClone, Blob, DecompressionStream, Response, bytes, location: {href: 'https://synthetic.invalid/'},
    console: {warn(...args) {warnings.push(args);}},
    async fetch(url, options) {
      const name = new URL(url).pathname.slice(1);
      requests.push({name, options});
      const entry = routes.get(name);
      if (entry instanceof Error) throw entry;
      return {ok: entry !== undefined && entry !== null, async json() {return clone(entry);}};
    }, baseline
  });
  vm.runInContext(source('tipifications-data-v1.js'), context);
  vm.runInContext(source('load-update-v2.js'), context);
  vm.runInContext(source('secure-loaders-v1.js'), context);
  if (baseline) vm.runInContext('revisionV2={baseline};', context);
  return {key, config, context, seal, routes, requests, warnings,
    daily: () => vm.runInContext('daily65', context), tips: () => vm.runInContext('tipificationsV1', context),
    history: () => vm.runInContext('tipificationsHistoryV1', context)};
}

function corrupt(value) {
  const changed = Buffer.from(value, 'base64');
  changed[0] ^= 1;
  return b64(changed);
}

test('native sealer decrypts through browser loaders with a synthetically wrapped existing login key', async t => {
  const env = await environment(t), daily = dailyFixture(), tips = tipificationsFixture(), november = tipificationsFixture('2026-11-30');
  const dailyEnvelope = env.seal(daily), tipsEnvelope = env.seal(tips), novemberEnvelope = env.seal(november);
  assert.deepEqual(clone(await env.context.decryptOperationalEnvelopeV1(dailyEnvelope, env.key)), daily);
  assert.deepEqual(clone(await env.context.decryptOperationalEnvelopeV1(tipsEnvelope, env.key)), tips);
  assert.deepEqual(clone(await env.context.decryptOperationalEnvelopeV1(novemberEnvelope, env.key)), november);
  env.routes.set('daily-2026-12.enc.json', dailyEnvelope);
  env.routes.set('tipificaciones-2026-12.enc.json', tipsEnvelope);
  env.routes.set('tipificaciones-2026-11.enc.json', novemberEnvelope);
  await env.context.loadDaily65(env.key);
  await env.context.loadTipificationsV1(env.key);
  assert.deepEqual(clone(env.daily()), {...daily, loadStatus: 'daily'});
  assert.deepEqual(clone(env.tips()), tips);
  assert.deepEqual(clone(env.history()), {'2026-11': november});
  assert.equal(env.history()['2026-11'].genesys.daily.length, 30);
  assert.equal(env.history()['2026-11'].thor.daily.length, 30);
  assert.equal(env.warnings.length, 0);
  assert.deepEqual(env.requests.map(r => r.name), ['daily-2026-12.enc.json', 'tipificaciones-2026-12.enc.json', 'tipificaciones-2026-11.enc.json', 'tipificaciones-historicas.enc.json', 'equivalent-cuts.enc.json', 'comparativa-ejecutiva-historica.enc.json', 'seguimiento-incidentes.enc.json', 'thor-duration-history.enc.json']);
  assert.ok(env.requests.every(r => r.options.cache === 'no-store'));
});

test('browser decryption rejects ciphertext tampering, changed salt or IV, and a different recipient', async t => {
  const env = await environment(t), envelope = env.seal(dailyFixture());
  for (const field of ['ciphertext', 'salt', 'iv']) {
    await assert.rejects(env.context.decryptOperationalEnvelopeV1({...envelope, [field]: corrupt(envelope[field])}, env.key), {name: 'OperationError'});
  }
  const other = crypto.generateKeyPairSync('ec', {namedCurve: 'prime256v1'});
  const otherPublic = b64(other.publicKey.export({format: 'der', type: 'spki'}));
  await assert.rejects(env.context.decryptOperationalEnvelopeV1({...envelope, publicKey: otherPublic}, env.key), /Formato cifrado/);
  await assert.rejects(env.context.decryptOperationalEnvelopeV1({...envelope, ephemeral: otherPublic}, env.key), {name: 'OperationError'});
  for (const mutation of [{version: 2}, {iv: b64(Buffer.alloc(11))}, {salt: b64(Buffer.alloc(15))}]) {
    await assert.rejects(env.context.decryptOperationalEnvelopeV1({...envelope, ...mutation}, env.key), /Formato cifrado/);
  }
});

test('the wrapped private key cannot be opened with a missing or incorrect login key', async t => {
  const env = await environment(t), envelope = env.seal(dailyFixture());
  const wrong = await crypto.webcrypto.subtle.importKey('raw', crypto.randomBytes(32), {name: 'AES-GCM'}, false, ['decrypt']);
  await assert.rejects(env.context.decryptOperationalEnvelopeV1(envelope, wrong), {name: 'OperationError'});
  await assert.rejects(env.context.decryptOperationalEnvelopeV1(envelope, undefined));
  env.config.encryptedPrivateKey = corrupt(env.config.encryptedPrivateKey);
  await assert.rejects(env.context.decryptOperationalEnvelopeV1(envelope, env.key), {name: 'OperationError'});
  assert.equal(env.daily(), null);
  assert.equal(env.tips(), null);
});

test('tipifications from a different cutoff clear stale data and preserve the operational snapshot', async t => {
  const env = await environment(t), daily = dailyFixture();
  env.routes.set('daily-2026-12.enc.json', env.seal(daily));
  env.routes.set('tipificaciones-2026-12.enc.json', env.seal(tipificationsFixture()));
  await env.context.loadDaily65(env.key);
  await env.context.loadTipificationsV1(env.key);
  assert.ok(env.tips());
  const originalDaily = env.daily();
  env.routes.set('tipificaciones-2026-12.enc.json', env.seal(tipificationsFixture('2026-12-01')));
  await env.context.loadTipificationsV1(env.key);
  assert.equal(env.tips(), null);
  assert.equal(env.daily(), originalDaily);
  assert.deepEqual(clone(env.daily()), {...daily, loadStatus: 'daily'});
});

test('missing, unauthenticated, and unavailable tipifications do not replace daily data', async t => {
  const env = await environment(t), daily = dailyFixture();
  env.routes.set('daily-2026-12.enc.json', env.seal(daily));
  const goodTips = env.seal(tipificationsFixture());
  await env.context.loadDaily65(env.key);
  const originalDaily = env.daily();
  for (const failure of [null, new Error('Synthetic network failure'), {...goodTips, ciphertext: corrupt(goodTips.ciphertext)}]) {
    env.routes.set('tipificaciones-2026-12.enc.json', goodTips);
    await env.context.loadTipificationsV1(env.key);
    assert.ok(env.tips());
    env.routes.set('tipificaciones-2026-12.enc.json', failure);
    await env.context.loadTipificationsV1(env.key);
    assert.equal(env.tips(), null);
    assert.equal(env.daily(), originalDaily);
  }
});

test('an unavailable or older daily file uses only the already decrypted baseline and enforces its cutoff', async t => {
  const baseline = dailyFixture(), env = await environment(t, baseline);
  for (const response of [null, env.seal(dailyFixture('2026-12-01'))]) {
    env.routes.set('daily-2026-12.enc.json', response);
    await env.context.loadDaily65(env.key);
    assert.deepEqual(clone(env.daily()), {...baseline, loadStatus: 'baseline'});
    assert.equal(baseline.loadStatus, undefined);
    env.routes.set('tipificaciones-2026-12.enc.json', env.seal(tipificationsFixture('2026-12-01')));
    await env.context.loadTipificationsV1(env.key);
    assert.equal(env.tips(), null);
  }
});

test('loaders do not invent an authenticated baseline or display tips before operational data is available', async t => {
  const env = await environment(t, null);
  await assert.rejects(env.context.loadDaily65(env.key));
  assert.equal(env.daily(), null);
  env.routes.set('tipificaciones-2026-12.enc.json', env.seal(tipificationsFixture()));
  env.routes.set('tipificaciones-2026-11.enc.json', env.seal(tipificationsFixture('2026-11-30')));
  await env.context.loadTipificationsV1(env.key);
  assert.equal(env.tips(), null);
  assert.deepEqual(clone(env.history()), {});
  assert.equal(env.requests.some(r => r.name === 'tipificaciones-2026-11.enc.json'), false);
});

test('November download, authentication, cutoff, and month failures clear only November history', async t => {
  const env = await environment(t), daily = dailyFixture(), december = tipificationsFixture();
  const novemberEnvelope = env.seal(tipificationsFixture('2026-11-30'));
  const decemberEnvelope = env.seal(december);
  env.routes.set('daily-2026-12.enc.json', env.seal(daily));
  env.routes.set('tipificaciones-2026-12.enc.json', decemberEnvelope);
  await env.context.loadDaily65(env.key);
  const originalDaily = env.daily();
  const failures = [
    null,
    new Error('Synthetic November network failure'),
    {...novemberEnvelope, ciphertext: corrupt(novemberEnvelope.ciphertext)},
    env.seal(tipificationsFixture('2026-11-29')),
    decemberEnvelope
  ];
  for (const failure of failures) {
    env.routes.set('tipificaciones-2026-11.enc.json', novemberEnvelope);
    await env.context.loadTipificationsV1(env.key);
    assert.equal(env.history()['2026-11'].date, '2026-11-30');
    env.routes.set('tipificaciones-2026-11.enc.json', failure);
    await env.context.loadTipificationsV1(env.key);
    assert.deepEqual(clone(env.history()), {});
    assert.deepEqual(clone(env.tips()), december);
    assert.equal(env.daily(), originalDaily);
  }
});

test('missing December tips preserve authenticated November when the operational baseline is used', async t => {
  const baseline = dailyFixture(), env = await environment(t, baseline);
  const november = tipificationsFixture('2026-11-30');
  env.routes.set('daily-2026-12.enc.json', null);
  env.routes.set('tipificaciones-2026-11.enc.json', env.seal(november));
  await env.context.loadDaily65(env.key);
  const originalDaily = env.daily();
  assert.equal(originalDaily.loadStatus, 'baseline');
  for (const december of [null, env.seal(tipificationsFixture('2026-12-01'))]) {
    env.routes.set('tipificaciones-2026-12.enc.json', december);
    await env.context.loadTipificationsV1(env.key);
    assert.equal(env.tips(), null);
    assert.deepEqual(clone(env.history()), {'2026-11': november});
    assert.equal(env.daily(), originalDaily);
    assert.equal(env.daily().date, baseline.date);
  }
});

test('November cannot be decoded into history using a different synthetic login key', async t => {
  const env = await environment(t);
  env.routes.set('daily-2026-12.enc.json', env.seal(dailyFixture()));
  env.routes.set('tipificaciones-2026-12.enc.json', env.seal(tipificationsFixture()));
  env.routes.set('tipificaciones-2026-11.enc.json', env.seal(tipificationsFixture('2026-11-30')));
  await env.context.loadDaily65(env.key);
  await env.context.loadTipificationsV1(env.key);
  assert.ok(env.history()['2026-11']);
  const originalDaily = env.daily();
  const wrong = await crypto.webcrypto.subtle.importKey('raw', crypto.randomBytes(32), {name: 'AES-GCM'}, false, ['decrypt']);
  await env.context.loadTipificationsV1(wrong);
  assert.equal(env.tips(), null);
  assert.deepEqual(clone(env.history()), {});
  assert.equal(env.daily(), originalDaily);
});

test('login denies a wrong synthetic password before any report loading or plaintext document write', async () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const begin = html.indexOf("document.getElementById('login').onsubmit=");
  const end = html.indexOf('</script>', begin);
  assert.ok(begin >= 0 && end > begin, 'The existing login handler must remain present');
  const loginSource = html.slice(begin, end);
  const syntheticSalt = crypto.randomBytes(16), syntheticIv = crypto.randomBytes(12);
  const encryptionKey = crypto.pbkdf2Sync('synthetic-correct-password', syntheticSalt, 600000, 32, 'sha256');
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey, syntheticIv);
  const payload = Buffer.concat([cipher.update('<html>synthetic private dashboard</html>'), cipher.final(), cipher.getAuthTag()]);
  encryptionKey.fill(0);
  const calls = [], elements = {login: {}, pw: {value: 'synthetic-wrong-password', focus() {calls.push('focus');}}, btn: {disabled: false}, msg: {textContent: ''}};
  const context = vm.createContext({
    crypto: crypto.webcrypto, TextEncoder, TextDecoder, bytes,
    salt: b64(syntheticSalt), iv: b64(syntheticIv), payload: b64(payload),
    document: {getElementById(id) {return elements[id];}, open() {calls.push('open');}, write() {calls.push('write');}, close() {calls.push('close');}},
    async loadRevisionV2() {calls.push('revision');}, async loadDaily65() {calls.push('daily');},
    async loadTipificationsV1() {calls.push('tipifications');}, async loadClose48() {calls.push('close-data');}
  });
  vm.runInContext(loginSource, context);
  assert.deepEqual(calls, []);
  await elements.login.onsubmit({preventDefault() {}});
  assert.deepEqual(calls, ['focus']);
  assert.equal(elements.pw.value, '');
  assert.equal(elements.btn.disabled, false);
  assert.match(elements.msg.textContent, /No se pudo abrir/);
});

function executiveFixture() {
  const summary = (from,to) => {
    const metrics = {offered:50,sla:80,abandonment:null};
    return {from,to,support:{message:metrics,voice:metrics},recontacts:null,customerReason:null,volumeReason:null};
  };
  const months={};
  for (let i=0; i<12; i++) {
    const end = new Date(Date.UTC(2026,i,0)).toISOString().slice(0,10);
    const month=end.slice(0,7), start=month+'-01';
    const days=dates(end).map(date=>({date,thor:2,message:5,voice:3,payment:0}));
    const cuts={};
    for (const n of [28,30]) if (n<days.length) cuts[n]=summary(start,month+'-'+n);
    months[month]={...summary(start,end),days,cuts};
  }
  return {kind:'executive-history',schemaVersion:2,timezone:'America/Caracas',months};
}

test('executive archive checks actual calendar lengths, missing dates, ranges and invalid counts', () => {
  const ctx=vm.createContext({});
  vm.runInContext(source('secure-loaders-v1.js'),ctx);
  const valid=executiveFixture();
  assert.equal(Object.values(ctx.validateExecutiveHistory(valid)).flatMap(m=>m.days).length,365);
  for (const mutate of [
    a=>delete a.months['2025-12'], a=>a.months['2026-11'].days.splice(8),
    a=>a.months['2026-02'].days.push({date:'2026-02-29',thor:0,message:0,voice:0}),
    a=>a.months['2026-03'].days[30].date='2026-03-30',
    a=>a.months['2026-06'].days[21].thor=-1,
    a=>a.months['2026-02'].support.message.sla=120,
    a=>delete a.months['2026-10'].cuts[30], a=>a.months['2026-01'].cuts[28].to='2026-01-31',
    a=>delete a.months['2026-01'].days[5].payment,
    a=>a.months['2026-01'].days[5].thorRegister=-1
  ]) {
    const a=clone(valid);
    mutate(a);
    assert.throws(()=>ctx.validateExecutiveHistory(a),/Histórico ejecutivo/);
  }
});

test('an encrypted Genesys calendar preserves nulls and cannot replace the raw archives',async t=>{
  const env=await environment(t);
  await env.context.loadDaily65(env.key);
  const fixture=executiveFixture();
  const legacy={kind:'thor-genesys-days',schemaVersion:1,timezone:'America/Caracas',
    start:'2026-03-01',daksoFrom:'2026-04-03',
    days:[...dates('2026-03-31'),...dates('2026-04-02')].map((date,i)=>({date,count:i===30?null:i}))};
  const winter={...legacy,start:'2025-12-01',daksoFrom:'2026-02-01',
    days:[...dates('2025-12-31'),...dates('2026-01-31')].map((date,i)=>({date,count:i<31?null:3}))};
  const prior=env.context.withThorGenesysDays(fixture.months,winter);
  assert.equal(prior['2025-12'].days[30].thorGenesys,null);
  assert.equal(prior['2026-01'].days[0].thorGenesys,3);
  assert.equal(prior['2026-02'].days[0].thorGenesys,undefined);
  assert.throws(()=>env.context.validateThorGenesysDays({...winter,start:'2025-11-01'}));
  for(const mutate of [
    d=>d.days.pop(), d=>d.days[1].date=d.days[0].date, d=>d.days[0].count=-1,
    d=>d.days[0].count=2.2, d=>delete d.days[2].count, d=>d.daksoFrom='2026-04-31',
    d=>d.timezone='UTC', d=>d.days.reverse(), d=>d.start='2026-03-05'
  ]){
    const bad=clone(legacy);mutate(bad);
    assert.throws(()=>env.context.validateThorGenesysDays(bad));
  }
  const envelope=env.seal(legacy);
  env.routes.set('comparativa-ejecutiva-historica.enc.json',env.seal(fixture));
  env.routes.set('thor-genesys-days.enc.json',envelope);
  await env.context.loadExecutiveHistory(env.key);
  const m=env.daily().executiveHistory;
  assert.equal(m['2026-03'].days[0].thorGenesys,0);
  assert.equal(m['2026-03'].days[30].thorGenesys,null);
  assert.equal(m['2026-04'].days[1].thorGenesys,32);
  assert.equal(m['2026-04'].days[1].thor,2);
  assert.equal(m['2026-04'].days[2].thorGenesys,undefined);
  env.routes.set('thor-genesys-days.enc.json',{...envelope,ciphertext:corrupt(envelope.ciphertext)});
  await env.context.loadExecutiveHistory(env.key);
  assert.equal(env.daily().executiveHistory['2026-04'].days[1].thorGenesys,undefined);
  assert.equal(env.daily().executiveHistory['2026-04'].days[1].thor,2);
  assert.equal(env.daily().executiveHistory['2026-04'].genesysUnavailable,true);
});

test('a bad executive archive clears only that comparison and leaves the current cut usable',async () => {
  const archive=executiveFixture();
  const ctx=vm.createContext({URL,location:{href:'https://synthetic.invalid/'},AbortSignal,
    fetch:async()=>({ok:true,json:async()=>({})}),console:{warn(){}},archive});
  vm.runInContext(source('secure-loaders-v1.js')+
    '\ndaily65={date:"2026-12-04",equivalentCuts:{cutoff:"2026-12-04"}}; decryptOperationalEnvelopeV1=async()=>archive;',ctx);
  await ctx.loadExecutiveHistory();
  assert.equal(vm.runInContext('daily65.executiveHistory["2026-11"].days.length',ctx),30);
  archive.months['2026-11'].days.pop();
  await ctx.loadExecutiveHistory();
  assert.equal(vm.runInContext('daily65.executiveHistory',ctx),undefined);
  assert.equal(vm.runInContext('daily65.equivalentCuts.cutoff',ctx),'2026-12-04');
});

test('comparison links only select a known, enabled historical month after login',()=>{
  const ctx=vm.createContext({URLSearchParams});
  vm.runInContext(source('tipifications-ui-v1.js'),ctx);
  const control={options:[{value:'annual'},{value:'Enero · histórico'},{value:'Septiembre',disabled:true},{value:'Octubre'},{value:'Noviembre'},{value:'Diciembre'}]};
  const select=search=>ctx.comparisonPeriodV1(search,control);
  assert.equal(select('?comparativa=2026-10'),'Octubre');
  assert.equal(select('?comparativa=2026-01'),'Enero · histórico');
  assert.equal(select('?comparativa=2026-11'),'Noviembre');
  for(const search of ['', '?otra=2026-10', '?comparativa=2025-10', '?comparativa=2026-12',
    '?comparativa=2026-09','?comparativa=2026-04','?comparativa=2026-10&comparativa=2026-01',
    '?comparativa=2026-10%3Cscript%3E']) assert.equal(select(search),null);
});

test('full months show both endpoints, matched cuts use their own rates and the current period remains separate',()=>{
  class Element {
    constructor(){this.children=[];this.innerHTML='';}
    append(node){this.children.push(node);}
    prepend(node){this.children.unshift(node);}
    add(node){this.append(node);}
    setAttribute(key,value){this[key]=value;}
  }
  const ctx=vm.createContext({document:{createElement:()=>new Element()},Option:class {}});
  vm.runInContext(source('tipifications-ui-v1.js'),ctx);
  const history=executiveFixture().months;
  history['2026-10'].cuts[30].support.voice.sla=45;
  const cut=month=>({days:dates('2026-'+month+'-04').map(date=>({date,thor:1}))});
  const cuts={history,months:{11:cut('11'),12:cut('12')}};
  function render(month, choice={metric:'thor'}){
    const host=new Element();
    ctx.equivalentCutsPanel(host,cuts,null,{},choice,month);
    const [,controls,chart]=host.children[0].children;
    const [picker,mode,range]=controls.children.map(label=>label.children[0]);
    return {picker,mode,range,chart};
  }
  const {picker,mode,range,chart}=render('Noviembre');
  assert.match(chart.innerHTML,/Octubre · días 1–31/);
  assert.match(chart.innerHTML,/Noviembre · días 1–30/);
  assert.match(chart.innerHTML,/31<\/th><td>2<\/td><td>—/);
  assert.equal(chart.innerHTML.match(/<circle /g).length,61);
  mode.value='sum';mode.onchange();
  assert.match(chart.innerHTML,/31<\/th><td>62<\/td><td>—/);
  range.value='matched';range.onchange();
  assert.equal(chart.innerHTML.match(/<circle /g).length,60);
  picker.value='voice';picker.onchange();
  assert.match(chart.innerHTML,/45 %<\/td><td>80 %/);
  const march=render('Marzo').chart.innerHTML;
  assert.match(march,/31<\/th><td>—<\/td><td>2/);
  assert.match(render('Enero').chart.innerHTML,/Diciembre 2025 · días 1–31/);
  const october=render('Octubre',{});
  assert.equal(october.picker.value,'thor');
  assert.match(october.chart.innerHTML,/Septiembre · días 1–30/);
  assert.match(october.chart.innerHTML,/Octubre · días 1–31/);
  assert.match(october.chart.innerHTML,/31<\/th><td>—<\/td><td>2/);
  history['2026-01'].days.forEach(d=>{d.thor=0;d.thorRegister=5;});
  assert.equal(render('Enero',{}).picker.value,'thorRegister');
  assert.equal(render('Enero',{metric:'thor'}).picker.value,'thor');
  assert.equal(render('Enero',{metric:'voice'}).picker.value,'voice');
  history['2026-01'].days[30].thor=1;
  assert.equal(render('Enero',{}).picker.value,'thor');
  history['2025-12'].days.forEach(d=>{d.thorGenesys=null;});
  history['2026-01'].days.forEach(d=>{d.thorGenesys=3;});
  const first=render('Enero',{});
  assert.equal(first.picker.value,'thorBySource');
  assert.match(first.chart.innerHTML,/Diciembre 2025 · sin registro<\/small><strong>N\/D/);
  assert.match(first.chart.innerHTML,/Enero 2026 · días 1–31<\/small><strong>93/);
  assert.match(first.chart.innerHTML,/Sin registro diario de Thor en diciembre 2025/);
  assert.doesNotMatch(first.chart.innerHTML,/Diciembre 2025 · Genesys/);
  assert.equal(first.chart.innerHTML.match(/<circle [^>]*--thor-orange/g).length,31);
  history['2026-03'].days.forEach((d,i)=>{d.thorGenesys=i===29?null:3;});
  history['2026-04'].days.slice(0,5).forEach(d=>{d.thorGenesys=7;});
  const scoped=render('Abril',{});
  assert.equal(scoped.picker.value,'thorBySource');
  assert.match(scoped.chart.innerHTML,/30 de 31 días · parcial/);
  assert.match(scoped.chart.innerHTML,/Faltan días para comparar los totales/);
  assert.match(scoped.chart.innerHTML,/Genesys · días 1–5 · 35/);
  assert.match(scoped.chart.innerHTML,/DAKSO · días 6–30 · 50/);
  assert.match(scoped.chart.innerHTML,/Abril · días 1–30<\/small><strong>85<\/strong>/);
  assert.equal(scoped.chart.innerHTML.match(/<circle [^>]*--thor-orange/g).length,35);
  assert.equal(scoped.chart.innerHTML.match(/<circle [^>]*--thor-green/g).length,25);
  assert.doesNotMatch(scoped.chart.innerHTML,/Marzo · día 30 · 0/);
  scoped.mode.value='sum';scoped.mode.onchange();
  assert.match(scoped.chart.innerHTML,/Abril · día 6 · 37 · DAKSO/);
  scoped.range.value='matched';scoped.range.onchange();
  assert.match(scoped.chart.innerHTML,/29 de 30 días · parcial/);
  scoped.picker.value='thor';scoped.picker.onchange();
  assert.match(scoped.chart.innerHTML,/Abril · día 6 · 12</);
  assert.doesNotMatch(scoped.chart.innerHTML,/--thor-orange/);
  for (const period of ['Diciembre','annual']) {
    const current=render(period);
    assert.equal(current.range,undefined);
    assert.equal(current.chart.innerHTML.match(/<circle /g).length,8);
    assert.match(current.chart.innerHTML,/Corte · día 4/);
  }
});

test('support summary only accepts reconciled aggregates, loads independently and clears on failure', async t => {
  const env = await environment(t);
  const data = {kind:'support-followup-v1',date:'2026-12-02',months:[{
    month:'2026-12',counts:[3,1,1,2,12,1,1,1,0,0,1],days:[[1,2],[2,1]],
    sites:[[0,2,1,0,1],[1,1,0,1,1]],reasons:[[0,1],[1,2]]
  }]};
  const path = 'seguimiento-incidentes.enc.json';
  const envelope = env.seal(data);
  const validate = env.context.validateSupportFollowup;
  for (const invalid of [
    x=>x.extra='forbidden', x=>x.months[0].rows=[], x=>x.months[0].sites[0][0]='free text',
    x=>x.months[0].days.push([2,1]), x=>x.months[0].counts[4]=8, x=>x.months[0].counts[1]=3,
    x=>x.months[0].reasons[0][0]=33, x=>x.months[0].sites[0][2]=0, x=>x.date='2026-12-09'
  ]) {
    const altered=clone(data);
    invalid(altered);
    assert.throws(()=>validate(altered));
  }
  env.routes.set('daily-2026-12.enc.json',env.seal(dailyFixture()));
  await env.context.loadDaily65(env.key);
  const incidents={kind:'incident-followup',date:'2026-12-02',items:[
    {date:'2026-12-02',type:'Proyecto',status:'Activo',title:'Test',source:'Test',update:'Test',next:'Test'}
  ]};
  const base=env.seal(incidents);
  env.routes.set(path,{...base,supportFollowup:envelope});
  await env.context.loadTipificationsV1(env.key);
  assert.deepEqual(clone(env.daily().incidentFollowup),incidents);
  assert.equal(env.requests.filter(r=>r.name===path).length,1);
  assert.deepEqual(clone(env.daily().supportFollowup),data);
  env.routes.set(path,{...base,supportFollowup:{...envelope,ciphertext:corrupt(envelope.ciphertext)}});
  await env.context.loadIncidentFollowup(env.key);
  assert.equal(env.daily().supportFollowup,undefined);
  assert.deepEqual(clone(env.daily().incidentFollowup),incidents);
  env.routes.set(path,{...base,ciphertext:corrupt(base.ciphertext),supportFollowup:envelope});
  await env.context.loadIncidentFollowup(env.key);
  assert.deepEqual(clone(env.daily().supportFollowup),data);
  env.routes.set(path,base);
  await env.context.loadIncidentFollowup(env.key);
  assert.equal(env.daily().supportFollowup,undefined);
  assert.equal(env.daily().loadStatus,'daily');
});

test('the support deep link selects only the intended page after login and keeps default navigation intact', () => {
  const context=vm.createContext({
    daily65:dailyFixture(),tipificationsV1:null,tipificationsHistoryV1:{},
    modules:['function installDashboardUpdateV2(){}','function installFinancialUpdateV2(){}',
      'function installOperationalQualityV2(){}','function installTipificationsV1(){}',
      'function installInterfaceUpdateV1(){globalThis.ready=true;}']
  });
  vm.runInContext(source('load-update-v2.js')+'\nrevisionV2={};revisionSourcesV2=modules;',context);
  const html=context.patchRevisionV2('<script>var currentPage="home";function show(name){if(ready)globalThis.page=name;}</script>');
  for(const [search,page] of [['?seccion=reincidencias','Reincidencias de soporte'],['','home'],['?seccion=arbitrary','home']]){
    const ctx=vm.createContext({location:{search},URLSearchParams});
    vm.runInContext(html.slice(8,-9),ctx);
    assert.equal(ctx.page,page);
  }
});

test('authenticated duration history loads independently, rejects tampering and absent months',async t=>{
 const env=await environment(t), daily=dailyFixture();
 const data={kind:'thor-duration-history',schemaVersion:1,source:'DAKSO',channel:'whatsapp_genesys',timezone:'America/Caracas',queriedOn:'2026-12-03',scope:'Synthetic fixture',months:[{month:'2026-10',conversations:10,meanSeconds:100,medianSeconds:80,p95Seconds:150,coverage:'Synthetic'}]};
 const envelope=env.seal(data);
 env.routes.set('daily-2026-12.enc.json',env.seal(daily));
 env.routes.set('thor-duration-history.enc.json',envelope);
 await env.context.loadDaily65(env.key);
 await env.context.loadTipificationsV1(env.key);
 assert.deepEqual(clone(env.daily().thorDurationHistory),data);
 assert.throws(()=>env.context.validateThorDurationHistoryV3({...data,months:[data.months[0],data.months[0]]}));
 assert.throws(()=>env.context.validateThorDurationHistoryV3({...data,months:[{...data.months[0],p95Seconds:1}]}));
 env.routes.set('thor-duration-history.enc.json',{...envelope,ciphertext:corrupt(envelope.ciphertext)});
 await env.context.loadDaily65(env.key);
 await env.context.loadTipificationsV1(env.key);
 assert.equal(env.daily().thorDurationHistory,undefined);
 assert.ok(env.warnings.length>0);
});
