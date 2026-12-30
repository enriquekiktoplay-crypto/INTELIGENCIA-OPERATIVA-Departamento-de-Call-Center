'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const count=x=>Number.isSafeInteger(x)&&x>=0;
function personnel({datos,consulta_licencias:c}){
 assert(c&&!c.aviso&&c.sin_usuario_visible===0&&Number.isFinite(Date.parse(c.fecha)));
 assert(datos.length&&datos.every(r=>r.agente_id&&['active','inactive','deleted'].includes(r.estado_cuenta)));
 assert.equal(new Set(datos.map(r=>r.agente_id)).size,datos.length);
 const active=datos.filter(r=>r.estado_cuenta==='active');assert.equal(active.length,c.registros);
 const rows=active.map(r=>{
  const div=r.division;
  assert(div&&r.agente&&Array.isArray(r.licencias)&&r.licencias.every(k=>typeof k==='string'));
  const dept=['Soporte','Ventas','ESMT','Administrador.','Marketing','Fallas De Campo','Instalaciones'].includes(div)?div:
   /^Admin |cobranza/i.test(r.departamento)||/^(Caracas|San Felipe|Barinas|Acarigua|Barquisimeto|Mantecal|San Fernando|Tucacas|Guanare|Calabozo|San Carlos|Nutrias)$/i.test(div)?'Administración':'Otras divisiones';
  return [r.agente,dept,div,r.cargo||'',r.departamento||'',r.licencias];
 });
 return {date:c.fecha,rows,inactive:datos.filter(r=>r.estado_cuenta==='inactive').length,excluded:datos.filter(r=>r.estado_cuenta==='deleted').length};
}
function pulse(input){
 const to=input.date,from=to.slice(0,8)+'01',n=Number(to.slice(-2)),hours=Array.from({length:24},()=>[0,0]),days=[],sums=Array(n).fill(0);
 for(const granularity of ['day','hour']){
  const {filtersApplied:f,tz,conversationsTimeline:t,totalConversations:v}=input[granularity];
  assert(f.granularity===granularity&&f.channel==='whatsapp_genesys'&&f.from===from&&f.to===to&&tz==='America/Caracas'&&v===input.day.totalConversations);
  assert(f.organizationId===input.day.filtersApplied.organizationId);
  const seen=new Set();
  for(const [key,value] of Object.entries(t)){
   const i=(Date.parse(key)-Date.parse(from+'T00:00:00-04:00'))/3600000;
   assert(count(value)&&count(i)&&i<24*n&&!seen.has(i));seen.add(i);
   if(granularity==='day'){assert(i%24===0);days[i/24]=value}
   else{hours[i%24][0]+=value;hours[i%24][1]++;sums[Math.floor(i/24)]+=value}
  }
  if(granularity==='day')assert.equal(seen.size,n);
 }
 assert.deepEqual(sums,days);
 return require('./secure-loaders-v1.js').validateWhatsappPulseV1({kind:'dakso-whatsapp-pulse',schemaVersion:1,source:'DAKSO conversations_pulse',channel:'whatsapp_genesys',timezone:'America/Caracas',from,to,queriedOn:new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Caracas'}).format(new Date()),total:input.day.totalConversations,days,hours,observedHourBuckets:hours.reduce((a,r)=>a+r[1],0),expectedHourBuckets:24*n});
}
function queues(series,n){
 assert.equal(series.length,n+1);
 const maps=series.map(rows=>{
  assert(Array.isArray(rows)&&rows.every(([k,v])=>typeof k==='string'&&k.trim()&&count(v)));
  const m=new Map(rows);assert.equal(m.size,rows.length);return m;
 });
 const out=[];
 for(const name of new Set(maps.flatMap(m=>[...m.keys()]))){
  const daily=maps.slice(1).map(m=>m.get(name)??0);
  assert.equal(daily.reduce((x,y)=>x+y,0),maps[0].get(name)??0,'Queue totals do not reconcile');
  if(maps[0].get(name)>0)out.push([name,daily]);
 }
 return out;
}
function build(input){
 const date=input.date,end=Number(date.slice(-2)),month=date.slice(0,7);
 require('./period-contract.cjs').monthContext(date,month);
 const prevEnd=new Date(Date.parse(month+'-01T00:00:00Z')-86400000).toISOString().slice(0,10);
 const reports={};
 for(const [key,m,n] of [['q',month,end],['nov',prevEnd.slice(0,7),Math.min(end,Number(prevEnd.slice(-2)))]]){
  reports[m]={length:n};
  for(const c of ['message','voice','email'])reports[m][c]=queues(input.reports[key+c],n);
 }
 return {kind:'section-coverage-v1',date,reports,staff:personnel(input.users),pulse:pulse(input)};
}
module.exports={build,queues,pulse,personnel};
if(require.main===module){
 const result=build(JSON.parse(fs.readFileSync(process.argv[2],'utf8')));
 fs.writeFileSync(process.argv[3],JSON.stringify(result),{mode:0o600});
}
