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
  if(thorPage)renderWhatsappPulseBIV4(panel,snapshot);
  if(control)renderQueueCoverageBIV4(panel,snapshot);
  host.prepend(panel);
}
if(typeof module==='object'&&module.exports)module.exports={deriveOperationalInsightsV3,renderIntelligenceV3};


/* BI v4 — authenticated presentation, derived metrics and in-memory scenarios.
   No production values, login credentials, or additional network calls. */
function departmentBIV4(queue){
  const n=String(queue||'');
  return /corporativ/i.test(n)?'Soporte Corporativo':/admin/i.test(n)?'Administración':/venta|telemerc/i.test(n)?'Ventas y Telemercadeo':/market/i.test(n)?'Marketing':/soporte/i.test(n)?'Soporte':/falla.*campo/i.test(n)?'Falla de Campo':/instalacion/i.test(n)?'Instalaciones':'Otros';
}
function siteBIV4(queue){
  return departmentBIV4(queue)==='Administración'?String(queue).replace(/^.*?admin[_ ](?:mail[_ ])?/i,'').replace(/_/g,' ').trim().replace(/\s+/g,' ')||'Sin sede identificada':'';
}
function selectQueuesBIV4(rows,filters={}){
  return (Array.isArray(rows)?rows:[]).filter(r=>Array.isArray(r)&&r.length>=14&&(!filters.department||departmentBIV4(r[1])===filters.department)&&(!filters.channel||r[0]===filters.channel)&&(!filters.site||siteBIV4(r[1])===filters.site));
}
function metricsBIV4(rows){
  const valid=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
  const sum=c=>rows.length>0&&rows.every(r=>valid(r[c]))?rows.reduce((a,r)=>a+r[c],0):null;
  const rate=(a,b)=>valid(a)&&valid(b)&&b>0&&a<=b?a*100/b:null;
  const offered=sum(2),answered=sum(3),abandoned=sum(4),handled=sum(7),handleMs=sum(8),slaMet=sum(9),slaBase=sum(10);
  const sla=rows.every(r=>valid(r[9])&&valid(r[10])&&r[9]<=r[10])?rate(slaMet,slaBase):null;
  return {offered,answered,abandoned,abandonPct:rate(abandoned,offered),handled,handleSeconds:valid(handleMs)&&valid(handled)&&handled>0?handleMs/handled/1000:null,sla,slaMet,slaBase,queues:rows.length};
}

/* Verified observations, never imputed zeros. Numerators and denominators share the same rows. */
function observedMetricsBIV4(rows){
 const valid=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0,cov={};
 const collect=(key,columns,predicate=()=>true)=>{
   const selected=rows.filter(r=>columns.every(c=>valid(r[c]))&&predicate(r));
   cov[key]={known:selected.length,total:rows.length};
   return columns.map(c=>selected.length?selected.reduce((s,r)=>s+r[c],0):null);
 };
 const [offered]=collect('offered',[2]),[answered]=collect('answered',[3]),[abandoned]=collect('abandoned',[4]);
 const [abCount,abBase]=collect('abandonPct',[4,2],r=>r[4]<=r[2]);
 const [slaMet,slaBase]=collect('sla',[9,10],r=>r[9]<=r[10]);
 const [handled,handleMs]=collect('handleSeconds',[7,8],r=>r[7]>0||r[8]===0);
 const [waitCount,waitMs]=collect('waitSeconds',[5,6],r=>r[5]>0||r[6]===0);
 const [answerMs,answerCount]=collect('asaSeconds',[12,13],r=>r[13]>0||r[12]===0);
 const div=(a,b,k)=>a!==null&&b>0?a/b*k:null;
 return {offered,answered,abandoned,abandonPct:div(abCount,abBase,100),abBase,sla:div(slaMet,slaBase,100),slaMet,slaBase,handled,handleSeconds:div(handleMs,handled,.001),waitCount,waitSeconds:div(waitMs,waitCount,.001),asaSeconds:div(answerMs,answerCount,.001),queues:rows.length,coverage:cov};
}
function coverageNoteBIV4(m,key){
 const c=m.coverage?.[key];if(!c||!c.total)return 'Sin filas en el ámbito';
 if(!c.known)return 'No informado por la fuente · 0/'+c.total+' filas';
 return (c.known<c.total?'Parcial · ':'Cobertura de filas ')+c.known+'/'+c.total;
}
function observedTextBIV4(m,key,format){
 const v=m[key],c=m.coverage?.[key];
 return Number.isFinite(v)?format(v)+(c&&c.known<c.total?'*':''):(c?.known?'Sin base evaluable':'No informado');
}
function renderQueueCoverageBIV4(parent,snapshot){
 const n=biNodeV4,fmt=biFormatsV4(),p=n('section','card');
 p.append(n('h3','','Cobertura de indicadores Genesys · revisión de N/D'),n('p','','Corte '+fmt.stamp(snapshot.date)+' · todas las colas del snapshot. * Parcial: subtotal de filas válidas, no total de la organización. Esta vista tiene alcance independiente.'));
 const rows=Array.isArray(snapshot.q)?snapshot.q:[],data=['Voz','Mensajería','Correo','Chat'].map(ch=>({ch,...observedMetricsBIV4(rows.filter(r=>r[0]===ch))}));
 const fmtValue=(r,k,fn)=>!r.queues&&r.ch==='Chat'&&snapshot.coverage?.chat==='verified-empty'?'Sin registros':observedTextBIV4(r,k,fn);
 p.append(biTableV4(['Canal','Ofrecidas','Atendidas','TME','ASA','TMO','SLA','Abandono / ofrecidas'],data.map(r=>[r.ch,fmtValue(r,'offered',fmt.num),fmtValue(r,'answered',fmt.num),fmtValue(r,'waitSeconds',fmt.dur),fmtValue(r,'asaSeconds',fmt.dur),fmtValue(r,'handleSeconds',fmt.dur),fmtValue(r,'sla',fmt.pct),fmtValue(r,'abandonPct',fmt.pct)])));
 const detail=n('details','bi-detail');
 detail.append(n('summary','','Ver cobertura exacta de cada indicador'),biTableV4(['Canal','Indicador','Cobertura de filas','Base evaluada'],data.flatMap(r=>[['offered','Ofrecidas',r.offered],['answered','Atendidas',r.answered],['waitSeconds','TME',r.waitCount],['handleSeconds','TMO',r.handled],['sla','SLA',r.slaBase],['abandonPct','Abandono',r.abBase]].map(([k,label,base])=>[r.ch,label,coverageNoteBIV4(r,k),fmt.num(base)]))));
 p.append(detail,n('p','','TME usa tWait; ASA usa tAnswered; TMO usa tHandle. El abandono requiere conteo y ofrecidas de las mismas filas. No se calcula por diferencia entre ofrecidas y atendidas.'));
 parent.append(p);
}
function renderWhatsappPulseBIV4(parent,snapshot){
 const pulse=snapshot?.whatsappPulseV1;if(!pulse)return;
 const n=biNodeV4,fmt=biFormatsV4(),card=n('section','card');
 card.append(n('h3','','THOR · WhatsApp: serie observada recuperada'),n('p','','Fuente independiente DAKSO conversations_pulse · '+fmt.stamp(pulse.from)+' al '+fmt.stamp(pulse.to)+' · hora de Venezuela · consulta '+fmt.stamp(pulse.queriedOn)+'. No sustituye el reporte consolidado.'));
 if(pulse.to!==snapshot.date)card.append(n('div','bi-callout','Serie histórica independiente: el corte actual es '+fmt.stamp(snapshot.date)+'. No se usa para completar otro período.'));
 const grid=n('div','bi-grid');
 biKpiV4(grid,'Conversaciones observadas',fmt.num(pulse.total),'Total reconciliado con la propia serie diaria y horaria');
 biKpiV4(grid,'Días observados',pulse.days.length+' / '+pulse.days.length,'Cobertura de días de la consulta');
 biKpiV4(grid,'Horas observadas',pulse.observedHourBuckets+' / '+pulse.expectedHourBuckets,'Un intervalo ausente no se imputa como cero');
 if(pulse.to===snapshot.date&&Number.isFinite(snapshot.whatsapp?.total))biKpiV4(grid,'Diferencia frente al consolidado',fmt.num(pulse.total-snapshot.whatsapp.total),'Pulse menos total WhatsApp; mantener fuentes separadas');
 card.append(grid);
 const hours=n('div','bi-hours'),max=Math.max(1,...pulse.hours.map(r=>r[0])),days=pulse.days.length;
 pulse.hours.forEach(([count,observed],i)=>{
   const cell=n('div','bi-cell');cell.dataset.level=observed?String(Math.max(1,Math.ceil(count/max*5))):'none';
   cell.append(n('small','',String(i).padStart(2,'0')+':00'),n('strong','',observed?fmt.num(count)+(observed<days?'*':''):'N/D'));cell.title='Intervalos observados: '+observed+' de '+days;hours.append(cell);
 });
 card.append(n('h4','','Demanda horaria observada · solo WhatsApp'),hours,n('p','','* Subtotal de horas observadas; falta al menos un intervalo de ese horario. No es TME de Genesys.'));
 const detail=n('details','bi-detail');detail.append(n('summary','','Ver conversaciones por día'),biTableV4(['Día','Conversaciones observadas'],pulse.days.map((v,i)=>[fmt.stamp(pulse.from.slice(0,8)+String(i+1).padStart(2,'0')),fmt.num(v)])));card.append(detail);parent.append(card);
}

function referenceStatusBIV4(value,target){
  if(!Number.isFinite(value)||!Number.isFinite(target)||value<0||value>100||target<0||target>100)return {state:'unknown',gap:null,label:'N/D'};
  const gap=value-target;
  return {state:gap>=0?'good':'below',gap,label:gap>=0?'Cumple referencia':'Por debajo de referencia'};
}
function staffingScenarioBIV4(input){
  const integer=(v,minimum)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=minimum;
  const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
  const {clients,staff,additional,reserve,uplift,demand}=input;
  if(!integer(clients,1)||!integer(staff,1)||!integer(additional,0)||!integer(reserve,0)||!finite(uplift,0,1000)||!Number.isSafeInteger(clients+additional))return null;
  const growth=additional/clients,pressure=growth*(1+uplift/100),minimum=Math.ceil(staff*pressure),extra=minimum+reserve,projected=staff+extra;
  if(!Number.isSafeInteger(projected))return null;
  const addedDemand=integer(demand,0)?Math.round(demand*pressure):null;
  return {growth,pressure,minimum,extra,projected,staffGrowth:extra/staff,clientsProjected:clients+additional,addedDemand,projectedDemand:addedDemand===null?null:demand+addedDemand,staffRatio:projected/(clients+additional)};
}
function demandCalendarBIV4(snapshot,month,metric){
  const known=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!['thor','thorGenesys','message','voice'].includes(metric))return [];
  const current=snapshot?.date?.slice(0,7),historical=snapshot?.executiveHistory?.[month];
  const last=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate();
  const count=month===current?Math.min(last,Number(snapshot.date.slice(8))):last;
  if(!Number.isInteger(count)||count<1)return [];
  const cuts=snapshot?.equivalentCuts;
  const live=cuts?.cutoff===snapshot?.date?cuts?.months?.[month.slice(5)]:null;
  const dayMap=new Map();
  if(month===current){
    if(metric==='thor'&&Array.isArray(snapshot?.thor?.days)&&snapshot.thor.days.length===count){
      snapshot.thor.days.forEach((v,i)=>dayMap.set(month+'-'+String(i+1).padStart(2,'0'),known(v)));
    }else if(['message','voice'].includes(metric)&&Array.isArray(live?.days)&&live.from===month+'-01'&&live.to?.slice(0,7)===month){
      live.days.forEach(d=>dayMap.set(d.date,known(d[metric])));
    }
  }else if(Array.isArray(historical?.days)&&historical.from===month+'-01'){
    historical.days.forEach(d=>{
      // The older Genesys virtual-agent register is not a DAKSO observation.
      dayMap.set(d.date,metric==='thor'&&Object.hasOwn(d,'thorGenesys')?null:known(d[metric]));
    });
  }
  return Array.from({length:last},(_,i)=>{
    const date=month+'-'+String(i+1).padStart(2,'0');
    return {date,day:i+1,weekday:(new Date(date+'T12:00:00Z').getUTCDay()+6)%7,value:i<count?dayMap.get(date)??null:null,future:i>=count};
  });
}
function matchedDemandBIV4(a,b){
  const length=Math.min(a.filter(d=>!d.future).length,b.filter(d=>!d.future).length);
  const rows=Array.from({length},(_,i)=>({day:i+1,left:a[i]?.value??null,right:b[i]?.value??null}));
  const complete=rows.length>0&&rows.every(r=>Number.isFinite(r.left)&&Number.isFinite(r.right));
  const totalLeft=complete?rows.reduce((n,r)=>n+r.left,0):null,totalRight=complete?rows.reduce((n,r)=>n+r.right,0):null;
  return {rows,complete,totalLeft,totalRight,deltaPct:complete&&totalRight>0?(totalLeft-totalRight)*100/totalRight:null};
}
const biV4ScenarioMemory={clients:null,staff:null,additional:null,demand:null,reserve:2,uplift:0};
const biV4Filters={department:'',site:'',channel:'',goalVoice:80,goalMessage:85,goalEmail:85,goalChat:null};
const biV4Demand={month:'',compare:'',metric:'thor',opened:false};
function installBIStyleV4(){
  if(document.getElementById('tn-bi-v4-style'))return;
  const style=document.createElement('style');style.id='tn-bi-v4-style';
  style.textContent=String.raw`
  .ui1-aside{background:linear-gradient(158deg,#0d223c 0%,#142e4b 60%,#10263f 100%)!important;border-right-color:#28415c!important}
  .ui1-aside .ui1-nav-heading{font-size:10px;letter-spacing:1.05px;color:#a9bdd0;margin-top:17px}
  .ui1-aside .ui1-nav-group+.ui1-nav-group{padding-top:5px;border-top:1px solid #ffffff10}
  .ui1-aside nav button{font-size:12.5px;min-height:39px;gap:11px;border-radius:9px}
  .ui1-aside nav button.active,.ui1-aside nav button[aria-current=page]{background:#214766;color:#fff;border-color:#81bde64d}
  .ui1-aside nav button.active:before{background:#8bcafa;width:3px}
  .ui1-aside nav button.active .ui1-icon{color:#a5d7ff;opacity:1}
  main.ui1-main .ui1-header h2{font-weight:760;font-size:clamp(21px,2.5vw,30px);letter-spacing:-.035em}
  main.ui1-main #content>.card{border-radius:15px}
  main.ui1-main #content .kpi strong{font-size:clamp(23px,2.1vw,32px);letter-spacing:-.035em}
  #tn-bi-v4,#tn-exec-voice,#tn-capacity-v4{min-width:0;display:grid;gap:16px;margin:0 0 22px;color:var(--ui1-text);font-variant-numeric:tabular-nums}
  #tn-bi-v4 .card,#tn-exec-voice .card,#tn-capacity-v4 .card{margin:0;min-width:0;padding:19px;border-radius:14px}
  #tn-bi-v4 h3,#tn-exec-voice h3,#tn-capacity-v4 h3{font-size:17px;font-weight:730;letter-spacing:-.025em;margin:0 0 5px}
  #tn-bi-v4 h4,#tn-exec-voice h4,#tn-capacity-v4 h4{font-size:14px;line-height:1.4;margin:0 0 7px;color:var(--ui1-text)}
  #tn-bi-v4 p,#tn-exec-voice p,#tn-capacity-v4 p{font-size:12px;line-height:1.6;color:var(--ui1-muted);margin:6px 0 10px}
  #tn-bi-v4 .bi-hero,#tn-capacity-v4 .bi-hero{padding:23px 25px;border:1px solid #345675;border-radius:16px;background:linear-gradient(115deg,#122b46,#1e4767);color:#fff;display:flex;gap:16px;justify-content:space-between;align-items:center;flex-wrap:wrap}
  #tn-bi-v4 .bi-hero h3,#tn-capacity-v4 .bi-hero h3{color:#fff;font-size:clamp(22px,2.7vw,30px);line-height:1.14;margin:5px 0 9px}
  #tn-bi-v4 .bi-hero p,#tn-capacity-v4 .bi-hero p{color:#c7dbee;margin:0;font-size:13px}
  .bi-eyebrow{font-weight:700;font-size:10px;letter-spacing:1.5px;color:#afd7f5;text-transform:uppercase}
  .bi-stamp{border:1px solid #ffffff35;border-radius:10px;padding:10px 12px;display:grid;gap:4px;min-width:140px}
  .bi-stamp small{font-size:10px;color:#c7dbee}.bi-stamp strong{font-size:18px}
  .bi-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,168px),1fr));gap:11px}
  .bi-kpi{padding:14px 15px;border:1px solid var(--ui1-border);border-radius:11px;background:var(--ui1-surface);min-width:0;display:grid;gap:6px;border-top:3px solid #6898c1}
  .bi-kpi small{font-size:11px;color:var(--ui1-muted);line-height:1.45}
  .bi-kpi strong{font-size:clamp(22px,2.3vw,30px);letter-spacing:-.045em;line-height:1.15;overflow-wrap:anywhere}
  .bi-filterbar{display:flex;gap:10px;flex-wrap:wrap;align-items:end;margin:10px 0 14px}
  .bi-field{display:grid;gap:5px;flex:1;min-width:140px;max-width:100%;font-size:11px;font-weight:650;color:var(--ui1-muted)}
  .bi-field input,.bi-field select{box-sizing:border-box;width:100%;min-height:39px;padding:8px 10px;background:var(--ui1-surface);border:1px solid var(--ui1-border);border-radius:8px;color:var(--ui1-text);font:inherit;font-size:13px}
  .bi-btn{border:1px solid var(--ui1-border);border-radius:8px;background:var(--ui1-soft);padding:9px 12px;min-height:38px;color:var(--ui1-text);font:inherit;font-size:12px;cursor:pointer}
  .bi-btn:hover,.bi-btn:focus-visible{border-color:var(--ui1-accent)}.bi-btn-primary{background:#1b537f;color:#fff;border-color:#1b537f}
  .bi-btn-primary:hover{background:#17466b;color:#fff}
  .bi-links{display:flex;gap:8px;flex-wrap:wrap}
  .bi-two{display:grid;gap:14px;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr)}
  .bi-two>*{min-width:0}
  .bi-channel{display:grid;grid-template-columns:minmax(86px,.8fr) minmax(72px,1fr) minmax(105px,.9fr);gap:8px;align-items:center;border-bottom:1px solid var(--ui1-border);padding:10px 0;font-size:12px}
  .bi-track{position:relative;height:10px;border-radius:4px;background:var(--ui1-soft);overflow:hidden;border:1px solid var(--ui1-border)}
  .bi-track i{display:block;height:100%;background:#5b95bc;border-radius:3px}
  .bi-track i[data-state=good]{background:#16835f}.bi-track i[data-state=below]{background:#b76a15}
  .bi-track b{position:absolute;top:0;bottom:0;width:2px;background:var(--ui1-text)}
  .bi-status{font-size:10px;font-weight:650;line-height:1.45;color:var(--ui1-muted)}
  .bi-status[data-state=good]{color:#087453}.bi-status[data-state=below]{color:#92510b}
  html[data-theme=dark] .bi-status[data-state=good]{color:#7ee7b8}html[data-theme=dark] .bi-status[data-state=below]{color:#ffce87}
  .bi-detail{border-top:1px solid var(--ui1-border);margin:10px 0 0;padding-top:10px}
  .bi-detail summary{font-size:12px;font-weight:700;cursor:pointer;line-height:1.5}
  .bi-tablewrap{overflow:auto;max-width:100%;margin:12px 0}
  .bi-tablewrap table{width:100%;border-collapse:collapse;font-size:12px}
  .bi-tablewrap th,.bi-tablewrap td{white-space:nowrap;padding:8px 9px;text-align:right;border-bottom:1px solid var(--ui1-border)}
  .bi-tablewrap tr>:first-child{text-align:left}
  .bi-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;margin:10px 0;align-items:stretch}
  .bi-cal-label{font-size:10px;color:var(--ui1-muted);text-align:center}
  .bi-cell{min-height:46px;display:grid;align-content:center;gap:3px;justify-items:center;padding:5px 1px;background:var(--ui1-soft);border:1px solid var(--ui1-border);border-radius:6px;min-width:0;font-size:11px;cursor:default}
  .bi-cell strong{font-size:12px}.bi-cell small{font-size:10px;opacity:.9}
  .bi-cell[data-level="1"]{background:#e4f1f9;color:#123b59}.bi-cell[data-level="2"]{background:#b8daed;color:#123b59}.bi-cell[data-level="3"]{background:#76b3d7;color:#0b3450}.bi-cell[data-level="4"]{background:#347eae;color:white}.bi-cell[data-level="5"]{background:#195379;color:white}
  .bi-cell[data-level="none"]{background:transparent;color:var(--ui1-muted);border-style:dashed}
  .bi-hours{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:5px}
  .bi-selected{border:2px solid var(--ui1-accent)!important}
  .bi-alertline{border-left:3px solid #b68036;background:var(--ui1-soft);padding:9px 12px;margin:6px 0;border-radius:5px;line-height:1.5;font-size:12px}
  .bi-alertline strong{display:block;font-size:12px}.bi-alertline p{margin:3px 0!important}
  .bi-compare{display:flex;align-items:flex-end;gap:3px;height:132px;padding:5px 0 0;border-bottom:1px solid var(--ui1-border);overflow:hidden}
  .bi-daypair{flex:1;min-width:0;display:flex;align-items:flex-end;justify-content:center;height:100%;gap:2px}
  .bi-daypair span{flex:1;max-width:11px;background:#286f9f;border-radius:2px 2px 0 0;display:block}
  .bi-daypair span:nth-child(2){background:#94a7bb}
  .bi-daypair span[data-missing=true]{height:0!important;border-top:2px dotted var(--ui1-muted);background:transparent}
  .bi-chart-axis{display:flex;justify-content:space-between;font-size:10px;color:var(--ui1-muted);margin:4px 0}
  .bi-callout{border-left:3px solid #6898c1;padding:10px 12px;background:var(--ui1-soft);font-size:12px;line-height:1.6;border-radius:5px;color:var(--ui1-text)}
  #tn-intelligence-v3 .iv3-metric{border-radius:11px;border-top:3px solid #6898c1}
  #tn-intelligence-v3 .iv3-metric strong{font-size:clamp(23px,2.2vw,31px);letter-spacing:-.04em}
  #tn-intelligence-v3 .iv3-bar i{background:#347eae}
  @media(max-width:1150px){.bi-two{grid-template-columns:1fr}.bi-hours{grid-template-columns:repeat(8,minmax(0,1fr))}}
  @media(max-width:600px){#tn-bi-v4 .card,#tn-exec-voice .card,#tn-capacity-v4 .card{padding:13px}.bi-filterbar{gap:7px}.bi-field{min-width:min(130px,100%)}.bi-hours{grid-template-columns:repeat(6,minmax(0,1fr))}.bi-cell{min-height:40px}.bi-cell strong{font-size:10px}.bi-cell small{font-size:9px}.bi-channel{grid-template-columns:78px minmax(40px,1fr) 95px}}
  @media print{#tn-bi-v4,#tn-exec-voice,#tn-capacity-v4{gap:9px}.bi-hero{background:none!important;color:#17283c!important;border-color:#536b80!important}.bi-hero h3,.bi-hero p,.bi-eyebrow,.bi-stamp small{color:#17283c!important}.bi-links,.bi-btn{display:none!important}.bi-grid,.bi-cal,.bi-hours,.bi-channel{break-inside:avoid}.bi-two{display:block}.bi-two>.card{margin:10px 0!important}.bi-cell,.bi-daypair span,.bi-track i{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
  `;
  document.head.append(style);
}
function biNodeV4(tag,cls,text){
  const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;
}
function biFormatsV4(){
  const num=v=>Number.isFinite(v)?v.toLocaleString('es-VE',{maximumFractionDigits:0}):'N/D';
  const pct=v=>Number.isFinite(v)?v.toLocaleString('es-VE',{minimumFractionDigits:1,maximumFractionDigits:1})+' %':'N/D';
  const dur=v=>{if(!Number.isFinite(v))return 'N/D';const t=Math.round(v);return Math.floor(t/60)+' min '+t%60+' s';};
  return {num,pct,dur,stamp:v=>typeof v==='string'?v.split('-').reverse().join('/'):'N/D'};
}
function biKpiV4(grid,label,value,note){
  const n=biNodeV4('div','bi-kpi');n.append(biNodeV4('small','',label),biNodeV4('strong','',value),biNodeV4('small','',note));grid.append(n);
}
function biFieldV4(parent,label,id,options,value,type='select'){
  const wrap=biNodeV4('label','bi-field',label),n=biNodeV4(type==='select'?'select':'input');n.id=id;wrap.htmlFor=id;
  if(type==='select'){for(const [v,name] of options){const opt=biNodeV4('option','',name);opt.value=v;n.append(opt);}}
  else{n.type=type;n.min='0';n.step='1';n.inputMode='decimal';}
  n.value=value??'';wrap.append(n);parent.append(wrap);return n;
}
function biBtnV4(label,onClick,primary=false){
  const n=biNodeV4('button','bi-btn'+(primary?' bi-btn-primary':''),label);n.type='button';n.addEventListener('click',onClick);return n;
}
function biTableV4(headers,rows){
  const wrap=biNodeV4('div','bi-tablewrap');wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label',headers[0]+' · detalle');
  const table=biNodeV4('table'),head=biNodeV4('thead'),tr=biNodeV4('tr'),body=biNodeV4('tbody');
  headers.forEach(v=>{const th=biNodeV4('th','',v);th.scope='col';tr.append(th)});head.append(tr);
  rows.forEach(row=>{const r=biNodeV4('tr');row.forEach((v,i)=>{const c=biNodeV4(i?'td':'th','',v??'N/D');if(!i)c.scope='row';r.append(c)});body.append(r)});
  table.append(head,body);wrap.append(table);return wrap;
}
function renderDemandBIV4(parent,snapshot,periodValue){
  const n=biNodeV4,fmt=biFormatsV4(),detail=n('details','card'),summary=n('summary','','Demanda y comparativa histórica'),wrap=n('div');
  detail.append(summary,n('p','','Explora el calendario de demanda y compara días equivalentes. Los perfiles por día y hora son independientes; no se presupone un cruce día × hora.'),wrap);parent.append(detail);
  let initialized=false;
  function initialize(){
    if(initialized)return;initialized=true;
    const current=snapshot.date.slice(0,7),months=Object.keys(snapshot.executiveHistory||{}).filter(v=>/^\d{4}-(0[1-9]|1[0-2])$/.test(v));
    if(!months.includes(current))months.push(current);months.sort().reverse();
    const monthName=v=>new Intl.DateTimeFormat('es-VE',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(v+'-01T12:00:00Z'));
    const labels=months.map(m=>[m,monthName(m)]),choices=n('div','bi-filterbar'),view=n('div');wrap.append(choices,view);
    const selected=months.find(m=>monthName(m).split(' de ')[0].toLowerCase()===String(periodValue).toLowerCase());
    const picker=biFieldV4(choices,'Mes analizado','bi-demand-month',labels,selected||biV4Demand.month||current);
    if(!picker.value)picker.value=current;
    const compare=biFieldV4(choices,'Comparar con','bi-demand-compare',[['','Sin comparación'],...labels],biV4Demand.month?biV4Demand.compare:months.find(m=>m<picker.value)||'');
    const metric=biFieldV4(choices,'Indicador','bi-demand-metric',[['thor','THOR · DAKSO'],['thorGenesys','THOR · Genesys histórico'],['message','Soporte · mensajería ofrecida'],['voice','Soporte · llamadas ofrecidas']],biV4Demand.metric);
    const reset=biBtnV4('Restablecer',()=>{picker.value=current;compare.value=months.find(m=>m<current)||'';metric.value='thor';draw()});choices.append(reset);
    function heatCell(day,value,max){
      const cell=n('div','bi-cell');cell.dataset.level=Number.isFinite(value)?String(Math.max(1,Math.ceil(value/Math.max(max,1)*5))):'none';
      cell.append(n('small','',day),n('strong','',fmt.num(value)));cell.title=day+' · '+fmt.num(value);return cell;
    }
    function draw(){
      biV4Demand.month=picker.value;biV4Demand.compare=compare.value;biV4Demand.metric=metric.value;
      view.replaceChildren();
      const a=demandCalendarBIV4(snapshot,picker.value,metric.value),b=compare.value&&compare.value!==picker.value?demandCalendarBIV4(snapshot,compare.value,metric.value):[];
      const max=Math.max(1,...a.map(r=>r.value??0),...b.map(r=>r.value??0));
      const actual=a.filter(r=>!r.future),known=actual.filter(r=>r.value!==null);
      const grid=n('div','bi-grid');biKpiV4(grid,'Cobertura diaria',known.length+' / '+actual.length,'Días con datos / días del período');
      const peak=known.slice().sort((x,y)=>y.value-x.value)[0];
      biKpiV4(grid,'Mayor demanda diaria',fmt.num(peak?.value),peak?fmt.stamp(peak.date):'Sin observaciones');
      const aggregate=known.length===actual.length&&actual.length?known.reduce((s,r)=>s+r.value,0):null;
      biKpiV4(grid,'Total del período',fmt.num(aggregate),'N/D si falta algún día');
      view.append(grid);
      const split=n('div','bi-two'),calendar=n('div','card'),hours=n('div','card');
      calendar.append(n('h4','','Calendario de demanda · '+monthName(picker.value)),n('p','','Intensidad relativa a los valores observados. N/D = falta de datos; — = día aún fuera del corte.'));
      const cal=n('div','bi-cal');
      for(const label of ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'])cal.append(n('span','bi-cal-label',label));
      for(let i=0;i<(a[0]?.weekday??0);i++)cal.append(n('span'));
      for(const day of a){const cell=heatCell(String(day.day),day.value,max);if(day.future){cell.lastChild.textContent='—';cell.title=fmt.stamp(day.date)+' · fuera del corte'}else{cell.title=fmt.stamp(day.date)+' · '+fmt.num(day.value)}cal.append(cell);}
      calendar.append(cal);
      hours.append(n('h4','','Perfil horario · THOR'),n('p','','Hora de Venezuela · agregado independiente del último corte operativo.'));
      const hourly=Array.isArray(snapshot.thor?.hour)?new Map(snapshot.thor.hour):new Map();
      const hrMax=Math.max(1,...Array.from(hourly.values()).filter(x=>typeof x==='number'&&Number.isFinite(x)&&x>=0));
      const hr=n('div','bi-hours');
      for(let i=0;i<24;i++){const key=String(i).padStart(2,'0')+':00',v=hourly.get(key);hr.append(heatCell(key,typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null,hrMax))}
      hours.append(hr,n('p','','El perfil horario no cambia al elegir un mes anterior ni un indicador de Genesys. No representa un mapa conjunto por día de semana y hora.'));
      split.append(calendar,hours);view.append(split);
      if(b.length){
        const result=matchedDemandBIV4(a,b),comparison=n('div','card');
        comparison.append(n('h4','','Comparación de días equivalentes · 1 a '+result.rows.length),n('p','',monthName(picker.value)+' (azul) vs '+monthName(compare.value)+' (gris). Solo se calcula una variación total si ambos rangos tienen cobertura completa.'));
        const stats=n('div','bi-grid');biKpiV4(stats,'Mes seleccionado',fmt.num(result.totalLeft),monthName(picker.value));biKpiV4(stats,'Mes de comparación',fmt.num(result.totalRight),monthName(compare.value));biKpiV4(stats,'Variación',fmt.pct(result.deltaPct),'Días equivalentes');comparison.append(stats);
        const chart=n('div','bi-compare');chart.setAttribute('role','img');chart.setAttribute('aria-label','Barras diarias de los dos meses; valores exactos en la tabla');
        const peakVal=Math.max(1,...result.rows.flatMap(r=>[r.left??0,r.right??0]));
        for(const r of result.rows){const pair=n('div','bi-daypair');pair.title='Día '+r.day+' · '+fmt.num(r.left)+' / '+fmt.num(r.right);
          for(const v of [r.left,r.right]){const bar=n('span');bar.dataset.missing=String(v===null);bar.style.height=v===null?'0%':Math.max(v===0?0:1,100*v/peakVal)+'%';pair.append(bar)}
          chart.append(pair);
        }
        const axis=n('div','bi-chart-axis');axis.append(n('span','','Día 1'),n('span','','Día '+result.rows.length));
        const exact=n('details','bi-detail');exact.append(n('summary','','Consultar cifras por día'),biTableV4(['Día',monthName(picker.value),monthName(compare.value)],result.rows.map(r=>[r.day,fmt.num(r.left),fmt.num(r.right)])));
        comparison.append(chart,axis,exact);view.append(comparison);
      }else if(compare.value===picker.value)view.append(n('p','','Elige dos meses distintos para comparar.'));
    }
    [picker,compare,metric].forEach(c=>c.addEventListener('change',draw));draw();
  }
  detail.addEventListener('toggle',()=>{biV4Demand.opened=detail.open;if(detail.open)initialize()});if(biV4Demand.opened){detail.open=true;initialize();}
}
function renderCapacityBIV4(host,snapshot,staff){
  const n=biNodeV4,fmt=biFormatsV4(),section=n('section');section.id='tn-capacity-v4';
  const hero=n('div','bi-hero'),intro=n('div');intro.append(n('div','bi-eyebrow','Planificación de capacidad'),n('h3','','Dimensionamiento de Soporte'),n('p','','Simula crecimiento de clientes, demanda y refuerzo de agentes.'));hero.append(intro);
  const card=n('div','card');card.append(n('h3','','Simulador de crecimiento'),n('p','','Escenario editable; no altera la plantilla, los datos operativos ni las automatizaciones.'));
  const form=n('div','bi-filterbar'),results=n('div','bi-grid'),message=n('p');message.setAttribute('aria-live','polite');
  const directory=staff?.supportDirectory;
  const agents=(directory?.rows||[]).filter(r=>/\bnivel\s*[12]\b/i.test(r[1]));
  const accounts=staff?.rows?.filter(r=>/^soporte(?: técnico| tecnico)?$/i.test(r[1])&&/^agente$/i.test(r[3])).length;
  const roster=(directory?agents.length:accounts)||null;
  const current=snapshot.date.slice(0,7),months=Object.keys(snapshot.executiveHistory||{}).filter(m=>m<current).sort().reverse();
  const prior=months.map(m=>({month:m,part:snapshot.executiveHistory[m]})).find(r=>[r.part?.support?.voice?.offered,r.part?.support?.message?.offered].every(Number.isSafeInteger));
  const historyDemand=prior?prior.part.support.voice.offered+prior.part.support.message.offered:null;
  if(biV4ScenarioMemory.source!==(directory||staff)){biV4ScenarioMemory.source=directory||staff;biV4ScenarioMemory.staff=roster;}
  if(biV4ScenarioMemory.staff===null&&roster>0)biV4ScenarioMemory.staff=roster;
  if(biV4ScenarioMemory.demand===null&&historyDemand!==null)biV4ScenarioMemory.demand=historyDemand;
  const fields=[['clients','Clientes activos actuales'],['staff','Agentes operativos (N1 y N2)'],['additional','Clientes adicionales'],['demand','Demanda mensual de referencia'],['uplift','Incremento de demanda de nuevos clientes (%)'],['reserve','Agentes de refuerzo']];
  const inputs={};
  for(const [key,label] of fields){const c=biFieldV4(form,label,'bi-capacity-'+key,[],biV4ScenarioMemory[key],'number');inputs[key]=c;if(key==='clients'||key==='staff')c.min='1';if(key==='uplift')c.step='1';}
  const info=n('p','',[
    !directory&&accounts?'Directorio de Soporte no disponible. Se sugieren '+fmt.num(accounts)+' cuentas de agentes de Genesys al '+fmt.stamp(staff.date.slice(0,10))+'. Confirma cuántas personas están disponibles.':roster>0?'Plantilla de Soporte al '+fmt.stamp(directory.date)+' · '+fmt.num(directory.rows.length)+' personas. La base del simulador incluye '+fmt.num(roster)+' agentes de Nivel 1 y Nivel 2. Ajusta la disponibilidad según el turno.':'Completa la cantidad de agentes operativos. No hay una plantilla por nivel disponible.',
    prior?'Demanda sugerida: voz + mensajería de Soporte del cierre '+prior.month+'; correo no incluido. Se puede sustituir por una base oficial.':'Demanda mensual: completar manualmente si se desea proyectar interacciones.',
    'Cartera: introduce la cifra oficial de clientes activos. Los dos agentes de refuerzo iniciales son una hipótesis editable.'
  ].join(' '));
  const explain=n('div','bi-callout');
  function draw(){
    for(const [key,c] of Object.entries(inputs)){const value=c.value.trim();biV4ScenarioMemory[key]=value===''?null:Number(value);}
    results.replaceChildren();const r=staffingScenarioBIV4(biV4ScenarioMemory);
    if(!r){message.textContent='Ingresa una base positiva de clientes y agentes, los nuevos clientes y los supuestos válidos. La demanda es opcional.';explain.textContent='Fórmula: agentes mínimos = redondeo hacia arriba de agentes actuales × crecimiento de cartera × factor de demanda. Se suma el refuerzo elegido.';return;}
    message.textContent='Proyección proporcional de planificación; no es una garantía de SLA ni un cálculo de Erlang C.';
    biKpiV4(results,'Cartera proyectada',fmt.num(r.clientsProjected),'Crecimiento: '+fmt.pct(r.growth*100));
    biKpiV4(results,'Agentes mínimos','+'+fmt.num(r.minimum),'Crecimiento y presión adicional');
    biKpiV4(results,'Agentes recomendados','+'+fmt.num(r.extra),'Incluye el refuerzo definido');
    biKpiV4(results,'Plantilla proyectada',fmt.num(r.projected),'Crecimiento: '+fmt.pct(r.staffGrowth*100));
    biKpiV4(results,'Interacciones adicionales',fmt.num(r.addedDemand),'Sobre la demanda mensual introducida');
    biKpiV4(results,'Demanda proyectada',fmt.num(r.projectedDemand),'Interacciones mensuales estimadas');
    explain.textContent='Justificación: el crecimiento de clientes es '+fmt.pct(r.growth*100)+'. Con la presión adicional elegida, se estima '+fmt.pct(r.pressure*100)+' de demanda incremental. El dimensionamiento proporcional requiere '+fmt.num(r.minimum)+' agentes; con el refuerzo definido, el escenario total es de '+fmt.num(r.extra)+' incorporaciones. Validar disponibilidad por turnos, concurrencia, TMO y ocupación antes de aprobar.';
  }
  Object.values(inputs).forEach(c=>c.addEventListener('input',draw));
  const actions=n('div','bi-links');actions.append(biBtnV4('Restablecer escenario',()=>{Object.assign(biV4ScenarioMemory,{clients:null,staff:roster>0?roster:null,additional:null,demand:historyDemand,reserve:2,uplift:0});for(const [k,c] of Object.entries(inputs))c.value=biV4ScenarioMemory[k]??'';draw()}));
  card.append(form,info,actions,message,results,explain);section.append(hero,card);renderVoicePlanningV1(section,snapshot);
  const people=host.querySelector('#tn-people');
  if(people)people.after(section);
  else host.prepend(section);
  draw();
}
function renderExecutiveBIV4(host,snapshot,periodValue,navigate){
  const n=biNodeV4,fmt=biFormatsV4(),section=n('section');section.id='tn-bi-v4';section.dataset.scope=String(periodValue);
  const hero=n('div','bi-hero'),intro=n('div'),stamp=n('div','bi-stamp');
  intro.append(n('div','bi-eyebrow','Thundernet · Inteligencia operativa'),n('h3','','Panorama del Contact Center'),n('p','','Decisiones de servicio, demanda y automatización en una vista.'));
  stamp.append(n('small','','Último corte disponible'),n('strong','',fmt.stamp(snapshot.date)),n('small','',snapshot.loadStatus==='baseline'?'Respaldo · verificar vigencia':'Datos de cierre · hora Venezuela'));hero.append(intro,stamp);section.append(hero);
  const nav=n('div','bi-links');for(const [label,target] of [['Operación por cola','Genesys Cloud'],['SLA por departamento','Departamentos'],['THOR y automatización','Thor y Dakso'],['Reincidencias','Reincidencias de soporte'],['Dimensionar personal','Personal']])nav.append(biBtnV4(label,()=>navigate(target),target==='Personal'));
  function appendExecutiveLinks(){
    renderWhatsappPulseBIV4(section,snapshot);
    section.append(nav);
  }
  if(periodValue==='latest')section.append(nav);
  const current=snapshot.date.slice(0,7),month=new Intl.DateTimeFormat('es-VE',{month:'long',timeZone:'UTC'}).format(new Date(current+'-01T12:00:00Z')).toLowerCase();
  const isCurrent=periodValue==='annual'||String(periodValue).toLowerCase()===month||periodValue==='latest';
  if(!isCurrent){
    appendExecutiveLinks();
    section.append(n('div','bi-callout','Estás consultando un mes histórico. Los indicadores del último cierre no sustituyen los del período seleccionado. Usa la comparación diaria y las métricas históricas existentes.'));
    renderDemandBIV4(section,snapshot,periodValue);host.prepend(section);return;
  }
  const overview=n('div','card');overview.append(n('h3','','Servicio humano · corte mensual'),n('p','','Del '+fmt.stamp(current+'-01')+' al '+fmt.stamp(snapshot.date)+'. Los filtros de esta tarjeta no modifican las otras secciones ni el selector global.'));
  const rows=Array.isArray(snapshot.q)?snapshot.q:[],areas=[...new Set(rows.map(r=>departmentBIV4(r[1])))].sort((a,b)=>a.localeCompare(b,'es')),filters=n('div','bi-filterbar');
  const dept=biFieldV4(filters,'Departamento','bi-executive-dept',[['','Todos los departamentos'],...areas.map(a=>[a,a])],biV4Filters.department);
  const sites=biFieldV4(filters,'Sede de administración','bi-executive-site',[['','Todas las sedes']],biV4Filters.site);
  const channel=biFieldV4(filters,'Canal','bi-executive-channel',[['','Todos los canales'],...['Voz','Mensajería','Correo','Chat'].map(a=>[a,a])],biV4Filters.channel);
  filters.append(biBtnV4('Limpiar filtros',()=>{dept.value=channel.value='';fillSites();draw()}));
  const values=n('div','bi-grid'),split=n('div','bi-two'),sla=n('div','card'),volume=n('div','card');
  const goals=n('details','bi-detail'),goalFields=n('div','bi-filterbar');goals.append(n('summary','','Editar metas de referencia del semáforo'),n('p','','Referencias de planificación editables. No sustituyen las metas configuradas de cada cola en Genesys. Deja en blanco una meta no aplicable.'),goalFields);
  const names=[['Voz','goalVoice'],['Mensajería','goalMessage'],['Correo','goalEmail'],['Chat','goalChat']],goalInputs={};
  for(const [name,key] of names){const g=biFieldV4(goalFields,name,'bi-ref-'+key,[],biV4Filters[key],'number');g.max='100';goalInputs[key]=g;}
  const slaBody=n('div'),volBody=n('div');
  sla.append(n('h4','','Nivel de servicio por canal'),n('p','','SLA ponderado por base evaluable de las colas filtradas.'),slaBody,goals);
  volume.append(n('h4','','Demanda ofrecida por canal'),n('p','','Comparación de volumen entre canales. La barra de mayor longitud corresponde al canal con más ofrecidas.'),volBody);
  split.append(sla,volume);
  const table=n('details','bi-detail'),tableBody=n('div');table.append(n('summary','','Ver bases, tiempos y tasas exactas'),tableBody);
  overview.append(filters,values,split,table);section.append(overview);
  if(periodValue!=='latest')appendExecutiveLinks();
  function fillSites(){
    const saved=sites.value||biV4Filters.site;sites.replaceChildren();
    const options=dept.value==='Administración'?[...new Set(rows.filter(r=>departmentBIV4(r[1])==='Administración').map(r=>siteBIV4(r[1])))].sort((a,b)=>a.localeCompare(b,'es')):[];
    for(const v of ['',...options]){const opt=n('option','',v||'Todas las sedes');opt.value=v;sites.append(opt);}
    sites.disabled=dept.value!=='Administración';sites.value=options.includes(saved)?saved:'';
  }
  function draw(){
    Object.assign(biV4Filters,{department:dept.value,site:sites.value,channel:channel.value});
    for(const [key,input] of Object.entries(goalInputs)){const v=input.value.trim();biV4Filters[key]=v===''?null:Number(v);}
    const filtered=selectQueuesBIV4(rows,biV4Filters),m=observedMetricsBIV4(filtered);
    values.replaceChildren();
    const value=(key,fn)=>observedTextBIV4(m,key,fn),note=key=>coverageNoteBIV4(m,key);
    biKpiV4(values,'Ofrecidas a las colas',value('offered',fmt.num),m.queues+' filas de canal y cola · '+note('offered'));
    biKpiV4(values,'Atendidas',value('answered',fmt.num),note('answered'));
    biKpiV4(values,'SLA ponderado',value('sla',fmt.pct),fmt.num(m.slaMet)+' / '+fmt.num(m.slaBase)+' evaluadas · '+note('sla'));
    biKpiV4(values,'Abandono / ofrecidas',value('abandonPct',fmt.pct),note('abandonPct')+' · solo filas con ambos conteos');
    biKpiV4(values,'TME',value('waitSeconds',fmt.dur),note('waitSeconds')+' · tWait');
    biKpiV4(values,'TMO de manejo',value('handleSeconds',fmt.dur),note('handleSeconds')+' · tHandle');
    slaBody.replaceChildren();volBody.replaceChildren();tableBody.replaceChildren();
    const data=names.filter(([name])=>!channel.value||channel.value===name).map(([name,key])=>({name,key,...observedMetricsBIV4(filtered.filter(r=>r[0]===name))}));
    const max=Math.max(1,...data.map(r=>r.offered??0));
    for(const r of data){
      const item=n('div','bi-channel'),track=n('div','bi-track'),mark=n('i'),status=r.coverage.sla.known<r.coverage.sla.total?{state:'unknown',gap:null,label:'Cobertura parcial'}:referenceStatusBIV4(r.sla,biV4Filters[r.key]);
      if(Number.isFinite(r.sla)){mark.style.width=Math.max(0,Math.min(100,r.sla))+'%';mark.dataset.state=status.state;track.append(mark)}
      const target=biV4Filters[r.key];if(Number.isFinite(target)&&target>=0&&target<=100){const b=n('b');b.style.left=Math.min(99.7,target)+'%';track.append(b)}
      const label=n('div','bi-status',!r.queues&&r.name==='Chat'&&snapshot.coverage?.chat==='verified-empty'?'Sin registros':observedTextBIV4(r,'sla',fmt.pct)+' · '+status.label);label.dataset.state=status.state;label.title=status.gap===null?'Sin base evaluable o referencia válida':status.gap.toFixed(1)+' puntos porcentuales vs referencia';
      item.append(n('strong','',r.name),track,label);slaBody.append(item);
      const v=n('div','bi-channel'),vt=n('div','bi-track'),bar=n('i');if(Number.isFinite(r.offered)){bar.style.width=100*r.offered/max+'%';vt.append(bar)}v.append(n('strong','',r.name),vt,n('strong','',!r.queues&&r.name==='Chat'&&snapshot.coverage?.chat==='verified-empty'?'Sin registros':observedTextBIV4(r,'offered',fmt.num)));volBody.append(v);
    }
    const v=(r,k,fn)=>!r.queues&&r.name==='Chat'&&snapshot.coverage?.chat==='verified-empty'?'Sin registros':observedTextBIV4(r,k,fn);
    tableBody.append(biTableV4(['Canal','Ofrecidas','Atendidas','Abandono','SLA','Base SLA','TME','ASA','TMO'],data.map(r=>[r.name,v(r,'offered',fmt.num),v(r,'answered',fmt.num),v(r,'abandonPct',fmt.pct),v(r,'sla',fmt.pct),fmt.num(r.slaMet)+' / '+fmt.num(r.slaBase),v(r,'waitSeconds',fmt.dur),v(r,'asaSeconds',fmt.dur),v(r,'handleSeconds',fmt.dur)])),n('p','','* Cobertura parcial: subtotal o promedio de filas observadas, nunca estimación del total. Un semáforo parcial no acredita cumplimiento.'));
  }
  fillSites();dept.addEventListener('change',()=>{biV4Filters.site='';sites.value='';fillSites();draw()});sites.addEventListener('change',draw);channel.addEventListener('change',draw);Object.values(goalInputs).forEach(c=>c.addEventListener('input',draw));draw();
  const insights=deriveOperationalInsightsV3(snapshot),secondary=n('div','card'),grid=n('div','bi-grid');
  secondary.append(n('h3','','Automatización y experiencia del cliente'),n('p','','Indicadores independientes de THOR y del Excel de reincidencias; no dependen del filtro de colas. No se suman como clientes únicos.'));
  biKpiV4(grid,'Conversaciones THOR',fmt.num(insights.thor.total),'Volumen reportado por DAKSO');
  biKpiV4(grid,'Autogestión',fmt.pct(insights.thor.rate),'Tasa informada por DAKSO');
  biKpiV4(grid,'Resolución confirmada',fmt.pct(insights.thor.confirmed),'Denominador: desenlaces de decisión conocidos');
  biKpiV4(grid,'Transferidas',fmt.num(insights.thor.transferred),'No son clientes únicos');
  biKpiV4(grid,'Reincidencias del mes',fmt.num(insights.repeat?.total),'Excel al '+fmt.stamp(insights.repeat?.date));
  biKpiV4(grid,'Reincidencias abiertas',fmt.num(insights.repeat?.open),'Sin estado: '+fmt.num(insights.repeat?.unknown));secondary.append(grid);section.append(secondary);
  const alert=n('div','card');alert.append(n('h3','','Control de calidad de datos'),n('p','','Advertencias basadas en la cobertura de las fuentes, no en juicios sobre los agentes.'));
  if(!insights.alerts.length)alert.append(n('p','','No se detectaron advertencias con estas reglas.'));
  for(const a of insights.alerts){const line=n('div','bi-alertline');line.append(n('strong','',a.title),n('p','',a.detail));alert.append(line)}
  alert.append(biBtnV4('Abrir control de información',()=>navigate('Control de información')));section.append(alert);
  if(periodValue==='latest')renderVoicePlanningV1(section,snapshot);
  if(periodValue==='latest')renderWhatsappPulseBIV4(section,snapshot);
  renderDemandBIV4(section,snapshot,periodValue);
  if(periodValue!=='latest'){
    const tail=n('section');tail.id='tn-exec-voice';
    renderVoicePlanningV1(tail,snapshot);
    host.append(tail);
  }
  host.prepend(section);
}

/* Erlang C: planning model for an isolated inbound voice queue, not a routing command. */
function erlangVoiceStatsV1(load,aht,agents,threshold){
 if(!Number.isFinite(load)||load<0||!Number.isFinite(aht)||aht<=0||!Number.isSafeInteger(agents)||agents<1||agents>500||agents<=load||!Number.isFinite(threshold)||threshold<0)return null;
 let b=1;for(let k=1;k<=agents;k++)b=load*b/(k+load*b);
 const rho=load/agents,c=b/(1-rho+rho*b),asa=c*aht/(agents-load);
 return {occupancy:rho,delayProbability:c,asa,sla:1-c*Math.exp(-(agents-load)*threshold/aht)};
}
function erlangVoicePlanV1(p){
 const {offered,interval,aht,asaGoal,threshold,slaGoal,occupancy,shrinkage}=p,valid=(x,min,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
 if(!Number.isSafeInteger(offered)||offered<0||offered>100000||![15,30,60].includes(interval)||!valid(aht,1,7200)||!valid(asaGoal,1,3600)||!valid(threshold,1,3600)||!valid(slaGoal,1,99.99)||!valid(occupancy,1,99)||!valid(shrinkage,0,80))return null;
 const load=offered*aht/(interval*60);
 if(!offered)return {load:0,net:0,scheduled:0,asa:null,sla:null,occupancy:0};
 for(let net=Math.max(1,Math.floor(load)+1);net<=500;net++){
  const s=erlangVoiceStatsV1(load,aht,net,threshold);
  if(s&&s.asa<=asaGoal&&s.sla>=slaGoal/100&&s.occupancy<=occupancy/100)return {load,net,scheduled:Math.ceil(net/(1-shrinkage/100)),...s};
 }
 return null;
}
function voiceAlertV1(asa,oldest){
 const known=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
 const vals=[asa,oldest].filter(known),partial=vals.length<2;
 if(!vals.length)return {level:'No evaluado',action:'Introducir las lecturas reales de Genesys.',partial:true};
 const max=Math.max(...vals);
 if(max>45)return {level:'Rojo',action:'Activar contingencia de voz y verificar impacto en mensajería.',partial};
 if(max>30)return {level:'Naranja',action:'Solicitar un refuerzo disponible y revisar llamadas pendientes.',partial};
 if(max>20)return {level:'Amarillo',action:'Validar agentes elegibles, estados, pausas y ocupación.',partial};
 return {level:partial?'Verificación parcial':'Verde',action:partial?'Confirmar la métrica que falta antes de declarar normalidad.':'Mantener cobertura y revisar cada intervalo.',partial};
}
function voiceRowV1(row){
 const avg=(sum,n)=>Number.isFinite(sum)&&Number.isFinite(n)&&n>0?sum/n:null;
 return {offered:row[2],answered:row[3],asa:avg(row[4],row[3]),tme:avg(row[6],row[5]),abandoned:row[7],sla:avg(row[8],row[9])===null?null:100*row[8]/row[9],max:row[10]};
}
const voicePlanMemoryV1={interval:30,offered:null,aht:null,asaGoal:20,threshold:20,slaGoal:80,occupancy:85,shrinkage:25,effective:null,recentASA:null,oldest:null};
function renderVoicePlanningV1(parent,snapshot){
 const n=biNodeV4,fmt=biFormatsV4(),panel=n('section','card');panel.id='tn-voice-planning-v1';
 const sec=v=>Number.isFinite(v)?v.toLocaleString('es-VE',{maximumFractionDigits:1})+' s':'N/D',clock=v=>String(Math.floor(v/60)).padStart(2,'0')+':'+String(v%60).padStart(2,'0');
 panel.append(n('h3','','Dimensionamiento y eficiencia operativa · Voz Soporte'),n('p','','Objetivo propuesto: ASA de 20 s. Alcance exclusivo VOZ_Soporte, canal Voz; no se mezclan las colas de gestión saliente. La vista no modifica turnos ni reglas de Genesys.'));
 const current=Array.isArray(snapshot.q)?snapshot.q.find(r=>r[0]==='Voz'&&r[1]==='VOZ_Soporte'):null;
 const avg=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&b>0?a/b/1000:null;
 const asa=current?avg(current[12],current[13]):null,wait=current?avg(current[6],current[5]):null;
 const grid=n('div','bi-grid');
 biKpiV4(grid,'ASA del corte',sec(asa),'Cola VOZ_Soporte · '+fmt.stamp(snapshot.date));
 biKpiV4(grid,'Meta propuesta','20 s',Number.isFinite(asa)?'Reducción pendiente: '+fmt.pct(Math.max(0,100*(asa-20)/Math.max(asa,1))):'Sin base de respuesta');
 biKpiV4(grid,'TME del corte',sec(wait),'Espera tWait, no solo contestadas');
 biKpiV4(grid,'SLA informado',current&&Number.isFinite(current[9])&&current[10]>0&&current[9]<=current[10]?fmt.pct(100*current[9]/current[10]):'N/D','Umbral real de Genesys no verificado');
 panel.append(grid);
 const p=snapshot.voicePlanningV1;
 let select=null;
 if(p){
  const historical=n('details','bi-detail');historical.open=true;
  historical.append(n('summary','','Diagnóstico histórico: '+fmt.stamp(p.fromDate)+' al '+fmt.stamp(p.toDate)),n('p','','16 jornadas del cierre consultado, conciliadas con el total mensual en ofrecidas, contestadas, esperas y base de SLA. Bloques de 4 horas en dos jornadas seleccionadas por ASA alto; detalle de 30 minutos solo en la franja de mayor ASA de cada jornada. No representa todos los horarios del mes.'));
  const tableRows=(rows,width)=>rows.map(r=>{
   const x=voiceRowV1(r),day=fmt.stamp(p.fromDate.slice(0,8)+String(r[0]).padStart(2,'0')),label=width===1440?day:day+' · '+clock(r[1])+'–'+clock(r[1]+width);
   return [label,fmt.num(x.offered),fmt.num(x.answered),sec(x.asa),sec(x.tme),fmt.pct(x.sla),sec(x.max),fmt.num(x.abandoned)];
  });
  const headers=['Fecha y franja','Ofrecidas','Atendidas','ASA','TME','SLA','Espera máx.','Abandono'];
  historical.append(n('h4','','Evolución diaria'),biTableV4(headers,tableRows(p.daily,1440)),n('h4','','Jornadas críticas · bloques de 4 h'),biTableV4(headers,tableRows(p.blocks,240)),n('h4','','Franjas seleccionadas · 30 min'),biTableV4(headers,tableRows(p.halfHours,30)),n('p','','N/D = métrica ausente o sin base. SLA mostrado según umbral configurado en Genesys, no necesariamente 80/20. Los eventos de ofrecidas y atendidas pueden pertenecer a ventanas distintas; no restarlos para inferir abandonos. El máximo de espera es histórico, no una llamada actualmente en cola.'));
  panel.append(historical);
 }
 const model=n('div','card'),form=n('div','bi-filterbar'),result=n('div','bi-grid'),notice=n('p');
 model.append(n('h4','','Simulador Erlang C · cobertura simultánea'),n('p','','Supuestos editables: llegadas y tiempos de servicio aleatorios, cola estable, agentes dedicados, sin abandono. Se requiere TMO entrante validado. El TMO de cola mixto no debe usarse como TMO entrante oficial. 25 % de merma y 85 % de ocupación son hipótesis iniciales, no mediciones.'));
 const items=p?.halfHours.filter(r=>Number.isSafeInteger(r[2]))||[];
 if(items.length){
  const options=items.map((r,i)=>[String(i),fmt.stamp(p.fromDate.slice(0,8)+String(r[0]).padStart(2,'0'))+' · '+clock(r[1])+'–'+clock(r[1]+30)+' · '+r[2]+' ofrecidas']);
  const maxIndex=items.reduce((m,r,i)=>r[2]>items[m][2]?i:m,0);
  if(voicePlanMemoryV1.offered===null){voicePlanMemoryV1.offered=items[maxIndex][2];voicePlanMemoryV1.interval=30;}
  select=biFieldV4(form,'Franja observada (opcional)','bi-voice-sample',[['','Entrada manual'],...options],'');
 }
 const fields=[['offered','Llamadas ofrecidas en intervalo'],['aht','TMO entrante (segundos)'],['asaGoal','Meta ASA (s)'],['threshold','Umbral SLA (s)'],['slaGoal','Meta SLA (%)'],['occupancy','Ocupación máxima (%)'],['shrinkage','Merma planificada (%)'],['effective','Agentes efectivos disponibles (opcional)']];
 const inputs={interval:biFieldV4(form,'Intervalo (min)','bi-voice-interval',[[15,'15'],[30,'30'],[60,'60']],String(voicePlanMemoryV1.interval))};
 for(const [key,label] of fields){inputs[key]=biFieldV4(form,label,'bi-voice-'+key,[],voicePlanMemoryV1[key],'number');if(['aht','shrinkage','occupancy','slaGoal'].includes(key))inputs[key].step='0.1';}
 const draw=()=>{
  for(const [k,c] of Object.entries(inputs))voicePlanMemoryV1[k]=String(c.value).trim()===''?null:Number(c.value);
  const r=erlangVoicePlanV1(voicePlanMemoryV1);result.replaceChildren();
  if(!r){notice.textContent='Completa llamadas y TMO entrante válidos para calcular; los demás parámetros se pueden ajustar. Si la carga supera la capacidad del modelo, usa una franja menor.';return;}
  notice.textContent='Escenario teórico; no es una garantía de SLA ni autorización para reasignar personal.';
  biKpiV4(result,'Carga (Erlangs)',r.load.toFixed(2),'Ofrecidas × TMO / segundos del intervalo');
  biKpiV4(result,'Agentes efectivos mínimos',fmt.num(r.net),'Simultáneos dedicados a voz');
  biKpiV4(result,'Agentes programados',fmt.num(r.scheduled),'Con merma definida');
  biKpiV4(result,'ASA estimado',sec(r.asa),'Objetivo '+voicePlanMemoryV1.asaGoal+' s');
  biKpiV4(result,'SLA estimado',fmt.pct(r.sla===null?null:r.sla*100),'Dentro de '+voicePlanMemoryV1.threshold+' s');
  biKpiV4(result,'Ocupación estimada',fmt.pct(r.occupancy*100),'En la capacidad efectiva calculada');
  const effective=voicePlanMemoryV1.effective;
  biKpiV4(result,'Déficit efectivo',Number.isSafeInteger(effective)&&effective>=0?fmt.num(Math.max(0,r.net-effective)):'Pendiente','Introduce agentes disponibles de la misma franja');
 };
 if(select)select.addEventListener('change',()=>{if(select.value==='')return;const r=items[Number(select.value)];if(!r)return;inputs.interval.value='30';inputs.offered.value=r[2];draw();});
 Object.entries(inputs).forEach(([k,c])=>{const handle=()=>{if(select&&['offered','interval'].includes(k))select.value='';draw();};c.addEventListener('input',handle);c.addEventListener('change',handle);});
 const actions=n('div','bi-links');actions.append(biBtnV4('Usar TMO ilustrativo de 220 s',()=>{inputs.aht.value=220;draw();}));model.append(form,actions,notice,result);panel.append(model);draw();
 const live=n('div','card'),lf=n('div','bi-filterbar'),status=n('p','bi-callout');status.setAttribute('aria-live','polite');
 live.append(n('h4','','Semáforo de intervención del supervisor'),n('p','','Lectura manual de Genesys en tiempo real: ASA de los últimos 15 minutos y mayor espera activa. Esta tarjeta no consulta en vivo ni envía alertas automáticas. El peor valor determina la intervención propuesta.'));
 const recent=biFieldV4(lf,'ASA últimos 15 min (s)','bi-voice-recentASA',[],voicePlanMemoryV1.recentASA,'number'),oldest=biFieldV4(lf,'Mayor espera activa (s)','bi-voice-oldest',[],voicePlanMemoryV1.oldest,'number');
 const update=()=>{const val=c=>String(c.value).trim()===''?null:Number(c.value);voicePlanMemoryV1.recentASA=val(recent);voicePlanMemoryV1.oldest=val(oldest);const a=voiceAlertV1(voicePlanMemoryV1.recentASA,voicePlanMemoryV1.oldest);status.textContent=a.level+(a.partial?' · lectura incompleta':'')+' · '+a.action;};
 recent.addEventListener('input',update);oldest.addEventListener('input',update);
 live.append(lf,status,biTableV4(['Umbral propuesto','Intervención'],[['Hasta 20 s','Mantener cobertura'],['>20–30 s','Revisar disponibilidad y pausas'],['>30–45 s','Evaluar refuerzo de voz'],['>45 s','Contingencia y control del impacto en otros canales']]),n('p','','Seguimiento semanal propuesto: 40 s → 30 s → 25 s → 20 s. Escalonar descansos, revisar transferencias y validar resolución/reincidencia. No reducir TMO a costa de calidad. No cambiar turnos hasta contrastar dotación real, ocupación y carga de todos los canales.'));
 panel.append(live);parent.append(panel);update();
}

function renderIntelligenceBIV4(snapshot,host,page,periodValue,navigate,staff){
  if(!snapshot?.date||!host||host.querySelector('#adminForm42'))return false;
  installBIStyleV4();
  const executive=page==='Dirección ejecutiva'||String(page).startsWith('Último corte'),capacity=page==='Personal'||page==='Personal de Soporte';
  const old=host.querySelector('#tn-bi-v4'),sim=host.querySelector('#tn-capacity-v4');
  const tail=host.querySelector('#tn-exec-voice');
  if(!executive)tail?.remove();
  if(!executive)old?.remove();if(!capacity)sim?.remove();
  if(capacity){if(!sim)renderCapacityBIV4(host,snapshot,staff);return true;}
  if(!executive){
    const current=String(periodValue).toLowerCase()===new Intl.DateTimeFormat('es-VE',{month:'long',timeZone:'UTC'}).format(new Date(snapshot.date.slice(0,7)+'-01T12:00:00Z')).toLowerCase()||periodValue==='annual';
    if(page==='Genesys Cloud'&&current){const coverage=host.querySelector('#tn-bi-v4-coverage');if(!coverage){const panel=biNodeV4('section');panel.id='tn-bi-v4-coverage';renderQueueCoverageBIV4(panel,snapshot);renderVoicePlanningV1(panel,snapshot);host.prepend(panel);}}
    else host.querySelector('#tn-bi-v4-coverage')?.remove();
    return false;
  }
  const scope=String(page).startsWith('Último corte')?'latest':String(periodValue);
  const cuts=page==='Dirección ejecutiva'?host.querySelector('#equivalent-cuts'):null;
  if(old?.dataset.scope!==scope){
    tail?.remove();old?.remove();
    renderExecutiveBIV4(host,snapshot,scope,navigate);
  }else if(tail&&tail!==host.lastElementChild)host.append(tail);
  if(page==='Dirección ejecutiva'){
    const bi=host.querySelector('#tn-bi-v4');
    if(bi&&host.children[0]!==bi)host.prepend(bi);
    // Keep the existing chart and its selected filters directly below the panorama.
    if(bi&&cuts&&bi.children[1]!==cuts)bi.insertBefore(cuts,bi.children[1]||null);
  }
  return true;
}
if(typeof module==='object'&&module.exports)Object.assign(module.exports,{erlangVoiceStatsV1,erlangVoicePlanV1,voiceAlertV1,voiceRowV1,renderVoicePlanningV1,observedMetricsBIV4,coverageNoteBIV4,observedTextBIV4,departmentBIV4,siteBIV4,selectQueuesBIV4,metricsBIV4,referenceStatusBIV4,staffingScenarioBIV4,demandCalendarBIV4,matchedDemandBIV4,renderIntelligenceBIV4});
