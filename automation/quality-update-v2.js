/* Coverage is data, not an inference about attendance or employee performance. */
function installOperationalQualityV2(snapshot) {
  'use strict';
  const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const date=String(snapshot.date).split('-').reverse().join('/');
  const state=snapshot.state||{},verification=state.verification||{},quality=state.consistency||{};
  const nonComparable=Array.isArray(quality.routingOverInterval)?quality.routingOverInterval.length:0;
  const issues=[];
  if(snapshot.whatsapp?.reconciled===false)issues.push('WhatsApp: diferencia de '+snapshot.whatsapp.difference+' conversación(es) entre la suma de consultas diarias y el total mensual. Se usa el total mensual; detalle diario y comparativo diario N/D.');
  if(nonComparable)issues.push('Genesys: '+nonComparable+' cuentas tienen tiempos de enrutamiento superiores al intervalo. Son inconsistencias de fuente y no permiten inferir jornada ni desempeño.');
  if(snapshot.loadStatus==='baseline')issues.unshift('Carga diaria no disponible: se muestra la copia verificada de respaldo al '+date+'.');
  const panel=()=>card('Validación de fuentes · corte '+date,table(['Control','Resultado'],[
    ['Período','Desde el 01/12/2026 hasta '+date+' inclusive · America/Caracas'],
    ['Colas y agentes','Voz entrante/saliente, mensajería y correo; segundos convertidos a milisegundos una sola vez'],
    ['Presencia y enrutamiento',safe(verification.returnedUsers)+' / '+safe(verification.expectedUsers)+' IDs del catálogo independiente; '+safe(verification.batches)+' lotes'],
    ['Cuentas sin presencia general',safe(quality.withoutGeneral)+' · sin registro, no cero'],
    ['Cuentas sin enrutamiento',safe(quality.withoutRouting)+' · sin registro, no cero'],
    ['Chat',snapshot.coverage?.chat==='verified-empty'?'Consultado por separado; sin registros':safe(snapshot.coverage?.chat)],
    ['WhatsApp diario',snapshot.whatsapp?.reconciled?'Conciliado con el agregado mensual':'N/D · consultas diarias no conciliadas'],
    ['Actualización','Snapshot verificado; el dashboard no consulta los sistemas en vivo']
  ])+issues.map(x=>note(safe(x))).join(''));
  function renderQuality() {
    const host=document.getElementById('content');if(!host)return;
    const relevant=['Dirección ejecutiva','Thor y Dakso','Rendimiento de agentes','Genesys Cloud','Estados usuarios','Control de información'].includes(currentPage);
    if(relevant&&['Diciembre','annual'].includes(period.value)&&issues.length&&!document.getElementById('quality-notice-v2')) {
      const el=document.createElement('div');el.id='quality-notice-v2';el.setAttribute('role','status');
      el.style.cssText='border:1px solid #d49a35;border-left:4px solid #d49a35;border-radius:8px;padding:12px 16px;margin:12px 0;background:var(--card);font-size:.83rem;line-height:1.5';
      el.innerHTML='<strong>Calidad de datos · '+safe(date)+'</strong><ul>'+issues.map(x=>'<li>'+safe(x)+'</li>').join('')+'</ul>';
      host.prepend(el);
    }
    if(currentPage==='Control de información'&&!document.getElementById('quality-detail-v2')) {
      const el=document.createElement('section');el.id='quality-detail-v2';el.innerHTML=panel();host.prepend(el);
    }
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
