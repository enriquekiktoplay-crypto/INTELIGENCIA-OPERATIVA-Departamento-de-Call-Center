/* Operational intelligence: presentation of the authenticated snapshot only. */
'use strict';
function deriveOperationalInsightsV3(snapshot){
  const valid=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
  const sum=(rows,col)=>rows.length&&rows.every(r=>valid(r[col]))?rows.reduce((n,r)=>n+r[col],0):null;
  const ratio=(a,b)=>valid(a)&&valid(b)&&b>0&&a<=b?100*a/b:null;
  const queues=Array.isArray(snapshot?.q)?snapshot.q:[];
  const channels=['Voz','Mensajería','Correo','Chat'].map(channel=>{
    const rows=queues.filter(r=>r[0]===channel),offered=sum(rows,2),answered=sum(rows,3),abandoned=sum(rows,4),handled=sum(rows,7),handleMs=sum(rows,8),met=sum(rows,9),base=sum(rows,10);
    return {channel,offered,answered,abandoned,abandonPct:ratio(abandoned,offered),slaPct:rows.every(r=>valid(r[9])&&valid(r[10])&&r[9]<=r[10])?ratio(met,base):null,handleSeconds:valid(handleMs)&&valid(handled)&&handled>0?handleMs/handled/1000:null};
  });
  const t=snapshot?.thor||{},alerts=[];
  const add=(title,detail)=>alerts.push({title,detail});
  if(snapshot?.loadStatus==='baseline')add('Respaldo operativo','No se pudo cargar el archivo diario; verifica la fecha del respaldo.');
  if(snapshot?.whatsapp?.reconciled===false)add('WhatsApp diario sin conciliar','Conservar el agregado mensual; no utilizar la serie diaria para comparaciones.');
  const routing=snapshot?.state?.consistency?.routingOverInterval;
  if(Array.isArray(routing)&&routing.length)add('Enrutamiento inconsistente',routing.length+' cuentas con tiempos superiores al intervalo; no inferir asistencia ni desempeño.');
  if(snapshot?.state?.verification?.exactIdMatch!==true)add('Presencia sin verificación completa','Validar los IDs contra el catálogo independiente.');
  if(channels.some(r=>r.offered>0&&r.slaPct===null))add('SLA sin base completa','Consultar numerador y denominador; no imputar faltantes como cero.');
  if(t.coverage?.volumeStatus==='partial'||t.coverage?.outcomesStatus==='partial')add('THOR con cobertura parcial','Consultar la nota de cobertura de la fuente.');
  const support=snapshot?.supportFollowup,repeat=support?.months?.find(r=>r.month===snapshot?.date?.slice(0,7))?.counts;
  if(!support?.date)add('Reincidencias no disponibles','No se pudo verificar el resumen cifrado del Excel.');
  else if(support.date<snapshot.date)add('Reincidencias con fecha propia','Última fecha del Excel: '+support.date+'. No corresponde necesariamente al corte operativo.');
  if(!snapshot?.thorDurationHistory)add('Duración THOR sin histórico disponible','Consultar la sección THOR; no sustituir meses ausentes por cero.');
  const denom=[t.resolvedConfirmed,t.resolvedUnconfirmed,t.transferred,t.failed].every(valid)?t.resolvedConfirmed+t.resolvedUnconfirmed+t.transferred+t.failed:null;
  return {channels,alerts,thor:{total:valid(t.total)?t.total:null,rate:valid(t.rate)&&t.rate<=100?t.rate:null,confirmed:ratio(t.resolvedConfirmed,denom),transferred:valid(t.transferred)?t.transferred:null},
    repeat:Array.isArray(repeat)?{total:repeat[0],closed:repeat[1],open:repeat[2],unknown:repeat[0]-repeat[1]-repeat[2],date:support.date}:null};
}
function renderIntelligenceV3(snapshot,host,page,periodValue,navigate){
  if(!snapshot?.date||!host||host.querySelector('#adminForm42'))return;
  const prior=host.querySelector('#tn-intelligence-v3');
  const executive=page==='Dirección ejecutiva'||String(page).startsWith('Último corte'),thorPage=page==='Thor y Dakso',control=page==='Control de información';
  const month=new Intl.DateTimeFormat('es-VE',{month:'long',timeZone:'UTC'}).format(new Date(snapshot.date.slice(0,7)+'-01T12:00:00Z')).toLowerCase();
  const currentPeriod=periodValue==='annual'||String(periodValue).toLowerCase()===month||String(page).startsWith('Último corte');
  if(!(thorPage||control||executive&&currentPeriod)){prior?.remove();return;}
  const scope=page+'|'+periodValue;
  if(prior?.dataset.scope===scope)return;prior?.remove();
  if(!document.getElementById('tn-intelligence-v3-style')){
    const style=document.createElement('style');style.id='tn-intelligence-v3-style';
    style.textContent='#tn-intelligence-v3{min-width:0;margin-bottom:18px;border-top:3px solid var(--teal,#168b9b)}#tn-intelligence-v3 h3,#tn-intelligence-v3 h4{margin:0 0 10px}#tn-intelligence-v3 p{font-size:12px;line-height:1.5;color:var(--ui1-muted,var(--muted,#718096));margin:6px 0 12px}#tn-intelligence-v3 .iv3-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:12px 0}#tn-intelligence-v3 .iv3-metric{border:1px solid var(--ui1-border,#d2dce5);border-radius:9px;padding:12px;display:grid;gap:6px;min-width:0}#tn-intelligence-v3 .iv3-metric strong{font-size:22px;font-variant-numeric:tabular-nums}#tn-intelligence-v3 small{color:var(--ui1-muted,var(--muted,#718096));font-size:11px}#tn-intelligence-v3 .iv3-scroll{overflow:auto;margin:12px 0}#tn-intelligence-v3 table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}#tn-intelligence-v3 th,#tn-intelligence-v3 td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--ui1-border,#d2dce5);white-space:nowrap}#tn-intelligence-v3 .iv3-alert{padding:8px 10px;border-left:3px solid #d19a45;margin:7px 0;background:var(--ui1-soft,transparent);border-radius:4px}#tn-intelligence-v3 .iv3-alert p{margin:4px 0 0}#tn-intelligence-v3 .iv3-links{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}#tn-intelligence-v3 .iv3-links button{cursor:pointer}#tn-intelligence-v3 .iv3-bar{height:8px;min-width:80px;border-radius:4px;background:var(--ui1-soft,#e7edf3);overflow:hidden}#tn-intelligence-v3 .iv3-bar i{display:block;height:100%;background:var(--teal,#168b9b)}';
    document.head.append(style);
  }
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
  const panel=el('section','card');panel.id='tn-intelligence-v3';panel.dataset.scope=scope;
  const num=v=>Number.isFinite(v)?v.toLocaleString('es-VE',{maximumFractionDigits:0}):'N/D';
  const pct=v=>Number.isFinite(v)?v.toLocaleString('es-VE',{minimumFractionDigits:1,maximumFractionDigits:1})+' %':'N/D';
  const duration=v=>{if(!Number.isFinite(v))return 'N/D';const t=Math.round(v*10);return Math.floor(t/600)+' min '+((t%600)/10).toLocaleString('es-VE',{minimumFractionDigits:1,maximumFractionDigits:1})+' s';};
  const stamp=v=>typeof v==='string'?v.split('-').reverse().join('/'):'N/D';
  const table=(headers,rows)=>{
    const wrap=el('div','iv3-scroll');wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label',headers[0]+' · detalle');
    const t=el('table'),head=el('thead'),tr=el('tr'),body=el('tbody');headers.forEach(h=>{const c=el('th','',h);c.scope='col';tr.append(c)});head.append(tr);
    for(const row of rows){const r=el('tr');row.forEach((v,i)=>{const c=el(i===0?'th':'td');if(i===0)c.scope='row';if(v&&typeof v==='object'&&v.nodeType)c.append(v);else c.textContent=String(v??'N/D');r.append(c)});body.append(r)}
    t.append(head,body);wrap.append(t);return wrap;
  };
  const metric=(grid,label,value,note)=>{const n=el('div','iv3-metric');n.append(el('small','',label),el('strong','',value),el('small','',note));grid.append(n)};
  const info=deriveOperationalInsightsV3(snapshot);
  if(thorPage){
    panel.append(el('h3','','Duración de conversaciones THOR · evolución mensual'),el('p','','Histórico WhatsApp independiente del selector general.'));
    const h=snapshot.thorDurationHistory;
    if(!h?.months?.length)panel.append(el('p','','N/D · histórico cifrado no disponible.'));
    else{
      const rows=h.months,first=rows[0],last=rows.at(-1),grid=el('div','iv3-grid');
      const delta=first.meanSeconds>0&&Number.isFinite(last.meanSeconds)?100*(last.meanSeconds-first.meanSeconds)/first.meanSeconds:null;
      metric(grid,'Primer mes · '+first.month,duration(first.meanSeconds),num(first.conversations)+' conversaciones');
      metric(grid,'Último mes · '+last.month,duration(last.meanSeconds),num(last.conversations)+' conversaciones');
      metric(grid,'Variación del promedio',pct(delta),'No demuestra resolución ni satisfacción por sí sola');panel.append(grid);
      const max=Math.max(1,...rows.map(r=>r.meanSeconds??0));
      const bar=v=>{const n=el('div','iv3-bar');n.setAttribute('aria-hidden','true');if(Number.isFinite(v)){const i=el('i');i.style.width=100*v/max+'%';n.append(i)}return n};
      panel.append(table(['Mes','Conversaciones','Promedio','Evolución','Mediana','P95'],rows.map(r=>[r.month,num(r.conversations),duration(r.meanSeconds),bar(r.meanSeconds),duration(r.medianSeconds),duration(r.p95Seconds)])),el('p','',h.scope+' Fuente: '+h.source+' · consulta '+stamp(h.queriedOn)+' · '+h.timezone+'.'));
      const details=el('details');details.append(el('summary','','Cobertura y limitaciones'));for(const r of rows)details.append(el('p','',r.month+': '+r.coverage));panel.append(details);
    }
  }else{
    panel.append(el('h3','',control?'Estado de fuentes y cobertura':'Inteligencia ejecutiva · último cierre'),el('p','','Corte mensual del '+stamp(snapshot.date.slice(0,7)+'-01')+' al '+stamp(snapshot.date)+' · hora Venezuela. No es el acumulado anual. Genesys y THOR no se suman como clientes únicos.'));
    if(executive){
      const grid=el('div','iv3-grid');
      metric(grid,'Conversaciones THOR',num(info.thor.total),'Volumen de DAKSO; puede incluir vistas previas');
      metric(grid,'Autogestión THOR',pct(info.thor.rate),'Tasa reportada por DAKSO');
      metric(grid,'Resolución confirmada',pct(info.thor.confirmed),'Confirmadas / desenlaces de decisión con desglose');
      metric(grid,'Transferidas THOR',num(info.thor.transferred),'No equivale a clientes únicos en Genesys');
      metric(grid,'Reincidencias registradas',num(info.repeat?.total),'Mes del corte · Excel al '+stamp(info.repeat?.date));
      metric(grid,'Casos abiertos',num(info.repeat?.open),'Sin estado: '+num(info.repeat?.unknown));
      panel.append(grid,el('h4','','Genesys Cloud · indicadores por canal'),table(['Canal','Ofrecidas','Atendidas','SLA','Abandono / ofrecidas','TMO'],info.channels.map(r=>[r.channel,num(r.offered),num(r.answered),pct(r.slaPct),pct(r.abandonPct),duration(r.handleSeconds)])),el('p','','SLA = suma de numeradores / suma de denominadores; TMO = suma de manejo / tramos manejados. N/D significa falta de datos o base evaluable.'));
    }
    panel.append(el('h4','','Alertas y acciones de calidad'));
    if(!info.alerts.length)panel.append(el('p','','Sin incidencias detectadas por estas reglas; no equivale al cumplimiento de metas.'));
    for(const a of info.alerts){const n=el('div','iv3-alert');n.append(el('strong','',a.title),el('p','',a.detail));panel.append(n)}
    const links=el('div','iv3-links');
    for(const [label,target] of [['Detalle Genesys','Genesys Cloud'],['Detalle THOR','Thor y Dakso'],['Reincidencias','Reincidencias de soporte'],['Control de información','Control de información']]){
      if(page===target)continue;const b=el('button','action',label);b.type='button';b.addEventListener('click',()=>navigate(target));links.append(b);
    }
    panel.append(links);
  }
  host.prepend(panel);
}
if(typeof module==='object'&&module.exports)module.exports={deriveOperationalInsightsV3,renderIntelligenceV3};
