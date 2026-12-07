/* Synthetic fixtures only; no source data or operational identifiers. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const modulePath = path.join(__dirname, '../automation/tipifications-ui-v1.js');
const {tipificationsViewV1: view, tipificationsMarkupV1: markup, tipificationsTableV1: table} = require(modulePath);

const copy = value => JSON.parse(JSON.stringify(value));
const state = extra => ({source: 'genesys', from: '2026-12-01', to: '2026-12-03', channel: 'all', queue: 'all', search: '', ...extra});
function fixture() {
  const row = (id, channel, count, handled, seconds, queueId = 'q-a') => ({id, name: 'Categoría ' + id, kind: 'catalog', channel, queueId, queue: 'Cola ' + queueId, count, handled, handleSeconds: seconds, acwSeconds: 10});
  const genesysRows = [row('a','voice',10,2,200), row('b','message',5,1,60,'q-b'), row('__sin_codigo__','email',null,1,40)];
  const dayReport = (date, rows, totals = {}) => ({date, period:{from:date,to:date,tz:'America/Caracas'}, rows, totals, coverage:{status:'ok',notes:[]}});
  const genesys = {source:'Synthetic Genesys',unit:'wrapup_count',catalog:[],mtd:{period:{from:'2026-12-01',to:'2026-12-03'},rows:genesysRows,totals:{count:null,observedCount:15,missingCountRows:1},coverage:{status:'partial',notes:['Conteo de una fila ausente.']}},daily:[dayReport('2026-12-01',[row('a','voice',2,1,80)]),dayReport('2026-12-02',[row('a','voice',3,1,120)]),dayReport('2026-12-03',[row('b','message',5,1,60,'q-b')])],reconciliation:{observedMtd:15,observedDaily:10,difference:-5,reconciled:false}};
  const thorRows = [{id:'consulta',name:'Consulta',count:12,transferred:3},{id:'soporte',name:'Soporte',count:8,transferred:2}];
  const thorTotals = {count:20,transferred:5,taggedConversations:15,eligibleConversations:50,coveragePct:30};
  const thor = {source:'Synthetic Dakso',unit:'conteo_distribucion_support_item',dimension:'output.support_item',channelAvailable:false,mtd:{period:{from:'2026-12-01',to:'2026-12-03'},rows:thorRows,totals:thorTotals,coverage:{status:'partial',notes:['Clasificación disponible para una parte de las conversaciones.']}},daily:[dayReport('2026-12-01',[{id:'consulta',name:'Consulta',count:5,transferred:1}],{taggedConversations:4,eligibleConversations:10}),dayReport('2026-12-02',[{id:'consulta',name:'Consulta',count:5,transferred:1}],{taggedConversations:4,eligibleConversations:10}),dayReport('2026-12-03',[{id:'soporte',name:'Soporte',count:8,transferred:2}],{taggedConversations:7,eligibleConversations:30})],reconciliation:{observedMtd:20,observedDaily:18,difference:-2,reconciled:false}};
  return {kind:'tipifications',schemaVersion:1,date:'2026-12-03',timezone:'America/Caracas',queriedAt:'2026-12-04T11:00:00Z',period:{from:'2026-12-01',to:'2026-12-03',tz:'America/Caracas'},genesys,thor};
}

test('full range uses MTD without replacing it with a non-reconciled daily sum', () => {
  const data = fixture(), before = copy(data), result = view(data,state(),'annual');
  assert.equal(result.fullPeriod,true);assert.equal(result.observedCount,15);assert.equal(result.count,null);
  assert.equal(result.missingCountRows,1);assert.deepEqual(result.daily.map(day=>day.count),[2,3,5]);
  assert.ok(result.rows.every(row=>row.percentage===null));assert.deepEqual(data,before);
});

test('complete channel/queue filter has its own valid denominator despite unrelated missing counts', () => {
  const result = view(fixture(),state({channel:'voice',queue:'q-a'}),'Diciembre');
  assert.equal(result.count,10);assert.equal(result.missingCountRows,0);assert.equal(result.rows.length,1);
  assert.equal(result.rows[0].percentage,100);assert.equal(result.observedCount,10);
});

test('TMO is weighted by handled and stays independent of missing count and ACW', () => {
  const data = fixture(); data.genesys.mtd.rows[0].acwSeconds = null;
  const result = view(data,state(),'Diciembre');
  assert.equal(result.handled,4);assert.equal(result.tmo,75);assert.equal(result.count,null);
  assert.equal(result.rows.find(row=>row.id==='a').tmo,100);assert.equal(result.rows.find(row=>row.id==='a').acwSeconds,null);
  data.genesys.mtd.rows[0].handleSeconds = null;
  assert.equal(view(data,state(),'Diciembre').tmo,null);
});

test('a subrange aggregates only its selected days and repeats no MTD rows', () => {
  const result = view(fixture(),state({to:'2026-12-02'}),'Diciembre');
  assert.equal(result.fullPeriod,false);assert.equal(result.count,5);assert.equal(result.rows.length,1);
  assert.equal(result.rows[0].count,5);assert.equal(result.tmo,100);assert.equal(result.dailyCoverage,2);
});

test('missing days retain observed values while strict totals and percentages stay N/D', () => {
  const data = fixture(); data.genesys.daily.splice(1,1);
  const result = view(data,state({to:'2026-12-02'}),'Diciembre');
  assert.equal(result.count,null);assert.equal(result.observedCount,2);assert.equal(result.rows[0].count,null);
  assert.equal(result.rows[0].observedCount,2);assert.equal(result.rows[0].percentage,null);assert.equal(result.tmo,null);
  assert.equal(result.daily[1].present,false);assert.equal(result.daily[1].count,null);
  assert.ok(result.notes.some(note=>note.includes('2026-12-02')));
});

test('Thor distribution percentages are independent of classification coverage and unique conversations', () => {
  const result = view(fixture(),state({source:'thor',channel:'voice',queue:'q-a'}),'Diciembre');
  assert.equal(result.count,20);assert.equal(result.rows.length,2);assert.equal(result.rows[0].percentage,60);
  assert.equal(result.coveragePct,30);assert.equal(result.taggedConversations,15);assert.equal(result.eligibleConversations,50);assert.equal(result.distributionDifference,5);
  const html = markup(result,state({source:'thor'}));
  assert.ok(html.includes('sin desglose de canal'));assert.ok(!html.includes('id="tip1-channel"'));assert.ok(html.includes('no equivale a conversaciones únicas'));
  assert.ok(html.includes('No conciliado; se conservan ambos resultados sin ajustar.'));
});

test('null snapshot and unsupported history produce explicit empty states', () => {
  assert.equal(view(null,state(),'Diciembre').reason,'load');
  assert.ok(markup(view(null,state(),'Diciembre'),state()).includes('sin cifras'));
  const result = view(fixture(),state(),'Noviembre');assert.equal(result.available,false);assert.equal(result.reason,'period');
  const html = markup(result,state());assert.ok(html.includes('no representa un histórico anual'));assert.ok(!html.includes('Cierres ACW'));
  assert.equal(view(fixture(),state(),'annual').available,true);
});

test('invalid and out of range dates are rejected rather than becoming another reporting month', () => {
  assert.equal(view(fixture(),state({from:'2026-12-03',to:'2026-12-01'}),'Diciembre').reason,'range');
  assert.equal(view(fixture(),state({to:'2026-12-04'}),'Diciembre').reason,'range');
  const data = fixture();data.period.from='2026-12-99';assert.equal(view(data,state(),'Diciembre').reason,'load');
});

test('queried empty distributions stay zero when classification coverage is partial', () => {
  const data=fixture();data.genesys.mtd.rows=[];data.genesys.mtd.coverage.status='ok';
  assert.equal(view(data,state(),'Diciembre').count,0);
  data.genesys.mtd.coverage.status='partial';assert.equal(view(data,state(),'Diciembre').count,0);
  data.genesys.mtd=null;assert.equal(view(data,state(),'Diciembre').count,null);
});

test('verified empty chat has zero counts even when other channels have missing metrics', () => {
  const data=fixture();data.genesys.mtd.coverage.chat={status:'verified-empty',observedCount:0,missingCountRows:0};
  const result=view(data,state({channel:'chat'}),'Diciembre');
  assert.ok(result.channels.includes('chat'));assert.equal(result.count,0);assert.equal(result.observedCount,0);
  assert.equal(result.tmo,null);assert.equal(result.rows.length,0);assert.ok(result.daily.every(day=>day.count===0));
});

test('table search changes visible rows, preserving filter denominator and escaping source text', () => {
  const data=fixture();data.genesys.mtd.rows=data.genesys.mtd.rows.slice(0,2);
  data.genesys.mtd.rows[0].name='<img src=x onerror=alert(1)> Consulta & pago';
  data.genesys.mtd.rows[0].queue='" onmouseover="alert(1)';
  const result=view(data,state(),'Diciembre'), searched=table(result,'consulta');
  assert.equal(searched.count,1);assert.equal(searched.total,2);assert.ok(searched.html.includes('66,67 %'));
  assert.ok(!searched.html.includes('<img'));assert.ok(searched.html.includes('&lt;img'));assert.ok(searched.html.includes('&amp;'));
  assert.ok(markup(result,state({search:'"><script>alert(1)</script>'})).includes('&lt;script&gt;'));
  assert.ok(!markup(result,state()).includes('<img'));
});

function navigationFixture() {
  const nodes=new Map(),calls=[];
  class Node {
    constructor(tag){this.tagName=tag;this.dataset={};this.children=[];this.listeners={};this.textContent='';this.classList={toggle(){}};}
    append(...children){for(const child of children){this.children.push(child);if(child.id)nodes.set(child.id,child);}}
    prepend(...children){this.children.unshift(...children);for(const child of children)if(child.id)nodes.set(child.id,child);}
    addEventListener(name,fn){this.listeners[name]=fn;}
    querySelectorAll(selector){return selector==='button'?this.children.filter(child=>child.tagName==='button'):[];}
    querySelector(){return null;}
  }
  for(const id of ['content','nav','title']){const node=new Node(id==='nav'?'nav':'div');node.id=id;nodes.set(id,node);}
  const document={getElementById:id=>nodes.get(id)||null,createElement:tag=>new Node(tag),head:new Node('head'),activeElement:null};
  const context=vm.createContext({document,period:{value:'Diciembre'},currentPage:'Dirección ejecutiva',unlocked42:'synthetic-session',request42:7,window:{scrollTo:(...args)=>calls.push(['scroll',...args])},Intl,Date,console});
  context.show=function(name){calls.push(['original',name]);context.currentPage=name;};
  vm.runInContext(fs.readFileSync(modulePath,'utf8'),context);
  context.installTipificationsV1(fixture());
  return {context,nodes,calls};
}

test('navigation adds one route, clears administrative state on departure and delegates protected routes', () => {
  const {context,nodes,calls}=navigationFixture();
  assert.equal(nodes.get('nav').children.length,1);assert.equal(nodes.get('nav').children[0].dataset.page,'Tipificaciones');
  context.show('Tipificaciones');assert.equal(context.currentPage,'Tipificaciones');assert.equal(context.unlocked42,null);assert.equal(context.request42,8);
  assert.equal(nodes.get('title').textContent,'Tipificaciones');assert.ok(nodes.get('content').innerHTML.includes('Cierres ACW'));
  context.show('Tipificaciones');assert.equal(context.request42,8);
  context.show('Gestión financiera');assert.ok(calls.some(call=>call[0]==='original'&&call[1]==='Gestión financiera'));
  context.show('Genesys Cloud');assert.ok(calls.some(call=>call[0]==='original'&&call[1]==='Genesys Cloud'));
  assert.equal(nodes.get('content').children[0].id,'tip1-shortcut');
  context.installTipificationsV1(fixture());assert.equal(nodes.get('nav').children.length,1);
});
