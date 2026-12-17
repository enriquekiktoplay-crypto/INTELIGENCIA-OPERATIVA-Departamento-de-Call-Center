'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {departmentBIV4,siteBIV4,selectQueuesBIV4,metricsBIV4,referenceStatusBIV4,staffingScenarioBIV4,demandCalendarBIV4,matchedDemandBIV4,renderIntelligenceBIV4}=require('../automation/intelligence-v3.js');
const q=(ch,name,offered,met,base,handled=2,ms=120000)=>[ch,name,offered,offered,0,null,null,handled,ms,met,base,null,null,null];
test('scope filters retain corporate support separately and site filters are administrative',()=>{
 const rows=[q('Voz','VOZ_Soporte',10,8,10),q('Mensajería','MSG_Soporte Corporativo',10,6,10),q('Voz','VOZ_Admin_Test City',5,4,5),q('Voz','VOZ_Admin_Other',4,4,4)];
 assert.equal(departmentBIV4(rows[1][1]),'Soporte Corporativo');assert.equal(siteBIV4(rows[2][1]),'Test City');
 assert.equal(selectQueuesBIV4(rows,{department:'Soporte'}).length,1);
 assert.equal(selectQueuesBIV4(rows,{department:'Administración',site:'Test City',channel:'Voz'}).length,1);
 assert.equal(selectQueuesBIV4(rows,{department:'Soporte',site:'Test City'}).length,0);
});
test('weighted SLA, unknown fields and invalid denominator remain distinct',()=>{
 const r=metricsBIV4([q('Voz','Test A',10,8,10,2,120000),q('Voz','Test B',20,10,20,4,360000)]);
 assert.equal(r.sla,60);assert.equal(r.handleSeconds,80);assert.equal(r.abandonPct,0);
 const invalid=q('Voz','Test C',10,11,10);invalid[4]=null;assert.equal(metricsBIV4([invalid]).sla,null);assert.equal(metricsBIV4([invalid]).abandonPct,null);assert.equal(metricsBIV4([]).offered,null);
 assert.equal(referenceStatusBIV4(79,80).state,'below');assert.equal(referenceStatusBIV4(80,80).state,'good');assert.equal(referenceStatusBIV4(null,80).state,'unknown');assert.equal(referenceStatusBIV4(80,null).state,'unknown');
});
test('capacity simulation uses proportional ceiling and distinct reserve',()=>{
 const result=staffingScenarioBIV4({clients:100000,staff:40,additional:7500,demand:30000,reserve:2,uplift:0});
 assert.equal(result.minimum,3);assert.equal(result.extra,5);assert.equal(result.projected,45);assert.equal(result.addedDemand,2250);
 assert.equal(staffingScenarioBIV4({clients:100,staff:10,additional:0,reserve:2,uplift:0,demand:null}).extra,2);
 assert.equal(staffingScenarioBIV4({clients:0,staff:40,additional:7500,reserve:2,uplift:0}),null);
 assert.equal(staffingScenarioBIV4({clients:100000,staff:40,additional:7500,reserve:-1,uplift:0}),null);
});
test('calendar distinguishes missing, zero, and not-yet-covered days; equivalent totals require complete pairs',()=>{
 const snapshot={date:'2026-12-03',thor:{days:[10,0,5]},executiveHistory:{'2026-11':{from:'2026-11-01',days:[{date:'2026-11-01',thor:5},{date:'2026-11-02',thor:5},{date:'2026-11-03',thor:5}]}},equivalentCuts:{cutoff:'2026-12-03',months:{'12':{from:'2026-12-01',to:'2026-12-03',days:[{date:'2026-12-01',voice:4,message:1},{date:'2026-12-02',voice:null,message:3},{date:'2026-12-03',voice:1,message:4}]}}}};
 const current=demandCalendarBIV4(snapshot,'2026-12','thor'),old=demandCalendarBIV4(snapshot,'2026-11','thor');
 assert.equal(current[1].value,0);assert.equal(current[3].future,true);assert.equal(old[3].value,null);assert.equal(old[3].future,false);
 const c=matchedDemandBIV4(current,old);assert.equal(c.rows.length,3);assert.equal(c.totalLeft,15);assert.equal(c.totalRight,15);assert.equal(c.deltaPct,0);
 const voice=demandCalendarBIV4(snapshot,'2026-12','voice');assert.equal(voice[0].value,4);assert.equal(voice[1].value,null);assert.equal(matchedDemandBIV4(voice,old).deltaPct,null);
 assert.equal(demandCalendarBIV4(snapshot,'2025-12','thor').every(d=>d.value===null),true);
 snapshot.executiveHistory['2026-11'].days[0].thorGenesys=50;assert.equal(demandCalendarBIV4(snapshot,'2026-11','thor')[0].value,null);
});
test('BI renderer never runs in a gated finance view',()=>{
 let accessed=false;const host={querySelector(s){assert.equal(s,'#adminForm42');return {};},prepend(){accessed=true}};
 assert.equal(renderIntelligenceBIV4({date:'2026-12-03'},host,'Gestión financiera','annual',()=>{},null),false);assert.equal(accessed,false);
});


/* Minimal synthetic DOM: exercise the real rendering and control callbacks without operational data. */
function fixtureDom(){
 class N{
  constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.style={};this.events={};this.attributes={};this._text='';this._value='';this.parentElement=null;this.id='';this.open=false;}
  get textContent(){return this._text+this.children.map(x=>x.textContent).join(' ');}
  set textContent(v){this._text=String(v);this.children=[];}
  get value(){return this._value;}
  set value(v){this._value=String(v??'');}
  get lastChild(){return this.children.at(-1);}
  append(...nodes){for(const n of nodes){n.parentElement=this;this.children.push(n);}}
  prepend(...nodes){for(const n of nodes)n.parentElement=this;this.children.unshift(...nodes);}
  replaceChildren(...nodes){for(const n of this.children)n.parentElement=null;this.children=[];this._text='';this.append(...nodes);}
  remove(){const p=this.parentElement;if(p){p.children=p.children.filter(x=>x!==this);this.parentElement=null;}}
  setAttribute(k,v){this.attributes[k]=String(v);}
  addEventListener(name,fn){(this.events[name]??=[]).push(fn);}
  fire(name){for(const fn of this.events[name]||[])fn({target:this});}
  find(fn){if(fn(this))return this;for(const c of this.children){const r=c.find(fn);if(r)return r;}return null;}
  querySelector(s){return this.find(n=>s.startsWith('#')&&n.id===s.slice(1));}
 }
 const head=new N('head'),host=new N('main');
 const document={head,createElement:tag=>new N(tag),getElementById:id=>head.querySelector('#'+id)||host.querySelector('#'+id)};
 return {document,host};
}
test('executive UI mounts once and responds to scope, SLA reference and historical demand controls',()=>{
 const {document,host}=fixtureDom(),old=global.document,calls=[];global.document=document;
 try{
  const snapshot={date:'2026-12-03',q:[q('Voz','VOZ_Soporte',10,8,10),q('Voz','VOZ_Admin_Test City',5,2,5)],thor:{days:[3,4,5],hour:[['08:00',7]],total:12},state:{verification:{exactIdMatch:true}},executiveHistory:{'2026-11':{from:'2026-11-01',days:[{date:'2026-11-01',thor:2},{date:'2026-11-02',thor:4},{date:'2026-11-03',thor:6}],support:{voice:{offered:100},message:{offered:200}}}}};
  const render=()=>renderIntelligenceBIV4(snapshot,host,'Último corte','annual',x=>calls.push(x),null);
  assert.equal(render(),true);
  const panel=host.querySelector('#tn-bi-v4');assert.ok(panel);assert.ok(panel.textContent.includes('Panorama del Contact Center'));
  const dept=host.querySelector('#bi-executive-dept');dept.value='Administración';dept.fire('change');
  const site=host.querySelector('#bi-executive-site');assert.equal(site.disabled,false);site.value='Test City';site.fire('change');assert.ok(panel.textContent.includes('1 filas de canal y cola'));
  const ref=host.querySelector('#bi-ref-goalVoice');ref.value='35';ref.fire('input');assert.ok(panel.textContent.includes('Cumple referencia'));
  const button=panel.find(n=>n.tagName==='BUTTON'&&n.textContent==='Dimensionar personal');button.fire('click');assert.deepEqual(calls,['Personal']);
  const detail=panel.find(n=>n.tagName==='DETAILS'&&n.textContent.startsWith('Demanda y comparativa histórica'));
  assert.ok(detail);assert.equal(host.querySelector('#bi-demand-month'),null);detail.open=true;detail.fire('toggle');
  assert.equal(host.querySelector('#bi-demand-month').value,'2026-12');assert.equal(host.querySelector('#bi-demand-compare').value,'2026-11');assert.ok(detail.textContent.includes('Comparación de días equivalentes'));
  assert.equal(render(),true);assert.equal(host.querySelector('#tn-bi-v4'),panel);
 }finally{global.document=old;}
});
test('capacity UI calculates from editable values, suggests accounts, preserves scenario while navigating',()=>{
 const {document,host}=fixtureDom(),old=global.document;global.document=document;
 try{
  const snapshot={date:'2026-12-03',executiveHistory:{'2026-11':{support:{voice:{offered:100},message:{offered:200}}}}};
  const staff={date:'2026-12-03T00:00:00Z',rows:[['Synthetic A','Soporte','S','Agente'],['Synthetic B','Soporte','S','Agente'],['Synthetic supervisor','Soporte','S','Supervisor']]};
  const mount=()=>renderIntelligenceBIV4(snapshot,host,'Personal','annual',()=>{},staff);
  assert.equal(mount(),true);assert.equal(host.querySelector('#bi-capacity-staff').value,'2');
  assert.equal(host.querySelector('#bi-capacity-demand').value,'300');
  const clients=host.querySelector('#bi-capacity-clients'),additional=host.querySelector('#bi-capacity-additional');
  clients.value='1000';clients.fire('input');additional.value='500';additional.fire('input');
  const panel=host.querySelector('#tn-capacity-v4');assert.ok(panel.textContent.includes('Agentes recomendados +3'));assert.ok(panel.textContent.includes('Interacciones adicionales 150'));
  host.replaceChildren();assert.equal(mount(),true);assert.equal(host.querySelector('#bi-capacity-clients').value,'1000');assert.equal(host.querySelector('#bi-capacity-additional').value,'500');
  host.querySelector('#bi-capacity-clients').value='0';host.querySelector('#bi-capacity-clients').fire('input');assert.ok(host.querySelector('#tn-capacity-v4').textContent.includes('Ingresa una base positiva'));
 }finally{global.document=old;}
});


test('partial observed KPIs retain matched bases and never impute missing values',()=>{
 const {observedMetricsBIV4,observedTextBIV4}=require('../automation/intelligence-v3.js');
 const a=q('Voz','A',10,8,10,2,120000),b=q('Voz','B',20,null,null,4,360000);
 a[5]=10;a[6]=200000;a[12]=60000;a[13]=8;b[4]=null;b[5]=null;b[6]=null;b[3]=null;
 const m=observedMetricsBIV4([a,b]);
 assert.equal(m.offered,30);assert.equal(m.answered,10);assert.equal(m.sla,80);assert.equal(m.slaBase,10);assert.equal(m.handleSeconds,80);assert.equal(m.waitSeconds,20);
 assert.equal(m.abandonPct,0);assert.equal(m.abBase,10);
 assert.deepEqual(m.coverage.sla,{known:1,total:2});assert.equal(observedTextBIV4(m,'sla',String),'80*');
 assert.equal(observedMetricsBIV4([b]).abandonPct,null);assert.equal(observedMetricsBIV4([]).offered,null);
});
test('historical Genesys THOR observations remain separate from DAKSO',()=>{
 const snapshot={date:'2026-12-03',executiveHistory:{'2026-07':{from:'2026-07-01',days:[{date:'2026-07-01',thorGenesys:17,thor:null}]}}};
 assert.equal(demandCalendarBIV4(snapshot,'2026-07','thorGenesys')[0].value,17);
 assert.equal(demandCalendarBIV4(snapshot,'2026-07','thor')[0].value,null);
});
test('Pulse schema checks daily/hourly reconciliation and does not infer an absent interval',()=>{
 const {validateWhatsappPulseV1}=require('../automation/secure-loaders-v1.js');
 const hours=Array.from({length:24},(_,i)=>i===0?[12,2]:[0,0]);
 const p={kind:'dakso-whatsapp-pulse',schemaVersion:1,source:'DAKSO conversations_pulse',channel:'whatsapp_genesys',timezone:'America/Caracas',from:'2026-12-01',to:'2026-12-02',queriedOn:'2026-12-03',total:12,days:[5,7],hours,observedHourBuckets:2,expectedHourBuckets:48};
 assert.equal(validateWhatsappPulseV1(p),p);assert.throws(()=>validateWhatsappPulseV1({...p,total:13}));assert.throws(()=>validateWhatsappPulseV1({...p,observedHourBuckets:48}));
});


test('Erlang C uses stable recursion, paired ASA/SLA and occupancy and shrinkage',()=>{
 const {erlangVoiceStatsV1,erlangVoicePlanV1}=require('../automation/intelligence-v3.js');
 const r=erlangVoiceStatsV1(1,180,2,20);assert.ok(Math.abs(r.delayProbability-1/3)<1e-10);assert.ok(Math.abs(r.asa-60)<1e-10);
 const p={offered:10,interval:30,aht:180,asaGoal:20,threshold:20,slaGoal:80,occupancy:85,shrinkage:25};
 const x=erlangVoicePlanV1(p);assert.equal(x.net,3);assert.equal(x.scheduled,4);assert.ok(x.asa<=20&&x.sla>=.8);
 assert.equal(erlangVoicePlanV1({...p,aht:null}),null);assert.equal(erlangVoicePlanV1({...p,offered:0}).net,0);assert.equal(erlangVoiceStatsV1(2,180,2,20),null);
});
test('voice intervention does not infer normality from incomplete readings',()=>{
 const {voiceAlertV1,voiceRowV1}=require('../automation/intelligence-v3.js');
 assert.equal(voiceAlertV1(15,18).level,'Verde');assert.equal(voiceAlertV1(15,null).level,'Verificación parcial');assert.equal(voiceAlertV1(10,60).level,'Rojo');assert.equal(voiceAlertV1(null,null).level,'No evaluado');
 assert.equal(voiceRowV1([1,0,3,2,50,3,90,null,2,3,40]).asa,25);assert.equal(voiceRowV1([1,0,null,null,null,null,null,null,null,null,null]).tme,null);
});
test('voice audit validates nested partitions without requiring fabricated zero metrics',()=>{
 const {validateVoicePlanningV1}=require('../automation/secure-loaders-v1.js');
 const m=[4,2,40,4,80,1,2,3,35],row=[1,0,...m],empty=(min)=>[1,min,null,null,null,null,null,null,null,null,null];
 const p={kind:'voice-planning',schemaVersion:1,source:'Genesys Cloud reporte_colas',queue:'VOZ_Soporte',timezone:'America/Caracas',fromDate:'2026-12-01',toDate:'2026-12-01',queriedOn:'2026-12-02',baseline:m,daily:[row],blocks:[row,...[240,480,720,960,1200].map(empty)],halfHours:[row,...[30,60,90,120,150,180,210].map(empty)]};
 assert.equal(validateVoicePlanningV1(p),p);assert.throws(()=>validateVoicePlanningV1({...p,baseline:[5,...m.slice(1)]}));assert.throws(()=>validateVoicePlanningV1({...p,halfHours:p.halfHours.slice(1)}));
});
test('voice capacity UI calculates from editable inputs without assuming actual staffing',()=>{
 const {document,host}=fixtureDom(),old=global.document;global.document=document;
 try{
  const {renderVoicePlanningV1}=require('../automation/intelligence-v3.js');
  renderVoicePlanningV1(host,{date:'2026-12-16',q:[]});
  const offered=host.querySelector('#bi-voice-offered'),aht=host.querySelector('#bi-voice-aht');
  offered.value='10';offered.fire('input');aht.value='180';aht.fire('input');
  const p=host.querySelector('#tn-voice-planning-v1');assert.ok(p.textContent.includes('Agentes efectivos mínimos 3'));assert.ok(p.textContent.includes('Déficit efectivo Pendiente'));
  const recent=host.querySelector('#bi-voice-recentASA'),oldest=host.querySelector('#bi-voice-oldest');recent.value='15';recent.fire('input');oldest.value='60';oldest.fire('input');assert.ok(p.textContent.includes('Rojo'));
 }finally{global.document=old;}
});

test('voice diagnostic encrypted payload matches the locally verified seal bytes',()=>{
 const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
 const src=fs.readFileSync(path.join(__dirname,'../automation/secure-loaders-v1.js'),'utf8'),match=src.match(/const VOICE_PLANNING_ENVELOPE_V1=(\{[^;]+\});/);assert.ok(match);
 assert.equal(crypto.createHash('sha256').update(match[1]).digest('hex'),'59ca2a31f903ed7c9e651831e07ef5894cf3dc8b87089d151d79bb9273e8bb9b');
 const e=JSON.parse(match[1]);assert.equal(e.version,1);assert.equal(Buffer.from(e.ephemeral,'base64').length,91);assert.equal(Buffer.from(e.salt,'base64').length,16);assert.equal(Buffer.from(e.iv,'base64').length,12);assert.ok(Buffer.from(e.ciphertext,'base64').length>16);
});
