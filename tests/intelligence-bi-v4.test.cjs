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
