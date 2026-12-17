'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {deriveOperationalInsightsV3}=require('../automation/intelligence-v3.js');
const {monthContext,assertOutput}=require('../automation/period-contract.cjs');
const q=(n,h,ms,met,base)=>['Voz','Synthetic queue',n,n-1,1,null,null,h,ms,met,base,null,null,null];
test('weights SLA and handling time with distinct denominators',()=>{
 const r=deriveOperationalInsightsV3({q:[q(10,3,9000,8,10),q(30,7,21000,15,30)]}).channels[0];
 assert.equal(r.slaPct,57.5);assert.equal(r.handleSeconds,3);assert.equal(r.abandonPct,5);
});
test('missing data remain null rather than zero',()=>{
 const r=deriveOperationalInsightsV3({q:[q(10,3,null,12,10),q(20,7,21000,15,20)]}).channels;
 assert.equal(r[0].handleSeconds,null);assert.equal(r[0].slaPct,null);assert.equal(r[1].offered,null);
});
test('alert and confirmed outcome are based on verified fields',()=>{
 const r=deriveOperationalInsightsV3({loadStatus:'baseline',whatsapp:{reconciled:false},state:{verification:{exactIdMatch:true}},thor:{resolvedConfirmed:3,resolvedUnconfirmed:2,transferred:3,failed:2,rate:65}});
 assert.equal(r.thor.confirmed,30);assert.equal(r.thor.rate,65);assert.ok(r.alerts.some(a=>a.title==='Respaldo operativo'));assert.ok(r.alerts.some(a=>a.title==='WhatsApp diario sin conciliar'));
});
test('explicit calendar target guards against overwriting another month',()=>{
 const m=monthContext('2027-01-01','2027-01');
 assert.equal(m.files.operational,'daily-2027-01.enc.json');
 assert.equal(m.files.presence,'presence-daily-2027-01.enc.json');
 assert.equal(monthContext('2028-02-29','2028-02').lastDay,'2028-02-29');
 assert.throws(()=>monthContext('2027-02-29','2027-02'));
 assert.throws(()=>monthContext('2027-01-01','2026-12'));
 assert.throws(()=>assertOutput('2027-01-01','2027-01','operational','daily-2026-12.enc.json'));
 assert.equal(assertOutput('2027-01-01','2027-01','operational','daily-2027-01.enc.json').month,'2027-01');
});
