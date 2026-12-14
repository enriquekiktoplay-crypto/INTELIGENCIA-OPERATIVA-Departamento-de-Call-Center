/* Synthetic fixtures only; no source data or operational identifiers. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const modulePath = path.join(__dirname, '../automation/tipifications-ui-v1.js');
const {tipificationsScopeV1: scope, tipificationsViewV1: view, tipificationsMarkupV1: markup, tipificationsTableV1: table} = require(modulePath);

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

function novemberFixture() {
  const data=fixture();data.date='2026-11-30';data.period={from:'2026-11-01',to:'2026-11-30',tz:'America/Caracas'};
  const genesysRow={id:'nov-synthetic',name:'Categoría noviembre',kind:'catalog',channel:'voice',queueId:'q-nov',queue:'Cola noviembre',count:3,handled:2,handleSeconds:60,acwSeconds:10};
  const thorRow={id:'nov-thor',name:'Consulta noviembre',count:2,transferred:1};
  data.genesys.daily=[];data.thor.daily=[];
  for(let day=1;day<=30;day++){
    const date='2026-11-'+String(day).padStart(2,'0'),period={from:date,to:date,tz:'America/Caracas'};
    data.genesys.daily.push({date,period,rows:[copy(genesysRow)],totals:{count:3,observedCount:3,handled:2},coverage:{status:'ok',notes:[]}});
    data.thor.daily.push({date,period,rows:[copy(thorRow)],totals:{count:2,transferred:1,taggedConversations:2,eligibleConversations:4,coveragePct:50},coverage:{status:'partial',notes:[]}});
  }
  data.genesys.mtd={period:data.period,rows:[{...genesysRow,count:90,handled:60,handleSeconds:1800,acwSeconds:300}],totals:{count:90,observedCount:90,handled:60},coverage:{status:'ok',notes:[]}};
  data.thor.mtd={period:data.period,rows:[{...thorRow,count:60,transferred:30}],totals:{count:60,transferred:30,taggedConversations:60,eligibleConversations:120,coveragePct:50},coverage:{status:'partial',notes:[]}};
  data.genesys.reconciliation={observedMtd:90,observedDaily:90,difference:0,reconciled:true};
  data.thor.reconciliation={observedMtd:60,observedDaily:60,difference:0,reconciled:true};
  return data;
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

function navigationFixture(current=fixture(),history={},search='',cuts) {
  const nodes=new Map(),calls=[];
  class Node {
    constructor(tag){this.tagName=tag;this.dataset={};this.children=[];this.controls=[];this.listeners={};this.textContent='';this.classList={toggle(){}};}
    append(...children){for(const child of children){this.children.push(child);if(child.id)nodes.set(child.id,child);}}
    prepend(...children){this.children.unshift(...children);for(const child of children)if(child.id)nodes.set(child.id,child);}
    addEventListener(name,fn){this.listeners[name]=fn;}
    setAttribute(name,value){this[name]=value;}
    getAttribute(name){return this[name]??null;}
    add(option){this.append(option);}
    remove(){const host=nodes.get('content');host.children=host.children.filter(n=>n!==this);}
    querySelectorAll(selector){
      if(selector==='button')return this.children.filter(child=>child.tagName==='button');
      const match=selector.match(/^\[data-([a-z0-9-]+)\]$/);
      if(match){const key=match[1].replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase());return this.controls.filter(control=>Object.hasOwn(control.dataset,key));}
      return [];
    }
    querySelector(selector){return selector.startsWith('#')?[...this.children,...this.controls].find(node=>node.id===selector.slice(1))||null:this.querySelectorAll(selector)[0]||null;}
    focus(){document.activeElement=this;}
    set innerHTML(value){
      this._html=value;
      if(this.id!=='content')return;
      this.children=[];this.controls=[];
      for(const id of [...nodes.keys()])if(id.startsWith('tip1-'))nodes.delete(id);
      for(const match of value.matchAll(/<(input|select|button|div|span)\b([^>]*)>/g)){
        const attrs=Object.fromEntries([...match[2].matchAll(/([a-z0-9-]+)="([^"]*)"/g)].map(item=>[item[1],item[2]]));
        if(!attrs.id&&!Object.keys(attrs).some(key=>key.startsWith('data-tip1-')))continue;
        const node=new Node(match[1]);node.id=attrs.id;node.value=attrs.value||'';
        for(const [key,val] of Object.entries(attrs))if(key.startsWith('data-'))node.dataset[key.slice(5).replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase())]=val;
        if(match[1]==='select'){
          const body=value.slice(match.index+match[0].length).split('</select>')[0];
          const options=[...body.matchAll(/<option value="([^"]*)"([^>]*)>/g)];
          node.value=(options.find(option=>option[2].includes('selected'))||options[0])?.[1]||'';
        }
        this.controls.push(node);if(node.id)nodes.set(node.id,node);
      }
    }
    get innerHTML(){return this._html||'';}
  }
  for(const id of ['content','nav','title']){const node=new Node(id==='nav'?'nav':'div');node.id=id;nodes.set(id,node);}
  const document={getElementById:id=>nodes.get(id)||null,createElement:tag=>new Node(tag),head:new Node('head'),activeElement:null};
  document.location={search};
  const period=new Node('select');
  period.value='Diciembre';
  period.options=['Septiembre','Octubre','Noviembre','Diciembre'].map(value=>({value}));
  class Option {constructor(text,value){this.textContent=text;this.value=value;}}
  const context=vm.createContext({document,period,URLSearchParams,Option,setTimeout,currentPage:'Dirección ejecutiva',unlocked42:'synthetic-session',request42:7,window:{scrollTo:(...args)=>calls.push(['scroll',...args])},Intl,Date,console});
  context.show=function(name){calls.push(['original',name]);context.currentPage=name;};
  vm.runInContext(fs.readFileSync(modulePath,'utf8'),context);
  context.installTipificationsV1(current,history,cuts);
  return {context,nodes,calls};
}

test('a direct link opens full daily periods once and leaves the month selector in control',async()=>{
  const history={};
  for (const [prefix,n] of [['2026-09',30],['2026-10',31],['2026-11',30]]) {
    const days=Array.from({length:n},(_,i)=>({date:prefix+'-'+String(i+1).padStart(2,'0'),thor:i+1}));
    history[prefix]={days};
  }
  const {context,nodes,calls}=navigationFixture(null,{},'?comparativa=2026-10',{history});
  const host=nodes.get('content'),panel=()=>host.querySelector('#equivalent-cuts');
  assert.equal(context.period.value,'Octubre');
  assert.deepEqual(calls,[['original','Dirección ejecutiva']]);
  assert.match(panel().children[2].innerHTML,/Octubre · días 1–31/);
  assert.equal(panel().children[2].innerHTML.match(/<circle /g).length,61);
  context.period.value='Noviembre';
  context.period.listeners.change();
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.match(panel().children[2].innerHTML,/Noviembre · días 1–30/);
  context.show('Dirección ejecutiva');
  assert.equal(host.children.filter(n=>n.id==='equivalent-cuts').length,1);
  host.innerHTML='';
  context.period.value='Octubre';
  context.period.listeners.change();
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.match(panel().children[2].innerHTML,/Octubre · días 1–31/);
});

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

test('month resolution selects independent November and December snapshots without adding their bases',()=>{
  const dec=fixture(),nov=novemberFixture(),history={'2026-11':nov};
  assert.equal(scope(dec,history,'Noviembre').snapshot,nov);assert.equal(scope(dec,history,'Diciembre').snapshot,dec);
  assert.equal(scope(dec,history,'annual').monthKey,'2026-12');assert.equal(scope(dec,history,'Acumulado disponible').monthKey,'2026-12');
  assert.equal(scope(dec,history,'annual','2026-11').snapshot,nov);
  const selected=scope(dec,history,'Noviembre');
  const result=view(selected.snapshot,state({from:'2026-11-01',to:'2026-11-30'}),selected.monthName);
  assert.equal(result.count,90);assert.equal(result.daily.length,30);assert.equal(result.first,'2026-11-01');assert.equal(result.last,'2026-11-30');
});

test('missing December never relabels a valid November history as current December data',()=>{
  const nov=novemberFixture(),history={'2026-11':nov},selected=scope(null,history,'Diciembre');
  assert.equal(selected.snapshot,null);assert.equal(selected.monthKey,null);assert.equal(selected.monthName,'Diciembre');
  const result={...view(selected.snapshot,state(),'Diciembre'),scope:selected};
  const html=markup(result,state());assert.ok(html.includes('No hay tipificaciones disponibles para Diciembre'));
  assert.ok(html.includes('id="tip1-month"'));assert.ok(html.includes('Noviembre 2026'));assert.ok(!html.includes('Cierres ACW'));
  assert.equal(scope(null,history,'Noviembre').snapshot,nov);assert.equal(scope(null,history,'annual').snapshot,nov);
});

test('navigation restores coherent filters by source and month through November, December and annual',()=>{
  const {context,nodes}=navigationFixture(fixture(),{'2026-11':novemberFixture()});
  const change=(id,value)=>{const control=nodes.get(id);assert.ok(control,id+' must exist');control.value=value;control.listeners.change();};
  context.show('Tipificaciones');assert.equal(nodes.get('tip1-from').value,'2026-12-01');assert.equal(nodes.get('tip1-to').value,'2026-12-03');
  change('tip1-from','2026-12-02');change('tip1-channel','voice');
  context.period.value='Noviembre';context.show('Tipificaciones');
  assert.equal(nodes.get('tip1-from').value,'2026-11-01');assert.equal(nodes.get('tip1-to').value,'2026-11-30');assert.equal(nodes.get('tip1-channel').value,'all');
  change('tip1-from','2026-11-05');
  const sourceButton=nodes.get('content').querySelectorAll('[data-tip1-source]').find(button=>button.dataset.tip1Source==='thor');sourceButton.listeners.click();
  assert.equal(nodes.get('tip1-from').value,'2026-11-01');assert.equal(nodes.get('tip1-channel'),undefined);
  nodes.get('content').querySelectorAll('[data-tip1-source]').find(button=>button.dataset.tip1Source==='genesys').listeners.click();
  assert.equal(nodes.get('tip1-from').value,'2026-11-05');
  context.period.value='Diciembre';context.show('Tipificaciones');assert.equal(nodes.get('tip1-from').value,'2026-12-02');assert.equal(nodes.get('tip1-channel').value,'voice');
  context.period.value='annual';context.show('Tipificaciones');assert.equal(nodes.get('tip1-month').value,'2026-12');
  change('tip1-month','2026-11');assert.equal(context.period.value,'annual');assert.equal(nodes.get('tip1-from').value,'2026-11-05');
  change('tip1-compare','2026-12');assert.ok(nodes.get('content').innerHTML.includes('El mes de comparación tiene datos hasta el día 03'));
  context.period.value='Diciembre';context.show('Tipificaciones');assert.equal(nodes.get('tip1-from').value,'2026-12-02');
  context.period.value='annual';context.show('Tipificaciones');assert.equal(nodes.get('tip1-month').value,'2026-11');
  assert.equal(nodes.get('tip1-from').value,'2026-11-05');
});

test('installation with current data unavailable still opens November from its empty December state',()=>{
  const {context,nodes}=navigationFixture(null,{'2026-11':novemberFixture()});
  context.show('Tipificaciones');assert.ok(nodes.get('content').innerHTML.includes('No hay tipificaciones disponibles para Diciembre'));
  const month=nodes.get('tip1-month');month.value='2026-11';month.listeners.change();
  assert.equal(context.period.value,'Noviembre');assert.equal(nodes.get('tip1-from').value,'2026-11-01');assert.equal(nodes.get('tip1-to').value,'2026-11-30');
  assert.ok(nodes.get('content').innerHTML.includes('Cierres ACW'));
});

test('unresolved source codes stay counted with visible original IDs and no invented category name',()=>{
  const data=novemberFixture(),row=data.genesys.mtd.rows[0];row.kind='no_resuelto';row.id='synthetic-unresolved';row.name=row.id;
  const result=view(data,state({from:'2026-11-01',to:'2026-11-30'}),'Noviembre');
  assert.equal(result.count,90);assert.equal(result.distinctCodes,1);assert.equal(result.rows[0].name,'synthetic-unresolved');
  const resultTable=table(result,'synthetic-unresolved');assert.ok(resultTable.html.includes('Código sin nombre'));assert.ok(resultTable.html.includes('synthetic-unresolved'));
  assert.ok(markup(result,state()).includes('Código sin nombre · synthetic-unresolved'));
});

test('archived daily rows preserve source filters, missing dates and a separate monthly total', () => {
  const data = fixture();
  delete data.genesys.daily;
  data.monthlyOnly = false;
  data.genesys.dailyPack = {
    version:1, labels:[['a','Categoría a','catalog','q-a','Cola A','voice'],['b','Categoría b','catalog','q-b','Cola B','email']],
    days:[{date:'2026-12-01',status:'ok',rows:[[0,4,2,10,80],[1,7,1,10,10]]},
          {date:'2026-12-03',status:'partial',rows:[[0,null,1,10,40]]}]
  };
  const full = view(data,state({channel:'voice',queue:'q-a'}),'annual');
  assert.equal(full.count,10);
  assert.deepEqual(full.daily.map(day=>day.count),[4,null,null]);
  assert.equal(full.dailyCoverage,2);
  const single = view(data,state({to:'2026-12-01',channel:'voice'}),'annual');
  assert.equal(single.count,4);
  assert.equal(single.tmo,40);
  delete data.thor.daily;
  data.thor.dailyPack = {version:1,labels:[['consulta']],days:[{date:'2026-12-01',status:'ok',rows:[[0,9,1]],totals:{eligibleConversations:10,taggedConversations:9}}]};
  const thor = view(data,state({source:'thor',to:'2026-12-01'}),'annual');
  assert.equal(thor.count,9); assert.equal(thor.coveragePct,90); assert.equal(thor.rows[0].transferred,1);
});

test('November and December compare days 1–8 on one scale and follow date and channel changes',()=>{
  const nov=novemberFixture(),dec=fixture();
  dec.period.to=dec.date='2026-12-08';
  for(let day=4;day<=8;day++){
    const report=copy(dec.genesys.daily[0]);report.date='2026-12-0'+day;
    dec.genesys.daily.push(report);
  }
  const {context,nodes}=navigationFixture(dec,{'2026-11':nov});
  const change=(id,value)=>{const el=nodes.get(id);el.value=value;el.listeners.change();};
  context.period.value='Noviembre';context.show('Tipificaciones');
  change('tip1-compare','2026-12');change('tip1-to','2026-11-08');
  const html=()=>nodes.get('content').innerHTML;
  assert.equal((html().match(/class="tip-pair-bar"/g)||[]).length,16);
  assert.ok(html().includes('01/11/2026 – 08/11/2026') && html().includes('01/12/2026 – 08/12/2026'));
  assert.ok(html().includes('Diciembre 2026 · Día 03 · 5'));
  change('tip1-channel','voice');assert.ok(html().includes('Diciembre 2026 · Día 03 · 0'));
  change('tip1-from','2026-11-05');
  assert.equal((html().match(/class="tip-pair-bar"/g)||[]).length,8);
  change('tip1-compare','');assert.ok(!html().includes('tip-pair-bar'));
});
