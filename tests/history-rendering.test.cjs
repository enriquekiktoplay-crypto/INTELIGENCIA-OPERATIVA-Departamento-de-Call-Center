const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

function historySource(){
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const pos=html.indexOf('"function installThorHistorical60(');
 assert.ok(pos>0,'Historical installer is present');
 const match=html.slice(pos).match(/^"(?:[^"\\]|\\.)*"/);
 return JSON.parse(match[0]);
}
function comparisonRunner(dec,nov,note){
 const code=historySource();
 const start=code.indexOf('const compareDays64='),end=code.indexOf('const renderHistory=',start);
 assert.ok(start>0&&end>start);
 let writes=0;
 const target={dataset:{},set textContent(v){this.text=v;writes++},set innerHTML(v){this.html=v;writes++}};
 const dataset=Array(12).fill(null).map(()=>({k:null}));dataset[10].k=nov;dataset[11].k=dec;
 const ctx=vm.createContext({document:{getElementById:()=>target},dataset,dailyNote65:note,nf:new Intl.NumberFormat('es-VE'),af:new Intl.NumberFormat('es-VE',{maximumFractionDigits:2})});
 vm.runInContext(code.slice(start,end)+'\ncompareDays64();compareDays64();',ctx);
 return {target,writes};
}
test('non-reconciled daily values render one stable notice without temporal dead zone',()=>{
 const {target,writes}=comparisonRunner([null,null,null],[2,3,4],'Serie no conciliada.');
 assert.equal(target.text,'N/D · Serie no conciliada.');
 assert.equal(target.dataset.rendered,'yes');assert.equal(writes,1);
});
test('reconciled synthetic daily comparison still renders once',()=>{
 const {target,writes}=comparisonRunner([3,4],[2,3],'');
 assert.ok(target.html.includes('Variación acumulada en días comparables'));
 assert.equal(target.dataset.rendered,'yes');assert.equal(writes,1);
});
