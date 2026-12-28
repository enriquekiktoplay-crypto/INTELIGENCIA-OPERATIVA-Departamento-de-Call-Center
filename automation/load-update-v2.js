/* Authenticated revision loader. No credentials or operational values belong here. */
let revisionV2=null,revisionSourcesV2=null;
function validateDailySnapshotV2(d) {
  const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
  const optional=v=>v===null||finite(v);
  const day=Number(d?.date?.slice(8));
  if(!/^2026-12-(0[1-9]|[12][0-9]|3[01])$/.test(d?.date))throw Error('Fecha de corte inválida');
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
let metaDailyV1=null;
async function loadRevisionV2(key) {
  const paths=['revision-2026-12.enc.json','automation/dashboard-update-v2.js','automation/finance-update-v2.js','automation/quality-update-v2.js','automation/tipifications-ui-v1.js','automation/interface-update-v1.js','automation/intelligence-v3.js'];
  const responses=await Promise.all(paths.map(path=>fetch(new URL(path,location.href),{cache:'no-store',signal:AbortSignal.timeout(15000)})));
  if(responses.some(r=>!r.ok)){const e=Error('No se pudo cargar la actualización verificada. Recarga la página e inténtalo de nuevo.');e.code='REVISION_LOAD';throw e;}
  const e=await responses[0].json();
  if(e.version!==2||bytes(e.iv).length!==12||!e.ciphertext)throw Error('Revisión cifrada inválida');
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(e.iv)},key,bytes(e.ciphertext));
  revisionV2=JSON.parse(new TextDecoder().decode(raw));
  validateDailySnapshotV2(revisionV2.baseline);
  if(!Array.isArray(revisionV2.thorHistory)||!revisionV2.finance?.invoice)throw Error('Contenido de revisión incompleto');
  // ESMT 1665: read only after normal dashboard authentication; never persist plaintext.
  try {
    const esmtResponse=await fetch(new URL('esmt-2026-11.enc.json',location.href),{cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(!esmtResponse.ok)throw Error('Archivo ESMT no disponible');
    const esmt=await decryptOperationalEnvelopeV1(await esmtResponse.json(),key);
    if(esmt.kind!=='financial-invoice-esmt-v1'||esmt.schemaVersion!==1||
       esmt.number!=='1665'||esmt.serviceMonth!=='2026-11'||esmt.total!==20068.55||
       !Array.isArray(esmt.lines)||esmt.lines.length!==13||
       Math.round(esmt.lines.reduce((sum,row)=>sum+Number(row.amount),0)*100)!==2006855)
       throw Error('Factura ESMT inválida');
    revisionV2.finance.esmtInvoice=esmt;
  }catch(error){console.warn('No se mostró la factura ESMT: archivo ausente o validación fallida.',error.name);}
  metaDailyV1=null;
  try {
    const meta=await decryptOperationalEnvelopeV1({"version":1,"publicKey":"MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEshs/98pVeduJLzN1whUPPT/2N84N57kTzqehClUv9gvrL+JrKWrxUEgFGOmKTUGuz8ExHwybozzwl15KgudadQ==","ephemeral":"MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEwHn9GQWw1vC+/6N9ILWBnMSCc3YRbP3xP6yQZ07Ai4g0SIr5jqsBWnigIxh/bJYowkRKEVQDZXuGeuwRPxruog==","salt":"tqUMXXcJFtVpJGXPKazmfQ==","iv":"2dlKzfIF/6nkQsJF","ciphertext":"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"},key);
    if(meta.kind==='meta-daily-v1' && Array.isArray(meta.months))metaDailyV1=meta;
  } catch(error){console.warn('Serie diaria de Meta no disponible');}
  revisionSourcesV2=await Promise.all(responses.slice(1).map(r=>r.text()));
  if(revisionSourcesV2.some(s=>s.length<100||s.toLowerCase().includes(String.fromCharCode(60)+'/script')))throw Error('Módulo de revisión inválido');
}
function patchRevisionV2(html,duty=null,staff=null,slaHistory=null) {
  if(!revisionV2||!revisionSourcesV2||!daily65)throw Error('Revisión no cargada');
  validateDailySnapshotV2(daily65);
  const close=String.fromCharCode(60)+'/script>',at=html.lastIndexOf(close);
  if(at<0)throw Error('Estructura de dashboard inválida');
  const json=value=>JSON.stringify(value).replace(/</g,'\\u003c');
  if(tipificationsV1)validateTipificationsV1(tipificationsV1,daily65.date);
  for(const [month,data] of Object.entries(tipificationsHistoryV1)){
    if(month==='2026-11')validateTipificationsV1(data,'2026-11-30');
    else validateMonthlyTipifications(month,data);
  }
  const code='\n'+revisionSourcesV2.join('\n')+'\n;installDashboardUpdateV2('+json(daily65)+','+json(revisionV2)+');installFinancialUpdateV2('+json(revisionV2)+');installOperationalQualityV2('+json(daily65)+');installTipificationsV1('+json(tipificationsV1)+','+json(tipificationsHistoryV1)+','+json({...daily65.equivalentCuts,history:daily65.executiveHistory})+');installInterfaceUpdateV1('+json({...daily65,metaDailyV1})+','+json(duty)+','+json(staff)+','+json(slaHistory)+');show(typeof location!=="undefined" && new URLSearchParams(location.search).get("seccion")==="reincidencias"?"Reincidencias de soporte":currentPage);\n';
  return html.slice(0,at)+code+html.slice(at);
}
