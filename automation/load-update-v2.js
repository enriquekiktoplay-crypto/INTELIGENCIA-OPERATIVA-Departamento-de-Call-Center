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
  const code='\n'+revisionSourcesV2.join('\n')+'\n;installDashboardUpdateV2('+json(daily65)+','+json(revisionV2)+');installFinancialUpdateV2('+json(revisionV2)+');installOperationalQualityV2('+json(daily65)+');installTipificationsV1('+json(tipificationsV1)+','+json(tipificationsHistoryV1)+','+json({...daily65.equivalentCuts,history:daily65.executiveHistory})+');installInterfaceUpdateV1('+json(daily65)+','+json(duty)+','+json(staff)+','+json(slaHistory)+');show(typeof location!=="undefined" && new URLSearchParams(location.search).get("seccion")==="reincidencias"?"Reincidencias de soporte":currentPage);\n';
  return html.slice(0,at)+code+html.slice(at);
}
