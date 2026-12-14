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
  await Promise.all([current(),historical(),loadMonthlyArchive(key),loadEquivalentCuts(key),loadExecutiveHistory(key),loadIncidentFollowup(key)]);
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

async function loadExecutiveHistory(key) {
  if (!daily65) return;
  try {
    const res=await fetch(new URL('comparativa-ejecutiva-historica.enc.json',location.href),{cache:'no-store',signal:AbortSignal.timeout(15000)});
    if (!res.ok) return;
    const archive=await decryptOperationalEnvelopeV1(await res.json(),key);
    if (archive.kind!=='executive-history' || !archive.months) return;
    for (const [month,part] of Object.entries(archive.months)) {
      if (!/^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(month) || part.days?.length!==8 ||
          !part.days.every((d,i)=>d.date===month+'-0'+(i+1)) || !part.support?.message || !part.support?.voice) return;
    }
    daily65.executiveHistory=archive.months;
  } catch { /* The current operational cut can load independently. */ }
}

async function loadIncidentFollowup(key) {
  if (!daily65) return;
  try {
    const response=await fetch(new URL('seguimiento-incidentes.enc.json',location.href),{cache:'no-store',signal:AbortSignal.timeout(10000)});
    if (!response.ok) return;
    const data=await decryptOperationalEnvelopeV1(await response.json(),key);
    if (data.kind==='incident-followup' && /^\d{4}-\d{2}-\d{2}$/.test(data.date) && Array.isArray(data.items) &&
        data.items.every(row=>['date','type','status','title','source','update','next'].every(k=>typeof row[k]==='string' && row[k].length))) daily65.incidentFollowup=data;
  } catch { /* Existing records remain available when the follow-up cannot load. */ }
}
