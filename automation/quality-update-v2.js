/* Coverage is data, not an inference about attendance or employee performance. */
function installOperationalQualityV2(snapshot) {
  'use strict';
  const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date=String(snapshot.date).split('-').reverse().join('/');
  const state=snapshot.state||{},verification=state.verification||{},quality=state.consistency||{};
  const nonComparable=Array.isArray(quality.routingOverInterval)?quality.routingOverInterval.length:0;
  const issues=[];
  if(snapshot.whatsapp?.reconciled===false)issues.push({brief:'WhatsApp diario: N/D; agregado mensual disponible',detail:'WhatsApp: diferencia de '+snapshot.whatsapp.difference+' conversación(es) entre la suma de consultas diarias y el total mensual. Se usa el total mensual; detalle diario y comparativo diario N/D.'});
  if(nonComparable)issues.push({brief:'Enrutamiento: '+nonComparable+' cuentas con inconsistencias de duración',detail:'Genesys: '+nonComparable+' cuentas tienen tiempos de enrutamiento superiores al intervalo. Son inconsistencias de fuente y no permiten inferir jornada ni desempeño.'});
  if(snapshot.loadStatus==='baseline')issues.unshift({brief:'Carga diaria: respaldo verificado al '+date,detail:'Carga diaria no disponible: se muestra la copia verificada de respaldo al '+date+'.'});
  const panel=()=>card('Validación de fuentes · corte '+date,table(['Control','Resultado'],[
    ['Período','Desde el 01/12/2026 hasta '+date+' inclusive · America/Caracas'],
    ['Colas y agentes','Voz entrante/saliente, mensajería y correo; segundos convertidos a milisegundos una sola vez'],
    ['Presencia y enrutamiento',safe(verification.returnedUsers)+' / '+safe(verification.expectedUsers)+' IDs del catálogo independiente; '+safe(verification.batches)+' lotes'],
    ['Cuentas sin presencia general',safe(quality.withoutGeneral)+' · sin registro, no cero'],
    ['Cuentas sin enrutamiento',safe(quality.withoutRouting)+' · sin registro, no cero'],
    ['Chat',snapshot.coverage?.chat==='verified-empty'?'Consultado por separado; sin registros':safe(snapshot.coverage?.chat)],
    ['WhatsApp diario',snapshot.whatsapp?.reconciled?'Conciliado con el agregado mensual':'N/D · consultas diarias no conciliadas'],
    ['Actualización','Snapshot verificado; el dashboard no consulta los sistemas en vivo']
  ])+issues.map(x=>note(safe(x.detail))).join(''));
  function archiveLegacyReferences(host) {
    if(currentPage!=='Control de información')return;
    const candidates=[...host.querySelectorAll('.card')].filter(el=>{
      if(el.closest('#quality-detail-v2,#quality-notice-v2,#quality-reference-v2'))return false;
      if(el.querySelector(':scope > h3')?.textContent?.trim()!=='Pendientes')return false;
      const headers=[...el.querySelectorAll('thead th')].map(x=>x.textContent.trim());
      // This identifies the original reference table, not a new/current status panel.
      return headers.length===2&&headers[0]==='Área'&&headers[1]==='Información'&&/Noviembre al cierre y voz mensual pre\/post IVR/.test(el.textContent);
    });
    if(!candidates.length)return;
    let archive=document.getElementById('quality-reference-v2');
    if(!archive) {
      archive=document.createElement('details');archive.id='quality-reference-v2';archive.className='card quality-v2-reference';
      const summary=document.createElement('summary');summary.textContent='Archivo de referencia · pendientes históricos';archive.append(summary);
      const explanation=document.createElement('p');explanation.className='quality-v2-reference-note';
      explanation.textContent='Registro conservado de la versión original. La validación del corte actual se presenta arriba; este archivo mantiene el contexto y los pendientes anotados entonces.';
      archive.append(explanation);host.append(archive);
    }
    const oldNotes=[...host.querySelectorAll('.note')].filter(el=>!el.closest('#quality-detail-v2,#quality-notice-v2,#quality-reference-v2')&&el.textContent.trim().startsWith('Actualización manual por versión.'));
    candidates.forEach(el=>archive.append(el));oldNotes.forEach(el=>archive.append(el));
  }
  function renderQuality() {
    const host=document.getElementById('content');if(!host)return;
    const relevant=['Dirección ejecutiva','Thor y Dakso','Rendimiento de agentes','Genesys Cloud','Estados usuarios','Control de información'].includes(currentPage);
    if(relevant&&['Diciembre','annual'].includes(period.value)&&issues.length&&!document.getElementById('quality-notice-v2')) {
      const el=document.createElement('div');el.id='quality-notice-v2';el.setAttribute('role','status');
      el.style.cssText='border:1px solid #d49a3566;border-left:3px solid #d49a35;border-radius:8px;padding:12px 16px;margin:12px 0;background:var(--card);font-size:.83rem;line-height:1.5';
      const brief=issues.slice(0,2).map(x=>safe(x.brief)).join(' · ')+(issues.length>2?' · '+(issues.length-2)+' aviso adicional':'');
      el.innerHTML='<div class="quality-v2-summary"><strong>Calidad de datos · '+safe(date)+'</strong><span class="quality-v2-count">'+issues.length+' '+(issues.length===1?'aviso':'avisos')+'</span></div><p class="quality-v2-impact">'+brief+'</p><details class="quality-v2-details"><summary>Ver incidencias y alcance</summary><ul>'+issues.map(x=>'<li>'+safe(x.detail)+'</li>').join('')+'</ul></details>';
      host.prepend(el);
    }
    if(currentPage==='Control de información'&&!document.getElementById('quality-detail-v2')) {
      const el=document.createElement('section');el.id='quality-detail-v2';el.innerHTML=panel();host.prepend(el);
    }
    archiveLegacyReferences(host);
  }
  if(document.head&&!document.getElementById('quality-update-v2-style')) {
    const style=document.createElement('style');style.id='quality-update-v2-style';
    style.textContent='#quality-notice-v2 .quality-v2-summary{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}#quality-notice-v2 .quality-v2-count{border:1px solid #d49a3566;border-radius:999px;padding:2px 9px;white-space:nowrap;font-size:.75rem;font-weight:650}#quality-notice-v2 .quality-v2-impact{margin:5px 0 7px;line-height:1.5}#quality-notice-v2 .quality-v2-details>summary{cursor:pointer;font-size:.8rem;font-weight:600}#quality-notice-v2 .quality-v2-details ul{padding-left:20px;margin:10px 0 2px}#quality-notice-v2 .quality-v2-details li+li{margin-top:7px}#quality-reference-v2{margin-top:20px}#quality-reference-v2>summary{cursor:pointer;font-size:1rem;font-weight:650;line-height:1.5;list-style-position:inside}#quality-reference-v2>.quality-v2-reference-note{font-size:.83rem;line-height:1.6;color:var(--muted,#63748a)}#quality-reference-v2>.card{margin-top:16px}#quality-notice-v2 summary:focus-visible,#quality-reference-v2>summary:focus-visible{outline:3px solid var(--teal,#237786);outline-offset:4px;border-radius:4px}';
    document.head.append(style);
  }
  const previous=show;
  show=function(name) {
    const result=previous(name);
    renderQuality();
    return result;
  };
  let pending=false;
  period.addEventListener('change',()=>{
    if(pending)return;
    pending=true;
    // Earlier period listeners can replace the content without going through show().
    setTimeout(()=>{pending=false;renderQuality();},0);
  });
}
