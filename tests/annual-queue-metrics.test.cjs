/* Read the installed mapping and test it using synthetic, non-company data. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
function installedSource(){
 if(process.argv[2])return fs.readFileSync(process.argv[2],'utf8');
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),start=html.indexOf('"function install49(');
 assert(start>=0,'Serialized install49 function must exist');
 let i=start+1;for(;i<html.length;i++){if(html[i]==='\\'){i++;continue}if(html[i]==='"')break;}
 return JSON.parse(html.slice(start,i+1));
}
const source=installedSource();
const begin=source.indexOf(' const histQ='),end=source.indexOf(' // Historical records remain encrypted');
assert(begin>=0&&end>begin,'Queue normalization fragment must exist');
const fragment=source.slice(begin,end);
const sum=(rows,i)=>rows.some(r=>r[i]!=null)?rows.reduce((s,r)=>s+(r[i]??0),0):null;
const statsStart=source.indexOf(' const weighted='),statsEnd=source.indexOf(' const cells=',statsStart);
assert(statsStart>=0&&statsEnd>statsStart,'Queue aggregate fragment must exist');
const stats=new Function('sm','avg',source.slice(statsStart,statsEnd)+';return stats;')(sum,(n,d)=>Number.isFinite(n)&&Number.isFinite(d)&&d>0?n/d:null);
function model(hist=[],nov=[],dec=[]){
 return new Function('monthlyQueues19','d','novQueueRaw','period','qstat19','annualMode','channels',fragment+';return {allQ,novQ54,histNormalized,decQ,col54};')(
  hist,{q:dec},nov,{value:'annual'},()=>{throw Error('Historical qstat19 returns minutes and must not be used as a millisecond sum')},()=>true,['Voz','Mensajería','Correo']);
}
const row=(month,overrides={})=>Object.assign([month,'Synthetic queue','Voz','Test','Test',5,4,1,3,360000,5,450000,1,3,2,4,400000],overrides);
let checks=0;function test(label,fn){fn();checks++;console.log('PASS '+label)}
test('historical source milliseconds are preserved without a minute conversion',()=>{
 const m=model([row('Enero')]);const r=m.histNormalized()[0];assert.equal(r[8],360000);assert.equal(r[6],450000);assert.equal(stats([r])[5],120000);assert.equal(stats([r])[4],90000);
});
test('November column mapping uses its actual row schema despite different legacy control totals',()=>{
 const m=model([],[row('Noviembre')]),r=m.novQ54[0];
 assert.equal(r[7],3);assert.equal(r[8],360000);assert.equal(r[11],2);assert.equal(r[9],3);assert.equal(r[10],4);assert.equal(stats([r])[6],75);
 assert.equal(r[12],400000);assert.equal(r[13],4);
});
test('November SLA denominator requires both failed and met counts',()=>{
 for(const overrides of [{12:null},{13:null},{12:-1},{13:-1},{12:'1'},{12:Number.NaN}]){
  const r=model([],[row('Noviembre',overrides)]).novQ54[0];assert.equal(r[10],null);assert.equal(stats([r])[6],null);
 }
});
test('a zero SLA denominator remains zero and yields no percentage',()=>{
 const r=model([],[row('Noviembre',{12:0,13:0})]).novQ54[0];assert.equal(r[9],0);assert.equal(r[10],0);assert.equal(stats([r])[6],null);
});
test('annual weighting combines millisecond sums and only verified SLA denominators',()=>{
 const historical=row('Enero'),november=row('Noviembre',{8:2,9:180000,10:3,11:210000});
 const december=['Voz','Synthetic queue',2,1,null,2,120000,1,60000,1,2,null,30000,1];
 const m=model([historical],[november],[december]),s=stats(m.allQ());
 assert.equal(s[0],12);assert.equal(s[1],9);assert.equal(s[3],6);assert.equal(s[5],100000);assert.equal(s[4],78000);assert(Math.abs(s[6]-100*4/6)<1e-9);
 assert.deepEqual(m.decQ()[0],december);
});
test('missing historical duration sums remain null and do not add zero-duration volume',()=>{
 const m=model([row('Enero',{9:null,11:null})],[row('Noviembre')]);
 const r=m.histNormalized()[0];assert.equal(r[8],null);assert.equal(r[6],null);
 assert.equal(stats(m.allQ())[5],120000);assert.equal(stats(m.allQ())[4],90000);
});
console.log(checks+' annual queue metric checks passed');
