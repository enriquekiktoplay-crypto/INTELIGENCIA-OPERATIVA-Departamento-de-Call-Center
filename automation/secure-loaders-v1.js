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
async function loadDaily65(key){
  try{
    const res=await fetch(new URL('daily-2026-12.enc.json',location.href),{cache:'no-store',signal:AbortSignal.timeout(10000)});
    if(!res.ok)throw Error('Carga no disponible');
    const d=await decryptOperationalEnvelopeV1(await res.json(),key);
    validateDailySnapshotV2(d);
    if(d.date<revisionV2.baseline.date)throw Error('Corte anterior al respaldo validado');
    d.loadStatus='daily';daily65=d;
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
    tipificationsV1=d;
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
   try{daily65.whatsappPulseV1=validateWhatsappPulseV1(data.pulse);}catch(e){console.warn('Serie Pulse no disponible.',e.name);}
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
