'use strict';
// Input files are private. Never log a roster, conversation identifier or queue detail.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
function collect(dir,date){
 const read=k=>JSON.parse(fs.readFileSync(path.join(dir,k+'.json'),'utf8'));
 const month=date.slice(0,7);
 require('./period-contract.cjs').monthContext(date,month);
 const n=Number(date.slice(8)),prev=new Date(Date.parse(month+'-01T00:00Z')-86400000).toISOString().slice(0,10);
 const report=(key,m,i,end,c)=>{
  const r=read(key),day=j=>Date.parse(m+'-'+String(j).padStart(2,'0')+'T00:00:00-04:00');
  assert(r.canal===c&&r.zona_horaria==='America/Caracas'&&Date.parse(r.inicio)===day(i||1)&&Date.parse(r.fin_exclusivo)===day(i||end)+86400000);
  assert(Array.isArray(r.datos)&&new Set(r.datos.map(x=>x.cola_id)).size===r.datos.length);
  return r.datos.map(x=>{
   assert(x.cola_id&&x.metricas);
   if(x.metricas.nOffered!=null)assert(Number.isSafeInteger(x.metricas.nOffered.count));
   return [x.cola,x.metricas.nOffered?.count??0];
  });
 };
 const reports={};
 for(const c of ['message','voice','email']){
  const common=Math.min(n,Number(prev.slice(8)));
  reports['q'+c]=Array.from({length:n+1},(_,i)=>report(i?'q12_'+i+c:'q'+c,month,i,n,c));
  reports['nov'+c]=Array.from({length:common+1},(_,i)=>report('q11_'+i+c,prev.slice(0,7),i,common,c));
 }
 const pulse=k=>{
  const a=read('pulse'+k);assert.equal(a.success,true);
  const {filtersApplied,metrics:{tz,totalConversations,conversationsTimeline}}=a.data;
  return {filtersApplied,tz,totalConversations,conversationsTimeline};
 };
 return {date,reports,users:read('users'),day:pulse('day'),hour:pulse('hour')};
}
if(require.main===module){
 const data=collect(process.argv[2],process.argv[3]);
 require('./coverage.cjs').build(data);
 fs.writeFileSync(process.argv[4],JSON.stringify(data),{mode:0o600});
}
module.exports={collect};
