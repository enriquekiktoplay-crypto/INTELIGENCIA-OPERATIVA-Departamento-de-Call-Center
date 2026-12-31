/* Authenticated loaders. The recipient private key remains encrypted by the existing login key. */
let daily65=null,tipificationsV1=null,tipificationsHistoryV1={};
async function decryptOperationalEnvelopeV1(envelope,key){
  const e=envelope;
  if(e.version!==1||e.publicKey!==dailyConfig65.publicKey||!e.ciphertext||!e.ephemeral||bytes(e.iv).length!==12||bytes(e.salt).length!==16)throw Error('Formato cifrado inválido');
  const privateDer=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(dailyConfig65.wrapIv)},key,bytes(dailyConfig65.encryptedPrivateKey));
  let privateKey;
  try{privateKey=await crypto.subtle.importKey('pkcs8',privateDer,{name:'ECDH',namedCurve:'P-256'},false,['deriveBits']);}
  finally{new Uint8Array(privateDer).fill(0);}
  const peer=await crypto.subtle.importKey('spki',bytes(e.ephemeral),{name:'ECDH',namedCurve:'P-256'},false,[]);
  const shared=await crypto.subtle.deriveBits({name:'ECDH',public:peer},privateKey,256);
  let hkdf;
  try{hkdf=await crypto.subtle.importKey('raw',shared,'HKDF',false,['deriveKey']);}
  finally{new Uint8Array(shared).fill(0);}
  const dataKey=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:bytes(e.salt),info:new TextEncoder().encode('thundernet-operational-v1')},hkdf,{name:'AES-GCM',length:256},false,['decrypt']);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(e.iv)},dataKey,bytes(e.ciphertext));
  try{
    const data=new Uint8Array(plain);
    if(data[0]===0x1f && data[1]===0x8b){
      const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
      return await new Response(stream).json();
    }
    return JSON.parse(new TextDecoder().decode(plain));
  }
  finally{new Uint8Array(plain).fill(0);}
}
const sectionEnvelopeV1={"version":1,"publicKey":"MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEshs/98pVeduJLzN1whUPPT/2N84N57kTzqehClUv9gvrL+JrKWrxUEgFGOmKTUGuz8ExHwybozzwl15KgudadQ==","ephemeral":"MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEi+/z4mz5lyPVCtwEUnjO95eLRpo24EXexDF6Wqt6mCVIixezPmmvPyl2igftwqobu4HiiGMQXhDgQ208axPTww==","salt":"pD67chwg+6t6p5QKS4RfHQ==","iv":"bygOBjUyO19DcJRO","ciphertext":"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"};
function validateSectionCoverageV1(data){
 const ok=x=>{if(!x)throw Error('Cobertura de secciones inválida')};
 ok(data?.kind==='section-coverage-v1'&&/^\d{4}-\d\d-\d\d$/.test(data.date)&&new Date(data.date+'T12:00Z').toJSON()?.slice(0,10)===data.date);
 const now=data.date.slice(0,7),last=new Date(Date.parse(now+'-01T00:00Z')-86400000).toISOString().slice(0,10),n=Number(data.date.slice(8));
 ok(data.pulse?.to===data.date);validateWhatsappPulseV1(data.pulse);
 for(const [m,size] of [[now,n],[last.slice(0,7),Math.min(n,Number(last.slice(8)))]]){
  const part=data.reports?.[m];ok(part?.length===size);
  for(const c of ['voice','message','email']){
   const a=part[c];
   ok(Array.isArray(a)&&new Set(a.map(r=>r[0])).size===a.length&&a.every(r=>Array.isArray(r)&&r.length===2&&typeof r[0]==='string'&&r[0]&&Array.isArray(r[1])&&r[1].length===size&&r[1].every(v=>Number.isSafeInteger(v)&&v>=0)));
  }
 }
 const s=data.staff;
 ok(s&&Number.isFinite(Date.parse(s.date))&&[s.inactive,s.excluded].every(n=>Number.isInteger(n)&&n>=0)&&Array.isArray(s.rows)&&s.rows.length&&s.rows.every(r=>Array.isArray(r)&&r.length===6&&r.slice(0,5).every(k=>typeof k==='string')&&r[0]&&r[1]&&r[2]&&Array.isArray(r[5])&&r[5].every(x=>typeof x==='string')));
 return data;
}
if(typeof module==='object'&&module.exports)module.exports.validateSectionCoverageV1=validateSectionCoverageV1;
const newsEnvelopeV1={"version":1,"publicKey":"MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEshs/98pVeduJLzN1whUPPT/2N84N57kTzqehClUv9gvrL+JrKWrxUEgFGOmKTUGuz8ExHwybozzwl15KgudadQ==","ephemeral":"MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEfGTZ3UKNsPkmg+PT4ZAeoHTlqWy2Eaz2/V9txotctgrJVupHrE3Jh2QiGWNfXY5gLelAu44HhiJ/qOtNOy5Yog==","salt":"DS1n9JXnzBSoW25DWzsd6Q==","iv":"d+gKRIK+nIO0LtS/","ciphertext":"H4C0zpAAC0JE6qT3IoToaDrw56TLwkiABocU59lceXWDqiLNe+hlQRdP1nAM0jHHF4n+TrhKeNLx8tt1LD5b5vnK126RhMiP+4wtTE1hW3OtZDXpg1+aW0FjIEZw8mFm/no/MOlJ+IhfU40vPaR6DcBCjQSPujM8qCpfIUcppSCTrYCvDlSiUP0jnEi7UGFea9AbeUBHgEKop6/DZ0USV2hqBrmO+yWJkTXzMmpNubkONOqlHjQQxoNYjJRjYK4XG4o0IyZuTnBFGqjH8XLQHzZL+bzXBt/Tucnes8X/yXar3IiMIkCykqdG/oDXjve9hgR72oqq53qW30UaoES2JA1nWIlqGrDE3/mpqp29Scy2DMHQxHNBvYAD++3sn2HyRWAOrPGIyiETlhUp7Ql3shSRzBzWCSjFK+HZGmbJwD+TNYz/0N8mO1AsnKp0XwJeXGtlhLq+JOOUUviqQKNMILYakVD3Akps2ie9kv1wRWJPcK7xX24r7KFvLtFSeYbxeo17Ks4SQp69/Pj8ZI1JJIlv56l/VNkkoK515ElxFpGTY9b2UsCH56PsmPaAKHuiziWVP40Gz3d86g5UtHUUCPUwVKq/xjG3hyCVwxn20UhdaSTnvROaiHW0bmLhfoGLkwTW9D6EoyjZlGTFCUJXPIbcjv4sANtef0RmjDh8fmxzSTcuEzXKx/Pn8UYeTb3n2/W55viLbQUzPsgH1VD9RNf1mjXW/MgD21PXmkE45rV+A5n8x9r6UPni1/D5MmiZrgP/8gkEUdrqvmTsDB5bKELLayQWzAMWpgMQmdDdXooJGk5i+IQmOik3krM1rVk8C1X2zu6jXuVneN/yxtPK/TMOMBEt3Xubpjt6ae1cBfM7mh9l5bKWpwYPxSPDwK0flkB1RIO2JmouPkrf5NJjYjfB9kBEk1GvsLYQPekuN3HCVbaU7eo6pZotqvH6zOGJDuLCcy0l8m57840QTET90507FWUOHphcXDaAFjZSZYwkeQeVWCz5e4opixquc0ldKNV5qFgjXmO0kzDVf4k="};
const forecastEnvelopeV1={"version":1,"publicKey":"MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEshs/98pVeduJLzN1whUPPT/2N84N57kTzqehClUv9gvrL+JrKWrxUEgFGOmKTUGuz8ExHwybozzwl15KgudadQ==","ephemeral":"MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEfQR0yS3GrFcbuDl0lJbkKLCmpzR+KV9GVmI8CNay4E9jxjrA3aPMuZPTb46KvA/y5SbkSrvTRMB81pcY4n0SMw==","salt":"DwcND2pYk1jvV5/5WHPslA==","iv":"EL2rCUhM0Wmg9wAn","ciphertext":"sQ2QUMU6D6vfyAcAqPbnxLrps2hOsM7RUGabtHadMWb3dM7Imm8eNbiG0QwCfuFdTVcu4o5UIjmfJ2CqluvmnOGPw3HQHGA6qjCcejRHo/lKK21zAwz3nDgMuQoWoetpo02ekgfrPzg9TFNTgOT30j96iqZFnBpnLonhXo4zNu3dnZTlzkZIv53uXT0Qn/FV4pntX8YRfA9qZfXNYqfpz70MQt/rEOG1+4UnkJoBYg=="};
function validateRollingOperationV1(d){
  const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
  const optional=v=>v===null||finite(v);
  const day=Number(d?.date?.slice(8));
  if(!/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(d?.date))throw Error('Fecha de corte inválida');
  if(!Array.isArray(d.q)||!d.q.length||d.q.some(r=>!Array.isArray(r)||r.length!==14||typeof r[0]!=='string'||typeof r[1]!=='string'||!r.slice(2).every(optional)))throw Error('Colas inválidas');
  if(!Array.isArray(d.agents)||!d.agents.length||d.agents.some(r=>!Array.isArray(r)||r.length!==8||!r.slice(0,3).every(x=>typeof x==='string')||!r.slice(3).every(optional)))throw Error('Agentes inválidos');
  const rows=d.state?.rows,proof=d.state?.verification;
  if(!Array.isArray(rows)||!Number.isInteger(d.state.users)||d.state.users<1||rows.length!==d.state.users||new Set(rows.map(r=>r[0])).size!==rows.length||proof?.exactIdMatch!==true||proof.expectedUsers!==rows.length||proof.returnedUsers!==rows.length||rows.some(r=>!Array.isArray(r)||r.length!==3||typeof r[0]!=='string'||!r[0]||typeof r[1]!=='string'||!Array.isArray(r[2])||r[2].some(s=>!Array.isArray(s)||s.length!==3||!['P','R'].includes(s[0])||typeof s[1]!=='string'||!optional(s[2]))))throw Error('Cobertura de estados inválida');
  if(!Array.isArray(d.thor?.days)||d.thor.days.length!==day||!d.thor.days.every(finite)||d.thor.days.reduce((a,b)=>a+b,0)!==d.thor.total)throw Error('Volumen diario inválido');
  const t=d.thor,thorMetrics=['resolved','transferred','abandoned','failed','resolvedConfirmed','resolvedUnconfirmed','noNeed','outcomesTotal','rate','messages','credit','recontacts','preview','cityCoverage'];
  if(thorMetrics.some(k=>!optional(t[k]))||t.preview>t.total||t.rate>100||t.cityCoverage>100||['hour','cities','motives','transfers'].some(k=>!Array.isArray(t[k])||t[k].some(r=>!Array.isArray(r)||r.length!==2||typeof r[0]!=='string'||!optional(r[1]))))throw Error('Métricas THOR inválidas');
  if([t.resolvedConfirmed,t.resolvedUnconfirmed,t.resolved].every(finite)&&t.resolvedConfirmed+t.resolvedUnconfirmed!==t.resolved)throw Error('Desglose THOR inválido');
  if([t.resolved,t.transferred,t.abandoned,t.failed,t.noNeed,t.outcomesTotal].every(finite)&&t.resolved+t.transferred+t.abandoned+t.failed+t.noNeed!==t.outcomesTotal)throw Error('Desenlaces THOR inválidos');
  const w=d.whatsapp;
  if(!w||typeof w.reconciled!=='boolean'||!finite(w.total)||!Array.isArray(w.observedDaily)||w.observedDaily.length!==day||!w.observedDaily.every(finite)||w.observedDaily.reduce((a,b)=>a+b,0)!==w.observedSum||w.difference!==w.observedSum-w.total)throw Error('Cobertura de WhatsApp inválida');
  if(w.reconciled){
    if(w.difference!==0||!Array.isArray(d.whatsappDaily)||d.whatsappDaily.length!==day||!d.whatsappDaily.every(finite)||d.whatsappDaily.reduce((a,b)=>a+b,0)!==w.total)throw Error('Serie WhatsApp inválida');
  }else if(w.difference===0||d.whatsappDaily!==null||w.dailyStatus!=='not-reconciled')throw Error('Serie no conciliada sin identificación');
  if(!['verified-empty','verified-with-records'].includes(d.coverage?.chat))throw Error('Cobertura chat no verificada');
  return d;
}
const activePeriodV1=null;
function checkPeriodV1(month,op,tips,presence){
 const check=x=>{if(!x)throw Error('Paquete mensual incompatible')};
 check(/^20\d\d-(0[1-9]|1[0-2])$/.test(month)&&month>'2026-12'&&op.date.slice(0,7)===month&&new Date(op.date+'T12:00Z').toJSON()?.slice(0,10)===op.date);
 validateRollingOperationV1(op);
 check(tips.kind==='tipifications'&&tips.schemaVersion===1&&tips.date===op.date&&tips.period.from===month+'-01'&&tips.period.to===op.date);
 check(presence.kind==='daily-presence'&&presence.month===month&&presence.cutoff===op.date&&presence.days.length===Number(op.date.slice(8)));
 const ids=new Set(op.state.rows.map(r=>r[0]));
 for(const key of ['genesys','thor']){
  const src=tips[key];check(src&&Array.isArray(src.daily)&&src.daily.length===presence.days.length&&Array.isArray(src.mtd.rows));
  check(src.daily.every((d,i)=>d.date===presence.days[i].date&&Array.isArray(d.rows)));
 }
 for(const [i,day] of presence.days.entries()){
  check(day.date===month+'-'+String(i+1).padStart(2,'0')&&day.rows.length===ids.size&&new Set(day.rows.map(r=>r[0])).size===ids.size&&day.rows.every(r=>ids.has(r[0])&&Array.isArray(r[2])));
 }
 return {op,tips,presence};
}
async function readPeriodV1(key){
 if(!activePeriodV1)return;
 try{
  const m=activePeriodV1;
  const parts=await Promise.all(['daily','tipificaciones','presence-daily'].map(async prefix=>{
   const r=await fetch(new URL(prefix+'-'+m+'.enc.json',location.href),{cache:'no-store',signal:AbortSignal.timeout(20000)});
   if(!r.ok)throw Error('Falta archivo mensual');
   return decryptOperationalEnvelopeV1(await r.json(),key);
  }));
  daily65.nextPeriodV1=checkPeriodV1(m,...parts);
 }catch{daily65.missingPeriodV1=activePeriodV1;}
}
if(typeof module==='object'&&module.exports)module.exports.checkPeriodV1=checkPeriodV1;

const reviewEnvelopeV1={"version":1,"publicKey":"MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEshs/98pVeduJLzN1whUPPT/2N84N57kTzqehClUv9gvrL+JrKWrxUEgFGOmKTUGuz8ExHwybozzwl15KgudadQ==","ephemeral":"MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEob6Sx7lm1Zpiteqr0Yi5Y94sLWzooaTgI7WWEN5mvUJskps5NodAAOuBG+A86jfNJpFs08Ukn0xxYJhwdXEVJg==","salt":"VJvHnBJAd99dTE1jz6Y5CQ==","iv":"4tRwuYc0yPwycTaJ","ciphertext":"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"};
function validateReviewV1(d){
 const ok=s=>typeof s==='string'&&s.length>0&&s.length<=550&&!/[<>\u0000-\u001f]/.test(s);
 const labels=a=>Array.isArray(a)&&a.length>0&&a.length<20&&a.every(ok);
 if(d?.kind!=='document-review-v1'||!/^20\d\d-\d\d-\d\d$/.test(d.date)||!Array.isArray(d.records)||!d.records.length||d.records.length>60)throw Error('Revisión incompleta');
 for(const b of d.records){
  if(!labels(b.pages)||!labels(b.months)||!labels(b.columns)||!ok(b.title)||!ok(b.note)||!Number.isInteger(b.chart)||b.chart< -1||b.chart>=b.columns.length||!Array.isArray(b.rows)||!b.rows.length||b.rows.length>100)throw Error('Sección inválida');
  for(const r of b.rows)if(!Array.isArray(r)||r.length!==b.columns.length||!r.every((x,i)=>(i!==b.chart&&ok(x))||(Number.isFinite(x)&&x>=0)))throw Error('Fila inválida');
 }
 return d;
}
if(typeof module==='object'&&module.exports)module.exports.validateReviewV1=validateReviewV1;
async function sectionCoverageV1(key){
 await readPeriodV1(key);
 if(typeof dailyConfig65==='undefined'||sectionEnvelopeV1.publicKey!==dailyConfig65.publicKey)return;
 try{
  daily65.reviewV1=validateReviewV1(await decryptOperationalEnvelopeV1(reviewEnvelopeV1,key));
 }catch{console.warn('Revisión documental no disponible')}
 try{
  const f=await decryptOperationalEnvelopeV1(forecastEnvelopeV1,key);
  if(f.kind==='expense-forecast-v1'&&f.provider==='360dialog'&&f.month==='2026-12'&&[f.usage,f.fee,f.total].every(n=>Number.isFinite(n)&&n>=0)&&Math.round(f.total*100)===Math.round(f.usage*100)+Math.round(f.fee*100))daily65.expenseV1=f;
 }catch{console.warn('Previsión no disponible')}
 try{
  const news=await decryptOperationalEnvelopeV1(newsEnvelopeV1,key);
  if(news.kind==='incident-followup'&&Array.isArray(news.items)&&news.items.every(i=>['date','title','type','status','update','source','next'].every(k=>typeof i[k]==='string')))daily65.newsV1=news;
 }catch{console.warn('Novedades no disponibles')}
 if(!daily65)return;
 try{
  const live=validateSectionCoverageV1(await decryptOperationalEnvelopeV1(sectionEnvelopeV1,key));
  daily65.sectionCoverageV1=live;
  if(live.date===daily65.date&&typeof channelCuts!=='undefined')channelCuts={...channelCuts,live:live.reports};
  if(live.date===daily65.date)daily65.whatsappPulseV1=live.pulse;
 }catch{console.warn('Cobertura complementaria no disponible');}
}

async function loadDaily65(key){
  try{
    const res=await fetch(new URL('daily-2026-12.enc.json',location.href),{cache:'no-store',signal:AbortSignal.timeout(10000)});
    if(!res.ok)throw Error('Carga no disponible');
    const d=await decryptOperationalEnvelopeV1(await res.json(),key);
    validateDailySnapshotV2(d);
    if(d.date<revisionV2.baseline.date)throw Error('Corte anterior al respaldo validado');
    d.loadStatus='daily';daily65=d;
    await sectionCoverageV1(key);
  }catch(e){
    daily65=structuredClone(revisionV2.baseline);daily65.loadStatus='baseline';
    console.warn('Carga diaria no disponible; se utiliza el respaldo verificado.',e.name);
  }
}
async function loadTipificationsV1(key){
  tipificationsV1=null;tipificationsHistoryV1={};
  const current=async()=>{try{
    const res=await fetch(new URL('tipificaciones-2026-12.enc.json',location.href),{cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(!res.ok)throw Error('Tipificaciones no disponibles');
    const d=await decryptOperationalEnvelopeV1(await res.json(),key);
    validateTipificationsV1(d,daily65?.date);
    if(!daily65||d.date!==daily65.date)throw Error('El corte de tipificaciones no coincide con el operativo');
    tipificationsV1=d;if(daily65.sectionCoverageV1)daily65.tipsDateV1=d.date;
  }catch(e){console.warn('Tipificaciones no disponibles para el corte operativo; no se muestran cifras de otro período.',e.name);}};
  const historical=async()=>{try{
    if(!daily65)throw Error('Corte operativo autenticado no disponible');
    const res=await fetch(new URL('tipificaciones-2026-11.enc.json',location.href),{cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(!res.ok)throw Error('Histórico de tipificaciones no disponible');
    const d=await decryptOperationalEnvelopeV1(await res.json(),key);
    validateTipificationsV1(d,'2026-11-30');
    if(d.period.from!=='2026-11-01'||d.period.to!=='2026-11-30')throw Error('Histórico de noviembre incompleto');
    tipificationsHistoryV1['2026-11']=d;
  }catch(e){console.warn('Tipificaciones de noviembre no disponibles; no se sustituyen con otro mes.',e.name);}};
  await Promise.all([current(),historical(),loadMonthlyArchive(key),loadEquivalentCuts(key),loadExecutiveHistory(key),loadIncidentFollowup(key),loadThorDurationHistoryV3(key),loadVoicePlanningV1(key)]);
}

async function loadEquivalentCuts(key) {
  if (!daily65 || daily65.equivalentCuts?.cutoff === daily65.date) return;
  try {
    const response = await fetch(new URL('equivalent-cuts.enc.json', location.href), {cache:'no-store', signal:AbortSignal.timeout(10000)});
    if (!response.ok) return;
    const data = await decryptOperationalEnvelopeV1(await response.json(), key);
    if (data.kind === 'equivalent-cuts' && data.cutoff === daily65.date) daily65.equivalentCuts = data;
  } catch { /* This optional comparison has independent coverage. */ }
}

function validateMonthlyTipifications(month, snapshot) {
  if (!/^2026-(0[1-9]|10)$/.test(month)) throw Error('Mes histórico inválido');
  const last = new Date(Date.UTC(2026, Number(month.slice(5)), 0)).toISOString().slice(0,10);
  if (snapshot.kind !== 'tipifications' || snapshot.schemaVersion !== 1 || (snapshot.monthlyOnly !== true && !(snapshot.monthlyOnly === false && snapshot.genesys?.dailyPack?.version === 1)) ||
      snapshot.period?.from !== month+'-01' || snapshot.period.to !== last || snapshot.date !== last ||
      !Array.isArray(snapshot.genesys?.mtd?.rows) || (snapshot.thor !== null && !Array.isArray(snapshot.thor?.mtd?.rows))) throw Error('Histórico mensual inválido');
}
async function loadMonthlyArchive(key) {
  try {
    if (!daily65) return;
    const response = await fetch(new URL('tipificaciones-historicas.enc.json', location.href), {cache:'no-store', signal:AbortSignal.timeout(15000)});
    if (!response.ok) return;
    const archive = await decryptOperationalEnvelopeV1(await response.json(), key);
    if (archive.kind !== 'tipifications-monthly-gzip') throw Error('Archivo histórico inválido');
    const stream = new Blob([bytes(archive.data)]).stream().pipeThrough(new DecompressionStream('gzip'));
    const snapshots = await new Response(stream).json();
    for (const snapshot of snapshots) {
      const month = snapshot.period.from.slice(0,7);
      validateMonthlyTipifications(month,snapshot);
      tipificationsHistoryV1[month] = snapshot;
    }
  } catch (error) {console.warn('Histórico mensual no disponible.',error.name);}
}

function validateExecutiveHistory(archive) {
  const invalid = () => {throw Error('Histórico ejecutivo incompleto o inválido');};
  const count = n => n === null || (Number.isSafeInteger(n) && n >= 0);
  const rate = n => n === null || (Number.isFinite(n) && n >= 0 && n <= 100);
  function summary(part) {
    if (!count(part?.recontacts) || (part.customerReason !== null && typeof part.customerReason !== 'string') ||
        (part.volumeReason !== null && typeof part.volumeReason !== 'string')) invalid();
    for (const field of ['preview','registerReported','paymentReported']) {
      if (Object.hasOwn(part,field) && !count(part[field])) invalid();
    }
    for (const channel of ['message','voice']) {
      const metrics = part.support?.[channel];
      if (!count(metrics?.offered) || !rate(metrics.sla) || !rate(metrics.abandonment)) invalid();
    }
  }
  if (archive?.kind !== 'executive-history' || archive.schemaVersion !== 2 ||
      archive.timezone !== 'America/Caracas' || Object.keys(archive.months || {}).length !== 12) invalid();
  // January compares against the preceding December. The live cut is separate.
  const months = Array.from({length:12}, (_,i) => new Date(Date.UTC(2026,i,0)).toISOString().slice(0,10));
  for (const [index,last] of months.entries()) {
    const month = last.slice(0,7), part = archive.months[month], length = Number(last.slice(8));
    if (part?.from !== month+'-01' || part.to !== last || !Array.isArray(part.days) || part.days.length !== length) invalid();
    summary(part);
    for (let i=0; i<length; i++) {
      const day = part.days[i];
      if (day?.date !== month+'-'+String(i+1).padStart(2,'0') ||
          !['thor','message','voice','payment'].every(k=>count(day[k])) ||
          (Object.hasOwn(day,'thorRegister') && !count(day.thorRegister))) invalid();
    }
    // Never substitute full-month service rates for a shorter matched period.
    for (const adjacent of [months[index-1],months[index+1]]) {
      if (!adjacent) continue;
      const n = Number(adjacent.slice(8));
      if (n < length) {
        const cut = part.cuts?.[n];
        if (cut?.from !== part.from || cut.to !== month+'-'+n) invalid();
        summary(cut);
      }
    }
  }
  return archive.months;
}

if (typeof module === 'object' && module.exports) module.exports.validateExecutiveHistory = validateExecutiveHistory;

// The daily register and the DAKSO export cover overlapping dates. Keep both
// intact. The separate comparison picks exactly one source per calendar day.
function validateThorGenesysDays(data) {
  const fail = () => { throw Error('Serie histórica de Genesys inválida'); };
  const valid = date => typeof date === 'string' && /^2026-\d\d-\d\d$/.test(date) &&
    new Date(date+'T00:00:00Z').toJSON()?.slice(0,10) === date;
  // January's comparison may include the preceding December, with explicit
  // nulls for dates where no register exists. Never infer zero activity.
  const validStart = data?.start === '2025-12-01' || (valid(data?.start) && data.start.endsWith('-01'));
  if (data?.kind !== 'thor-genesys-days' || data.schemaVersion !== 1 ||
      data.timezone !== 'America/Caracas' || !validStart ||
      !valid(data.daksoFrom) || data.start >= data.daksoFrom || !Array.isArray(data.days) ||
      data.days.length !== (Date.parse(data.daksoFrom)-Date.parse(data.start))/86400000) fail();
  const first = Date.parse(data.start);
  for (let i=0; i<data.days.length; i++) {
    const d=data.days[i];
    if (d?.date !== new Date(first+i*86400000).toISOString().slice(0,10) ||
        !(d.count===null || (Number.isSafeInteger(d.count) && d.count>=0))) fail();
  }
  return data;
}

function withThorGenesysDays(history, data) {
  const {start,daksoFrom,days}=validateThorGenesysDays(data);
  const counts=new Map(days.map(d=>[d.date,d.count]));
  const result={...history};
  for (const [key,period] of Object.entries(history)) {
    if (key < start.slice(0,7) || key > daksoFrom.slice(0,7)) continue;
    result[key]={...period,days:period.days.map(d=>counts.has(d.date)
      ? {...d,thorGenesys:counts.get(d.date)} : d)};
  }
  return result;
}

if (typeof module === 'object' && module.exports) Object.assign(module.exports,{validateThorGenesysDays,withThorGenesysDays});

async function loadExecutiveHistory(key) {
  if (!daily65) return;
  delete daily65.executiveHistory;
  try {
    const res=await fetch(new URL('comparativa-ejecutiva-historica.enc.json',location.href),{cache:'no-store',signal:AbortSignal.timeout(15000)});
    if (!res.ok) return;
    const archive=await decryptOperationalEnvelopeV1(await res.json(),key);
    daily65.executiveHistory=validateExecutiveHistory(archive);
  } catch (error) {console.warn('Histórico ejecutivo no disponible.',error.name);return;}
  try {
    const res=await fetch(new URL('thor-genesys-days.enc.json',location.href),{cache:'no-store',signal:AbortSignal.timeout(10000)});
    if (!res.ok) throw Error('Histórico de Genesys no disponible');
    const legacy=await decryptOperationalEnvelopeV1(await res.json(),key);
    daily65.executiveHistory=withThorGenesysDays(daily65.executiveHistory,legacy);
  } catch (error) {
    for (const period of Object.values(daily65.executiveHistory)) period.genesysUnavailable=true;
    console.warn('Serie de Genesys no disponible. Se conservan las series originales.',error.name);
  }
}

// Independent monthly marginals only. Never accept arbitrary labels or case records.
function validateSupportFollowup(data) {
  const check = value => { if (!value) throw Error('Resumen de reincidencias inválido'); };
  const fields = (value, names) => check(value && Object.keys(value).sort().join(',') === names);
  const ints = (row, size) => check(Array.isArray(row) && row.length === size &&
    row.every(n => Number.isSafeInteger(n) && n >= 0 && n <= 10000000));
  function distribution(rows, size, min, max, total) {
    check(Array.isArray(rows) && rows.length <= max-min+1);
    let prev = min-1, sum = 0;
    for (const row of rows) {
      ints(row, size);
      check(row[0] > prev && row[0] <= max);
      prev = row[0];
      sum += row[1];
    }
    check(sum === total);
  }
  fields(data, 'date,kind,months');
  check(data.kind === 'support-followup-v1' && /^20\d\d-\d\d-\d\d$/.test(data.date) &&
    new Date(data.date+'T00:00:00Z').toJSON()?.slice(0,10) === data.date);
  check(Array.isArray(data.months) && data.months.length > 0);
  let last = '';
  for (const m of data.months) {
    fields(m, 'counts,days,month,reasons,sites');
    check(typeof m.month === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(m.month) && m.month > last.slice(0,7));
    ints(m.counts,11);
    const [total,done,open,raised,contacts,visits,noVisit,field,admin,sales,noDest] = m.counts;
    check(done+open <= total && contacts >= total*3 && contacts <= total*9999 &&
      visits+noVisit <= total && field+admin+sales <= raised && raised+noDest <= total);
    const [y,month] = m.month.split('-').map(Number);
    distribution(m.days,2,1,new Date(Date.UTC(y,month,0)).getUTCDate(),total);
    check(m.days.length);
    last = m.month+'-'+String(m.days.at(-1)[0]).padStart(2,'0');
    distribution(m.reasons,2,0,29,total);
    distribution(m.sites,5,0,11,total);
    for (const [,n,c,p,e] of m.sites) check(n > 0 && c+p <= n && e <= n);
    for (let i=1;i<4;i++) check(m.sites.reduce((sum,r)=>sum+r[i+1],0) === m.counts[i]);
  }
  check(last === data.date);
  return data;
}
if (typeof module === 'object' && module.exports) module.exports.validateSupportFollowup = validateSupportFollowup;

// The comparison keeps the dates of the original review when the workbook is refreshed.
function validateCaseReview(review) {
  const check=ok=>{if (!ok) throw Error('Contraste de reincidencias inválido');};
  const exact=(record,fields)=>check(record && Object.keys(record).length===fields.length &&
    fields.every(k=>Object.hasOwn(record,k)));
  const uint=n=>Number.isSafeInteger(n) && n>=0 && n<=1000000000;
  const date=d=>typeof d==='string' && /^20\d\d-\d\d-\d\d$/.test(d) &&
    new Date(d+'T00:00:00Z').toJSON()?.slice(0,10)===d;
  exact(review,['kind','months','sample']);
  check(review.kind==='support-review-v2' && Array.isArray(review.months) && review.months.length>0);
  let last='';
  const counts=['rows','reported','unique','same','lower','higher','zero','minThree','rolling','same24','multi'];
  for(const m of review.months){
    exact(m,['from','through',...counts]);
    check(date(m.from) && date(m.through) && m.from<=m.through &&
      m.from.slice(0,7)===m.through.slice(0,7) && m.from.slice(0,7)>last && counts.every(k=>uint(m[k])));
    check(m.rows>0 && m.reported>=3*m.rows && m.same+m.higher+m.lower===m.rows && m.zero<=m.lower &&
      m.same+m.higher<=m.minThree && m.minThree<=m.rolling && m.rolling<=m.rows-m.zero &&
      m.same24<=m.lower-m.zero && m.multi<=m.rows && m.unique>=3*m.minThree);
    last=m.through.slice(0,7);
  }
  const s=review.sample;
  if(s!==null){
    const fields=['total','linked','repeat','web','threshold'];
    exact(s,['through','date',...fields]);
    check(date(s.date) && s.date>s.through && review.months.some(m=>m.through===s.through) &&
      fields.every(k=>uint(s[k])) && s.repeat+s.web+s.threshold<=s.total && s.linked<=s.total);
  }
  return review;
}
async function loadCaseReview(key,envelope) {
  try {
    daily65.supportReview=validateCaseReview(await decryptOperationalEnvelopeV1(envelope,key));
  } catch { /* Allow monthly workbook updates even if the review is unavailable. */ }
}

async function loadSupportFollowup(key,envelope) {
  if (!daily65 || !envelope) return;
  try {
    const data = await decryptOperationalEnvelopeV1(envelope,key);
    daily65.supportFollowup = validateSupportFollowup(data);
    delete daily65.supportReview;
    await loadCaseReview(key,{"version":1,"publicKey":"MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEshs/98pVeduJLzN1whUPPT/2N84N57kTzqehClUv9gvrL+JrKWrxUEgFGOmKTUGuz8ExHwybozzwl15KgudadQ==","ephemeral":"MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEd6fpyy0wriNNpEGcQ8MuNGtHmuHfKv12s7CCDGCaYQUqTIwXHYYqIQML42SQcR3l4s8qPSxoqUoazDBgaehSgw==","salt":"0GcyIEixOAG5BHlNZVIFRA==","iv":"drh0JbTubBYLYk5j","ciphertext":"7w95z+zxCvt87mlMZQESqgCBKw+alcJq0Mb+OaHiNUGXq8WzjwaNw/QMof4ENbnBoCwCxyLVPhi3q8Hl0GNVs7ANlaxhh/Ih8SAl0ovbVisCrxCRM+N3djrujA38DhWB1gyyFzU3Pb3grC2+3CWcosxRLCICudZ4brTJhmWXDy+WnBd/hOMtXUIyBvkfNwRpiFeGS6wh6dBcrvpa3QMHHHwQXYuiYkVKJZsL5bCf827hHSsE1qdB5fYVi0tSpjyes9qHziswJ+WD8j/6DQioWJwxXVpozy0oaeH56mFnCj5WM+dl2hsDCQw1qpzQ447ooQBy1I3Cwg+OekmD34P/o252LUyzv4yZ6PIHuI3RIvrAK7FwFqSfL9KrowQ3b5RW7Vv9+VjKB+48qim1xPwc5Lz2yJm/p02HhnGzyaXetQ4akmw61EBQd7J3qRRjEBIgmKSALjQ8wG4pQmgPkTZaOF+tnQACz7S5NPHV/YXIBj4Fo0OHADljXlhZ3r69qZI+Y5UUUdll/31/NtpBdmbQ/Y8awyvxEB+SDKikdu3CJeLxE0njG5xTL3EQksSnisoGsiZMNEw6Bb1bIvT8UHtkW0smEN1MsMW1zsswK7rULKrvyXIU1uoJ0W7wJb7Zvz4fofB/Q4j+FpCr117Es9XWl+TKU9/dn/rsAyBBhO/z3S7J4RUHJSZCGw7+zLrB5Hla18VgZ4ipTEJWpNHXQ+GnMeSwFuQ1mmSfWx8g0XvZZiTV0uZIhURjRRZ48NvNFHIemQtvNTw5wIJcRBeTUXFnh2Bn5prnb2dFR3sxV4H3mm38uPvJKRlmENbz0psDuIGFrutTsgSUJDW41NumuYyDptwNo8atwLiPzDr+yvc4nT277cIIHcJvuUliegU8+polAaTb6UvpRhdPPLP6+DtivYYlIi9ZXzhe4QxbaOHZFm3LH12DH2XtO1wgQaQwbBxrPzOgHFAyUQvky1UGOE8SrJFJmO64Njkn6JCpDDmdHB1/+0PxKQFth6Sqnwyd1N4OZ0ZmVaYweI9HC+1r8JEv2u6546ZZCnDSoQzq+H2IzDkI47qLydOumBInuZpPpZssJuUakU5u2oTKPM4lTZeYsxcQgnRImrTL9v+SmTwNwqDngB8XgYXLSm8MHz4eYKH860kfA2E="});
  } catch { /* Keep the incident feed available when the support seal fails. */ }
}


/* Independent authenticated aggregate; missing history is never zero. */
function validateThorDurationHistoryV3(data){
 const check=v=>{if(!v)throw Error('Histórico de duración THOR inválido');};
 const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&new Date(v+'T00:00:00Z').toJSON()?.slice(0,10)===v;
 const metric=v=>v===null||(typeof v==='number'&&Number.isFinite(v)&&v>=0);
 check(data?.kind==='thor-duration-history'&&data.schemaVersion===1&&data.source==='DAKSO'&&data.channel==='whatsapp_genesys'&&data.timezone==='America/Caracas'&&date(data.queriedOn)&&typeof data.scope==='string'&&data.scope.length>0&&Array.isArray(data.months)&&data.months.length>0);
 let previous='';
 for(const row of data.months){
  check(typeof row.month==='string'&&date(row.month+'-01')&&row.month>previous&&row.month<data.queriedOn.slice(0,7));
  check(Number.isSafeInteger(row.conversations)&&row.conversations>0&&metric(row.meanSeconds)&&metric(row.medianSeconds)&&metric(row.p95Seconds)&&typeof row.coverage==='string'&&row.coverage.length>0);
  if(row.medianSeconds!==null&&row.p95Seconds!==null)check(row.p95Seconds>=row.medianSeconds);
  previous=row.month;
 }
 return data;
}
if(typeof module==='object'&&module.exports)module.exports.validateThorDurationHistoryV3=validateThorDurationHistoryV3;

function validateWhatsappPulseV1(data){
 const check=x=>{if(!x)throw Error('Serie Pulse inválida');};
 const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&new Date(x+'T12:00:00Z').toJSON()?.slice(0,10)===x;
 const count=x=>Number.isSafeInteger(x)&&x>=0;
 check(data?.kind==='dakso-whatsapp-pulse'&&data.schemaVersion===1&&data.source==='DAKSO conversations_pulse'&&data.channel==='whatsapp_genesys'&&data.timezone==='America/Caracas'&&day(data.from)&&day(data.to)&&day(data.queriedOn)&&data.from===data.to.slice(0,7)+'-01'&&data.queriedOn>data.to&&count(data.total));
 const n=Number(data.to.slice(8));
 check(Array.isArray(data.days)&&data.days.length===n&&data.days.every(count)&&data.days.reduce((a,b)=>a+b,0)===data.total);
 check(Array.isArray(data.hours)&&data.hours.length===24&&data.hours.every(r=>Array.isArray(r)&&r.length===2&&r.every(count)&&r[1]<=n&&(r[1]>0||r[0]===0)));
 check(data.hours.reduce((a,r)=>a+r[0],0)===data.total&&data.hours.reduce((a,r)=>a+r[1],0)===data.observedHourBuckets&&data.expectedHourBuckets===24*n);
 return data;
}
if(typeof module==='object'&&module.exports)module.exports.validateWhatsappPulseV1=validateWhatsappPulseV1;

const VOICE_PLANNING_ENVELOPE_V1={"version":1,"publicKey":"MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEshs/98pVeduJLzN1whUPPT/2N84N57kTzqehClUv9gvrL+JrKWrxUEgFGOmKTUGuz8ExHwybozzwl15KgudadQ==","ephemeral":"MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEh8dwnhXqFEnIjcf7cd5JprMvH8Y/svZ66t/fyrlhmMxq/5a0src3/reXpqSSYS1oHConzRa00uD1R5gDK4FfTQ==","salt":"lR/bIZkPXlnAYtGWvf0WdA==","iv":"DwPcWCSkkbMR9+ny","ciphertext":"pjseF7SHyJWuy996fYFn4JgDq7xqj7jOVMJf/M7wVDhd2CaEjqlY0IO+geYieTadu3dxR9Flejomx0IUSm9JyOjo1kPE81gXezT4K2nE6AoGgd0746RoWB5hlim+wP5cz1JO3yRL8jGVQj5VyAcekVa2jS6gQ7yPSERWIWp4mzc+IF0gs85gROhnxg9/leFxqiPmbPn8quWZkLd/Z0MkdrZMQJfROf26XBukRDArB6MpEZ1lJPKHcbMRwHEvrTXgmCWDtmDML8DBnXf4QGtM2fxkHLWOFYmBmw1P76P7Y8ChaFp4ypVrNIqtOmI1su3+XrmUgYhVWMhOAw83VF6L8ts4iDsgPzyPMVhLV+kfGFVwJw6xZ7W79B84qsje77AM9fd0Di4ttDi520+WZZu25BBPzuOCp8e7TRQ3Zk11WQSepz+vEg1QuFmlqizkIl3qHonn+x727G91W3pz7M+waU1ByfOoP83Q7aQFSIvaGcUxNj/q+GVDrAQOfLHyFpzYHFu7t9HmUcGbrPMKmbrBV15wEfbfBnxVotAxHXnTOaY2IDXaK5X3pqMjfJrgYTVA6j5SY0zc9zaDGMxzsydyYvkJm4QU79UhJGxtdh7Xg/846lATupYnCw9gk6b5BfPBGCBxtNEeR08Kztbwt3aoVYP0Ftxj2fO56d3jLUU/XLHu/+fp+4eOYyaoe2dV2bC7mplaM+4dZ451MjLK8dJ0irrJpB59g7Ql2iMNQ5B4XOjLStAXFvY6IX1Ksn7n7Fe4q4Rbh8qQooxHcxPsrB654soMxJC2l40TnpZfYebJn+7jVplHyalr4Uq1xu/qq2TAI8TNHnK3VtJUUVkj+Zz5aCCxlaPn9omx+dlAC7x+ugz4gbeixnb3H7n0wmiTqqkYz/S8XvxKQTNaJaXhbyBxuIscdy/tHidNLy7qAXns0hYlYuyIs7BR2/H87IZPIVgOexDWkcDEURLX+2S3VEIxF349o4rVSBwGyq5zg3mbjrYZ6JYsjG6/lN7W3o2oqqokr6xsAx6993+qEz3VXqRSPrzJNTePIQVm9GWjFn2OPZSu7EV7PRUpbc5AGRZGjtBtdZRcwZHl4Ql+/Poy7DV/iS6DVgOweA1ho/K+q+W8TYYSMKbXHluBR8ZEWmCF/ig1+i49VNI63fYP2zSxF3td4DLAkF96qupwzzHsLsuA70SKsaRi7fhmE82StjyRh1QwIqB7Rtucs/v8BXiMQutBF5kOOzT0sAvpJi9SIpIcMl+peZCxSbMw4IOdhnwYlY0y8J6moMzxal9fn7zzfFdUVTz4r/a16vDL1ZUPuULvN02JBeg4XEpgLbAuxVdtIoBq1T0ME7csSd+rQ6vZaPd1V7WvexiCaC9LYMeesHzIOd6oUjdKwNhK9Ph0PbWPaCLomhyh01DUWN9Rv0B01U/wPI6cu6ipiFUVpahfwAcd3H9eh+kWVaxzzMT2C7cBp8vqWby8f8v0qXkFeE02pxpwMPMXLbQ3ukGwICdCHVV7fsLIn/+iPpsHpGFEYH2hso9jRzMD+OE0OhvtRcQKiNm9i9n0rS0s5ilyGF30gy/RDuPPhx3TkGhRJZo/mh9nhbhC/hahOWSBX9EmVkUQOmTFUif3nb0CReFp6X3q367kSYlNZjGPhvyeP23Z5sjzeZg="};

/* Independent, immutable voice diagnostic. Operational observations remain encrypted. */
function validateVoicePlanningV1(p){
 const check=x=>{if(!x)throw Error('Diagnóstico de voz inválido');},count=x=>Number.isSafeInteger(x)&&x>=0,sec=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
 const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&new Date(x+'T12:00:00Z').toJSON()?.slice(0,10)===x;
 check(p?.kind==='voice-planning'&&p.schemaVersion===1&&p.source==='Genesys Cloud reporte_colas'&&p.queue==='VOZ_Soporte'&&p.timezone==='America/Caracas'&&date(p.fromDate)&&date(p.toDate)&&date(p.queriedOn)&&p.fromDate===p.toDate.slice(0,7)+'-01'&&p.queriedOn>p.toDate);
 const n=Number(p.toDate.slice(8)),ci=[2,3,5,7,8,9],si=[4,6,10],core=[2,3,4,5,6,8,9];
 const row=r=>Array.isArray(r)&&r.length===11&&ci.every(i=>r[i]===null||count(r[i]))&&si.every(i=>r[i]===null||sec(r[i]))&&[[3,4],[5,6],[8,9]].every(([a,b])=>(r[a]===null)===(r[b]===null))&&(r[8]===null||r[8]<=r[9])&&!(r[3]===0&&r[4]>0)&&!(r[5]===0&&r[6]>0);
 check(Array.isArray(p.baseline)&&p.baseline.length===9&&row([0,0,...p.baseline])&&p.baseline.every(v=>v!==null));
 check(Array.isArray(p.daily)&&p.daily.length===n&&p.daily.every((r,i)=>row(r)&&r[0]===i+1&&r[1]===0&&core.every(k=>r[k]!==null)));
 const reconcile=(rs,parent)=>core.every(i=>Math.abs(rs.reduce((s,r)=>s+(r[i]===null?0:r[i]),0)-parent[i])<.002);
 check(reconcile(p.daily,[0,0,...p.baseline]));
 check(Array.isArray(p.blocks)&&p.blocks.length>0&&p.blocks.every(r=>row(r)&&count(r[0])&&r[0]>=1&&r[0]<=n&&count(r[1])&&r[1]<1440&&r[1]%240===0));
 const days=[...new Set(p.blocks.map(r=>r[0]))];
 for(const d of days){const g=p.blocks.filter(r=>r[0]===d);check(g.length===6&&g.every((r,i)=>r[1]===i*240)&&reconcile(g,p.daily[d-1]));}
 check(Array.isArray(p.halfHours)&&p.halfHours.length>0&&p.halfHours.every(r=>row(r)&&days.includes(r[0])&&count(r[1])&&r[1]<1440&&r[1]%30===0));
 const keys=[...new Set(p.halfHours.map(r=>r[0]+'|'+Math.floor(r[1]/240)*240))];
 for(const k of keys){const [d,start]=k.split('|').map(Number),g=p.halfHours.filter(r=>r[0]===d&&Math.floor(r[1]/240)*240===start),parent=p.blocks.find(r=>r[0]===d&&r[1]===start);check(parent&&g.length===8&&g.every((r,i)=>r[1]===start+i*30)&&reconcile(g,parent));}
 return p;
}
if(typeof module==='object'&&module.exports)module.exports.validateVoicePlanningV1=validateVoicePlanningV1;
async function loadVoicePlanningV1(key){
 if(!daily65||dailyConfig65.publicKey!==VOICE_PLANNING_ENVELOPE_V1.publicKey)return;
 try{daily65.voicePlanningV1=validateVoicePlanningV1(await decryptOperationalEnvelopeV1(VOICE_PLANNING_ENVELOPE_V1,key));}
 catch(e){console.warn('Diagnóstico histórico de voz no disponible.',e.name);}
}

async function loadThorDurationHistoryV3(key){
 if(!daily65)return;
 try{
  const res=await fetch(new URL('thor-duration-history.enc.json',location.href),{cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(!res.ok)return;
  const data=await decryptOperationalEnvelopeV1(await res.json(),key);
  if(data?.kind==='thor-history-bundle'){
   if(data.schemaVersion!==1||Object.keys(data).sort().join(',')!=='historyEnvelope,kind,pulse,schemaVersion')throw Error('Paquete THOR inválido');
   daily65.thorDurationHistory=validateThorDurationHistoryV3(await decryptOperationalEnvelopeV1(data.historyEnvelope,key));
   try{if(!daily65.whatsappPulseV1)daily65.whatsappPulseV1=validateWhatsappPulseV1(data.pulse);}catch(e){console.warn('Serie Pulse no disponible.',e.name);}
  }else daily65.thorDurationHistory=validateThorDurationHistoryV3(data);
 }catch(e){console.warn('Histórico de duración THOR no disponible.',e.name);}
}

async function loadIncidentFollowup(key) {
  if (!daily65) return;
  delete daily65.supportFollowup;
  try {
    const response=await fetch(new URL('seguimiento-incidentes.enc.json',location.href),{cache:'no-store',signal:AbortSignal.timeout(10000)});
    if (!response.ok) return;
    const bundle=await response.json();
    await loadSupportFollowup(key,bundle.supportFollowup);
    const data=await decryptOperationalEnvelopeV1(bundle,key);
    if (data.kind==='incident-followup' && /^\d{4}-\d{2}-\d{2}$/.test(data.date) && Array.isArray(data.items) &&
        data.items.every(row=>['date','type','status','title','source','update','next'].every(k=>typeof row[k]==='string' && row[k].length))) daily65.incidentFollowup=data;
  } catch { /* Existing records remain available when the follow-up cannot load. */ }
}
