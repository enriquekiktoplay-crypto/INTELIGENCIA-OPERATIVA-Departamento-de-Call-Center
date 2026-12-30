/* Presentation and navigation only. Operational values and credentials stay encrypted. */
function showCurrentMonthV1(host,page,period,snapshot,node){
 const data=snapshot.nextPeriodV1;
 if(!data||period!=='annual'||host.querySelector('#adminForm42,#tn-current-period'))return;
 const {op,tips,presence}=data,el=node('section','card'),num=v=>Number.isFinite(v)?v.toLocaleString('es-VE',{maximumFractionDigits:2}):'N/D';
 const stamp=d=>d.split('-').reverse().join('/');
 el.id='tn-current-period';
 el.append(node('h3','','Mes en curso · '+stamp(op.date.slice(0,8)+'01')+' al '+stamp(op.date)));
 const list=(heading,columns,rows)=>{
  const details=node('details','');details.open=rows.length<=35;
  details.append(node('summary','',heading+' · '+rows.length+' registros'));
  const box=node('div','');box.style.cssText='overflow:auto;max-height:420px';
  const table=node('table','');
  for(const [i,row] of [columns,...rows].entries()){
   const tr=node('tr','');row.forEach(v=>tr.append(node(i?'td':'th','',typeof v==='string'?v:num(v))));table.append(tr);
  }
  box.append(table);details.append(box);el.append(details);
 };
 const avg=(a,b)=>Number.isFinite(a)&&b>0?a/b:null;
 if(['Dirección ejecutiva','Thor y Dakso','Control de información','WhatsApp','Último corte'].includes(page)){
  el.append(node('p','','THOR · '+num(op.thor.total)+' conversaciones · '+num(op.thor.resolved)+' resueltas · '+num(op.thor.transferred)+' transferidas · WhatsApp '+num(op.whatsapp.total)));
  list('Conversaciones',['Día','THOR','WhatsApp conciliado'],op.thor.days.map((v,i)=>[i+1,v,op.whatsappDaily?.[i]]));
 }else if(['Genesys Cloud','Departamentos'].includes(page)){
  list('Colas del mes',['Canal','Cola','Ofrecidas','Atendidas','Abandonos','SLA %','TMO (s)'],op.q.map(r=>[r[0],r[1],r[2],r[3],r[4],Number.isFinite(r[9])?avg(100*r[9],r[10]):null,avg(r[8],r[7]*1000)]));
 }else if(page==='Estados usuarios'){
  const select=node('select','');select.setAttribute('aria-label','Día de presencia');el.append(select);
  presence.days.forEach(d=>select.add(new Option(stamp(d.date),d.date)));
  select.value=op.date;select.onchange=()=>{
   el.querySelector('details')?.remove();
   list('Estados por jornada',['Agente','Dimensión','Estado','Minutos'],presence.days.find(d=>d.date===select.value).rows.flatMap(r=>r[2].map(([kind,state,ms])=>[r[1],kind==='P'?'Presencia':'Enrutamiento',state,ms/60000])));
  };select.onchange();
 }else if(page==='Rendimiento de agentes'){
  list('Agentes',['Nombre','Canal','Atendidas','Transferencias','Salientes'],op.agents.map(r=>[r[1],r[2],r[3],r[6],r[7]]));
 }else if(page==='Tipificaciones'){
  for(const key of ['genesys','thor'])list(key.toUpperCase(),['Motivo','Cola','Conteo'],tips[key].mtd.rows.map(r=>[r.name||r.id,r.queue||'—',r.count]));
 }else return;
 el.append(node('p','','Las vistas históricas de 2026 se conservan por separado.'));host.prepend(el);
}

function reviewCardsV1(scope,page,period,review,node){
 if(!review)return;
 const titles=review.records.filter(b=>b.pages.includes(page)&&(period==='annual'||b.months.includes(period)));
 if(!titles.length)return;
 const group=node('div','tn-documents');
 group.append(node('strong','','Outlook y SharePoint · revisión del '+review.date.split('-').reverse().join('/')));
 titles.forEach((b,index)=>{
  const pane=node('details','tn-report');
  pane.open=index===0&&page!=='Control de información';
  pane.append(node('summary','',b.title));
  const box=node('div','tn-scroll'),table=node('table',''),head=node('thead',''),body=node('tbody',''),tr=node('tr','');
  table.setAttribute('aria-label',b.title);
  for(const name of b.columns){const cell=node('th','',name);cell.setAttribute('scope','col');tr.append(cell)}
  head.append(tr);
  const max=Math.max(1,...b.rows.map(row=>row[b.chart]||0));
  b.rows.forEach(row=>{
   const line=node('tr','');
   row.forEach((x,i)=>{
    const money=b.columns[i].endsWith('USD');
    const td=node('td','',typeof x==='number'?x.toLocaleString('es-VE',{minimumFractionDigits:money?2:0,maximumFractionDigits:2}):x);
    if(i===b.chart){
     const meter=node('div','tn-measure'),fill=node('div','');
     fill.style.width=100*x/max+'%';meter.setAttribute('aria-hidden','true');meter.append(fill);td.append(meter);
    }
    line.append(td);
   });
   body.append(line);
  });
  table.append(head,body);box.append(table);pane.append(box,node('p','',b.note));group.append(pane);
 });
 scope.append(group);
}
function sectionDatesV1(snapshot,duty,staff){
 const stamp=d=>/^\d{4}-\d\d-\d\d/.test(d||'')?d.slice(0,10).split('-').reverse().join('/'):'Sin corte comprobado';
 const today=stamp(snapshot.date),live=snapshot.sectionCoverageV1,meta=snapshot.metaDailyV1?.months?.filter(m=>m.days?.length).slice().sort((a,b)=>b.month-a.month)[0];
 const metaText=meta?(meta.start+meta.days.length-1)+'/'+String(meta.month).padStart(2,'0')+'/2026'+(meta.partial?' · último día parcial':''):'Sin serie disponible';
 const operational=(snapshot.loadStatus==='baseline'?'Respaldo · ':'Cierre operativo · ')+today;
 const projects=[snapshot.incidentFollowup?.date,snapshot.newsV1?.date].filter(Boolean).sort().at(-1);
 const notes={
 'Dirección ejecutiva':operational+' · Comparativa por cola '+stamp(live?.date)+' · Pulse '+stamp(snapshot.whatsappPulseV1?.to),
 'Genesys Cloud':operational+' · Colas y canales',
 'Departamentos':operational+' · SLA ponderado por cola',
 'Clientes y sedes':'Clientes activos · referencia del 01/12/2026. Pendiente una nueva base por sede.',
 'Thor y Dakso':operational+' · WhatsApp Pulse '+stamp(snapshot.whatsappPulseV1?.to)+(snapshot.whatsapp?.reconciled===false?' · Serie del informe mensual sin conciliar':''),
 'Tipificaciones':'Último informe del mes · '+stamp(snapshot.tipsDateV1),
 'Odoo':'Histórico hasta noviembre de 2026. Pendiente el extracto de diciembre.',
 'WhatsApp':'Último registro de Meta · '+metaText+' · Pulse de THOR · '+stamp(live?.pulse?.to)+' · Fuentes distintas',
 'Personal':'Inventario Genesys · '+stamp(staff?.date)+' · Plantilla interna · '+stamp(staff?.supportDirectory?.date),
 'Rendimiento de agentes':operational+' · Rendimiento acumulado',
 'Estados usuarios':operational+' · Presencia y enrutamiento · '+(snapshot.state?.consistency?.routingOverInterval?.length??'N/D')+' discrepancias de duración',
 'Guardias y horarios':duty?.january?'Calendario hasta enero de 2027':duty?.days?.length?'Última jornada · '+stamp(duty.days.at(-1).date):'Calendario sin verificar',
 'Reincidencias de soporte':'Último contacto en SharePoint · '+stamp(snapshot.supportFollowup?.date),
 'Gestión financiera':'Corte propio por factura. Las previsiones pendientes de conciliación no se suman como facturas.',
 'Impacto evolutivos':'Estudios por iniciativa. Consultar el período de cada medición.',
 'Incidentes y proyectos':'Última novedad documentada · '+stamp(projects),
 'Gestión regulatoria':'Corte por informe regulatorio. Sin cierre diario automático.',
 'Control de información':operational+' · Cobertura por fuente'
 };
 const review=snapshot.reviewV1;
 const deliveries=review?.records.find(b=>b.pages.includes('Dirección ejecutiva')&&b.columns.includes('Entrega prevista'));
 if(deliveries){
  for(const [key,i] of [['Odoo',0],['Clientes y sedes',1]]){
   const item=deliveries.rows[i];
   if(item)notes[key]=item[1]+' · Entrega prevista '+item[2];
  }
 }
 if(review)notes['Gestión regulatoria']='Informes de atención disponibles para revisión. El cierre depende de las fuentes pendientes.';
 return notes;
}
function mountDatesV1(host,page,period,snapshot,duty,staff,node){
 if(!snapshot||!host||host.querySelector('#adminForm42'))return;
 const notes=sectionDatesV1(snapshot,duty,staff),text=notes[page];
 if(!text)return;
 const live=snapshot.sectionCoverageV1;
 let scope=host.querySelector('#tn-source-dates');
 const identity=JSON.stringify([page,period,text,snapshot.reviewV1?.date]);
 if(scope?.dataset?.cut===identity)return;
 scope?.remove();
 scope=node('div','ui1-view-context');scope.id='tn-source-dates';scope.dataset.cut=identity;
 scope.append(node('div','',text));
 reviewCardsV1(scope,page,period,snapshot.reviewV1,node);
 if(snapshot.missingPeriodV1)scope.append(node('div','','No se pudo verificar el corte de '+snapshot.missingPeriodV1+'. Se conserva el histórico.'));
 if(snapshot.nextPeriodV1&&period!=='annual')scope.append(node('div','','El último mes está en Acumulado disponible.'));
 if(page==='Control de información'){
  const section=node('details','');section.open=true;
  section.append(node('summary','','Fechas disponibles por sección'));
  for(const [title,note] of Object.entries(notes)){
   const row=node('p','');row.append(node('strong','',title+' · '),node('span','',note));section.append(row);
  }
  scope.append(section);
 }
 const selected=period==='annual'||period==='Diciembre';
 const f=snapshot.expenseV1;
 if(selected&&page==='Gestión financiera'&&f){
  const usd=n=>n.toLocaleString('es-VE',{style:'currency',currency:'USD'});
  scope.append(node('p','',f.provider+' · Proyección de diciembre al '+f.date.split('-').reverse().join('/')+' · '+f.reference+' · Consumo '+usd(f.usage)+' + comisión '+usd(f.fee)+' = '+usd(f.total)+'. Estimación sujeta a factura definitiva.'));
 }
 if(live&&['WhatsApp','Thor y Dakso','Dirección ejecutiva','Genesys Cloud','Departamentos','Control de información'].includes(page)&&(period==='annual'||(period==='Diciembre'&&live.date.startsWith('2026-12'))||!live.date.startsWith('2026-12'))){
  const item=node('details',''),wa=page==='WhatsApp'||page==='Thor y Dakso';
  item.append(node('summary','',wa?'Consultar conversaciones observadas de THOR por día · DAKSO Pulse':'Consultar ofertas de Genesys por día, canal, departamento y sede'));
  item.addEventListener('toggle',()=>{
   if(!item.open||item.querySelector('table'))return;
   const months=Object.keys(live.reports).sort(),current=months[1],previous=months[0],num=x=>Number.isFinite(x)?x.toLocaleString('es-VE'):'N/D';
   const choices=(label,options)=>{
    const el=node('select','');el.setAttribute('aria-label',label);
    for(const [id,title] of options)el.add(new Option(title,id));
    const box=node('label','',label+' ');box.append(el);item.append(box);return el;
   };
   const groups=wa?null:liveChannelsV1(live.reports);
   const channel=wa?null:choices('Canal',[['all','Todos'],['message','Mensajería'],['voice','Voz'],['email','Correo']]);
   const area=wa?null:choices('Área',[['all','Todas'],['support','Soporte'],['sales','Ventas'],['corporate','Soporte corporativo'],['admin','Administración'],['other','Otras colas']]);
   const sites=wa?null:choices('Sede',[['all','Todas'],...Array.from(new Set(months.flatMap(m=>Object.keys(groups.sites[m])))).sort().map(k=>[k,k])]);
   const wrap=node('div','');wrap.style.overflow='auto';item.append(wrap);
   const draw=()=>{
    if(sites)sites.parentElement.hidden=area.value!=='admin';
    wrap.replaceChildren();
    const table=node('table',''),tr=(a,tag='td')=>{const r=node('tr','');for(const t of a)r.append(node(tag,'',t));table.append(r);return r};
    const vector=m=>{
     if(wa)return live.pulse.days;
     const bySite=area.value==='admin'&&sites.value!=='all';
     const series=bySite?Object.entries(groups.sites[m][sites.value]||{}).filter(([c])=>channel.value==='all'||channel.value===c).map(([,a])=>a):
      Object.entries(groups.months[m]).filter(([c])=>channel.value==='all'||channel.value===c).flatMap(([,o])=>Object.entries(o).filter(([g])=>area.value==='all'||area.value===g).map(([,a])=>a));
     return Array.from({length:live.reports[m].length},(_,i)=>series.length?series.reduce((n,v)=>n+v[i],0):null);
    };
    const a=vector(current),b=wa?[]:vector(previous),peak=Math.max(1,...a.filter(Number.isFinite));
    const sum=v=>v.length&&v.every(Number.isFinite)?v.reduce((x,y)=>x+y,0):null;
    wrap.append(node('p','',wa?'Conversaciones de WhatsApp en DAKSO. No representan mensajes facturados por Meta.':'Ofertas por cola. Las transferencias pueden sumar varias ofertas. Mensajería incluye todos los canales de mensaje. Sin serie se muestra N/D.'));
    tr(['Día',current,...(wa?[]:[previous]),'Volumen actual'],'th');
    a.forEach((v,i)=>{const r=tr([String(i+1),num(v),...(wa?[]:[num(b[i])]),'']);if(Number.isFinite(v)){const bar=node('div','');bar.style.cssText='background:#119b90;height:9px;border-radius:3px;width:'+100*v/peak+'%';r.lastChild.append(bar)}});
    tr(['Total',num(sum(a)),...(wa?[]:[num(sum(b))]),''],'th');wrap.append(table);
   };
   for(const el of [channel,area,sites])if(el)el.onchange=draw;
   draw();
  });
  scope.append(item);
 }
 host.prepend(scope);
}

function installInterfaceUpdateV1(snapshot,duty=null,staff=null,slaHistory=null) {
  if (document.getElementById('interface-update-v1-style')) return;
  const refreshedStaff=snapshot?.sectionCoverageV1?.staff;
  if(refreshedStaff&&(!staff?.date||Date.parse(refreshedStaff.date)>Date.parse(staff.date))){
    staff={...staff,...refreshedStaff,unavailable:false};
  }
  const host = document.getElementById('content');
  const menu = document.getElementById('nav');
  const aside = document.querySelector('aside');
  const main = document.querySelector('main');
  const header = main && main.querySelector('header');
  const periodControl = document.getElementById('period');
  if (!host || !menu || !aside || !header || !periodControl) return;

  const style = document.createElement('style');
  style.id = 'interface-update-v1-style';
  style.textContent = `
  #tn-repeat{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;min-width:0;color:var(--ui1-text);font-size:13px;font-variant-numeric:tabular-nums}
  #tn-repeat .card{margin:0;min-width:0}#tn-repeat h3{margin:0 0 12px}
  #tn-repeat .rp-top{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px}
  #tn-repeat select{max-width:100%;margin-left:8px;padding:8px;background:var(--ui1-surface);color:inherit;border:1px solid var(--ui1-border);border-radius:7px}
  #tn-repeat small,#tn-repeat p{color:var(--ui1-muted);font-size:12px;line-height:1.55;margin:0}
  #tn-repeat .rp-stats,#tn-repeat .rp-pair{display:grid;gap:14px;grid-template-columns:repeat(4,minmax(0,1fr))}
  #tn-repeat .rp-pair{grid-template-columns:1fr 1fr}
  #tn-repeat .rp-gap{display:grid;gap:4px;padding:12px;background:var(--ui1-soft);border-radius:8px}
  #tn-repeat .rp-gap strong{font-size:20px}#tn-repeat .rp-stats+p{margin-top:12px}
  #tn-repeat .rp-stat{display:grid;gap:6px;align-content:start;padding:16px;border-top:3px solid var(--ui1-accent)}
  #tn-repeat .rp-stat strong{font-size:28px;line-height:1.25}#tn-repeat .rp-stat:nth-child(3){border-top-color:#da8527}
  #tn-repeat .rp-bar{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(50px,1fr) minmax(62px,max-content);gap:10px;align-items:center;margin:12px 0;font-size:12px}
  #tn-repeat .rp-track{height:9px;background:var(--ui1-soft);border-radius:4px;overflow:hidden}
  #tn-repeat .rp-fill{display:block;height:100%;background:var(--ui1-accent);border-radius:4px}
  #tn-repeat .rp-bar b{text-align:right}#tn-repeat details summary{cursor:pointer;font-weight:600}
  #tn-repeat details p,#tn-repeat .card p+p{margin-top:10px}#tn-repeat .rp-plot{overflow-x:auto;display:flex;gap:6px;align-items:end;padding:10px 0 4px}
  #tn-repeat .rp-column{display:grid;flex:1;min-width:23px;justify-items:center;gap:5px;font-size:11px}
  #tn-repeat .rp-column i{width:80%;max-width:34px;background:var(--ui1-accent);border-radius:4px 4px 0 0}
  #tn-repeat .rp-column small{font-size:11px;border-top:1px solid var(--ui1-border);padding-top:4px;text-align:center;width:100%}
  #tn-repeat table{width:100%;font-size:12px;border-collapse:collapse}
  #tn-repeat td,#tn-repeat th{padding:10px 12px;border-bottom:1px solid var(--ui1-border);text-align:right;white-space:nowrap}
  #tn-repeat th:first-child{text-align:left}#tn-repeat tbody th{font-weight:500;position:static;background:inherit;color:inherit}
  #tn-repeat .rp-picked td,#tn-repeat .rp-picked th{color:var(--ui1-accent);font-weight:700}
  @media(max-width:1070px){#tn-repeat .rp-stats{grid-template-columns:1fr 1fr}#tn-repeat .rp-pair{grid-template-columns:1fr}}
  @media(max-width:540px){#tn-repeat .card{padding:12px}#tn-repeat label{display:grid;gap:6px;width:100%}#tn-repeat select{margin-left:0;width:100%}#tn-repeat .rp-stats{gap:8px}#tn-repeat .rp-stat strong{font-size:23px}#tn-repeat .rp-bar{grid-template-columns:1fr 68px;gap:6px}#tn-repeat .rp-bar span:first-child{grid-column:1/-1}}
  @media print{#tn-repeat .rp-column{min-width:0}#tn-repeat .rp-plot{gap:2px}#tn-repeat .card{break-inside:avoid}#tn-repeat *{print-color-adjust:exact}}
  .ui1-header.rp-scope #period,.ui1-header.rp-scope label[for=period]{display:none!important}
  #tn-repeat .rp-filter{display:flex;align-items:center;flex-wrap:wrap;gap:10px}
  #tn-repeat .rp-filter label{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;font-weight:600}
  #tn-repeat .rp-filter select{margin:0;min-height:38px;font-size:13px;cursor:pointer}
  #tn-repeat .rp-back,#tn-repeat .rp-link{color:var(--ui1-accent);background:transparent;font:inherit;font-weight:600;border:0;box-shadow:none;padding:0;cursor:pointer}
  #tn-repeat .rp-back{border:1px solid var(--ui1-border);border-radius:7px;padding:8px 12px;min-height:38px}
  #tn-repeat .rp-back:hover{background:var(--ui1-soft)}
  #tn-repeat .rp-link:hover{text-decoration:underline}
  #tn-repeat .rp-months{container-type:inline-size}
  #tn-repeat .rp-months h3{margin-bottom:5px}
  #tn-repeat .rp-months>p{margin-bottom:16px}
  #tn-repeat .rp-row{box-sizing:border-box;display:grid;grid-template-columns:1.85fr minmax(105px,3fr) repeat(6,minmax(0,1fr)) 86px;align-items:center;gap:10px;width:100%;text-align:right;font-size:13px;padding:15px 12px;line-height:1.45;font-variant-numeric:tabular-nums}
  #tn-repeat .rp-row>:first-child{text-align:left}
  #tn-repeat .rp-head{border-radius:7px;color:var(--ui1-muted);background:var(--ui1-soft);padding-block:9px;font-size:11px;font-weight:600}
  #tn-repeat .rp-head>:nth-child(2){text-align:left}
  #tn-repeat button.rp-row{cursor:pointer;background:transparent;color:inherit;font-family:inherit;font-weight:500;letter-spacing:normal;text-transform:none;border:0;border-bottom:1px solid var(--ui1-border);border-radius:0;box-shadow:none}
  #tn-repeat button.rp-row:last-child{border-bottom:0}
  #tn-repeat button.rp-row:is(:hover,:focus-visible){background:var(--ui1-soft);border-radius:6px;box-shadow:inset 3px 0 var(--ui1-accent)}
  #tn-repeat .rp-name{display:grid;gap:4px;justify-items:start}
  #tn-repeat .rp-name small{font-size:11px}
  #tn-repeat .rp-columns{display:flex;align-items:center;gap:10px}
  #tn-repeat .rp-columns .rp-track{flex:1;height:10px;background:var(--ui1-border)}
  #tn-repeat .rp-columns b{min-width:3ch;font-size:16px}
  #tn-repeat .rp-go{color:var(--ui1-accent);font-size:12px;font-weight:700}
  #tn-repeat .rp-cell small,#tn-repeat .rp-unit{display:none}
  @container (max-width:930px){
    #tn-repeat .rp-head{display:none}
    #tn-repeat button.rp-row{grid-template-columns:repeat(6,1fr);gap:10px;padding:15px 8px;text-align:left}
    #tn-repeat .rp-name{grid-column:span 2}#tn-repeat .rp-columns{grid-column:span 3}
    #tn-repeat .rp-go{grid-column:6;grid-row:1;text-align:right}
    #tn-repeat .rp-cell small,#tn-repeat .rp-unit{display:block;font-size:11px}
  }
  @container (max-width:510px){
    #tn-repeat button.rp-row{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
    #tn-repeat .rp-go{grid-column:3}
    #tn-repeat .rp-columns{grid-column:1/-1}
  }
  @media print{
    #tn-repeat .rp-filter,#tn-repeat .rp-go{display:none}
    #tn-repeat .rp-row{break-inside:avoid}
    #tn-repeat .rp-top small{font-size:11px}
    #tn-repeat .rp-link{color:inherit}
  }
  #tn-repeat .rp-reasons{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 36px;margin:10px 0 16px}
  #tn-repeat .rp-reasons .rp-bar{margin:0;padding:10px 0;border-bottom:1px solid var(--ui1-border)}
  #tn-repeat .rp-topics details .card{padding:12px 0 0;box-shadow:none;border:0}
  #tn-repeat .rp-topics details summary{color:var(--ui1-accent)}
  #tn-repeat .rp-compare h3{margin-bottom:6px}
  #tn-repeat .rp-compare .rp-stats{margin:14px 0}
  #tn-repeat .rp-compare .rp-gap{align-content:start}
  #tn-repeat .rp-compare .rp-gap strong{font-size:22px}
  #tn-repeat .rp-compare .rp-gap:nth-child(3) strong{color:var(--ui1-accent)}
  #tn-repeat .rp-compare .rp-gap:nth-child(4) strong{color:#9b5311}
  html[data-theme=dark] #tn-repeat .rp-compare .rp-gap:nth-child(4) strong{color:#ffd199}
  #tn-repeat .rp-compare details{margin-top:12px}
  @media(max-width:1190px){#tn-repeat .rp-reasons{grid-template-columns:1fr}}
  @media print{#tn-repeat .rp-topics,#tn-repeat .rp-topics details .card{break-inside:auto}#tn-repeat .rp-topics tr{break-inside:avoid}}
  #tn-roster{display:grid;gap:16px;margin:0 0 16px;min-width:0}
  #tn-roster .card{margin:0;min-width:0}
  #tn-roster .tn-weekday{text-align:center;color:var(--ui1-muted);font-weight:600}
  #tn-roster .tn-date{display:grid;gap:3px;justify-items:start;min-width:0;text-align:left;padding:9px;border-radius:8px;border:1px solid var(--ui1-border);background:var(--ui1-soft);color:var(--ui1-text);cursor:pointer;font-size:13px;line-height:1.4}
  #tn-roster .tn-date strong{font-size:16px}
  #tn-roster .tn-date small{font-size:12px;color:var(--ui1-muted)}
  #tn-roster .tn-other{border-style:dashed;background:transparent;color:var(--ui1-muted)}
  #tn-roster .tn-weekend strong,#tn-roster .tn-hot{color:var(--ui1-accent)}
  #tn-roster .tn-mark small{color:#422900;background:#ffe39a;padding:1px 4px;border-radius:4px}
  #tn-roster .tn-date:is(:hover,:focus-visible,[aria-pressed=true]){outline:2px solid var(--ui1-accent);outline-offset:-2px;background:color-mix(in srgb,var(--ui1-accent) 10%,var(--ui1-surface))}
  #tn-roster .tn-day-info{padding:14px;border-left:3px solid var(--ui1-accent);background:var(--ui1-soft);line-height:1.6}
  #tn-roster .tn-day-info p{margin:5px 0}
  #tn-roster .tn-muted{font-size:13px;color:var(--ui1-muted);margin:8px 0}
  #tn-roster .tn-groups{display:grid;gap:12px;grid-template-columns:repeat(3,minmax(0,1fr))}
  #tn-roster .tn-group{border-top:2px solid var(--ui1-border);padding:10px;background:var(--ui1-soft);break-inside:avoid}
  #tn-roster .tn-group ul{list-style:none;margin:8px 0 0;padding:0;line-height:1.8}
  #tn-roster a{color:var(--ui1-accent)}
  #tn-roster .tn-short{display:none}
  @media(max-width:850px){#tn-roster .tn-cal{gap:3px}#tn-roster .tn-date{padding:6px 2px;justify-items:center;font-size:12px}#tn-roster .tn-date strong{font-size:14px}#tn-roster .tn-date small{font-size:11px}#tn-roster .tn-full{display:none}#tn-roster .tn-short{display:inline}#tn-roster .tn-groups{grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr))}}
  @media print{#tn-roster .tn-date{padding:5px}#tn-roster .tn-groups{grid-template-columns:repeat(3,1fr)}#tn-roster .tn-cal{break-inside:avoid}#tn-roster .tn-date.tn-mark small{font-weight:800;text-decoration:underline}}
  #tn-roster details{margin-top:14px}
  #tn-roster summary{cursor:pointer;font-weight:600}
  #tn-roster [hidden]{display:none!important}\n  #tn-roster .tn-months{display:flex;flex-wrap:wrap;gap:7px;margin:12px 0}
  #tn-roster .tn-month{background:var(--ui1-soft);color:var(--ui1-text);padding:7px 12px;border:1px solid var(--ui1-border);border-radius:7px;font:inherit;cursor:pointer}
  #tn-roster .tn-month[aria-pressed=true],#tn-roster .tn-month:is(:focus-visible,:hover){color:var(--ui1-accent);border-color:var(--ui1-accent);font-weight:650}
  #tn-roster .tn-cal{display:grid;gap:12px;margin-top:14px}
  #tn-roster .tn-week-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
  #tn-roster .tn-week{padding:8px;border-radius:10px;border:1px solid var(--ui1-border);break-inside:avoid}
  #tn-roster .tn-week.tn-chosen{border-color:var(--ui1-accent)}
  #tn-roster .tn-band{display:grid;grid-template-columns:minmax(140px,1fr) 3fr;align-items:center;gap:8px;margin:0 3px 8px}
  #tn-roster .tn-interval{display:flex;align-items:center;flex-wrap:wrap;gap:6px;font-size:13px}
  #tn-roster .tn-now{color:var(--ui1-accent);font-weight:700}
  #tn-roster .tn-leaders{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;font-size:13px}
  #tn-roster .tn-post{display:grid;gap:1px;padding-left:10px;border-left:2px solid var(--ui1-border)}
  #tn-roster .tn-post small{font-size:11px;color:var(--ui1-muted)}
  #tn-roster .tn-leaders>.tn-muted{grid-column:1/-1;margin:0}
  #tn-roster .tn-day-info .tn-leaders{margin:10px 0}
  #tn-roster .tn-day-info .tn-post{border-color:var(--ui1-accent)}
  #tn-roster .tn-range{margin-inline-start:14px;color:var(--ui1-muted);font-size:12px}
  #tn-roster .tn-date{grid-template-columns:auto 1fr;align-items:center;column-gap:12px}
  #tn-roster .tn-date>strong{grid-row:1/span 2}
  #tn-roster .tn-month-abbr{font-size:11px;font-weight:500}
  #tn-roster .tn-date[aria-current=date] strong{text-decoration:underline;text-underline-offset:3px}
  @media(max-width:1100px){#tn-roster .tn-date{grid-template-columns:1fr;justify-items:center;padding:5px 2px}#tn-roster .tn-date>strong{grid-row:auto}}
  @media(max-width:850px){#tn-roster .tn-band{grid-template-columns:1fr}#tn-roster .tn-week-grid{gap:3px}#tn-roster .tn-week{padding:5px}#tn-roster .tn-date{padding:4px 0}#tn-roster .tn-month-abbr{display:block;font-size:9px}#tn-roster .tn-range{display:block;margin:0}#tn-roster .tn-post{padding-left:4px;font-size:11px;overflow-wrap:anywhere}#tn-roster .tn-weekday{font-size:11px}#tn-roster .tn-month{padding:6px;font-size:12px}}
  @media print{#tn-roster .tn-cal{break-inside:auto;gap:5px}#tn-roster .tn-week{padding:4px}#tn-roster .tn-months{display:none}#tn-roster button.tn-date{display:grid!important;font-size:10px;padding:3px}#tn-roster .tn-band{grid-template-columns:1fr 3fr}#tn-roster .tn-post{font-size:11px}}
  #tn-roster a.tn-chat{display:inline-flex;flex-direction:column;justify-content:center;align-items:flex-start;justify-self:start;gap:2px;min-height:42px;padding:2px 0;text-decoration:none;color:var(--ui1-text);line-height:1.4;border-radius:4px}
  #tn-roster .tn-phone{display:inline-flex;align-items:center;gap:5px;font-variant-numeric:tabular-nums;color:var(--ui1-accent);font-weight:600;font-size:12px;text-decoration:underline;text-underline-offset:3px;white-space:nowrap}
  #tn-roster .tn-phone::before{content:"";height:8px;width:11px;display:inline-block;border:1.5px solid currentColor;border-radius:5px 5px 5px 0}
  #tn-roster a.tn-chat:focus-visible{outline:2px solid var(--ui1-accent);outline-offset:3px}
  #tn-roster a.tn-chat:hover strong{color:var(--ui1-accent)}
  @media(max-width:1100px){#tn-roster .tn-band{grid-template-columns:1fr}}
  @media(max-width:650px){#tn-roster .tn-leaders{grid-template-columns:1fr;gap:3px}#tn-roster .tn-post{grid-template-columns:minmax(70px,25%) 1fr;align-items:center;column-gap:6px}#tn-roster .tn-post strong{font-size:12px}#tn-roster .tn-chat{min-height:44px}}
  @media print{#tn-roster a.tn-chat{display:inline-flex!important;min-height:0}#tn-roster .tn-phone{font-size:10px;color:inherit;text-decoration:none}#tn-roster .tn-phone::before,#tn-roster a.tn-chat::after{display:none}}

  :is(#tn-performance,#tn-team-states){min-width:0;margin-bottom:16px}
  :is(#tn-performance,#tn-team-states) .tp-picks,:is(#tn-performance,#tn-team-states) .tp-fields{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 16px}
  :is(#tn-performance,#tn-team-states) .tp-fields label{display:grid;gap:5px;flex:1 1 160px;font-size:12px}
  :is(#tn-performance,#tn-team-states) .tp-picks button{cursor:pointer;border:1px solid var(--ui1-border);background:var(--ui1-soft);color:inherit;border-radius:7px;padding:8px 12px;font-size:13px}
  :is(#tn-performance,#tn-team-states) .tp-picks button[aria-pressed=true]{background:var(--ui1-accent);color:var(--ui1-surface);border-color:var(--ui1-accent);font-weight:700}
  :is(#tn-performance,#tn-team-states) .tp-picks button.tp-shortcut{background:transparent;text-decoration:underline;text-underline-offset:3px;border-color:transparent}
  :is(#tn-performance,#tn-team-states) .tp-wrap{max-width:100%;overflow:auto;border:1px solid var(--ui1-border);border-radius:8px}
  :is(#tn-performance,#tn-team-states) table{width:100%;white-space:nowrap;font-variant-numeric:tabular-nums}
  :is(#tn-performance,#tn-team-states) th,:is(#tn-performance,#tn-team-states) td{padding:10px;text-align:right}
  :is(#tn-performance,#tn-team-states) th:first-child{text-align:left}
  :is(#tn-performance,#tn-team-states) .tp-note{font-size:12px;color:var(--ui1-muted);line-height:1.55;margin:10px 0}
  :is(#tn-performance,#tn-team-states) .tp-status{font-weight:650;margin:10px 0}
  :is(#tn-performance,#tn-team-states) summary{cursor:pointer;font-weight:650;padding:10px 0}
  :is(#tn-performance,#tn-team-states) .tp-chart{margin:16px 0;font-size:13px}
  :is(#tn-performance,#tn-team-states) .tp-bar{display:grid;grid-template-columns:minmax(94px,15%) 1fr 84px;gap:10px;align-items:center;margin:9px 0}
  :is(#tn-performance,#tn-team-states) .tp-bar strong{text-align:right}
  :is(#tn-performance,#tn-team-states) .tp-track{height:9px;background:var(--ui1-soft);border-radius:6px;overflow:hidden}
  :is(#tn-performance,#tn-team-states) .tp-fill{height:100%;background:var(--ui1-accent);border-radius:6px}
  @media print{:is(#tn-performance,#tn-team-states) .tp-picks{display:none}:is(#tn-performance,#tn-team-states) .tp-wrap{overflow:visible}:is(#tn-performance,#tn-team-states) td,:is(#tn-performance,#tn-team-states) th{font-size:9px;padding:3px;white-space:normal}}
  #tn-people{display:grid;gap:16px;min-width:0;font-size:13px;line-height:1.5}
  #tn-people .card{margin:0;min-width:0;padding:18px}
  #tn-people :is(h3,h4,p){margin:0}
  #tn-people .pp-small{color:var(--ui1-muted);font-size:12px}
  #tn-people .pp-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
  #tn-people .pp-num{display:block;font-size:clamp(24px,2.4vw,34px);letter-spacing:-.04em;font-weight:750;line-height:1.18;margin:5px 0;font-variant-numeric:tabular-nums}
  #tn-people .pp-metric:first-child{border-left:4px solid var(--ui1-accent)}
  #tn-people .pp-metric:first-child .pp-num{color:var(--ui1-accent)}
  #tn-people .pp-split{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:16px}
  #tn-people .pp-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:10px}
  #tn-people button{cursor:pointer;color:var(--ui1-text);background:var(--ui1-soft);border:1px solid var(--ui1-border);border-radius:7px;font:inherit;padding:7px 11px}
  #tn-people button:disabled{opacity:.5;cursor:default}
  #tn-people button:focus-visible,#tn-people button:enabled:hover{border-color:var(--ui1-accent)}
  #tn-people .pp-bar{display:grid;gap:9px;align-items:center;width:100%;grid-template-columns:minmax(120px,1.05fr) minmax(42px,1.65fr) 28px 51px;padding:7px 6px;background:transparent;border:1px solid transparent;text-align:left;min-height:38px;font-variant-numeric:tabular-nums}
  #tn-people .pp-bar[aria-pressed=true]{background:var(--ui1-soft);border-color:var(--ui1-accent)}
  #tn-people .pp-bar>strong,#tn-people .pp-bar>small{text-align:right}
  #tn-people .pp-rail{height:9px;display:block;border-radius:5px;background:var(--ui1-soft);box-shadow:inset 0 0 0 1px var(--ui1-border)}
  #tn-people .pp-fill{display:block;height:100%;border-radius:inherit;background:var(--ui1-accent);min-width:2px}
  #tn-people .pp-sites .pp-fill{background:#5894cc}
  #tn-people .pp-sites .pp-bar{min-height:25px;padding:2px 5px;font-size:12px}
  #tn-people .pp-desc{font-size:12px;color:var(--ui1-muted);margin:12px 0 0;padding-top:10px;border-top:1px solid var(--ui1-border)}
  #tn-people .pp-grid{display:grid;gap:10px;grid-template-columns:1.35fr repeat(5,minmax(0,1fr));margin-bottom:14px}
  #tn-people label{min-width:0;font-size:12px;color:var(--ui1-muted);font-weight:600;display:grid;gap:5px}
  #tn-people :is(select,input){min-width:0;width:100%;max-width:100%;background:var(--ui1-soft);color:var(--ui1-text);border:1px solid var(--ui1-border);font:inherit;font-weight:400;font-size:13px;min-height:38px;padding:8px;border-radius:7px}
  #tn-people .pp-wrap{overflow:auto;border:1px solid var(--ui1-border);border-radius:8px;margin-top:10px}
  #tn-people table{display:table;width:100%;min-width:720px;border-collapse:collapse;margin:0;font-size:12px}
  #tn-people :is(td,th){padding:9px 11px;text-align:left;font-variant-numeric:tabular-nums;white-space:normal}
  #tn-people .pp-tags{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}
  #tn-people .pp-tag{display:inline-block;background:var(--ui1-soft);padding:4px 8px;border:1px solid var(--ui1-border);border-radius:6px;font-size:12px}
  #tn-people .pp-pager{display:flex;align-items:center;justify-content:flex-end;gap:12px;margin-top:12px}
  #tn-people summary{cursor:pointer;font-weight:650;font-size:15px}
  #tn-people details[open]>summary{margin-bottom:14px}
  #tn-people .pp-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;margin-top:10px}
  #tn-people .pp-list>div{padding:8px 12px;background:var(--ui1-soft);border-radius:6px}
  #tn-people .pp-support{grid-template-columns:2fr 1fr 1fr}\n  #tn-people .pp-support + .pp-small + .pp-wrap tbody tr:last-child{font-weight:700;background:var(--ui1-soft)}\n  @media(max-width:1180px){#tn-people .pp-split{grid-template-columns:1fr}#tn-people .pp-grid{grid-template-columns:repeat(2,minmax(0,1fr))}#tn-people .pp-stats{grid-template-columns:repeat(2,minmax(0,1fr))}}
  @media(max-width:600px){#tn-people .card{padding:12px}#tn-people .pp-bar{grid-template-columns:108px minmax(14px,1fr) 22px 45px;gap:5px;font-size:12px}#tn-people .pp-stats{gap:8px}#tn-people .pp-sites .pp-bar{padding:6px 4px}#tn-people .pp-pager{gap:6px;font-size:12px}}
  @media print{#tn-people .pp-pager,#tn-people .pp-grid,#tn-people .pp-reset{display:none}#tn-people .pp-split{grid-template-columns:1fr 1fr}#tn-people .pp-wrap{overflow:visible}#tn-people table{min-width:0}#tn-people .pp-fill{print-color-adjust:exact}#tn-people .pp-bar{display:grid!important}#tn-people .card{break-inside:auto}}
  #tn-people button.pp-tag{font-size:12px;padding:4px 9px}#tn-people button.pp-tag[aria-pressed=true]{border-color:var(--ui1-accent);color:var(--ui1-accent)}

  #tn-people .pp-sites .pp-head label{display:flex;gap:8px;align-items:center;white-space:nowrap}
  #tn-people #pp-group{min-height:30px;width:auto;padding:4px 8px}
  #tn-people .pp-bar>span:first-child{overflow-wrap:anywhere}
  @media(max-width:680px){#tn-people .pp-grid{grid-template-columns:1fr}#tn-people .pp-sites .pp-head label{flex-wrap:wrap}}
  #tn-sla{--sl-grid:var(--ui1-border);--sl-highlight:var(--ui1-accent);min-width:0;max-width:100%}
  #tn-sla .sl-head{display:flex;flex-wrap:wrap;align-items:start;gap:12px;justify-content:space-between}
  #tn-sla h3{margin:0 0 5px;font-size:16px}
  #tn-sla p{font-size:12px;color:var(--ui1-muted);margin:5px 0;line-height:1.55}
  #tn-sla .sl-chip{font-size:12px;background:var(--ui1-soft);color:var(--ui1-text);padding:6px 10px;border:1px solid var(--sl-grid);border-radius:7px}
  #tn-sla .sl-flex{display:grid;grid-template-columns:minmax(0,1fr) minmax(250px,25%);gap:22px;align-items:center;margin:15px 0}
  #tn-sla .sl-view{min-width:0;overflow:auto}
  #tn-sla .sl-view svg{display:block;width:100%;min-width:660px;max-width:none;height:auto;overflow:visible;font:12px system-ui;color:var(--ui1-muted)}
  #tn-sla .sl-readout{padding-left:16px;border-left:1px solid var(--sl-grid)}
  #tn-sla .sl-month{display:block;margin:0 0 8px;color:var(--ui1-text);font-size:14px}
  #tn-sla .sl-row{display:grid;grid-template-columns:12px 1fr auto;align-items:center;gap:8px;padding:7px 0;font-size:12px;border-bottom:1px solid var(--sl-grid)}
  #tn-sla .sl-row:last-child{border:0}
  #tn-sla .sl-row b{font-variant-numeric:tabular-nums;white-space:nowrap}
  #tn-sla .sl-dot{display:block;width:10px;height:10px;border-radius:50%;background:var(--sl-color);print-color-adjust:exact}
  #tn-sla .sl-row.is-empty{color:var(--ui1-muted)}
  #tn-sla .sl-row.is-empty .sl-dot{background:transparent;border:2px solid var(--sl-color)}
  #tn-sla .sl-hit{cursor:pointer;outline:none}
  #tn-sla .sl-hit:focus-visible rect{stroke:var(--sl-highlight);stroke-width:2px}
  #tn-sla .sl-hit[aria-pressed=true] text{fill:var(--sl-highlight);font-weight:750}
  #tn-sla .sl-hit[aria-pressed=true] rect{fill-opacity:.09}
  #tn-sla details{margin:12px 0 0;padding-top:12px;border-top:1px solid var(--sl-grid)}
  #tn-sla summary{cursor:pointer;font-size:13px;font-weight:650;color:var(--ui1-text)}
  #tn-sla .sl-table{overflow-x:auto;margin:12px 0 0}
  #tn-sla table{min-width:100%;font-size:12px;font-variant-numeric:tabular-nums}
  #tn-sla :is(td,th){padding:9px 10px;white-space:nowrap;text-align:right}
  #tn-sla th:first-child{text-align:left;position:sticky;left:0;background:var(--ui1-surface);color:var(--ui1-text);z-index:1}
  #tn-sla .sl-partial{border-left:2px dashed var(--sl-grid)}
  #tn-sla .sl-empty{padding:22px 15px;background:var(--ui1-soft);border-radius:8px;margin:15px 0}
  @media(max-width:1240px){#tn-sla .sl-flex{grid-template-columns:1fr;gap:12px}#tn-sla .sl-readout{border:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(225px,100%),1fr));column-gap:24px}#tn-sla .sl-month{grid-column:1/-1}}
  @media print{#tn-sla .sl-flex{display:block}#tn-sla .sl-view svg{min-width:0}#tn-sla .sl-table{overflow:visible}#tn-sla .sl-readout{border:0;padding:0;display:grid;grid-template-columns:repeat(2,1fr);column-gap:16px}#tn-sla .sl-month{grid-column:1/-1}#tn-sla :is(td,th){padding:4px 2px;font-size:8px}#tn-sla th:first-child{position:static}#tn-sla .sl-flex{break-inside:avoid}}
  #tn-sla .sl-row,#tn-sla svg g{--sl-color:var(--sl-light)}
  html[data-theme=dark] #tn-sla .sl-row,html[data-theme=dark] #tn-sla svg g{--sl-color:var(--sl-dark)}
  #tn-sla td small{color:var(--ui1-muted)}
  @media print{#tn-sla .sl-row,#tn-sla svg g{--sl-color:var(--sl-light)!important}#tn-sla .sl-table{overflow:visible}#tn-sla .sl-table table{min-width:0!important;width:100%;table-layout:fixed}#tn-sla .sl-table :is(th,td){white-space:normal;font-size:7px;padding:4px 1px;overflow-wrap:anywhere}#tn-sla th:first-child{width:13%}}
  #tn-sla .sl-total{display:flex;justify-content:space-between;gap:8px;align-items:center;background:var(--ui1-soft);color:var(--ui1-text);padding:8px 6px;border-radius:6px;margin:4px 0;font-size:12px;font-variant-numeric:tabular-nums}
  #tn-sla button.sl-row{width:100%;min-height:30px;min-width:0;background:transparent;text-align:left;border:0;border-bottom:1px solid var(--sl-grid);border-radius:0;box-shadow:none;cursor:pointer;padding:5px 6px;color:var(--ui1-text);font:inherit;font-size:12px}
  #tn-sla button.sl-row.is-empty{color:var(--ui1-muted)}
  #tn-sla button.sl-row:is(:hover,:focus-visible,[aria-pressed=true]){background:var(--ui1-soft);box-shadow:inset 3px 0 var(--sl-color);border-radius:4px}
  #tn-sla button.sl-row[aria-pressed=true]{font-weight:700}
  #tn-sla button.sl-row:focus-visible{outline:2px solid var(--sl-highlight)}
  #tn-sla tfoot :is(td,th){border-top:2px solid var(--sl-grid);font-weight:bold}
  @media(max-width:1240px){#tn-sla .sl-total{grid-column:1/-1}}
  @media print{#tn-sla .sl-total{grid-column:1/-1}#tn-sla g[opacity]{opacity:1!important}#tn-sla button.sl-row{display:grid!important;min-height:0;padding:3px}}
  :root{--ui1-surface:#fff;--ui1-soft:#f5f8fb;--ui1-border:#dce5ed;--ui1-text:#183048;--ui1-muted:#536b80;--ui1-accent:#087e60;--ui1-header:#f4f7fbeF;--ui1-shadow:0 3px 16px #18304806;--ui1-sidebar:248px;--bg:#f4f7fb;--muted:#536b80;--card:#fff}
  html[data-theme=dark]{--ui1-surface:#17283c;--ui1-soft:#1d3046;--ui1-border:#354b62;--ui1-text:#e8f0f7;--ui1-muted:#afc1d2;--ui1-accent:#53dbb1;--ui1-header:#0f1c2ceF;--ui1-shadow:none;--bg:#0f1c2c;--muted:#afc1d2;--card:#17283c}
  .incident-controls,.incident-list{display:flex;gap:12px;flex-wrap:wrap}.incident-controls label{display:grid;gap:4px}.incident-controls select{color:inherit;background:var(--ui1-surface);padding:8px;border:1px solid var(--ui1-border);border-radius:6px}.incident-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr))}.incident-item{border:1px solid var(--ui1-border);border-radius:8px;padding:14px}.incident-item h4{font-size:16px;margin:5px 0}.incident-item small{color:var(--ui1-muted)}.incident-item p{line-height:1.5}
  html{scroll-padding-top:132px}body{color:var(--ui1-text);line-height:1.5;background:var(--bg)}[hidden]{display:none!important}
  button,input,select,summary{font:inherit}button,a,input,select,summary{touch-action:manipulation}button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible,[tabindex]:focus-visible{outline:3px solid #19ad88;outline-offset:3px}
  .ui1-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
  .ui1-skip{position:fixed;top:8px;left:270px;z-index:1000;transform:translateY(-160%);background:var(--ui1-surface);color:var(--ui1-text);padding:10px 18px;border-radius:8px}.ui1-skip:focus{transform:none}
  aside.ui1-aside{width:var(--ui1-sidebar);height:100dvh;display:flex;flex-direction:column;padding:23px 15px 14px;background:#132a43;overflow:hidden;z-index:70;border-right:1px solid #233c55}
  html[data-theme=dark] aside.ui1-aside{background:#0b1829}aside.ui1-aside h1{font-size:25px;line-height:1.2;letter-spacing:-.8px;margin:0 2px 8px}aside.ui1-aside>p{font-size:11px;line-height:1.55;color:#aec1d3;margin:0 3px 18px}aside.ui1-aside>p:last-child{order:10;border-top:1px solid #ffffff1f;padding-top:12px;margin:12px 3px 0;font-size:10px}
  .ui1-nav-search{position:relative;display:block;margin:0 0 15px}.ui1-nav-search svg{position:absolute;left:11px;top:12px;width:16px;height:16px;color:#aec1d3}.ui1-nav-search input{width:100%;padding:9px 12px 9px 35px;border:1px solid #ffffff29;border-radius:8px;background:#ffffff09;color:#f4f8fc;font-size:12px;min-height:38px}.ui1-nav-search input::placeholder{color:#b7c8d9}
  .ui1-aside .ui1-credit{order:9;flex:none;margin:12px 3px 0;padding:2px 0 2px 10px;border-left:2px solid #41d2a3;color:#c0d1e1;font-size:11.5px;line-height:1.4}
  .ui1-aside .ui1-credit strong{display:block;color:#f4f9ff;font-size:14px;line-height:1.5;font-weight:700}
  @media(max-height:650px){.ui1-aside .ui1-credit{margin-top:6px;padding-block:0;font-size:11px}.ui1-aside .ui1-credit strong{display:inline;margin-left:4px;font-size:12px}.ui1-aside .ui1-credit span:last-child{display:block}}
  .ui1-aside nav{overflow-y:auto;flex:1;min-height:0;scrollbar-width:thin;scrollbar-color:#526b83 transparent;display:block}.ui1-nav-group{margin:0 0 12px}.ui1-nav-heading{font-size:9px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#8fa8bf;margin:12px 11px 6px}.ui1-nav-group:first-child .ui1-nav-heading{margin-top:0}
  .ui1-aside nav button{display:flex;align-items:center;gap:10px;width:100%;min-height:38px;margin:2px 0;padding:9px 11px;border:1px solid transparent;border-radius:8px;font-size:12px;line-height:1.35;color:#cbd9e6;white-space:normal;position:relative;text-align:left}.ui1-aside nav button:hover{background:#ffffff0c;color:#fff}.ui1-aside nav button.active{background:#1e4659;color:#e8fff7;border-color:#3dcaa02b}.ui1-aside nav button.active:before{content:'';position:absolute;left:0;top:9px;bottom:9px;width:3px;background:#41d2a3;border-radius:4px}.ui1-icon{width:17px;height:17px;flex:none;opacity:.9}.ui1-nav-label{flex:1}.ui1-nav-empty{padding:12px;color:#cbd9e6;font-size:12px}
  main.ui1-main{margin-left:var(--ui1-sidebar);padding:0 30px 28px;max-width:1900px;min-width:0}.ui1-header{position:sticky;top:0;z-index:40;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:23px 0 17px;margin:0 0 20px;border-bottom:1px solid var(--ui1-border);background:var(--ui1-header);backdrop-filter:blur(12px)}.ui1-header>div:first-of-type{min-width:0}.ui1-header h2{font-size:26px;letter-spacing:-.6px;line-height:1.25;color:var(--ui1-text)}.ui1-header small{font-size:10px;font-weight:650;letter-spacing:1.2px;color:var(--ui1-muted)}.ui1-header>div:last-of-type{gap:8px!important}.ui1-header label[for=period]{font-size:11px;color:var(--ui1-muted)}
  .ui1-header select,.ui1-header .action{padding:9px 11px;min-height:38px;font-size:12px;border:1px solid var(--ui1-border);border-radius:8px;background:var(--ui1-surface);color:var(--ui1-text)}.ui1-header select{max-width:210px}.ui1-header .action:hover{border-color:#8da6ba;background:var(--ui1-soft)}
  .ui1-statusbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px;font-size:10px;color:var(--ui1-muted)}.ui1-statusbar span{display:inline-flex;align-items:center;gap:6px}.ui1-statusbar span:first-child:before{content:'';width:6px;height:6px;border-radius:50%;background:var(--ui1-accent)}.ui1-age{padding:2px 7px;background:#fff4dc;color:#7c5515;border-radius:4px}html[data-theme=dark] .ui1-age{background:#3c3020;color:#f5d69c}
  .tn-documents{margin:10px 0;line-height:1.6;min-width:0}.tn-report{margin:7px 0;border:1px solid var(--ui1-border);border-radius:8px;padding:8px 12px}.tn-report summary{cursor:pointer;font-weight:650;font-size:13px}.tn-scroll{overflow:auto;margin:8px 0}.tn-scroll table{width:100%;font-size:13px;border-collapse:collapse}.tn-scroll td,.tn-scroll th{padding:7px 10px;text-align:left;white-space:normal;min-width:105px;vertical-align:top;border-bottom:1px solid var(--ui1-border)}.tn-scroll th{font-weight:700}.tn-measure{height:5px;border-radius:4px;background:var(--ui1-border);margin:4px 0;min-width:105px}.tn-measure div{height:100%;background:#159b9a;border-radius:4px}.tn-report p{margin:6px 0}
  .ui1-subtitle{margin:4px 0 0;font-size:12px;line-height:1.4;color:var(--ui1-muted)}.ui1-view-context{padding:10px 14px;border:1px solid var(--ui1-border);border-radius:9px;background:var(--ui1-surface);color:var(--ui1-muted);font-size:12px;margin:0 0 16px}
  #content{min-width:0}.card,.kpi{background:var(--ui1-surface);border:1px solid var(--ui1-border);border-radius:12px;box-shadow:var(--ui1-shadow);color:var(--ui1-text)}.card{padding:20px;margin-bottom:18px}.card h3,h3{font-size:15px;line-height:1.45;letter-spacing:-.15px;margin:0 0 16px;color:var(--ui1-text)}.kpi{padding:16px 18px;border-top:2px solid var(--teal)}.kpi strong{font-size:27px;line-height:1.25;color:var(--ui1-text);font-variant-numeric:tabular-nums}.grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,185px),1fr));gap:12px}.grid>*,.execCharts>*,.cg-grid>*{min-width:0}
  #execKpis61>div[style*="display:grid"]>div{background:var(--ui1-surface)!important;border-inline-color:var(--ui1-border)!important;border-bottom-color:var(--ui1-border)!important;box-shadow:var(--ui1-shadow);padding:16px!important;border-radius:10px!important}#execKpis61 strong{color:var(--ui1-text)}#execKpis61 small{opacity:1!important;color:var(--ui1-muted);font-size:11px!important}#execKpis61 h3{margin-bottom:12px}.period51{padding:12px 15px;margin-bottom:16px;border-color:var(--ui1-border);border-left:3px solid var(--ui1-accent);background:var(--ui1-surface)}.period51 strong{font-size:11px;letter-spacing:.2px}.period51 p{font-size:12px;max-width:none;color:var(--ui1-muted);margin:3px 0 0}
  .ui1-contents{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 16px;padding:0 2px;color:var(--ui1-muted);font-size:12px}.ui1-contents select{max-width:360px;width:100%;padding:8px 10px;background:var(--ui1-surface);color:var(--ui1-text);border:1px solid var(--ui1-border);border-radius:7px;font-size:12px;min-width:0}.ui1-contents label{white-space:nowrap}.ui1-contents .ui1-section-count{margin-right:auto;font-size:11px}
  .ui1-table-tools{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:12px 0 8px}.ui1-table-tools label{flex:1;min-width:160px;max-width:340px}.ui1-table-tools input{width:100%;padding:8px 10px;background:var(--ui1-surface);border:1px solid var(--ui1-border);border-radius:7px;color:var(--ui1-text);font-size:12px}.ui1-table-count{font-size:11px;color:var(--ui1-muted);margin-left:auto}.ui1-table-print-note{display:none}.ui1-table-scroll{max-width:100%;max-height:480px;overflow:auto;border:1px solid var(--ui1-border);border-radius:9px;scrollbar-width:thin;scrollbar-color:#8ba2b5 transparent;overscroll-behavior-inline:contain}.ui1-table-scroll table{margin:0;border-collapse:separate;border-spacing:0;font-size:12px;line-height:1.5}.ui1-table-scroll th{position:sticky;top:0;z-index:3;background:var(--ui1-soft);color:var(--ui1-text);font-size:11px;line-height:1.35;font-weight:650;border-bottom:1px solid var(--ui1-border);padding:12px 13px}.ui1-table-scroll td{padding:10px 13px;border-color:var(--ui1-border);vertical-align:top}.ui1-table-scroll tr:nth-child(even){background:var(--ui1-soft)}.ui1-table-scroll tr:hover td{background:var(--ui1-soft)}.ui1-table-scroll .ui1-number{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.ui1-table-wide{min-width:680px}.ui1-table-wide tr>:first-child{position:sticky;left:0;z-index:1;background:var(--ui1-surface);box-shadow:1px 0 0 var(--ui1-border);max-width:220px;overflow-wrap:anywhere}.ui1-table-wide th:first-child{z-index:4;background:var(--ui1-soft)}.ui1-table-hint{font-size:10px;color:var(--ui1-muted);margin:7px 0 0}.ui1-table-empty{font-size:12px;text-align:center;padding:18px;background:var(--ui1-soft);border-radius:8px}
  .ui1-report-archive{margin:20px 0;border:1px solid var(--ui1-border);border-radius:11px;background:var(--ui1-surface);padding:14px 18px}.ui1-report-archive>summary{font-weight:650;font-size:13px;padding:3px 0;color:var(--ui1-text)}.ui1-report-archive[open]>summary{margin-bottom:18px}.ui1-report-archive .card{box-shadow:none}.ui1-report-archive p.ui1-fold-note{font-size:12px;color:var(--ui1-muted);margin:5px 0 0}
  .ui1-empty{padding:32px!important;text-align:left;border:1px solid var(--ui1-border);background:var(--ui1-surface)}.ui1-empty .ui1-empty-symbol{display:inline-flex;align-items:center;justify-content:center;width:42px;height:42px;border-radius:11px;background:var(--ui1-soft);color:var(--ui1-muted);margin-bottom:16px}.ui1-empty h3{font-size:19px;margin-bottom:8px}.ui1-empty p{max-width:650px;font-size:13px;color:var(--ui1-muted);line-height:1.6}.ui1-empty .action{margin:8px 10px 0 0}.ui1-action-primary{background:#087e60!important;border-color:#087e60!important;color:#fff!important}.ui1-action-primary:hover{background:#06664e!important}.ui1-empty-detail{margin-top:18px;text-align:left;color:var(--ui1-muted);font-size:12px}
  .ui1-filters{gap:12px!important;align-items:end!important;flex-wrap:wrap}.ui1-filters label{font-size:11px!important;color:var(--ui1-muted)}.ui1-filters select,.ui1-filters input{min-height:38px;border-radius:7px!important;border-color:var(--ui1-border)!important;background:var(--ui1-surface)!important;color:var(--ui1-text)!important}.ui1-filters select:disabled{opacity:.6}.rankScroll40{max-height:460px}.rankName40{font-size:12px;line-height:1.5}.note{line-height:1.6;font-size:12px;border-radius:0 7px 7px 0}.source51{font-size:12px;line-height:1.6}.source51>summary{font-weight:500}.execCaption{line-height:1.6}.barrow{grid-template-columns:minmax(100px,28%) minmax(0,1fr) minmax(65px,92px);line-height:1.4}.barrow>div:first-child{overflow-wrap:anywhere}
  #adminForm42{max-width:440px}#adminForm42 input{max-width:100%;min-height:42px;border:1px solid var(--ui1-border);background:var(--ui1-surface);color:var(--ui1-text);padding:9px 12px;border-radius:8px}footer{padding-top:16px;border-top:1px solid var(--ui1-border);font-size:11px;line-height:1.6;color:var(--ui1-muted)}
  #quality-notice-v2{padding:10px 14px!important;margin:0 0 14px!important}#quality-notice-v2 .quality-v2-details>summary{padding:0;line-height:1.5}#quality-notice-v2 .quality-v2-impact{margin:4px 0}
  .period51{padding:0;border:0;background:transparent;box-shadow:none;margin:0 0 15px}.period51>div{display:flex;align-items:baseline;gap:5px 12px;flex-wrap:wrap}.period51 strong{color:var(--ui1-accent)}.period51 p{margin:0}
  #ui1-menu-button,#ui1-menu-close,.ui1-scrim{display:none}.ui1-menu-toggle{align-items:center;justify-content:center;gap:7px;border:1px solid var(--ui1-border);color:var(--ui1-text);background:var(--ui1-surface);border-radius:8px;min-width:38px;min-height:38px}.ui1-nav-close{border:0;background:transparent;color:#fff;position:absolute;right:12px;top:12px;min-width:38px;min-height:38px;font-size:20px}
  @media(min-width:1700px){main.ui1-main{padding-left:42px;padding-right:42px}.ui1-header h2{font-size:29px}}
  @media(max-width:1150px){main.ui1-main{padding-left:22px;padding-right:22px}.ui1-header{gap:12px}.ui1-header h2{font-size:23px}.ui1-header>div:last-of-type{flex:1 1 100%;justify-content:flex-start}.execCharts{grid-template-columns:1fr}}
  @media(max-width:900px){aside.ui1-aside{position:fixed;inset:0 auto 0 0;width:278px;max-width:85vw;transform:translateX(-100%);transition:transform .18s ease;height:100dvh;visibility:hidden;padding-top:26px}.ui1-menu-open aside.ui1-aside{transform:none;visibility:visible}.ui1-menu-open{overflow:hidden}.ui1-menu-open .ui1-scrim{display:block;position:fixed;inset:0;z-index:60;border:0;background:#071526a8;width:100%;height:100%}#ui1-menu-button{display:inline-flex;flex:none}#ui1-menu-close{display:block}main.ui1-main{margin:0;padding:0 20px 24px}.ui1-header{position:relative;padding-top:20px;gap:12px}.ui1-header>div:first-of-type{flex:1}.ui1-header>div:last-of-type{flex-basis:100%}.ui1-header h2{font-size:23px}.ui1-header .ui1-menu-toggle{order:-1}.ui1-skip{left:10px}.ui1-header>div:last-of-type{gap:7px!important}html{scroll-padding-top:16px}}
  @media(max-width:600px){body{font-size:13px}main.ui1-main{padding:0 14px 20px}.ui1-header{padding-top:16px;margin-bottom:16px}.ui1-header h2{font-size:21px}.ui1-header small{font-size:9px;letter-spacing:.8px}.ui1-statusbar{font-size:10px;gap:5px}.ui1-header select{max-width:100%;flex:1}.ui1-header label[for=period]{width:100%}.ui1-header .action{font-size:11px;padding:9px}.ui1-header #themeToggle{max-width:126px}.card{padding:16px}.kpi{padding:14px}.kpi strong{font-size:24px}#execKpis61>div[style*="display:grid"]{grid-template-columns:repeat(2,minmax(0,1fr))!important}#execKpis61>div[style*="display:grid"]>div{padding:12px!important}#execKpis61 strong{font-size:22px!important}#execKpis61 small{font-size:10px!important}.ui1-contents{flex-wrap:wrap;gap:7px}.ui1-contents select{max-width:none;flex-basis:100%}.ui1-empty{padding:23px!important}.ui1-table-tools{gap:8px}.ui1-table-tools label{max-width:none}.ui1-table-scroll{max-height:420px}.ui1-table-count{font-size:10px}.ui1-report-archive{padding:13px}.barrow{grid-template-columns:minmax(0,1fr) 76px;gap:6px}.barrow>:first-child{grid-column:1/-1}.barrow>.track{grid-column:1}.ui1-filters label{min-width:min(100%,135px)!important}.ui1-header .ui1-subtitle{font-size:11px}.period51{padding:0}}
  @media(prefers-reduced-motion:reduce){*,*:before,*:after{scroll-behavior:auto!important;transition:none!important}}

  .ui1-period-scope{font-size:12px;color:var(--ui1-text);border-right:1px solid var(--ui1-border);padding-right:10px}
  .ui1-table-scroll td,.ui1-table-scroll th{font-variant-numeric:tabular-nums}
  .ui1-table-scroll .ui1-number{white-space:nowrap;text-align:right}
  .ui1-table-scroll .ui1-missing{color:var(--ui1-muted);font-style:italic}
  .ui1-table-scroll:focus-visible{outline:3px solid var(--ui1-accent);outline-offset:2px}
  .ui1-header .ui1-statusbar{line-height:1.5;flex-wrap:wrap}
  @media(max-width:650px){.ui1-period-scope{font-size:11px}.ui1-table-wide tr>:first-child{max-width:36vw;min-width:72px}.ui1-table-scroll td,.ui1-table-scroll th{padding:9px 8px}}
  @media print{aside.ui1-aside,.ui1-scrim,#ui1-menu-button,#ui1-menu-close,.ui1-nav-search,.ui1-contents,.ui1-table-tools,.ui1-table-hint,.ui1-skip,.ui1-header .action,.ui1-header select,.ui1-header label[for=period]{display:none!important}main.ui1-main{margin:0;padding:0;max-width:none}.ui1-header{position:static;background:white;color:#183048;backdrop-filter:none;padding-top:0}.ui1-table-scroll,.rankScroll40{max-height:none!important;overflow:visible!important;border:0}.ui1-table-wide{min-width:0}.ui1-table-scroll th,.ui1-table-wide tr>:first-child{position:static!important}.ui1-report-archive{padding:0;border:0}.ui1-report-archive>summary{font-size:15px}.card{box-shadow:none}.ui1-menu-open{overflow:visible}html,html[data-theme=dark]{--ui1-surface:white;--ui1-soft:#f4f7fa;--ui1-text:#183048;--ui1-muted:#536b80;--ui1-border:#dce5ed;--card:white}.ui1-table-print-note:not(:empty){display:block;font-size:10px;margin:4px 0 8px}details{break-inside:auto}.ui1-table-scroll table{font-size:10px}}
  `;
  document.head.append(style);

  const node = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  const normalizeText = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const slug = text => normalizeText(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const icons = {
    overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    chart:'M4 20V10 M10 20V4 M16 20v-8 M22 20H2',
    users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M20 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
    message:'M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9H13a8.5 8.5 0 0 1 8 8v.5z',
    document:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 13h8 M8 17h5',
    clock:'M12 8v4l3 2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
    search:'M21 21l-5-5 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0',
    menu:'M4 6h16 M4 12h16 M4 18h16',
    check:'M9 12l2 2 4-4 M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11',
    link:'M9 15l6-6 M11 6l2-2a5 5 0 0 1 7 7l-2 2 M13 18l-2 2a5 5 0 0 1-7-7l2-2'
  };
  const icon = name => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');svg.setAttribute('fill', 'none');svg.setAttribute('stroke', 'currentColor');svg.setAttribute('stroke-width', '1.7');svg.setAttribute('stroke-linecap', 'round');svg.setAttribute('stroke-linejoin', 'round');svg.setAttribute('class', 'ui1-icon');svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');path.setAttribute('d', icons[name] || icons.document);svg.append(path);return svg;
  };

  aside.classList.add('ui1-aside');aside.id = 'ui1-navigation';
  main.classList.add('ui1-main');main.id = main.id || 'ui1-main';
  header.classList.add('ui1-header');
  menu.setAttribute('aria-label', 'Secciones del dashboard');
  const creatorCredit = node('div','ui1-credit');
  creatorCredit.append(node('span','','Creado por '),node('strong','','Enrique Rodríguez'),node('span','','Coordinador Nacional de Call Center'));
  aside.insertBefore(creatorCredit,menu);
  const skip = node('a', 'ui1-skip', 'Saltar al contenido');skip.href = '#content';
  skip.addEventListener('click', () => {host.tabIndex = -1;host.focus();});document.body.prepend(skip);
  const announcer = node('div', 'ui1-sr');announcer.setAttribute('aria-live', 'polite');announcer.setAttribute('aria-atomic', 'true');main.append(announcer);

  const repeatPage = 'Reincidencias de soporte';
  const repeatButton = node('button','',repeatPage);
  repeatButton.type = 'button';
  repeatButton.dataset.page = repeatPage;
  repeatButton.addEventListener('click',()=>{repeatMonth='all';show(repeatPage);});
  menu.append(repeatButton);
  let repeatMonth = 'all';

  function showRepeatPage() {
    const changed = currentPage !== repeatPage;
    if (changed) {
      repeatMonth='all';
      if (typeof unlocked42 !== 'undefined') unlocked42=null;
      if (typeof request42 !== 'undefined') request42++;
    }
    currentPage=repeatPage;
    title.textContent=repeatPage;
    const root=node('section');
    root.id='tn-repeat';
    root.setAttribute('aria-label',repeatPage);
    host.replaceChildren(root);
    if (changed) window.scrollTo(0,0);
    const data=snapshot?.supportFollowup;
    if (!data?.months?.length) {
      const unavailable=node('div','card','No se pudo cargar el resumen cifrado de DAKSO. Recarga la página para volver a intentarlo.');
      unavailable.setAttribute('role','status');
      root.append(unavailable);
      return;
    }
    const sites=['Sin sede identificada','Acarigua','Barinas','Barquisimeto','Calabozo','Caracas','Guanare',
      'Mantecal','San Carlos','San Felipe','San Fernando','Tucacas'];
    const reasons=['Sin tipificación','Estatus de visita','Falla masiva en sede','Certificación de servicio',
      'Sin servicio','Fibra LOS','Cliente reconectado','NAP caída','Intermitencia','ONU defectuosa',
      'Falla IPTV','Potencia desbalanceada','Lentitud','Reenvío de credenciales IPTV','Información administrativa',
      'Configuración de router','Accesos web','Información de instalación','Puerto de OLT caído','Fibra caída',
      'Información de activación','ONU de fábrica','Información de ventas','Gamer Boost','Acceso a bancos',
      'Información de mudanza','Sin respuesta','Limitación por revendedor','Videojuegos','Otras tipificaciones'];
    const monthLabel=m=>new Intl.DateTimeFormat('es-VE',{month:'long',year:'numeric',timeZone:'UTC'})
      .format(new Date(m.month+'-01T12:00:00Z')).replace(/^./,c=>c.toUpperCase());
    const range=m=>m.days[0][0]+'–'+m.days.at(-1)[0];
    const fmt=n=>n.toLocaleString('es-VE');
    const percent=(n,total)=>total?(100*n/total).toLocaleString('es-VE',{minimumFractionDigits:1,maximumFractionDigits:1})+' %':'N/D';
    const card=heading=>{const el=node('section','card');el.append(node('h3','',heading));return el;};
    const m=data.months.find(x=>x.month===repeatMonth);
    const counts=m ? m.counts : data.months.reduce((totals,item)=>
      totals.map((v,i)=>v+item.counts[i]),data.months[0].counts.map(()=>0));
    const [n,done,open,raised,contacts,visits,visitMissing,field,admin,sales,escMissing]=counts;
    function chooseMonth(key) {
      repeatMonth=key;
      show(repeatPage);
      window.scrollTo(0,0);
      document.getElementById('rp-month')?.focus({preventScroll:true});
    }
    const top=node('div','rp-top'),filters=node('div','rp-filter');
    const label=node('label','','Mes de contacto');
    const pick=node('select');
    pick.id='rp-month';
    pick.add(new Option('Todos los meses','all'));
    for (const option of data.months.slice().reverse()) pick.add(new Option(monthLabel(option),option.month));
    pick.value=m?.month??'all';
    pick.addEventListener('change',()=>{repeatMonth=pick.value;show(repeatPage);});
    label.append(pick);
    filters.append(label);
    if (m) {
      const back=node('button','rp-back','← Volver al resumen');
      back.type='button';
      back.addEventListener('click',()=>chooseMonth('all'));
      filters.append(back);
    }
    const stamp=iso=>iso.split('-').reverse().join('/');
    const first=data.months[0];
    const since=stamp(first.month+'-'+String(first.days[0][0]).padStart(2,'0'));
    const through=stamp(data.date);
    const scope=m ? monthLabel(m)+' · Días '+range(m)+' · Última fecha del Excel · '+through :
      'Resumen general · '+since+' – '+through;
    top.append(filters,node('small','',scope));
    root.append(top);
    if (data.date < snapshot.date) root.append(node('p','ui1-age','El archivo de seguimiento tiene una fecha anterior al cierre operativo.'));
    const stats=node('div','rp-stats');
    function stat(name,value,note) {
      const box=node('div','card rp-stat');
      box.append(node('span','',name),node('strong','',value),node('small','',note));
      stats.append(box);
    }
    stat('Casos reincidentes',fmt(n),fmt(contacts)+' contactos registrados');
    stat('Finalizados',fmt(done),percent(done,n)+' del total de casos');
    stat('Abiertos',fmt(open),fmt(n-done-open)+' sin estado de cierre');
    stat('Escalados',fmt(raised),fmt(escMissing)+' sin dato de escalamiento');
    root.append(stats);

    if (!m) {
      const summary=card('Casos por mes');
      summary.classList.add('rp-months');
      summary.append(node('p','','Selecciona un mes para ver el detalle. Los meses parciales incluyen solo los días con cobertura en el Excel.'));
      const labels=['Contactos','Finalizados','Abiertos','Sin estado','Escalados','% de cierre'];
      const head=node('div','rp-row rp-head');
      head.setAttribute('aria-hidden','true');
      for (const name of ['Mes de contacto','Casos',...labels,'']) head.append(node('span','',name));
      summary.append(head);
      const peak=Math.max(1,...data.months.map(x=>x.counts[0]));
      for (const item of data.months) {
        const [total,closed,pending,escalated,touches]=item.counts;
        const [year,month]=item.month.split('-').map(Number);
        const span=item.days.at(-1)[0]-item.days[0][0]+1;
        const partial=item.days.length<new Date(Date.UTC(year,month,0)).getUTCDate();
        const coverage=item.days.length===span ? 'Días '+range(item) : fmt(item.days.length)+' días con datos';
        const row=node('button','rp-row');
        row.type='button';
        row.dataset.month=item.month;
        const title=monthLabel(item);
        const name=node('span','rp-name');
        const tag=coverage+(partial?' · Parcial':'');
        name.append(node('b','',title),node('small',partial?'ui1-age':'',tag));
        const volume=node('span','rp-columns'),track=node('span','rp-track'),fill=node('span','rp-fill');
        fill.style.width=(100*total/peak)+'%';
        track.append(fill);
        volume.append(track,node('b','',fmt(total)),node('small','rp-unit',total===1?'caso':'casos'));
        row.append(name,volume);
        const values=[fmt(touches),fmt(closed),fmt(pending),fmt(total-closed-pending),fmt(escalated),percent(closed,total)];
        values.forEach((value,i)=>{
          const cell=node('span','rp-cell');
          cell.append(node('small','',labels[i]),node('span','',value));
          row.append(cell);
        });
        row.append(node('span','rp-go','Ver detalle ›'));
        row.setAttribute('aria-label','Ver detalle de '+title+'. '+tag+'. '+fmt(total)+' casos. '+
          labels.map((text,i)=>text+' '+values[i]).join('. '));
        row.addEventListener('click',()=>chooseMonth(item.month));
        summary.append(row);
      }
      root.append(summary);
      const topics=card('Tipificaciones · Todos los meses');
      topics.classList.add('rp-topics');
      const byMonth=data.months.map(x=>new Map(x.reasons));
      const sums=new Map();
      for (const dist of byMonth) for (const [id,qty] of dist) sums.set(id,(sums.get(id)??0)+qty);
      const ranked=[...sums].sort((a,b)=>b[1]-a[1]||a[0]-b[0]);
      if (!ranked.length) topics.append(node('p','','Sin casos para este período.'));
      else {
        topics.append(node('p','','Motivos con más casos. Los porcentajes se calculan sobre los '+fmt(n)+' casos de todos los meses disponibles.'));
        const topReasons=node('div','rp-reasons');
        for (const [id,qty] of ranked.slice(0,8)) bar(topReasons,reasons[id],qty,ranked[0][1]);
        const full=node('details');
        full.append(node('summary','','Ver todas las tipificaciones por mes ('+fmt(ranked.length)+')'));
        const matrix=ranked.map(([id,qty])=>[reasons[id],[...byMonth.map(x=>fmt(x.get(id)??0)),fmt(qty),percent(qty,n)]]);
        matrix.push(['Total',[...data.months.map(x=>fmt(x.counts[0])),fmt(n),percent(n,n)],true]);
        table('Distribución mensual',['Tipificación',...data.months.map(monthLabel),'Total','% del total'],matrix,full);
        full.append(node('p','','Cada caso se cuenta en el mes del contacto original. Los meses parciales tienen la cobertura indicada arriba.'));
        topics.append(topReasons,full);
      }
      root.append(topics);
      return;
    }

    const review=snapshot.supportReview;
    const checked=review?.months?.find(x=>x.from.slice(0,7)===m.month);
    if (checked) {
      const block=card('Contraste con DAKSO · '+stamp(checked.from)+' – '+stamp(checked.through));
      block.classList.add('rp-compare');
      const different=checked.lower+checked.higher;
      block.append(node('p','','Se compararon '+fmt(checked.rows)+' casos por teléfono y fecha de inicio en Venezuela. Cada conversación con mensajes del cliente se cuenta una vez.'));
      const summary=node('div','rp-stats');
      for (const [label,value,note] of [
        ['Contactos en el Excel',checked.reported,'Según el seguimiento de soporte'],
        ['Conversaciones en DAKSO',checked.unique,'ID distintos en las fechas revisadas'],
        ['Casos con igual cantidad',checked.same,percent(checked.same,checked.rows)+' del total revisado'],
        ['Casos con diferencias',different,fmt(checked.lower)+' con menos y '+fmt(checked.higher)+' con más en DAKSO']
      ]) {
        const box=node('div','rp-gap');
        box.append(node('small','',label),node('strong','',fmt(value)),node('small','',note));
        summary.append(box);
      }
      block.append(summary);
      const line=s=>block.append(node('p','',s));
      line('En '+fmt(checked.minThree)+' casos hubo al menos tres conversaciones el mismo día. Al contar las 24 horas que terminan con el último contacto de ese día, '+fmt(checked.rolling)+' casos alcanzan ese umbral.');
      if (checked.zero) line('El grupo con menos contactos incluye '+fmt(checked.zero)+(checked.zero===1?' caso sin conversación localizada':' casos sin conversación localizada')+' para el teléfono y la fecha indicados. Conviene verificar esos datos.');
      if (checked.through!==m.month+'-'+String(m.days.at(-1)[0]).padStart(2,'0') ||
          checked.from!==m.month+'-'+String(m.days[0][0]).padStart(2,'0') ||
          checked.rows!==n || checked.reported!==contacts) {
        line('Este cruce conserva el corte indicado en su título. Los indicadores superiores reflejan el Excel actualizado.');
      }
      const extra=node('details');
      extra.append(node('summary','','Cómo se compararon los contactos'));
      extra.append(node('p','','De los '+fmt(different)+' casos con diferencias, '+fmt(checked.same24)+' coinciden al usar la ventana de 24 horas. Esta segunda comprobación conserva el conteo diario y las cifras originales del Excel.'));
      if (checked.multi) extra.append(node('p','','En '+fmt(checked.multi)+(checked.multi===1?' fila con varios teléfonos se reunieron':' filas con varios teléfonos se reunieron')+' los ID de todos los números registrados, sin duplicados.'));
      extra.append(node('p','','El conteo considera todos los motivos. Para confirmar una misma falla, revisa el contrato y la descripción del caso. Outbound cuenta respuestas dentro del chat.'));
      block.append(extra);
      const sample=review.sample;
      if (sample && sample.through===checked.through) {
        line('Muestra del '+stamp(sample.date)+' · De '+fmt(sample.total)+' chats recientes, '+fmt(sample.total-sample.web)+' tenían teléfono comparable y '+fmt(sample.linked)+' coincidieron con el archivo. Se detectaron '+fmt(sample.repeat)+' números con dos contactos en 24 horas y '+fmt(sample.threshold)+' con tres o más. El chat web quedó sin identificar. La muestra se excluye del cierre anterior.');
      }
      root.append(block);
    }
    const dayCard=card('Casos por día de contacto');
    const plot=node('div','rp-plot');
    plot.setAttribute('role','list');
    plot.setAttribute('aria-label','Casos por día');
    plot.tabIndex=0;
    const points=new Map(m.days), peak=Math.max(1,...points.values());
    for(let day=m.days[0][0];day<=m.days.at(-1)[0];day++){
      const value=points.get(day),col=node('div','rp-column'),bar=node('i');
      col.setAttribute('role','listitem');
      col.title='Día '+day+' · '+(value==null?'Sin registros':value+' casos');
      col.setAttribute('aria-label',col.title);
      bar.style.height=((value||0)*98/peak)+'px';
      col.append(node('b','',value??'—'),bar,node('small','',day));
      plot.append(col);
    }
    const prev=data.months[data.months.indexOf(m)-1], comparable=prev&&new Map(prev.days);
    const [year,month]=m.month.split('-').map(Number);
    let note='El gráfico muestra los días cubiertos por el archivo. El guion indica un día sin registros.';
    if(prev && prev.month===new Date(Date.UTC(year,month-2,1)).toISOString().slice(0,7) &&
        m.days.length===m.days.at(-1)[0]-m.days[0][0]+1 && m.days.every(([d])=>comparable.has(d))){
      const prior=m.days.reduce((s,[d])=>s+comparable.get(d),0),diff=n-prior;
      note='Días '+range(m)+' de '+monthLabel(prev).toLowerCase()+' · '+fmt(prior)+' casos. '+
        (diff===0?'El período seleccionado registró la misma cantidad.':'El período seleccionado registró '+fmt(Math.abs(diff))+' casos '+(diff>0?'más':'menos')+'.');
    }
    dayCard.append(node('p','',note),plot);
    root.append(dayCard);

    function bar(parent,name,value,scale) {
      const line=node('div','rp-bar'),track=node('div','rp-track'),fill=node('i','rp-fill');
      fill.style.width=(100*value/Math.max(1,scale))+'%';
      track.append(fill);
      line.append(node('span','',name),track,node('b','',fmt(value)+' · '+percent(value,n)));
      parent.append(line);
    }
    const pair=node('div','rp-pair'),topics=card('Tipificaciones'),actions=card('Visitas y escalamientos');
    const ranked=m.reasons.slice().sort((a,b)=>b[1]-a[1]);
    const more=node('details');
    more.append(node('summary','','Ver las demás tipificaciones'));
    ranked.forEach(([id,count],i)=>bar(i<6?topics:more,reasons[id],count,ranked[0][1]));
    if (ranked.length>6) topics.append(more);
    if (!ranked.length) topics.append(node('p','','Sin casos para este mes.'));
    bar(actions,'Con visita registrada',visits,n);
    actions.append(node('p','',fmt(visitMissing)+(visitMissing===1?' caso':' casos')+' sin dato de visita.'));
    for (const [name,total] of [['Campo',field],['Administración',admin],['Ventas',sales],['Sin destino especificado',raised-field-admin-sales]]) {
      if(total) bar(actions,name,total,n);
    }
    actions.append(node('p','','Los porcentajes usan todos los casos del mes. Un caso puede incluir una visita y un escalamiento.'));
    pair.append(topics,actions);
    root.append(pair);

    function table(heading,head,rows,destination=root) {
      const box=card(heading),wrap=node('div','tablewrap'),el=node('table');
      const headerRow=el.createTHead().insertRow(),tbody=el.createTBody();
      for (const name of head) headerRow.append(node('th','',name));
      for(const [label,values,selected,key] of rows) {
        const tr=tbody.insertRow();
        if(selected) tr.className='rp-picked';
        const heading=node('th');
        if (key && !selected) {
          const link=node('button','rp-link',label);
          link.type='button';
          link.addEventListener('click',()=>chooseMonth(key));
          heading.append(link);
        } else heading.textContent=label;
        tr.append(heading);
        for(const value of values) tr.append(node('td','',value));
      }
      wrap.append(el);
      box.append(wrap);
      destination.append(box);
    }
    const columns=['Casos','Finalizados','Abiertos','Sin estado','Escalados','% de cierre'];
    const cells=([total,yes,no,up])=>[total,yes,no,total-yes-no,up,percent(yes,total)];
    if (m.sites.length) table('Resultados por sede',['Sede',...columns],
      m.sites.slice().sort((a,b)=>b[1]-a[1]).map(([id,...values])=>[sites[id],cells(values)]));
    table('Histórico de seguimiento',['Mes de contacto','Días',...columns],
      data.months.slice().reverse().map(x=>[monthLabel(x),[range(x),...cells(x.counts)],x===m,x.month]));
    const quality=card('Calidad del seguimiento');
    const missingReason=m.reasons.find(([id])=>id===0)?.[1]??0;
    const gaps=[['Sin estado de cierre',n-done-open],['Sin tipificación',missingReason],
      ['Sin dato de visita',visitMissing],['Sin dato de escalamiento',escMissing]];
    const qualityList=node('div','rp-stats');
    for (const [label,value] of gaps) {
      const gap=node('div','rp-gap');
      gap.append(node('small','',label),node('strong','',fmt(value)));
      qualityList.append(gap);
    }
    quality.append(qualityList,node('p','','Un mismo caso puede tener varios campos pendientes. Cada cifra se cuenta por separado. Los casos abiertos tienen un «No» explícito en «Caso finalizado».'));
    root.append(quality);
    const guide=node('details','card');
    guide.append(node('summary','','Cómo verificar y documentar una reincidencia'),
      node('p','','El dashboard resume el Excel de seguimiento de DAKSO. Se incluyen los casos de soporte técnico con tres o más contactos consignados en el archivo. Se excluyen los chats de prueba y las cantidades sin confirmar. Se toma el número inicial de contactos, sin sumar las notas entre paréntesis.'),
      node('p','','Para corroborar el registro, busca el teléfono y el contrato en Recent Conversations. Revisa el período y cuenta los ID de conversación distintos. Outbound indica respuestas enviadas dentro de cada conversación. Verifica que el motivo se repita antes de atribuir los contactos a una misma falla.'),
      node('p','','En el registro privado anota el período revisado, los ID, la falla descrita, las pruebas realizadas y su resultado. Si se transfiere el caso, registra el área responsable, el ticket si existe y el próximo paso. Confirma la solución antes de documentar el cierre. Una respuesta sobre la fecha de visita puede resolver la consulta mientras la falla sigue abierta.'),
      node('p','','La fecha corresponde al contacto original consignado en el Excel. Si se repiten fecha y hora, contrato, teléfono y cantidad de contactos entre hojas, se conserva el último estado informado. Un cliente puede tener varios casos. La tasa de cierre divide los finalizados entre todos los casos del mes, incluidos los que siguen sin estado.'));
    root.append(guide);
  }

  const buttons = Array.from(menu.querySelectorAll('button'));
  const groups = [
    ['Inteligencia ejecutiva', ['Último corte', 'Dirección ejecutiva']],
    ['Gestión operativa', ['Genesys Cloud', 'Departamentos', 'Clientes y sedes']],
    ['IA y automatización', ['Thor y Dakso', 'Tipificaciones', 'Odoo', 'WhatsApp']],
    ['Experiencia del cliente', [repeatPage]],
    ['Gestión del personal', ['Personal', 'Rendimiento de agentes', 'Estados usuarios', 'Guardias y horarios']],
    ['Gestión financiera', ['Gestión financiera']],
    ['Seguimiento y control', ['Impacto evolutivos', 'Incidentes y proyectos', 'Gestión regulatoria', 'Control de información']]
  ];
  const buttonLabel = b => (b.dataset.page || b.textContent).replace(/\s*🔒\s*/g, '').trim();
  const sections = groups.map(([label, entries]) => {
    const section = node('div', 'ui1-nav-group');
    const heading = node('div', 'ui1-nav-heading', label);section.append(heading);
    entries.forEach(entry => {
      const b = buttons.find(x => entry === 'Último corte' ? buttonLabel(x).startsWith(entry) : buttonLabel(x) === entry);
      if (!b) return;
      const labelText = buttonLabel(b);
      if (!b.dataset.page && entry !== 'Último corte') b.dataset.page = labelText;
      b.dataset.ui1Label = labelText;
      const labelNode = node('span', 'ui1-nav-label');
      while (b.firstChild) labelNode.append(b.firstChild);
      const name = entry === 'Último corte' || /Guardias|Estados/.test(entry) ? 'clock' : /agentes|Personal|Clientes/.test(entry) ? 'users' : /Thor|WhatsApp|Reincidencias/.test(entry) ? 'message' : /Dirección/.test(entry) ? 'overview' : /Genesys|Departamentos|Impacto/.test(entry) ? 'chart' : /Control|regulatoria/.test(entry) ? 'check' : 'document';
      b.append(icon(name), labelNode);section.append(b);
    });
    menu.append(section);return section;
  });
  // Preserve any future menu item that is not listed in the known groups.
  buttons.filter(b => b.parentNode === menu).forEach(b => sections[sections.length - 1].append(b));
  const searchLabel = node('label', 'ui1-nav-search');
  const search = node('input');search.type = 'search';search.id = 'ui1-nav-search';search.placeholder = 'Buscar sección…';search.setAttribute('aria-label', 'Buscar sección del dashboard');search.autocomplete = 'off';
  searchLabel.append(icon('search'), search);aside.insertBefore(searchLabel, menu);
  const noSections = node('p', 'ui1-nav-empty', 'No hay secciones con ese nombre.');noSections.hidden = true;menu.append(noSections);
  search.addEventListener('input', () => {
    const query = normalizeText(search.value);let visible = 0;
    sections.forEach(section => {
      let groupCount = 0;
      section.querySelectorAll('button').forEach(b => {b.hidden = !normalizeText(b.dataset.ui1Label || buttonLabel(b)).includes(query);if (!b.hidden) groupCount++;});
      section.hidden = groupCount === 0;visible += groupCount;
    });noSections.hidden = visible !== 0;
  });
  search.addEventListener('keydown', e => {
    if (e.key === 'Escape' && search.value) {search.value = '';search.dispatchEvent(new Event('input'));e.preventDefault();e.stopPropagation();}
    if (e.key === 'Enter') {const match = buttons.find(b => !b.hidden && !b.closest('[hidden]'));if (match) {e.preventDefault();match.click();}}
  });

  const toggle = node('button', 'ui1-menu-toggle');toggle.type = 'button';toggle.id = 'ui1-menu-button';toggle.setAttribute('aria-label', 'Abrir menú');toggle.setAttribute('aria-controls', aside.id);toggle.setAttribute('aria-expanded', 'false');toggle.append(icon('menu'));header.prepend(toggle);
  const close = node('button', 'ui1-nav-close', '×');close.type = 'button';close.id = 'ui1-menu-close';close.setAttribute('aria-label', 'Cerrar menú');aside.prepend(close);
  const scrim = node('button', 'ui1-scrim');scrim.type = 'button';scrim.tabIndex = -1;scrim.setAttribute('aria-label', 'Cerrar menú');document.body.append(scrim);
  const media = window.matchMedia('(max-width: 900px)');let menuOpen = false;
  function setMenu(open, restoreFocus) {
    menuOpen = Boolean(open && media.matches);document.body.classList.toggle('ui1-menu-open', menuOpen);
    toggle.setAttribute('aria-expanded', String(menuOpen));toggle.setAttribute('aria-label', menuOpen ? 'Cerrar menú' : 'Abrir menú');
    aside.inert = media.matches && !menuOpen;main.inert = menuOpen;
    if (menuOpen) search.focus();else if (restoreFocus && media.matches) toggle.focus();
  }
  toggle.addEventListener('click', () => setMenu(!menuOpen, true));close.addEventListener('click', () => setMenu(false, true));scrim.addEventListener('click', () => setMenu(false, true));
  if (media.addEventListener) media.addEventListener('change', () => setMenu(false, aside.contains(document.activeElement)));
  setMenu(false, false);
  document.addEventListener('keydown', e => {
    if (menuOpen && e.key === 'Escape') {e.preventDefault();setMenu(false, true);return;}
    if (menuOpen && e.key === 'Tab') {
      const focusable = Array.from(aside.querySelectorAll('button,input,a,select')).filter(x => !x.hidden && !x.disabled && !x.closest('[hidden]'));
      const first = focusable[0],last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {e.preventDefault();last.focus();}
      else if (!e.shiftKey && document.activeElement === last) {e.preventDefault();first.focus();}
    }
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') && !document.activeElement?.isContentEditable) {e.preventDefault();if (media.matches) setMenu(true, false);search.focus();}
  });

  const title = document.getElementById('title');title.tabIndex = -1;
  const subtitle = node('p', 'ui1-subtitle');title.after(subtitle);
  const status = node('div', 'ui1-statusbar');subtitle.after(status);
  const visiblePeriod = node('strong', 'ui1-period-scope');
  status.append(visiblePeriod);
  const cutoff = /^\d{4}-\d{2}-\d{2}$/.test(snapshot?.date || '') ? snapshot.date : null;
  if (cutoff) {
    const cutoffLabel = cutoff.slice(8) + '/' + cutoff.slice(5,7) + '/' + cutoff.slice(0,4);
    status.append(node('span', '', 'Último corte operativo · ' + cutoffLabel));
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Caracas',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
      const get = part => parts.find(x => x.type === part).value;
      const today = get('year') + '-' + get('month') + '-' + get('day');
      const age = Math.round((Date.parse(today + 'T00:00:00Z') - Date.parse(cutoff + 'T00:00:00Z')) / 86400000);
      if (age > 1) status.append(node('span', 'ui1-age', 'Corte de hace ' + age + ' días'));
    } catch (_) { /* The explicit cutoff remains available when Intl is unavailable. */ }
    status.append(node('span', '', 'Hora Venezuela'));
  }
  const descriptions = {
    [repeatPage]:'Casos de soporte técnico con tres o más contactos en el Excel de seguimiento de DAKSO.',
    'Dirección ejecutiva':'Resultados, servicio y automatización.',
    'Departamentos':'Compara la demanda y atención por área.',
    'Genesys Cloud':'Explora colas, canales y tiempos de atención.',
    'Rendimiento de agentes':'Compara equipos de Soporte por canal, nivel y período.',
    'Estados usuarios':'Compara tiempos de presencia y enrutamiento por equipo, nivel y agente.',
    'Thor y Dakso':'Resultados de atención y evolución del canal virtual.',
    'Tipificaciones':'Motivos de atención de Thor y Genesys, con su cobertura y fechas.',
    'Personal':'Licencias por departamento, directorio y plantilla de Soporte.',
    'Personal de Soporte':'Licencias por departamento, directorio y plantilla de Soporte.',
    'Clientes y sedes':'Bases de clientes y comparativas por sede.',
    'Guardias y horarios':'Calendario de agentes, turnos nocturnos y líderes de guardia semanal.',
    'Odoo':'Tickets y cobertura de la información disponible.',
    'WhatsApp':'Histórico de mensajería y referencias de consumo.',
    'Gestión financiera':'Facturación, conciliaciones y escenarios.',
    'Impacto evolutivos':'Iniciativas y análisis de impacto.',
    'Incidentes y proyectos':'Seguimiento operativo y evolución de la plataforma.',
    'Gestión regulatoria':'Referencias e información reportada.',
    'Control de información':'Cobertura, trazabilidad y calidad de las fuentes.'
  };
  const personnelScope=staff?.unavailable?'Inventario de Genesys no disponible.':staff?
    'Genesys Cloud · '+new Intl.DateTimeFormat('es-VE',{timeZone:'America/Caracas',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(staff.date))+' · Hora de Venezuela · Una cuenta puede ser compartida.':
    'Inventario histórico de referencia.';
  const ownScope = {
    [repeatPage]:'Cada caso se agrupa por la fecha del contacto original y muestra el último estado registrado.',
    'Clientes y sedes':'Esta vista usa las bases y fechas de referencia indicadas en cada sección; no cambia con el período mensual.',
    'Personal':personnelScope,
    'Personal de Soporte':personnelScope,
    'Guardias y horarios':duty?.unavailable?'No se pudo abrir el cronograma de guardias. Recarga la página. Se muestran las jornadas de referencia.':duty?.january?'Guardias de noviembre de 2026 a enero de 2027 · Horario de Venezuela.':duty?'Guardias del 7 de noviembre de 2026 al 1 de enero de 2027 · Turnos de agentes del 30 de noviembre al 3 de enero.':'Jornadas y guardias de noviembre de 2026.',
    'Control de información':'Control del último corte disponible y archivo de referencias. El alcance se indica en cada fuente.'
  };
  const annualOption = Array.from(periodControl.options).find(o => o.value === 'annual');
  if (annualOption) annualOption.textContent = 'Acumulado disponible';
  const queries = new Map();let pageBefore = '';let scheduled = false;let restoring = null;let focusAfterNavigation = false;

  function foldExecutiveArchive() {
    if (currentPage !== 'Dirección ejecutiva') return;
    // Current-period charts remain visible; the existing archive keeps its scope and content.
    Array.from(host.children).filter(e => e.tagName === 'DETAILS').forEach(detail => {
      const summary = detail.querySelector('summary');
      if (summary?.textContent.trim() !== 'Otros indicadores históricos y fuentes con corte anterior') return;
      detail.classList.add('ui1-report-archive');
    });
  }

  function emptyViews() {
    if (!['WhatsApp','Gestión regulatoria'].includes(currentPage) || host.querySelector('#ui1-empty-state') || host.querySelector('#adminForm42')) return;
    if (host.querySelector('table,.kpi,.card') || !/No hay datos mensuales verificables/.test(host.textContent)) return;
    const original = Array.from(host.childNodes);
    const card = node('section', 'card ui1-empty');card.id = 'ui1-empty-state';
    const symbol = node('div','ui1-empty-symbol');symbol.append(icon('document'));card.append(symbol);
    card.append(node('h3','', 'Sin reporte para ' + periodControl.options[periodControl.selectedIndex].textContent));
    card.append(node('p','', currentPage === 'WhatsApp' ? 'El histórico de mensajería de esta sección no tiene un reporte para el período seleccionado. Las conversaciones de DAKSO se consultan por separado en THOR y Dakso.' : 'No hay un reporte regulatorio mensual incorporado para este período. Puedes consultar los informes y referencias disponibles en el acumulado.'));
    card.append(node('p','', 'Sin información verificada no significa cero actividad.'));
    const historyButton = node('button', 'action ui1-action-primary', 'Consultar histórico disponible');historyButton.type = 'button';historyButton.addEventListener('click', () => {periodControl.value = 'annual';periodControl.dispatchEvent(new Event('change', {bubbles:true}));});card.append(historyButton);
    if (currentPage === 'WhatsApp') {const thorButton = node('button','action','Ver conversaciones de THOR');thorButton.type='button';thorButton.addEventListener('click',()=>show('Thor y Dakso'));card.append(thorButton);}
    const detail = node('details', 'ui1-empty-detail');detail.append(node('summary','','Notas de la fuente'));
    const seen = new Set();original.forEach(el => {const text = el.textContent?.trim();if (text && !seen.has(text)) {seen.add(text);detail.append(el);}});card.append(detail);host.replaceChildren(card);
  }

  const tableSizes = new ResizeObserver(entries => {
    for (const {target} of entries) {
      const wrap = target.closest('.ui1-table-scroll');
      const hint = wrap?.nextElementSibling;
      if (hint?.classList.contains('ui1-table-hint')) hint.hidden = wrap.scrollWidth <= wrap.clientWidth + 1;
    }
  });
  function decorateTables() {
    tableSizes.disconnect();
    const tables = Array.from(host.querySelectorAll('table'));
    tables.forEach((table, idx) => {
      if (table.closest('#ui1-empty-state,#tn-sla,#tn-bi-v4,#tn-exec-voice,#tn-capacity-v4,#tn-meta,#tn-performance,#tn-team-states')) return;
      const rows = Array.from(table.tBodies).flatMap(body => Array.from(body.rows));
      let wrap = table.parentElement;
      if (!wrap.classList.contains('tablewrap') && !wrap.classList.contains('thorv2-table') && !wrap.classList.contains('ui1-table-scroll')) {wrap = node('div','tablewrap');table.replaceWith(wrap);wrap.append(table);}
      wrap.classList.add('ui1-table-scroll');
      const heading = table.closest('.card,section,details')?.querySelector('h3,h4,summary')?.textContent?.trim() || 'Tabla ' + (idx + 1);
      wrap.setAttribute('role','region');wrap.setAttribute('aria-label', heading + ' · tabla desplazable');wrap.tabIndex = 0;
      for (const row of table.rows) {
        for (const cell of row.cells) {
          if (cell.tagName === 'TH' && !cell.hasAttribute('scope')) cell.scope = row === table.rows[0] || row.parentElement === table.tHead ? 'col' : 'row';
        }
      }
      const count = table.rows[0]?.cells.length || 0;
      if (count > 5) table.classList.add('ui1-table-wide');
      if (!table.dataset.ui1Decorated) {
        for (let c=1;c<count;c++) {
          const sample=rows.slice(0,15).map(row => row.cells[c]?.textContent?.trim()).filter(Boolean);
          const numeric=sample.length && sample.filter(t => /^(?:N\/D|—|–|[-+−]?[\d$€]|USD\s*\d)/.test(t)).length/sample.length >= .7;
          if (numeric) Array.from(table.rows).forEach(row => row.cells[c]?.classList.add('ui1-number'));
        }
        for (const row of rows) for (const cell of row.cells) {
          if (/^(N\/D|—)$/.test(cell.textContent.trim())) cell.classList.add('ui1-missing');
        }
        table.dataset.ui1Decorated='true';
        if (rows.length >= 12 && !table.closest('#tip1-table-host')) {
          const key=[currentPage,periodControl.value,heading,idx].join('|');
          const tools=node('div','ui1-table-tools');const label=node('label');
          const input=node('input');input.type='search';input.id='ui1-table-search-'+idx;input.placeholder='Buscar en filas mostradas…';input.setAttribute('aria-label','Buscar en filas mostradas de '+heading);input.value=queries.get(key)||'';
          label.append(input);tools.append(label);const counter=node('span','ui1-table-count');counter.setAttribute('aria-live','polite');tools.append(counter);wrap.before(tools);
          const printNote=node('p','ui1-table-print-note');wrap.before(printNote);
          const empty=node('p','ui1-table-empty','No hay coincidencias en las filas mostradas.');empty.hidden=true;wrap.after(empty);
          const searchRows=rows.map(row=>({row,text:normalizeText(row.textContent)}));
          const filter=()=>{const q=normalizeText(input.value.trim());let visible=0;searchRows.forEach(item=>{item.row.hidden=Boolean(q&&!item.text.includes(q));if(!item.row.hidden)visible++;});counter.textContent=visible+' de '+rows.length+' filas';printNote.textContent=q?'Filtro en filas mostradas: '+input.value+' · '+counter.textContent:'';empty.hidden=visible!==0;queries.set(key,input.value);};
          input.addEventListener('input',filter);filter();
        }
      }
      if (count > 5 && !wrap.nextElementSibling?.classList.contains('ui1-table-hint')) {
        const hint=node('p','ui1-table-hint','Desplaza la tabla para consultar todas las columnas.');wrap.after(hint);
      }
      if (count > 5) {
        tableSizes.observe(wrap);
        tableSizes.observe(table);
      }
    });
  }

  function decorateControls() {
    Array.from(host.querySelectorAll('select,input')).forEach((control, idx) => {
      if (control.closest('.ui1-table-tools,#tn-bi-v4,#tn-exec-voice,#tn-capacity-v4,#tn-meta,#tn-performance,#tn-team-states')) return;
      if (!control.id) control.id='ui1-field-'+slug(currentPage)+'-'+idx;
      const label=control.closest('label');if(label){label.htmlFor=control.id;const textLabel=label.cloneNode(true);textLabel.querySelectorAll('select,input,button').forEach(el=>el.remove());const name=textLabel.textContent.trim().replace(/\s+/g,' ');if(name&&!control.hasAttribute('aria-label')&&!control.hasAttribute('aria-labelledby'))control.setAttribute('aria-label',name);const parent=label.parentElement;if(parent&&parent.querySelectorAll('label select,label input').length>1)parent.classList.add('ui1-filters');}
      if (!label && !control.getAttribute('aria-label') && !document.querySelector('label[for="'+control.id+'"]')) control.setAttribute('aria-label',control.getAttribute('placeholder')||'Filtro de '+currentPage);
    });
    // Both legacy controls reflect the same global month; retain their nodes for existing handlers.
    ['execPeriod52','gf43_month'].forEach(id=>{const control=document.getElementById(id);if(control?.closest('label'))control.closest('label').hidden=true;});
  }

  function sectionLinks() {
    const old=host.querySelector('#ui1-section-links');if(old)old.remove();
    const headings=Array.from(host.querySelectorAll('h3')).filter(h=>!h.closest('#adminForm42,#ui1-empty-state'));
    if(headings.length<4)return;
    const bar=node('div','ui1-contents');bar.id='ui1-section-links';
    const label=node('label','','En esta vista');label.htmlFor='ui1-section-select';bar.append(label,node('span','ui1-section-count',headings.length+' secciones'));
    const select=node('select');select.id='ui1-section-select';const prompt=node('option','','Ir a una sección…');prompt.value='';select.append(prompt);
    headings.forEach((h,i)=>{if(!h.id||h.id.startsWith('ui1-section-'))h.id='ui1-section-'+i;h.tabIndex=-1;const option=node('option','',h.textContent);option.value=h.id;select.append(option);});
    select.addEventListener('change',()=>{const target=document.getElementById(select.value);if(!target)return;let parent=target.parentElement;while(parent&&parent!==host){if(parent.tagName==='DETAILS')parent.open=true;parent=parent.parentElement;}target.focus({preventScroll:true});target.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});select.value='';});bar.append(select);
    const quality=host.querySelector('#quality-notice-v2');if(quality&&quality.parentElement===host)quality.after(bar);else host.prepend(bar);
  }

  let selectedDutyDay = '';
  function showDutyCalendar() {
    if (currentPage !== 'Guardias y horarios' || !duty || duty.unavailable || host.querySelector('#adminForm42,#tn-roster')) return;
    const {days,teams,weekends,january} = duty;
    const directory=staff?.supportDirectory;
    const people=directory?.rows||[];
    const groups=directory?.groups||[];
    const indices=groups.flat();
    const complete=groups.length===7&&indices.length===people.length&&new Set(indices).size===people.length&&indices.every(i=>Number.isInteger(i)&&people[i]);
    const words=name=>normalizeText(name).split(/[^a-z0-9]+/).filter(Boolean);
    function resolveMember(raw){
      const tokens=words(raw);
      const alias=directory?.aliases?.find(([name])=>words(name).join(' ')===tokens.join(' '));
      if(alias)return people[alias[1]];
      const matches=people.filter(([name])=>{
        const parts=words(name);
        return tokens.length>=2&&parts[0]===tokens[0]&&tokens.every(t=>parts.includes(t));
      });
      return matches.length===1?matches[0]:null;
    }
    function nightRoles(number){
      const n=directory?.nights?.[Number(number)-1];
      if(!complete||!n?.leader||n.chats?.length!==2)return null;
      const ids=[...n.chats,n.voice];
      if(new Set(ids).size!==3||!ids.every(i=>groups[4].includes(i)))return null;
      return [['Líder',n.leader],['Chats',n.chats.map(i=>people[i][0]).join(' · ')],['Llamadas',people[n.voice][0]]];
    }
    function showRoles(parent,entries){
      const row=node('div','tn-leaders');
      for(const [role,name] of entries){
        const entry=node('div','tn-post');
        entry.append(node('small','',role),node('strong','',name));row.append(entry);
      }
      parent.append(row);
    }
    const januaryDay=iso=>Boolean(january&&iso>='2027-01-04'&&iso<='2027-01-31');
    const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Caracas',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const fmt = (date,opts) => new Intl.DateTimeFormat('es-VE',{timeZone:'UTC',...opts}).format(new Date(date+'T12:00:00Z'));
    const full = date => fmt(date,{weekday:'long',day:'numeric',month:'long',year:'numeric'});
    const short = date => fmt(date,{day:'numeric',month:'short'});
    const roles = ['Supervisión','Nivel 2','Genesys'];
    const root = node('div');root.id='tn-roster';
    const section = title => {
      const card=node('section','card');card.append(node('h3','',title));root.append(card);return card;
    };
    function contact(cell,p) {
      const name=node('strong','',p.name);
      if(!/^584\d{9}$/.test(p.phone||'')){cell.append(name);return;}
      const label='+'+p.phone.slice(0,2)+' '+p.phone.slice(2,5)+' '+p.phone.slice(5,8)+' '+p.phone.slice(8);
      const link=node('a','tn-chat');
      link.href='https://wa.me/'+p.phone;
      link.target='_blank';link.rel='noopener noreferrer';link.referrerPolicy='no-referrer';
      link.title='Abrir WhatsApp de '+p.name;
      link.setAttribute('aria-label',link.title+' · '+label+' · Se abre en otra pestaña');
      link.append(name,node('span','tn-phone',label));
      cell.append(link);
    }
    // Weekly duty and individual shifts are independent. Use civil dates, even across years.
    const addDays=(iso,n)=>new Date(Date.parse(iso+'T00:00:00Z')+86400000*n).toISOString().slice(0,10);
    const weeks=[...weekends.map(w=>({...w,end:addDays(w.sat,6)})),...(january?.weeks||[])].sort((a,b)=>a.sat.localeCompare(b.sat));
    const shift=new Map([...days,...(january?.days||[])].map(d=>[d.date,d]));
    const assignment=new Map();
    for(const week of weeks)for(let iso=week.sat;iso<=week.end;iso=addDays(iso,1))assignment.set(iso,week);
    const dated=[...new Set([...assignment.keys(),...shift.keys()])].sort();
    const months=[...new Set(dated.map(d=>d.slice(0,7)))];
    const range=w=>short(w.sat)+' – '+short(w.end)+(w.sat.slice(0,4)!==w.end.slice(0,4)?' '+w.end.slice(0,4):'');
    const current=weeks.find(w=>w.sat<=today&&w.end>=today);
    const teamAt=iso=>shift.get(iso)?.team||assignment.get(iso)?.team;
    const calendar=section('Calendario de guardias');
    const nav=node('div','tn-months'),info=node('div','tn-day-info'),grid=node('div','tn-cal');
    nav.setAttribute('role','group');nav.setAttribute('aria-label','Mes del calendario de guardias');
    info.setAttribute('aria-live','polite');
    const monthButtons=new Map(),controls=new Map(),bands=new Map();
    let visibleMonth='';
    function leaders(week){
      const el=node('div','tn-leaders');
      if(!week){el.append(node('span','tn-muted','Líderes pendientes de confirmación'));return el;}
      week.people.forEach((person,i)=>{
        const entry=node('div','tn-post');
        entry.append(node('small','',roles[i]));contact(entry,person);el.append(entry);
      });
      return el;
    }
    function select(iso){
      selectedDutyDay=iso;
      const week=assignment.get(iso),team=teamAt(iso),day=shift.get(iso);
      controls.forEach((btn,key)=>btn.setAttribute('aria-pressed',String(iso===key)));
      for(const band of new Set(bands.values()))band.classList.toggle('tn-chosen',band===bands.get(iso));
      info.replaceChildren(node('strong','tn-hot',full(iso)));
      if(week)info.append(node('span','tn-range','Guardia del '+range(week)));
      updateRoster(iso);
      const members=januaryDay(iso)?january.teams:teams;
      info.append(leaders(week));
      const inJanuary=iso.startsWith('2027-01');
      if(team)info.append(node('p','',day?'Equipo '+team+' · '+members[team].map(name=>inJanuary?(resolveMember(name)?.[0]||name):name).join(', '):'Equipo '+team+' · Guardia semanal'));
      const rolesForNight=inJanuary&&day&&nightRoles(day.night);
      if(rolesForNight){
        info.append(node('strong','tn-hot','Madrugada · Equipo '+day.night));
        showRoles(info,rolesForNight);
      }else if(day)info.append(node('p','','Noche '+day.night+' · '+members[day.night].join(', ')));
      else info.append(node('p','tn-muted','Turno nocturno sin programación disponible para esta fecha.'));
    }
    function weekRow(first){
      const week=assignment.get(first);
      const band=node('div','tn-week');
      const head=node('div','tn-band');
      const label=node('div','tn-interval');
      const valid=Array.from({length:7},(_,i)=>addDays(first,i)).filter(d=>assignment.has(d)||shift.has(d));
      label.append(node('strong','',week?range(week):short(valid[0])+' – '+short(valid.at(-1))));
      if(week&&current===week)label.append(node('small','tn-now','En curso'));
      head.append(label,leaders(week));
      band.append(head);
      valid.forEach(d=>bands.set(d,band));
      const row=node('div','tn-week-grid');
      for(let j=0;j<7;j++){
        const iso=addDays(first,j),day=shift.get(iso),team=teamAt(iso);
        if(!day&&!assignment.has(iso)){row.append(node('span'));continue;}
        const other=!iso.startsWith(visibleMonth);
        const btn=node('button','tn-date'+(other?' tn-other':'')+(j<2?' tn-weekend':'')+(day?.marked?' tn-mark':''));
        btn.type='button';
        const owner=assignment.get(iso);
        const description=owner?owner.people.map((p,i)=>roles[i]+' '+p.name).join(', '):'Líderes por confirmar';
        btn.setAttribute('aria-label',full(iso)+', equipo '+team+(day?', noche '+day.night:'')+', '+description+(day?.marked?', fecha destacada':''));
        if(iso===today)btn.setAttribute('aria-current','date');
        const title=node('strong','',String(Number(iso.slice(-2))));
        if(other)title.append(node('span','tn-month-abbr',' '+fmt(iso,{month:'short'}).replace('.','')));
        const daytime=node('span');
        daytime.append(node('span','tn-full','Equipo '),node('span','',team));
        btn.append(title,daytime);
        if(day){
          const nighttime=node('small');
          nighttime.append(node('span','tn-full','Noche '),node('span','tn-short','N'),node('span','',String(day.night)));
          btn.append(nighttime);
        }
        btn.addEventListener('click',()=>select(iso));controls.set(iso,btn);row.append(btn);
      }
      band.append(row);grid.append(band);
    }
    function showMonth(month,preferred){
      visibleMonth=month;
      monthButtons.forEach((b,key)=>b.setAttribute('aria-pressed',String(key===month)));
      const dates=dated.filter(d=>d.startsWith(month));
      grid.replaceChildren();controls.clear();bands.clear();
      const titles=node('div','tn-week-grid');
      for(const label of ['Sáb','Dom','Lun','Mar','Mié','Jue','Vie'])titles.append(node('span','tn-weekday',label));
      grid.append(titles);
      const starts=new Set(dates.map(iso=>addDays(iso,-((new Date(iso+'T12:00:00Z').getUTCDay()+1)%7))));
      for(const first of starts)weekRow(first);
      const jan=month==='2027-01'&&january;
      hint.textContent=standardHint;
      select(controls.has(preferred)?preferred:dates.includes(today)?today:jan?'2027-01-04':dates[0]);
    }
    for(const month of months){
      const name=fmt(month+'-01',{month:'long',year:'numeric'});
      const btn=node('button','tn-month',name[0].toUpperCase()+name.slice(1));btn.type='button';
      btn.addEventListener('click',()=>showMonth(month));nav.append(btn);monthButtons.set(month,btn);
    }
    const standardHint='Cada guardia comienza el sábado y termina el viernes. Selecciona un día para ver sus equipos. Pulsa un contacto con teléfono para abrir su chat de WhatsApp. N1 y N2 son turnos nocturnos. Las fechas destacadas aparecen en ámbar.';
    const hint=node('p','tn-muted');
    calendar.append(nav,hint,info,grid);
    if(duty.januaryUnavailable)calendar.append(node('p','tn-muted','No se pudo abrir la actualización de enero. Recarga el dashboard.'));
    const initial=[selectedDutyDay,today,days[1].date].find(d=>dated.includes(d))||dated[0];
    const guard=section('Líderes de guardia por semana');
    const table=node('table'),head=node('thead'),body=node('tbody'),tr=node('tr');
    for(const label of ['Sábado a viernes','Equipo',...roles])tr.append(node('th','',label));
    head.append(tr);table.append(head,body);
    const weekRows=[];
    for(const w of weeks){
      const row=node('tr');
      row.append(node('th',w===current?'tn-hot':'',range(w)+(w===current?' · En curso':'')),node('td','',w.team));
      w.people.forEach(person=>{const cell=node('td');contact(cell,person);row.append(cell);});
      body.append(row);weekRows.push([row,w]);
    }
    guard.append(table);
    const rotationNote=node('p','tn-muted','Los turnos del 1 al 3 de enero corresponden al calendario de diciembre. La rotación semanal se dedujo del cronograma de enero y se muestra hasta el 31.');
    guard.append(rotationNote);
    const roster=section('Integrantes por jornada · Diciembre');
    const rosterTitle=roster.children[0];
    let lastRoster=null;
    function updateRoster(iso){
      const jan=januaryDay(iso);
      rotationNote.hidden=visibleMonth!=='2027-01';
      for(const [row,w] of weekRows)row.hidden=visibleMonth==='2027-01'?w.end<'2027-01-01':w.sat>='2027-01-01';
      const inJanuary=iso.startsWith('2027-01');
      const period=jan?'jan':inJanuary?'transition':'dec';
      if(lastRoster===period)return;
      lastRoster=period;
      const members=jan?january.teams:teams;
      const columns=node('div','tn-groups');
      for(const k of ['A','B','C','1','2','am']){
        const night=k==='1'||k==='2';
        const entries=inJanuary&&night&&nightRoles(k);
        const title=k==='am'?'Jornada de 7 a. m. a 4 p. m.':(night?(inJanuary?'Madrugada · Equipo ':'Noche '):'Equipo ')+k;
        const group=node('div','tn-group'),list=node('ul');
        group.append(node('strong','',title+' · '+(entries?'3 agentes':members[k].length)),list);
        if(entries){
          for(const [role,name] of entries){
            const item=node('li');item.append(node('strong','',role+' · '),node('span','',name));list.append(item);
          }
        }else for(const name of members[k])list.append(node('li','',inJanuary?(resolveMember(name)?.[0]||name):name));
        columns.append(group);
      }
      rosterTitle.textContent='Integrantes por jornada · '+(inJanuary?'Enero 2027':'Diciembre 2026');
      roster.replaceChildren(rosterTitle,columns);
      if(inJanuary&&complete){
        for(const [title,ids] of [['Coordinación',groups[0]],['Bequant',groups[6]]]){
          const group=node('div','tn-group'),list=node('ul');
          group.append(node('strong','',title+' · '+ids.length),list);
          for(const i of ids)list.append(node('li','',people[i][0]+' · '+people[i][1]));
          columns.append(group);
        }
        const validation=node('div','tn-group');
        validation.append(node('strong','','Validación de puerto'),node('p','','Función compartida por los '+people.filter(r=>r[1]==='Nivel 1').length+' agentes de Nivel 1.'));
        columns.append(validation);
        rosterTitle.after(node('p','tn-muted','Plantilla de Soporte · '+people.length+' personas. Los líderes de madrugada se muestran únicamente como responsables de sus equipos.'));
      }
      if(jan){
        const detail=node('details');
        detail.append(node('summary','tn-hot','Ver funciones por equipo y jornada de las 7 a. m.'));
        for(const k of ['A','B','C']){
          const names=members[k].map(name=>resolveMember(name)?.[0]||name);
          detail.append(node('h4','','Equipo '+k),node('p','','Nivel 2 · '+names[0]),
            node('p','','Chats · '+names.slice(1,8).join(', ')),
            node('p','','Llamadas · '+names.slice(8).join(', ')));
        }
        detail.append(node('p','','Jornada de 7 a. m. a 4 p. m. · '+members.am.map(name=>resolveMember(name)?.[0]||name).join(', ')));
        roster.append(detail);
      }
    }
    showMonth(initial.slice(0,7),initial);
    const context=host.querySelector('#ui1-view-context');
    if(context)context.after(root);else host.prepend(root);
  }

  function incidentFollowup() {
    const prior=snapshot?.incidentFollowup,add=snapshot?.newsV1;
    const data=!add?prior:!prior?add:{date:prior.date>add.date?prior.date:add.date,items:[...add.items,...prior.items.filter(p=>!add.items.some(a=>p.title===a.title&&p.date===a.date))].sort((a,b)=>b.date.localeCompare(a.date))};
    if (currentPage!=='Incidentes y proyectos' || !data || host.querySelector('#adminForm42,#incident-followup')) return;
    const dateLabel=date=>date.split('-').reverse().join('/');
    const monthly=new Intl.DateTimeFormat('es',{month:'long',timeZone:'UTC'}).format(new Date(data.date+'T12:00:00Z'));
    if (!['annual',monthly].includes(periodControl.value.toLowerCase())) return;
    const section=node('section','card');
    section.id='incident-followup';
    section.append(node('h3','','Seguimiento al '+dateLabel(data.date)));
    const controls=node('div','incident-controls');
    function picker(title,values) {
      const label=node('label','',title),select=node('select');
      for (const value of ['Todos',...new Set(values)]) select.add(new Option(value,value));
      label.append(select);controls.append(label);return select;
    }
    const type=picker('Tipo',data.items.map(row=>row.type));
    const status=picker('Estado',data.items.map(row=>row.status));
    const summary=node('p','ui1-muted');
    summary.setAttribute('aria-live','polite');
    const list=node('div','incident-list');
    function draw() {
      const visible=data.items.filter(row=>(type.value==='Todos'||row.type===type.value)&&(status.value==='Todos'||row.status===status.value));
      summary.textContent=visible.length+' de '+data.items.length+' asuntos en este seguimiento';
      list.replaceChildren();
      for (const row of visible) {
        const item=node('article','incident-item');
        item.append(node('small','',row.type+' · '+row.status),node('h4','',row.title),node('p','',row.update));
        const next=node('p','');next.append(node('strong','','Próximo paso sugerido · '),row.next);
        item.append(next,node('small','',dateLabel(row.date)+' · '+row.source));
        list.append(item);
      }
      if (!visible.length) list.append(node('p','','Sin asuntos para esta combinación de filtros.'));
    }
    type.onchange=draw;status.onchange=draw;draw();
    section.append(controls,summary,list);host.prepend(section);
  }

  // El histórico de noviembre trae su propia cabecera dentro del iframe.
  // Conservar el botón original para mantener su exportación y los filtros activos.
  const stateFrames = new WeakSet();
  function integrateStateFilters() {
    if (currentPage !== 'Estados usuarios') return;
    const frame = host.querySelector('iframe#usersStates41');
    if (!frame || stateFrames.has(frame)) return;
    stateFrames.add(frame);
    const compact = () => {
      const doc = frame.contentDocument;
      const banner = doc?.querySelector('body > header');
      const filters = doc?.querySelector('main > .filters');
      const csv = banner?.querySelector('button#export');
      if (!filters || !csv) return;
      filters.append(csv);
      filters.parentElement.style.paddingTop = '0';
      banner.remove();
    };
    frame.addEventListener('load', compact, true);
    if (frame.contentDocument?.readyState === 'complete') compact();
  }

  function supportTeamModel(directory){
    const {groups,rows:people,nights}=directory;
    const definitions=[['A','Equipo A',groups[1]],['B','Equipo B',groups[2]],['C','Equipo C',groups[3]],
      ...nights.map((n,i)=>[String(i+1),'Madrugada '+(i+1),[...n.chats,n.voice],n]),
      ['am','7 a. m. a 4 p. m.',groups[5]],['bq','Bequant',groups[6]]];
    const members=definitions.flatMap(([key,label,ids,night])=>ids.map(i=>({key,label,name:people[i][0],level:people[i][1],site:people[i][2],role:night?(i===night.voice?'Llamadas':'Chats'):'',i})));
    const clean=s=>normalizeText(s).replace(/[^a-z0-9]+/g,' ').trim();
    function match(name){
      const q=clean(name),parts=q.split(' ');
      if(parts.length<2)return;
      const alias=directory.aliases?.find(a=>clean(a[0])===q);
      if(alias)return members.find(m=>m.i===alias[1]);
      const exact=members.filter(m=>clean(m.name)===q);
      if(exact.length===1)return exact[0];
      const options=members.filter(m=>{
        const full=clean(m.name).split(' ');
        return full[0]===parts[0]&&parts.every(v=>full.includes(v));
      });
      return options.length===1?options[0]:null;
    }
    return {definitions,members,match,clean};
  }
  function teamFilterControls(state,definitions,bar,controls,prefix,draw){
    const picks=new Map();
    function button(text,fn){
      const b=node('button','',text);b.type='button';b.addEventListener('click',fn);bar.append(b);return b;
    }
    for(const [key,label,ids] of definitions){
      const b=button(label+' · '+ids.length,()=>{
        if(state.teams.has(key))state.teams.delete(key);else state.teams.add(key);
        draw();
      });
      picks.set(key,b);
    }
    const presets=[['Comparar los cinco',['A','B','C','1','2']],['Solo A, B y C',['A','B','C']],['Ambas madrugadas',['1','2']],['Limpiar',[]]];
    for(const [text,keys] of presets)button(text,()=>{state.teams=new Set(keys);draw();}).className='tp-shortcut';
    function selectField(label,key,entries){
      const field=node('label','',label),el=node('select');
      el.id=prefix+key;field.htmlFor=el.id;
      if(!entries.some(x=>x[0]===state[key]))state[key]=entries[0][0];
      for(const [value,name] of entries){const o=node('option','',name);o.value=value;el.append(o);}
      el.value=state[key];el.addEventListener('change',()=>{state[key]=el.value;draw();});
      field.append(el);controls.append(field);
    }
    return {picks,selectField};
  }
  const stateSelection={teams:new Set(['A','B','C','1','2']),level:'',date:'',metric:'connected'};
  function teamStates(){
    if(currentPage!=='Estados usuarios'||host.querySelector('#adminForm42,#tn-team-states'))return;
    const directory=staff?.supportDirectory;
    const box=node('section','card');box.id='tn-team-states';
    box.append(node('h3','','Estados de Soporte por equipo'));
    host.prepend(box);
    if(!directory?.groups||!directory.nights||!snapshot?.state?.rows){
      box.append(node('p','','No hay plantilla o estados verificados para esta comparación.'));return;
    }
    const {definitions,members,match,clean}=supportTeamModel(directory);
    const state=stateSelection;
    const labelDate=d=>d.split('-').reverse().join('/');
    const cutoff=snapshot.date,month=cutoff.slice(0,7);
    const monthLabel=new Intl.DateTimeFormat('es-VE',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(cutoff+'T12:00Z'));
    const monthly=[],daily=[],seen=new Map();
    for(const [id,name,values] of snapshot.state.rows){
      const person=match(name);if(!person)continue;
      seen.set(person,(seen.get(person)||0)+1);
      monthly.push({person,values});
    }
    // Use only the daily breakdown already displayed by the authenticated report.
    const selectedMonth=clean(periodControl.value)===clean(monthLabel.split(' ')[0]);
    const matrix=Array.from(host.querySelectorAll('details')).find(d=>/^Horas por usuario y día/i.test(d.querySelector('summary')?.textContent.trim()||''));
    const parseCell=cell=>{
      const values=[];
      for(const part of Array.from(cell.childNodes)){
        if(part.nodeName==='BR')continue;
        const line=part.textContent.trim();if(!line)continue;
        const m=line.match(/^(Presencia|Enrutamiento)\s*·\s*(.+?)\s+(\d+):([0-5]\d):([0-5]\d)$/i);
        if(!m)return [];
        values.push([m[1].toLowerCase()==='presencia'?'P':'R',m[2],1000*(3600*Number(m[3])+60*Number(m[4])+Number(m[5]))]);
      }
      return values;
    };
    const slots=new Map();
    if(matrix&&selectedMonth){
      for(const card of matrix.querySelectorAll('details')){
        const person=match(card.querySelector('summary')?.textContent||'');
        if(!person||seen.get(person)!==1)continue;
        for(const tr of card.querySelectorAll('tr')){
          if(tr.cells.length!==2)continue;
          const day=tr.cells[0].textContent.trim();
          if(!/^\d{1,2}$/.test(day)||Number(day)<1||Number(day)>Number(cutoff.slice(-2)))continue;
          const date=month+'-'+day.padStart(2,'0'),values=parseCell(tr.cells[1]);
          if(!values.length)continue;
          const key=person.i+'-'+date;
          slots.set(key,slots.has(key)?null:{date,person,values});
        }
      }
      for(const record of slots.values())if(record)daily.push(record);
    }
    const onlineKey=k=>!['desconectado','offline'].includes(k);
    const keys={connected:['P'],queue:['P','en cola','en la cola','on queue'],outside:['P'],available:['P','disponible','available'],busy:['P','ocupado','busy'],meal:['P','comida','meal'],rest:['P','descanso','break'],bath:['P','bano'],interacting:['R','interactuando','interacting'],idle:['R','en espera','inactivo','idle'],missed:['R','no responde','sin respuesta','not responding'],communicating:['R','comunicando','communicating']};
    const labels={connected:'Conexión',queue:'En cola',outside:'Fuera de cola conectado',available:'Disponible',busy:'Ocupado',meal:'Comida',rest:'Descanso',bath:'Baño',interacting:'Interactuando',idle:'Inactivo',missed:'Sin respuesta',communicating:'Comunicando'};
    const toRecord=({person,date,values})=>{
      if(seen.get(person)!==1)return null;
      const by={P:new Map(),R:new Map()},totals={P:0,R:0},bad=new Set();
      for(const [dim,name,ms] of values){
        if(!by[dim])continue;
        if(!Number.isFinite(ms)||ms<0){bad.add(dim);continue;}
        const k=clean(name);by[dim].set(k,(by[dim].get(k)||0)+ms);totals[dim]+=ms;
      }
      const max=(date?1:Number(cutoff.slice(-2)))*86400000;
      for(const dim of ['P','R']){
        if(totals[dim]>max+(date?by[dim].size*500:0)||bad.has(dim))by[dim].clear();
      }
      const connected=[...by.P].reduce((s,[k,v])=>s+(onlineKey(k)?v:0),0);
      if(connected<=0)return null;
      const result={person,date,connected};
      for(const [key,[dim,...names]] of Object.entries(keys)){
        if(!names.length)continue;
        result[key]=by[dim].size?names.reduce((s,n)=>s+(by[dim].get(n)||0),0):null;
      }
      result.outside=Math.max(0,connected-result.queue);
      return result;
    };
    const days=daily.map(toRecord).filter(Boolean),totals=monthly.map(toRecord).filter(Boolean);
    const bar=node('div','tp-picks'),controls=node('div','tp-fields'),summary=node('div'),detail=node('details');
    const detailTitle=node('summary'),body=node('div');detail.append(detailTitle,body);
    box.append(node('p','tp-note','Genesys · '+monthLabel+' hasta el '+labelDate(cutoff)+' · Distribución de Personal del '+labelDate(directory.date)+'. Los líderes de madrugada no forman parte de los promedios.'),node('strong','','Filtrar por equipo'),bar,controls,summary,detail);
    const {picks,selectField}=teamFilterControls(state,definitions,bar,controls,'ts-',draw);
    const dates=[...new Set(daily.map(r=>r.date))].sort();
    if(!selectedMonth){
      const option=Array.from(periodControl.options).find(o=>clean(o.value)===clean(monthLabel.split(' ')[0]));
      if(option){
        const jump=node('button','action','Ver detalle diario de '+monthLabel);
        jump.type='button';jump.addEventListener('click',()=>{periodControl.value=option.value;periodControl.dispatchEvent(new Event('change',{bubbles:true}));});
        box.insertBefore(jump,bar);
      }
    }
    const periods=[['month','Acumulado por agente al corte']];
    if(days.length)periods.unshift(['','Promedio por jornada con conexión'],...dates.map(d=>[d,labelDate(d)]));
    const generalDate=Array.from(host.querySelectorAll('select')).find(el=>el.getAttribute('onchange')?.includes('decDay65'))?.value;
    if(days.length&&(!state.hadDays||state.generalDate!==generalDate))state.date=dates.includes(generalDate)?generalDate:'';
    state.generalDate=generalDate;
    state.hadDays=days.length>0;
    selectField('Período de comparación','date',periods);
    selectField('Nivel','level',[['','Nivel 1 y Nivel 2'],['Nivel 1','Nivel 1'],['Nivel 2','Nivel 2']]);
    selectField('Estado a comparar','metric',Object.entries(labels));
    const clock=ms=>{
      if(!Number.isFinite(ms))return 'N/D';
      const s=Math.round(ms/1000);
      return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(x=>String(x).padStart(2,'0')).join(':');
    };
    function table(parent,cols,lines){
      const wrap=node('div','tp-wrap'),table=node('table'),head=node('thead'),tr=node('tr'),tbody=node('tbody');
      wrap.tabIndex=0;
      for(const label of cols){const h=node('th','',label);h.scope='col';tr.append(h);}
      for(const values of lines){
        const row=node('tr');values.forEach((v,i)=>{const cell=node(i?'td':'th','',String(v));if(!i)cell.scope='row';row.append(cell);});tbody.append(row);
      }
      head.append(tr);table.append(head,tbody);wrap.append(table);parent.append(wrap);
    }

    function draw(){
      for(const [key,b] of picks)b.setAttribute('aria-pressed',String(state.teams.has(key)));
      summary.replaceChildren();body.replaceChildren();
      const chosen=members.filter(m=>state.teams.has(m.key)&&(!state.level||state.level===m.level));
      detail.hidden=!chosen.length;
      if(!chosen.length){summary.append(node('p','','Selecciona un equipo con agentes del nivel elegido.'));return;}
      const monthlyMode=state.date==='month',metric=state.metric;
      const observations=(monthlyMode?totals:days).filter(r=>chosen.includes(r.person)&&(monthlyMode||!state.date||r.date===state.date));
      function stats(list){
        const active=observations.filter(r=>list.includes(r.person));
        const valid=active.filter(r=>Number.isFinite(r[metric]));
        const avg=key=>{const subset=active.filter(r=>Number.isFinite(r[key]));return subset.length?subset.reduce((s,r)=>s+r[key],0)/subset.length:null;};
        return {coverage:new Set(valid.map(r=>r.person)).size+' / '+list.length,n:valid.length,value:avg(metric),connected:avg('connected'),queue:avg('queue'),interacting:avg('interacting')};
      }
      const result=definitions.map(([key,label,ids,night])=>{
        const list=chosen.filter(m=>m.key===key);
        return {label,night,count:list.length,...stats(list)};
      }).filter(r=>r.count).sort((a,b)=>(b.value??-1)-(a.value??-1));
      const description=monthlyMode?'Promedio del acumulado por agente':state.date?'Promedio por agente del '+labelDate(state.date):'Promedio por jornada con conexión';
      const status=node('p','tp-status',labels[metric]+' · '+description);
      status.setAttribute('aria-live','polite');summary.append(status);
      const peak=Math.max(0,...result.map(r=>r.value||0)),chart=node('div','tp-chart');
      for(const r of result){
        const row=node('div','tp-bar'),track=node('div','tp-track'),fill=node('div','tp-fill');
        fill.style.width=(peak?100*(r.value||0)/peak:0)+'%';track.append(fill);
        row.append(node('span','',r.label),track,node('strong','',clock(r.value)));chart.append(row);
      }
      summary.append(chart);
      const other=['connected','queue','interacting'].filter(k=>k!==metric);
      const cols=[monthlyMode?'Con datos': 'Jornadas válidas',labels[metric],...other.map(k=>labels[k])];
      const cells=r=>[String(r.n),clock(r.value),...other.map(k=>clock(r[k]))];
      table(summary,['Equipo','Agentes con datos',...cols.slice(monthlyMode?1:0)],result.map(r=>[r.label,r.coverage,...cells(r).slice(monthlyMode?1:0)]));
      const leaders=result.filter(r=>r.night).map(r=>r.label+' · '+r.night.leader);
      if(leaders.length)summary.append(node('p','tp-note','Líderes · '+leaders.join(' | ')));
      summary.append(node('p','tp-note',(monthlyMode?'Cada agente con datos válidos aporta su total del corte indicado, independientemente de los filtros del informe general.':'Cada fecha con conexión cuenta una vez por agente. Cada equipo usa sus propios días. Un turno de madrugada puede abarcar dos fechas. El detalle diario usa los agentes del filtro general y las duraciones redondeadas a segundos.')+' Presencia y enrutamiento se calculan por separado. La cobertura corresponde al estado elegido. Tiempos en hh:mm:ss. N/D indica falta de datos válidos.'));
      if(!days.length)summary.append(node('p','tp-note','Solo está disponible el acumulado de '+monthLabel+' en esta comparación. Para el detalle diario selecciona ese mes y todos los agentes en el informe general.'));
      detailTitle.textContent='Detalle individual · '+chosen.length+' agentes';
      const individuals=chosen.map(m=>({...m,...stats([m])})).sort((a,b)=>(b.value??-1)-(a.value??-1));
      table(body,['Agente','Equipo','Nivel','Sede','Función',...cols.slice(monthlyMode?1:0)],individuals.map(r=>[r.name,r.label,r.level,r.site,r.role||'—',...cells(r).slice(monthlyMode?1:0)]));
    }
    draw();
  }

  const performanceSelection={teams:new Set(['A','B','C','1','2']),channel:'',level:'',metric:'a'};
  function teamPerformance(){
    if(currentPage!=='Rendimiento de agentes'||host.querySelector('#adminForm42,#tn-performance,#tn-team-states'))return;
    const directory=staff?.supportDirectory;
    const box=node('section','card');box.id='tn-performance';
    host.prepend(box);
    box.append(node('h3','','Rendimiento de Soporte por equipo'));
    if(!directory?.groups||!directory.nights){box.append(node('p','','Distribución de equipos no disponible para esta sesión.'));return;}
    const {definitions,members,match,clean}=supportTeamModel(directory);
    const month=clean(periodControl.value),all=month==='annual',dec=month==='diciembre';
    const planned=new Map();
    if(dec&&Array.isArray(duty?.days)&&/^2026-12-\d{2}$/.test(snapshot.date)){
      const dates=duty.days.filter(d=>d.date.startsWith('2026-12-')&&d.date<=snapshot.date);
      const count=Number(snapshot.date.slice(-2));
      if(dates.length===count&&new Set(dates.map(d=>d.date)).size===count&&dates.every(d=>['1','2'].includes(String(d.night))&&Number(d.date.slice(-2))>=1)){
        for(const key of ['1','2'])planned.set(key,dates.filter(d=>String(d.night)===key).length);
      }
    }
    const source=[];
    function add(raw){
      const [id,name,ch,a,h,ms,tr,out]=raw;
      const person=match(name);
      if(person)source.push({id,person,ch,a,h,ms,tr,out});
    }
    if(dec||all)(snapshot.agents||[]).forEach(add);
    const hasNov=typeof novAgentRaw46!=='undefined'&&Array.isArray(novAgentRaw46);
    if(hasNov&&(all||month==='noviembre'))novAgentRaw46.forEach(add);
    if(typeof agentRows!=='undefined'&&Array.isArray(agentRows))for(const [mon,ch,id,name,dept,a,h,tmo,tr] of agentRows){
      const label=clean(mon);
      if(label==='diciembre'||(hasNov&&label==='noviembre')||(!all&&label!==month))continue;
      add([id,name,ch,a,h,h>0&&Number.isFinite(tmo)?h*tmo:null,tr,null]);
    }
    const state=performanceSelection;
    const bar=node('div','tp-picks'),controls=node('div','tp-fields'),summary=node('div'),detail=node('details');
    const info=node('p','tp-note');
    info.textContent=(all?'Acumulado disponible':periodControl.options[periodControl.selectedIndex]?.textContent||month)+
      (all||dec?' · Corte '+snapshot.date.split('-').reverse().join('/'):'')+' · Agrupación según la plantilla del '+directory.date.split('-').reverse().join('/')+'. Los líderes de madrugada se muestran como referencia.';
    box.append(info,node('strong','','Filtrar por equipo'),bar,controls,summary,detail);
    const detailTitle=node('summary'),body=node('div');detail.append(detailTitle,body);
    const {picks,selectField}=teamFilterControls(state,definitions,bar,controls,'tp-',draw);
    selectField('Canal','channel',[['','Todos los canales'],...Array.from(new Set(source.map(r=>r.ch))).sort().map(ch=>[ch,ch])]);
    selectField('Nivel','level',[['','Nivel 1 y Nivel 2'],['Nivel 1','Nivel 1'],['Nivel 2','Nivel 2']]);
    const metrics=[['a','Contestadas'],['h','Manejo'],['tmo','TMO'],['tr','Transferencias'],['avg','Contestadas por agente']];
    selectField('Ordenar por','metric',metrics);
    const fmt=n=>Number.isFinite(n)?new Intl.NumberFormat('es-VE',{maximumFractionDigits:2}).format(n):'N/D';
    const clock=ms=>{
      if(!Number.isFinite(ms))return 'N/D';
      const s=Math.round(ms/1000);
      return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(x=>String(x).padStart(2,'0')).join(':');
    };
    function table(parent,cols,lines){
      const wrap=node('div','tp-wrap'),table=node('table'),head=node('thead'),tr=node('tr'),tbody=node('tbody');
      wrap.tabIndex=0;
      for(const label of cols){const h=node('th','',label);h.scope='col';tr.append(h);}
      for(const values of lines){
        const row=node('tr');values.forEach((v,i)=>{const cell=node(i?'td':'th','',String(v));if(!i)cell.scope='row';row.append(cell);});tbody.append(row);
      }
      head.append(tr);table.append(head,tbody);wrap.append(table);parent.append(wrap);
    }
    function aggregate(rows,key,size=1){
      const sum=(key,arr=rows)=>{const vals=arr.map(r=>r[key]).filter(Number.isFinite);return vals.length?vals.reduce((a,b)=>a+b,0):null;};
      const valid=rows.filter(r=>r.h>0&&Number.isFinite(r.ms));
      const a=sum('a'),j=planned.get(key);
      const covered=new Set(rows.filter(r=>Number.isFinite(r.a)).map(r=>r.person)).size;
      const avg=covered===size&&size>0?a/size:null;
      return {a,h:sum('h'),tr:sum('tr'),tmo:valid.length?sum('ms',valid)/sum('h',valid):null,j,avg,rate:j>0&&avg!==null?a/j:null};
    }
    function order(a,b){
      const x=a[state.metric],y=b[state.metric];
      return x==null?Number(y!=null):y==null?-1:state.metric==='tmo'?x-y:y-x;
    }
    const cols=['Contestadas','Por agente','Manejo','TMO','Transferencias'];
    const cells=r=>[fmt(r.a),fmt(r.avg),fmt(r.h),clock(r.tmo),fmt(r.tr)];
    function draw(){
      for(const [key,b] of picks)b.setAttribute('aria-pressed',String(state.teams.has(key)));
      summary.replaceChildren();body.replaceChildren();
      const chosen=members.filter(m=>state.teams.has(m.key)&&(!state.level||state.level===m.level));
      detail.hidden=!chosen.length;
      if(!chosen.length){summary.append(node('p','','Selecciona equipos con personal del nivel elegido.'));return;}
      const rows=source.filter(r=>chosen.includes(r.person)&&(!state.channel||state.channel===r.ch));
      const results=definitions.filter(([key])=>state.teams.has(key)).map(([key,label])=>{
        const subset=rows.filter(r=>r.person.key===key),count=chosen.filter(m=>m.key===key).length;
        return {key,label,count,matched:new Set(subset.map(r=>r.person)).size,...aggregate(subset,key,count)};
      }).filter(r=>r.count).sort(order);
      const matched=new Set(rows.map(r=>r.person)).size;
      const status=node('p','tp-status',results.length+' equipos · '+matched+' de '+chosen.length+' agentes con registro en la selección');
      status.setAttribute('aria-live','polite');summary.append(status);
      table(summary,['Equipo','Con registro',...cols],results.map(r=>[r.label,r.matched+' / '+r.count,...cells(r)]));
      const peak=Math.max(0,...results.map(r=>r[state.metric]||0));
      if(peak>0){
        const chart=node('div','tp-chart');
        chart.append(node('strong','',metrics.find(([k])=>state.metric===k)[1]+' por equipo'));
        for(const r of results){
          const row=node('div','tp-bar'),track=node('div','tp-track'),fill=node('div','tp-fill');
          fill.style.width=(100*(r[state.metric]||0)/peak)+'%';track.append(fill);
          row.append(node('span','',r.label),track,node('strong','',state.metric==='tmo'?clock(r.tmo):fmt(r[state.metric])));chart.append(row);
        }
        summary.append(chart);
      }
      const leaders=definitions.filter(([k,,,n])=>n&&results.some(r=>r.key===k)).map(([,label,,n])=>label+' · '+n.leader);
      if(leaders.length)summary.append(node('p','tp-note','Líderes de madrugada · '+leaders.join('   |   ')));
      summary.append(node('p','tp-note','TMO ponderado por interacciones manejadas con tiempo válido (hh:mm:ss). El promedio de contestadas por agente requiere datos de todos los integrantes seleccionados. Los totales usan los registros disponibles. N/D indica datos insuficientes.'));
      const nightRows=results.filter(r=>r.key==='1'||r.key==='2').sort((a,b)=>a.key.localeCompare(b.key));
      if(nightRows.length&&planned.size){
        summary.append(node('h4','','Madrugada · Rendimiento por noche programada'));
        table(summary,['Equipo','Noches programadas','Contestadas','Contestadas / noche'],nightRows.map(r=>[r.label,fmt(r.j),fmt(r.a),fmt(r.rate)]));
        summary.append(node('p','tp-note','Se divide el total del período de cada equipo entre sus propias noches programadas hasta el corte. El total incluye actividad fuera del turno. El calendario no acredita asistencia efectiva.'));
      }else if(nightRows.length)summary.append(node('p','tp-note','Sin calendario completo para calcular las noches programadas del período.'));
      detailTitle.textContent='Rendimiento individual de la selección · '+chosen.length;
      const individuals=chosen.map(m=>({...m,...aggregate(rows.filter(r=>r.person===m),m.key)})).sort(order);
      table(body,['Agente','Equipo','Nivel','Sede','Función','Contestadas','Manejo','TMO','Transferencias'],individuals.map(m=>[m.name,m.label,m.level,m.site,m.role||'—',fmt(m.a),fmt(m.h),clock(m.tmo),fmt(m.tr)]));
    }
    draw();
    box.append(node('p','tp-note','Los filtros de esta comparación son independientes del informe general que aparece debajo.'));
  }

  function personnelPanel() {
    if (!['Personal','Personal de Soporte'].includes(currentPage) || host.querySelector('#tn-people,#adminForm42')) return;
    const context = host.querySelector('#ui1-view-context');
    if (!staff || staff.unavailable) {
      if (context) context.textContent='No se pudo abrir el inventario de Genesys. Los datos siguientes son la referencia histórica.';
      return;
    }
    const root=node('div');root.id='tn-people';
    const rows=staff.rows, supportData=staff.supportDirectory;

    const collate=(a,b)=>a.localeCompare(b,'es',{numeric:true,sensitivity:'base'});
    const unique=values=>Array.from(new Set(values)).sort(collate);
    const profiles={cloudCX2:'Cloud CX 2',predictiveEngagementLicense:'Predictive Engagement',agentCopilotLicense:'Agent Copilot',gcSTAupgrade:'STA Upgrade',feebakVoice:'feebakVoice'};
    const sku=k=>Object.hasOwn(profiles,k)?profiles[k]:k;
    const accounts=rows.slice().sort((a,b)=>collate(a[1],b[1])||collate(a[2],b[2])||collate(a[0],b[0]));
    const licenses=unique(rows.flatMap(r=>r[5]));
    const bySku=k=>rows.filter(r=>r[5].includes(k)).length;
    const sites=rows.filter(r=>r[1]==='Administración');
    const divisions=unique(rows.map(r=>r[2]));
    const areas=unique(rows.map(r=>r[4]).filter(Boolean));
    const complete=rows.filter(r=>r.slice(1,5).every(Boolean)).length;
    const counts=(list,col)=>unique(list.map(r=>r[col])).map(k=>[k,list.filter(r=>r[col]===k).length]).sort((a,b)=>b[1]-a[1]||collate(a[0],b[0]));
    const percent=(value,total)=>new Intl.NumberFormat('es-VE',{minimumFractionDigits:1,maximumFractionDigits:1}).format(100*value/total)+' %';
    const caption=t=>node('p','pp-small',t);
    const heading=t=>{const h=node('div','pp-head');h.append(node('h3','',t));return h;};
    const stats=node('div','pp-stats');
    for (const [label,value,detail] of [
        ['Licencias Cloud CX 2',bySku('cloudCX2'),rows.length+' cuentas activas · '+(Number.isInteger(staff.inactive)?staff.inactive+' inactivas y ':'')+staff.excluded+' eliminadas excluidas'],
        ['Divisiones de Genesys',divisions.length,unique(rows.map(r=>r[1])).length+' departamentos agrupados'],
        ['Áreas declaradas',areas.length,complete+' de '+rows.length+' cuentas con los cuatro campos completos'],
        ['Plantilla de Soporte',supportData?.rows.length ?? 'N/D',supportData?'Personas registradas en la plantilla actualizada':'Listado actualizado no disponible']
    ]) {
      const box=node('section','card pp-metric');box.append(node('strong','',label),node('span','pp-num',String(value)),caption(detail));stats.append(box);
    }
    const split=node('div','pp-split'),departments=node('section','card'),branches=node('section','card pp-sites');
    const directory=node('section','card'),filters=node('div','pp-grid'),status=caption(''),pager=node('div','pp-pager');
    status.setAttribute('aria-live','polite');
    const control=(tag,label,id,parent=filters)=>{
      const field=node('label','',label),el=node(tag);el.id='pp-'+id;field.htmlFor=el.id;field.append(el);parent.append(field);return el;
    };
    const setOptions=(el,all,values,format=x=>x)=>{
      const before=el.value;el.replaceChildren();
      for(const v of ['',...values]){const opt=node('option','',v?format(v):all);opt.value=v;el.append(opt);}
      el.value=values.includes(before)?before:'';
    };
    const search=control('input','Buscar cuenta o persona','name');search.type='search';search.placeholder='Nombre, sede o etiqueta';
    const dept=control('select','Departamento','dept'),division=control('select','División original','division'),area=control('select','Área declarada','area'),job=control('select','Cargo','role'),product=control('select','Licencia o complemento','sku');
    setOptions(dept,'Todos',unique(rows.map(r=>r[1])));
    const role=r=>r[3]||'Sin registrar';
    setOptions(job,'Todos',unique(rows.map(role)));
    setOptions(product,'Todos',licenses,sku);
    const areaName=r=>r[4]||'Sin registrar';
    function areasForDivision(){
      const subset=rows.filter(r=>(!dept.value||r[1]===dept.value)&&(!division.value||r[2]===division.value));
      setOptions(area,'Todas',unique(subset.map(areaName)));
    }
    function divisionsForGroup(){
      setOptions(division,'Todas',unique(rows.filter(r=>!dept.value||r[1]===dept.value).map(r=>r[2])));
      areasForDivision();
    }
    divisionsForGroup();
    const makeTable=(parent,labels,description)=>{
      const wrap=node('div','pp-wrap'),t=node('table'),h=node('thead'),tr=node('tr'),body=node('tbody');
      wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label',description);
      for(const label of labels){const th=node('th','',label);th.scope='col';tr.append(th);}
      h.append(tr);t.append(h,body);wrap.append(t);parent.append(wrap);return body;
    };
    const addRow=(body,values)=>{
      const tr=node('tr');
      values.forEach((v,j)=>{const c=node(j?'td':'th','',String(v));if(!j)c.scope='row';tr.append(c);});
      body.append(tr);
    };
    const action=(text,handler)=>{
      const el=node('button','',text);el.type='button';el.addEventListener('click',handler);return el;
    };
    const title=heading('Directorio de cuentas');
    const reset=action('Limpiar filtros',()=>{search.value=dept.value=division.value=area.value=job.value=product.value='';divisionsForGroup();update();});
    reset.className='pp-reset';title.append(reset);
    directory.append(title,filters,status);
    const distribution=node('div','pp-tags');directory.append(distribution);
    const body=makeTable(directory,['Cuenta de Genesys','Departamento','División original','Cargo','Área declarada','Licencia y complementos'],'Directorio filtrado');
    const pageNote=caption(''),prev=action('Anterior',()=>{page--;render();}),next=action('Siguiente',()=>{page++;render();});
    pager.append(prev,pageNote,next);directory.append(pager);
    let page=0,visible=[];const pageSize=12,buttons=[];
    function render(printAll=false){
      const pages=Math.max(1,Math.ceil(visible.length/pageSize));
      page=Math.min(pages-1,Math.max(0,page));
      const start=printAll?0:page*pageSize,end=printAll?visible.length:Math.min(visible.length,start+pageSize);
      body.replaceChildren();
      for(const r of visible.slice(start,end))addRow(body,[r[0],r[1],r[2],role(r),r[4]||'—',r[5].map(sku).join(' · ')]);
      status.textContent=visible.length?'Cuentas '+(start+1)+'–'+end+' de '+visible.length+' seleccionadas · '+rows.length+' activas en total':'No hay cuentas con estos filtros.';
      prev.disabled=page===0;next.disabled=page>=pages-1;pager.hidden=pages===1;
      pageNote.textContent='Página '+(page+1)+' de '+pages;
    }
    function update(){
      const q=normalizeText(search.value.trim());
      visible=accounts.filter(r=>(!dept.value||r[1]===dept.value)&&(!division.value||r[2]===division.value)&&(!area.value||areaName(r)===area.value)&&(!job.value||role(r)===job.value)&&(!product.value||r[5].includes(product.value))&&normalizeText(r.slice(0,5).join(' ')).includes(q));
      buttons.forEach(([b,k,col])=>b.setAttribute('aria-pressed',String((col===1?dept:col===2?division:area).value===k)));
      distribution.replaceChildren();
      const roles=new Map();
      visible.forEach(r=>roles.set(role(r),(roles.get(role(r))||0)+1));
      for(const [label,total] of [...roles].sort((a,b)=>b[1]-a[1])){
        const chip=action((label==='Sin registrar'?'Sin cargo registrado':label)+' · '+total,()=>{
          job.value=job.value===label?'':label;update();job.focus();
        });
        chip.className='pp-tag';chip.setAttribute('aria-pressed',String(job.value===label));
        chip.title='Filtrar por cargo';distribution.append(chip);
      }
      page=0;render();
    }
    search.addEventListener('input',update);
    dept.addEventListener('change',()=>{division.value=area.value='';divisionsForGroup();update();});
    division.addEventListener('change',()=>{area.value='';areasForDivision();update();});
    for(const el of [area,job,product])el.addEventListener('change',update);
    function bars(parent,list,col){
      const grouped=counts(list,col),max=grouped[0]?.[1]||1;
      for(const [key,n] of grouped){
        const b=action('',()=>{
          const clear=(col===1?dept:col===2?division:area).value===key;
          search.value=job.value=product.value=division.value=area.value='';
          dept.value=col===1?(clear?'':key):'Administración';
          divisionsForGroup();
          if(col===2&&!clear){division.value=key;areasForDivision();}
          if(col===4&&!clear)area.value=key;
          update();directory.scrollIntoView({block:'nearest'});
        });
        b.className='pp-bar';b.setAttribute('aria-label',key+' · '+n+' cuentas. Filtrar directorio');
        const rail=node('span','pp-rail'),fill=node('span','pp-fill');fill.style.width=(100*n/max)+'%';rail.append(fill);
        b.append(node('span','',key),rail,node('strong','',String(n)),node('small','pp-small',percent(n,list.length)));
        parent.append(b);buttons.push([b,key,col]);
      }
    }
    departments.append(heading('Licencias por departamento'),caption('Porcentaje de las '+rows.length+' cuentas activas. Selecciona una barra para filtrar el directorio.'));
    bars(departments,rows,1);
    departments.append(node('p','pp-desc','El departamento agrupa divisiones de Genesys. Las divisiones territoriales forman Administración y Marketing se muestra como Mercadeo. Cada cuenta figura una sola vez.'));
    const branchTitle=heading('Administración'),branchList=node('div'),branchNote=caption('');
    const group=control('select','Agrupar por','group',branchTitle);
    setOptions(group,'División original',['Área declarada']);
    function drawBranches(){
      const col=group.value?4:2;
      branchList.replaceChildren();
      for(let i=buttons.length-1;i>=0;i--)if(buttons[i][2]!==1)buttons.splice(i,1);
      branchNote.textContent=sites.length+' cuentas · '+unique(sites.map(r=>r[col])).length+(col===2?' divisiones territoriales':' áreas declaradas')+' · % de Administración';
      bars(branchList,sites,col);
    }
    group.addEventListener('change',()=>{drawBranches();update();});
    branches.append(branchTitle,branchNote,branchList);
    drawBranches();
    branches.append(node('p','pp-desc','La división original y el área declarada pueden diferir. Cambia la agrupación para comparar la distribución de las mismas cuentas.'));
    split.append(departments,branches);
    const products=node('details','card'),tags=node('div','pp-tags');
    products.append(node('summary','','Productos asignados y criterio de conteo'));
    licenses.forEach(k=>tags.append(node('span','pp-tag',sku(k)+' · '+bySku(k))));
    products.append(tags,caption('Área declarada corresponde al campo departamento del perfil de Genesys. El directorio conserva la división y el cargo originales. Las licencias se validan por identificador de usuario. Los complementos pueden coincidir en una cuenta. Estas asignaciones no determinan la facturación ni el total de empleados.'));
    root.append(stats,split,directory);
    if(supportData){
      const teamLabels=['Coordinación','Equipo A','Equipo B','Equipo C','Madrugada','Jornada de 7 a. m. a 4 p. m.','Bequant'];
      const assigned=new Map();
      const indices=supportData.groups?.flat()||[];
      if(supportData.groups?.length===teamLabels.length&&indices.length===supportData.rows.length&&new Set(indices).size===indices.length&&indices.every(i=>Number.isInteger(i)&&supportData.rows[i])){
        supportData.groups.forEach((ids,k)=>ids.forEach(i=>assigned.set(supportData.rows[i],teamLabels[k])));
      }
      const people=supportData.rows.slice().sort((a,b)=>collate(a[0],b[0]));
      const panel=node('section','card'),bar=heading('Personal de Soporte');
      const form=node('div','pp-grid pp-support'),count=caption('');
      count.setAttribute('aria-live','polite');
      const name=control('input','Buscar por nombre','support-name',form);
      name.type='search';name.placeholder='Nombre o apellido';
      const site=control('select','Sede','support-site',form),position=control('select','Cargo','support-role',form);
      const roles=Array.from(new Set(supportData.rows.map(r=>r[1])));
      setOptions(site,'Todas las sedes',unique(people.map(r=>r[2])));
      setOptions(position,'Todos los cargos',roles);
      bar.append(action('Limpiar filtros',()=>{name.value=site.value=position.value='';drawSupport();}));
      panel.append(bar,caption('Plantilla actualizada el '+supportData.date.split('-').reverse().join('/')+' · El inventario de licencias de Genesys se muestra por separado.'),form,count);
      const summary=makeTable(panel,['Sede',...roles,'Total'],'Distribución de personal por sede y cargo');
      const details=node('details');
      details.append(node('summary','','Ver directorio de Soporte'));
      const body=makeTable(details,['Nombre','Cargo','Sede',...(assigned.size?['Equipo según plantilla']:[])],'Directorio de Soporte');
      panel.append(details);
      function drawSupport(){
        const q=normalizeText(name.value.trim());
        const filtered=people.filter(r=>(!site.value||site.value===r[2])&&(!position.value||position.value===r[1])&&normalizeText(r[0]).includes(q));
        count.textContent=filtered.length+' de '+people.length+' personas';
        summary.replaceChildren();body.replaceChildren();
        const summarize=(key,list)=>addRow(summary,[key,...roles.map(k=>list.filter(r=>r[1]===k).length),list.length]);
        for(const k of unique(filtered.map(r=>r[2])))summarize(k,filtered.filter(r=>r[2]===k));
        summarize('Total',filtered);
        for(const r of filtered)addRow(body,assigned.size?[...r,assigned.get(r)]:r);
        if(!filtered.length)count.textContent='Sin coincidencias. Prueba con otro nombre, cargo o sede.';
      }
      for(const el of [name,site,position])el.addEventListener(el===name?'input':'change',()=>{details.open=true;drawSupport();});
      drawSupport();root.append(panel);
      const shifts=node('details','card');
      shifts.append(node('summary','','Equipos y jornadas de Soporte'));
      const controls=node('div','pp-grid'),note=caption(''),list=node('div','pp-list');
      shifts.append(controls,note);
      if(assigned.size)shifts.append(caption('Validación de puerto · Función compartida por los '+people.filter(r=>r[1]==='Nivel 1').length+' agentes de Nivel 1, incluidos en sus respectivos equipos.'));
      const periods=[duty,duty?.january].filter(p=>p?.teams&&p.days?.length);
      const period=control('select','Mes del cronograma','month',controls);
      const team=control('select','Equipo o jornada','team',controls);
      const labels={A:'Equipo A',B:'Equipo B',C:'Equipo C',1:'Noche 1',2:'Noche 2',am:'Jornada de las 7 a. m.'};
      const keyOf=p=>p.days[Math.floor(p.days.length/2)].date.slice(0,7);
      if(assigned.size&&!periods.some(p=>keyOf(p)===supportData.groupMonth))periods.unshift({days:[{date:supportData.groupMonth+'-15'}],teams:{}});
      for(const p of periods){
        const opt=node('option','',new Intl.DateTimeFormat('es-VE',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(keyOf(p)+'-01T12:00Z')));
        opt.value=keyOf(p);period.append(opt);
      }
      const localDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Caracas'}).format(new Date());
      const current=periods.find(p=>p.days.some(d=>d.date===localDay));
      if(current)period.value=keyOf(current);
      else if(assigned.size)period.value=supportData.groupMonth;
      const teamBody=makeTable(shifts,['Equipo o jornada',...roles,'Total'],'Integrantes de la plantilla por jornada y cargo');
      const nightPanel=node('section','pp-night');
      shifts.append(list,nightPanel);
      function drawNightTeams(selected,groups,official){
        nightPanel.replaceChildren();
        const nights=supportData.nights;
        if(!Array.isArray(nights)||!assigned.size)return;
        const visible=nights.map((n,i)=>({...n,number:i+1,agents:[...n.chats,n.voice].map(j=>supportData.rows[j])}))
          .filter(n=>n.agents.every(r=>r&&selected.includes(r)&&assigned.get(r)===teamLabels[4]&&(official||groups.get(r)?.has(labels[n.number]))));
        if(!visible.length)return;
        nightPanel.append(heading('Personal de madrugada'),caption('Solo los agentes de chats y llamadas se cuentan en la plantilla. Los líderes se muestran como referencia.'));
        const grid=makeTable(nightPanel,['Función',...visible.map(n=>'Equipo '+n.number)],'Funciones por equipo de madrugada');
        addRow(grid,['Líder',...visible.map(n=>n.leader)]);
        addRow(grid,['Chats',...visible.map(n=>n.chats.map(j=>supportData.rows[j][0]).join(' · '))]);
        addRow(grid,['Llamadas',...visible.map(n=>supportData.rows[n.voice][0])]);
        addRow(grid,['Agentes en plantilla',...visible.map(n=>n.agents.length)]);
      }
      const words=name=>normalizeText(name).split(/[^a-z0-9]+/).filter(Boolean);
      function drawTeams(){
        const plan=periods.find(p=>keyOf(p)===period.value);
        const groups=new Map(),pending=[];
        const official=assigned.size&&period.value===supportData.groupMonth;
        if(official){
          for(const [person,label] of assigned)groups.set(person,new Set([label]));
        }else for(const [key,label] of Object.entries(labels)){
          for(const raw of plan?.teams[key]||[]){
            const tokens=words(raw);
            const alias=supportData.aliases?.find(([name])=>words(name).join(' ')===tokens.join(' '));
            const matches=alias&&supportData.rows[alias[1]]?[supportData.rows[alias[1]]]:people.filter(r=>{
              const parts=words(r[0]);
              return tokens.length>=2&&parts[0]===tokens[0]&&tokens.every(t=>parts.includes(t));
            });
            if(matches.length!==1){pending.push(label+' · '+raw);continue;}
            const r=matches[0];
            if(!groups.has(r))groups.set(r,new Set());
            groups.get(r).add(label);
          }
        }
        const byTeam=new Map();
        for(const r of people){
          const fixed=assigned.get(r);
          const label=groups.has(r)?Array.from(groups.get(r)).join(' / '):[teamLabels[0],teamLabels[6]].includes(fixed)?fixed:'Sin jornada confirmada';
          if(!byTeam.has(label))byTeam.set(label,[]);
          byTeam.get(label).push(r);
        }
        setOptions(team,'Todos los equipos',Array.from(byTeam.keys()).sort((a,b)=>official?teamLabels.indexOf(a)-teamLabels.indexOf(b):collate(a,b)));
        teamBody.replaceChildren();list.replaceChildren();
        const selected=[];
        const line=(label,rows)=>addRow(teamBody,[label,...roles.map(k=>rows.filter(r=>r[1]===k).length),rows.length]);
        for(const opt of Array.from(team.options).slice(1)){
          if(team.value&&team.value!==opt.value)continue;
          const rows=byTeam.get(opt.value);line(opt.value,rows);selected.push(...rows);
          const tile=node('div');tile.append(node('strong','',opt.value+' · '+rows.length),node('p','',rows.map(r=>r[0]).join(' · ')));list.append(tile);
        }
        line('Total',selected);
        drawNightTeams(selected,groups,official);
        note.textContent=selected.length+' de '+people.length+' personas de la plantilla. '+(official?'Distribución confirmada por Coordinación. Cada persona se cuenta una vez.':plan?'Turnos según Guardias y horarios. Coordinación y Bequant según plantilla.':'Cronograma no disponible.')+(pending.length?' Hay '+pending.length+' asignaciones sin coincidencia única. Revisa Guardias y horarios.':'');
      }
      period.addEventListener('change',()=>{team.value='';drawTeams();});
      team.addEventListener('change',drawTeams);drawTeams();
      shifts.append(action('Ver cobertura en Guardias y horarios',()=>show('Guardias y horarios')));
      root.append(shifts);
    }else root.append(caption('Directorio de Soporte no disponible. No se pueden verificar los equipos.'));
    root.append(products);
    update();
    root.addEventListener('tn-print',()=>render(true));root.addEventListener('tn-screen',()=>render());
    host.replaceChildren(root);
    if(context)host.prepend(context);
  }

  function departmentSLA() {
    if(currentPage!=='Departamentos'||host.querySelector('#tn-sla,#adminForm42'))return;
    const box=node('section','card');box.id='tn-sla';
    const head=node('div','sl-head'),titleBlock=node('div');
    const heading=node('h3','','Evolución mensual del SLA por departamento');
    titleBlock.append(heading);
    head.append(titleBlock);box.append(head);
    const findControl=(modern,legacy)=>host.querySelector('#filter49-'+modern)||host.querySelector('select[onchange^="'+legacy+'="]');
    const deptControl=findControl('dec49d','deptFilter'),channelControl=findControl('dec49q','queueChannel19'),cityControl=findControl('dec49c','adminCityFilter');
    const anchor=deptControl?.closest('.card')||host.querySelector('.card');
    const mount=()=>{if(anchor)anchor.after(box);else host.prepend(box);};
    if(!slaHistory?.months||!Array.isArray(snapshot?.q)){
      box.append(node('p','sl-empty','No se pudo abrir el histórico de SLA. Recarga la página para volver a intentarlo.'));mount();return;
    }
    const normalizeDept=v=>v==='Soporte Técnico'?'Soporte':v==='Otros / por validar'?'Otros':v;
    const department=normalizeDept(deptControl?.value||'Todos'),channel=channelControl?.value||'Todos';
    const bySite=department==='Administración';
    const cityFilter=bySite&&!/^Todas las /i.test(cityControl?.value||'')?cityControl?.value||'':'';
    if(bySite)heading.textContent='Evolución mensual del SLA por sede';
    const monthNames=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
    const short=['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
    const monthIndex=monthNames.indexOf(periodControl.value);
    const until=snapshot.date.split('-').reverse().join('/');
    const partial=Number(snapshot.date.slice(8))<31;
    const scope=[channel==='Todos'?'Todos los canales':channel,department==='Todos'?'Todos los departamentos':department,cityFilter||(bySite?'Todas las sedes':'')].filter(Boolean).join(' · ');
    titleBlock.append(node('p','','Genesys Cloud · '+scope+' · Selecciona un mes para ver sus porcentajes.'));
    head.append(node('span','sl-chip',(partial?'Diciembre parcial · ':'Cierre · ')+until));
    const palette=[
      ['Soporte','#007f65','#55e2b0'],['Soporte Corporativo','#4067c9','#8eb6ff'],
      ['Administración','#ba5e06','#ffb465'],['Ventas y Telemercadeo','#8e4abc','#ce9aff'],
      ['Marketing','#bc3364','#ff8da7'],['Falla de Campo','#397e24','#b1d878'],
      ['Instalaciones','#166b83','#51d3e7'],['Otros','#67778e','#afbbcd']
    ];
    // Same queue-to-department and site mapping as the Department KPIs.
    const dept=n=>/corporativ/i.test(n)?"Soporte Corporativo":/admin/i.test(n)?"Administración":/venta|telemerc/i.test(n)?"Ventas y Telemercadeo":/market/i.test(n)?"Marketing":/soporte/i.test(n)?"Soporte":/falla.*campo/i.test(n)?"Falla de Campo":/instalacion/i.test(n)?"Instalaciones":"Otros";
    const city=n=>String(n).replace(/^.*?admin[_ ](?:mail[_ ])?/i,"").replace(/_/g," ").trim().replace(/\s+/g," ");
    const months=[...slaHistory.months,snapshot.q.map(r=>[r[0],r[1],r[9],r[10]])];
    // Keep the same colors across channel and site selections.
    const sites=new Map(),buckets=months.map(()=>new Map());
    const selectedKey=normalizeText(cityFilter);
    months.forEach((rows,i)=>{
      for(const [ch,queue,n,d] of rows){
        const area=dept(queue);
        if(department!=='Todos'&&area!==department)continue;
        if(!Number.isFinite(n)||!Number.isFinite(d)||d<=0||n<0||n>d)continue;
        let key=area;
        if(bySite){
          const label=city(queue)||'Sin sede identificada';
          key=normalizeText(label);
          if(!sites.has(key))sites.set(key,key==='pos'?'Cola POS':label);
          if(selectedKey&&selectedKey!==key)continue;
        }
        if(channel!=='Todos'&&channel!==ch)continue;
        const item=buckets[i].get(key)||{met:0,base:0};
        item.met+=n;item.base+=d;buckets[i].set(key,item);
      }
    });
    const colors=[...palette.map(p=>p.slice(1)),['#5961c9','#a7a7ff'],['#73800b','#cfdf62'],
      ['#a1366e','#f899ce'],['#28793b','#83d887'],['#965231','#eda47d']];
    const groups=bySite?Array.from(sites).sort(([a],[b])=>Number(a==='pos')-Number(b==='pos')||a.localeCompare(b,'es'))
      .map(([key,label],i)=>[key,label,...colors[i%colors.length]])
      .filter(([key])=>buckets.some(bucket=>bucket.has(key))):
      palette.filter(([name])=>department==='Todos'||name===department).map(p=>[p[0],...p]);
    const ratio=({met,base})=>base?{met,base,pct:100*met/base}:null;
    const series=groups.map(([key,name,light,dark])=>({name,light,dark,
      values:buckets.map(bucket=>bucket.has(key)?ratio(bucket.get(key)):null)}));
    const total=bySite&&!cityFilter?{name:'Total Administración',values:buckets.map(bucket=>{
      let met=0,base=0;
      for(const p of bucket.values()){met+=p.met;base+=p.base;}
      return ratio({met,base});
    })}:null;
    const percent=p=>p?p.pct.toLocaleString('es-VE',{minimumFractionDigits:2,maximumFractionDigits:2})+' %':'N/D';
    const counts=p=>p?p.met.toLocaleString('es-VE')+' de '+p.base.toLocaleString('es-VE')+' dentro del umbral':'Sin interacciones evaluables';
    const monthTitle=i=>monthNames[i]+(i===11&&partial?' · 1–'+Number(snapshot.date.slice(8)):'')+' de 2026';
    if(!series.some(s=>s.values.some(Boolean))){
      box.append(node('p','sl-empty','N/D · Genesys no reportó interacciones con SLA evaluable para esta selección. Prueba otro canal o '+(bySite?'sede.':'departamento.')));mount();return;
    }
    const layout=node('div','sl-flex'),view=node('div','sl-view'),readout=node('div','sl-readout');
    const monthLabel=node('strong','sl-month');readout.append(monthLabel);
    const interactive=bySite&&series.length>1;
    if(interactive)titleBlock.append(node('p','','Pulsa una sede en la leyenda para resaltar su línea. Vuelve a pulsarla para ver todas.'));
    const totalValue=node('b');
    if(total){
      const summary=node('div','sl-total');
      summary.append(node('span','',total.name),totalValue);readout.append(summary);
    }
    const svg=(tag,attrs={},text)=>{
      const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
      for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));
      if(text!=null)el.textContent=text;return el;
    };
    const chart=svg('svg',{viewBox:'0 0 904 352',role:'group','aria-label':'SLA de enero a diciembre de 2026. Usa las flechas para cambiar de mes.'});
    const X=i=>83+71*i,Y=p=>300-2.72*p;
    for(const level of [0,20,40,60,80,100]){
      const y=Y(level);
      chart.append(svg('line',{x1:49,x2:899,y1:y,y2:y,stroke:'var(--sl-grid)'}),svg('text',{x:41,y:y+4,fill:'currentColor','text-anchor':'end'},level+' %'));
    }
    const indicators=[],lines=svg('g',{'aria-hidden':'true'});
    chart.append(lines);
    let pinned=null;
    function highlight(active){
      for(const item of indicators){
        item.group.setAttribute('opacity',active&&item!==active?'0.13':'1');
        item.row.setAttribute('aria-pressed',String(item===pinned));
      }
      if(active)lines.append(active.group);
    }
    for(const s of series){
      const group=svg('g',{'aria-hidden':'true'}),row=node(interactive?'button':'div','sl-row'),dot=node('span','sl-dot'),val=node('b');
      const color='var(--sl-color)';
      for(const el of [row,group]){
        el.style.setProperty('--sl-light',s.light);el.style.setProperty('--sl-dark',s.dark);
      }
      row.append(dot,node('span','',s.name),val);readout.append(row);
      const points=[];
      s.values.forEach((p,i)=>{
        if(!p)return;
        const prev=s.values[i-1];
        if(prev)group.append(svg('line',{x1:X(i-1),y1:Y(prev.pct),x2:X(i),y2:Y(p.pct),stroke:color,'stroke-width':2.6,'stroke-dasharray':i===11&&partial?'6 5':s.name==='Otros'?'3 4':'none'}));
        const circle=svg('circle',{cx:X(i),cy:Y(p.pct),r:4,fill:color,stroke:'var(--ui1-surface)','stroke-width':1.5});
        points[i]=circle;
      });
      group.append(...points.filter(Boolean));lines.append(group);
      const item={row,val,group,points,series:s};indicators.push(item);
      if(interactive){
        row.type='button';row.setAttribute('aria-pressed','false');
        row.addEventListener('mouseenter',()=>{if(!pinned)highlight(item);});
        row.addEventListener('mouseleave',()=>highlight(pinned));
        row.addEventListener('click',()=>{pinned=pinned===item?null:item;highlight(pinned);});
        row.addEventListener('keydown',e=>{if(e.key==='Escape'){pinned=null;highlight(null);}});
      }
    }
    const hits=[];
    function choose(i){
      monthLabel.textContent=monthTitle(i);
      if(total){totalValue.textContent=percent(total.values[i]);totalValue.title=counts(total.values[i]);}
      hits.forEach((hit,j)=>hit.setAttribute('aria-pressed',String(i===j)));
      for(const item of indicators){
        const p=item.series.values[i];item.val.textContent=percent(p);item.row.title=counts(p);
        item.row.classList.toggle('is-empty',!p);
        item.points.forEach((pt,j)=>pt.setAttribute('r',i===j?'5.8':'4'));
      }
    }
    short.forEach((month,i)=>{
      const text=monthTitle(i)+' · '+series.map(s=>s.name+' '+percent(s.values[i])).join(' · ');
      const hit=svg('g',{class:'sl-hit',role:'button',tabindex:0,'aria-label':text});
      hit.append(svg('title',{},text),svg('rect',{x:X(i)-35,y:9,width:70,height:333,rx:6,fill:'var(--sl-highlight)','fill-opacity':0}),svg('text',{x:X(i),y:329,'text-anchor':'middle',fill:'currentColor'},month+(i===11&&partial?'*':'')));
      const activate=()=>choose(i);
      for(const event of ['click','focus','mouseenter'])hit.addEventListener(event,activate);
      hit.addEventListener('keydown',e=>{
        if(['Enter',' '].includes(e.key)){e.preventDefault();activate();}
        if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();hits[Math.min(11,Math.max(0,i+(e.key==='ArrowRight'?1:-1)))].focus();}
      });
      hits.push(hit);chart.append(hit);
    });
    choose(monthIndex<0?11:monthIndex);view.append(chart);layout.append(view,readout);box.append(layout);
    box.append(node('p','',(partial?'* Diciembre incluye del 1 al '+Number(snapshot.date.slice(8))+' y se indica con trazo discontinuo. ':'')+'N/D indica que falta una base evaluable. Los puntos sin datos no se conectan.'));
    const details=node('details'),wrap=node('div','sl-table'),table=node('table'),thead=node('thead'),tbody=node('tbody'),tr=node('tr');
    details.append(node('summary','','Ver porcentajes y bases por mes'));
    wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','SLA por '+(bySite?'sede':'departamento')+' y mes, con cumplimientos y casos evaluados');
    for(const label of [bySite?'Sede':'Departamento',...short]){const th=node('th','',label==='Dic'&&partial?'Dic*':label);th.scope='col';tr.append(th);}
    thead.append(tr);
    const tfoot=node('tfoot');
    for(const s of total?[...series,total]:series){
      const row=node('tr'),th=node('th','',s.name);th.scope='row';row.append(th);
      s.values.forEach((p,i)=>{
        const td=node('td',i===11&&partial?'sl-partial':'',percent(p));
        if(p){td.append(node('br'),node('small','',p.met.toLocaleString('es-VE')+' / '+p.base.toLocaleString('es-VE')));td.title=counts(p);}
        row.append(td);
      });(s===total?tfoot:tbody).append(row);
    }
    table.append(thead,tbody);if(total)table.append(tfoot);
    wrap.append(table);details.append(wrap,node('p','','Genesys Cloud · Interacciones dentro del umbral de cada cola / total evaluado. La gráfica usa las consultas mensuales directas y el corte operativo de diciembre. Los informes históricos obtenidos de CSV pueden tener otra cobertura.'));
    box.append(details);mount();
    if(view.scrollWidth>view.clientWidth){
      view.scrollLeft=Math.max(0,X(monthIndex<0?11:monthIndex)*view.scrollWidth/904-view.clientWidth/2);
    }
  }

  // Genesys Cloud: organize existing report cards without rebuilding charts or data.
  // Moving DOM nodes preserves their original filters, event listeners and calculations.
  function organizeGenesysCloud() {
    if(currentPage!=='Genesys Cloud')return;
    if(host.querySelector('#adminForm42'))return;
    // The queue report mixes plain chart containers with table cards.
    // Match the title prefix so monthly and accumulated views keep their own cut.
    const priorities=['rendimiento de colas','ofertas y contestadas por departamento','comparacion por canal'];
    const report=new Map();
    for(const heading of host.querySelectorAll('h3,h2')){
      const title=normalizeText(heading.textContent).trim();
      const key=priorities.find(prefix=>title===prefix||title.startsWith(prefix+' ·'));
      if(!key||report.has(key))continue;
      const block=heading.closest('.card')||heading.parentElement;
      if(block&&block!==host)report.set(key,block);
    }
    const ordered=priorities.map(key=>report.get(key)).filter(Boolean);
    if(ordered.length&&new Set(ordered).size===ordered.length){
      const parent=ordered[0].parentElement;
      if(parent&&ordered.every(block=>block.parentElement===parent)){
        let cursor=parent.firstElementChild;
        while(cursor&&['ui1-section-links','quality-notice-v2','ui1-view-context'].includes(cursor.id))cursor=cursor.nextElementSibling;
        for(const block of ordered){
          if(block!==cursor)parent.insertBefore(block,cursor);
          cursor=block.nextElementSibling;
        }
        return;
      }
    }
    if(host.querySelector(':scope > #gc1-layout'))return;
    const cards=Array.from(host.children).filter(el=>el.classList?.contains('card') && !el.id?.startsWith('tn-bi-'));
    if(cards.length<3)return;
    const groups=[
      {id:'gc1-overview',title:'01 · Indicadores principales',description:'Volumen, atención, abandono, tiempos y nivel de servicio.',items:[]},
      {id:'gc1-channels',title:'02 · Análisis por canal',description:'Compara llamadas, mensajería y correo según la cobertura disponible.',items:[]},
      {id:'gc1-departments',title:'03 · Departamentos y sedes',description:'Demanda y atención por departamento; conserva filtros de sede.',items:[]},
      {id:'gc1-queues',title:'04 · Detalle por cola',description:'Consulta operativa de las colas y sus indicadores.',items:[]},
      {id:'gc1-others',title:'05 · Información complementaria',description:'Otras referencias conservadas sin modificar sus cálculos.',items:[]}
    ];
    const groupFor=heading=>{
      const name=String(heading||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
      if(/rendimiento de colas|indicadores generales|resumen de colas/.test(name))return 0;
      if(/comparacion por canal|analisis por canal/.test(name))return 1;
      if(/departamento|sede/.test(name))return 2;
      if(/detalle por cola|ranking de colas|cola individual/.test(name))return 3;
      return 4;
    };
    for(const card of cards){
      const label=card.querySelector(':scope > h3,:scope > h2')?.textContent||'';
      groups[groupFor(label)].items.push(card);
    }
    const layout=node('div','gc1-layout');layout.id='gc1-layout';
    const intro=node('header','gc1-intro');
    intro.append(node('p','gc1-kicker','OPERACIÓN · GENESYS CLOUD'),node('h2','','Rendimiento y calidad de atención'),
      node('p','','Consulta los resultados por canal, departamento y cola. El período se controla desde el selector general.'));
    const navigation=node('nav','gc1-links');navigation.setAttribute('aria-label','Navegación de Genesys Cloud');
    for(const g of groups){
      if(!g.items.length)continue;
      const link=node('a','gc1-link',g.title.slice(5));link.href='#'+g.id;
      navigation.append(link);
    }
    layout.append(intro,navigation);
    for(const group of groups){
      if(!group.items.length)continue;
      const section=node('section','gc1-section');section.id=group.id;
      const heading=node('div','gc1-section-head');
      heading.append(node('h3','',group.title),node('p','',group.description));
      section.append(heading,...group.items);
      layout.append(section);
    }
    // Do not touch auxiliary BI/coverage panels, source data or the report controls.
    // Place the grouped report near its original position.
    const next=Array.from(host.children).find(el=>el.classList?.contains('card'));
    if(next)host.insertBefore(layout,next);
    else host.append(layout);
  }
  const gc1Style=document.createElement('style');
  gc1Style.id='gc1-layout-style';
  gc1Style.textContent='#gc1-layout{display:flex;flex-direction:column;gap:20px;min-width:0;margin:14px 0 24px}#gc1-layout .gc1-intro{padding:20px 22px;border-radius:14px;border:1px solid #72899b55;background:linear-gradient(125deg,rgba(35,119,134,.10),transparent)}#gc1-layout .gc1-kicker{font-size:.68rem;letter-spacing:.12em;font-weight:750;color:var(--teal,#237786);margin:0 0 7px}#gc1-layout .gc1-intro h2{font-size:clamp(1.2rem,2.5vw,1.75rem);margin:0 0 8px}#gc1-layout .gc1-intro>p:last-child{font-size:.84rem;line-height:1.55;margin:0;opacity:.85}#gc1-layout .gc1-links{display:flex;gap:8px;flex-wrap:wrap}#gc1-layout .gc1-link{border:1px solid #72899b66;border-radius:999px;padding:9px 13px;font-size:.82rem;font-weight:650;text-decoration:none;color:inherit}#gc1-layout .gc1-link:hover,#gc1-layout .gc1-link:focus-visible{border-color:var(--teal,#237786);outline-offset:2px}#gc1-layout .gc1-section{display:flex;flex-direction:column;gap:12px;min-width:0;scroll-margin-top:25px}#gc1-layout .gc1-section-head{border-bottom:1px solid #72899b55;padding:0 2px 10px}#gc1-layout .gc1-section-head h3{font-size:1.04rem;margin:0 0 4px}#gc1-layout .gc1-section-head p{font-size:.8rem;line-height:1.5;margin:0;opacity:.76}#gc1-layout .gc1-section>.card{margin:0;min-width:0}#gc1-layout .gc1-section .tablewrap{max-width:100%;overflow-x:auto}#gc1-layout .gc1-section .grid{gap:12px}@media(max-width:620px){#gc1-layout .gc1-intro{padding:16px}#gc1-layout .gc1-links{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}#gc1-layout .gc1-link{font-size:.76rem;padding:9px;text-align:center}}';
  document.head.append(gc1Style);

  function metaComparison(){
    const data=snapshot?.metaDailyV1, old=host.querySelector('#tn-meta');
    if(currentPage!=='WhatsApp'||host.querySelector('#adminForm42')||!data?.months?.length){old?.remove();return;}
    if(old && old.dataset.period===periodControl.value)return;
    old?.remove();
    const panel=node('section','card');
    panel.id='tn-meta';panel.dataset.period=periodControl.value;
    const months=data.months.slice().reverse(),names='Enero Febrero Marzo Abril Mayo Junio Julio Agosto Septiembre Octubre Noviembre Diciembre'.split(' ');
    const name=m=>names[m.month-1],last=m=>m.start+m.days.length-1;
    const fmt=n=>n.toLocaleString('es-VE'), sum=a=>a.reduce((s,v)=>s+v,0);
    const selected=periodControl.options[periodControl.selectedIndex]?.textContent||'';
    const first=months.find(m=>selected.includes(name(m)))||months[0];
    const options=months.map(m=>`<option value="${m.month}">${name(m)}</option>`).join('');
    panel.innerHTML=`<style>
      #tn-meta{min-width:0;grid-column:1/-1;color:var(--ui1-text);margin-bottom:16px}
      #tn-meta p{font-size:13px;color:var(--ui1-muted);line-height:1.55;margin:7px 0 14px}
      #tn-meta .mc-row{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin:12px 0}
      #tn-meta label{display:flex;align-items:center;gap:7px;font-size:13px}
      #tn-meta select{width:auto;min-width:110px;padding:7px;background:var(--ui1-surface);color:inherit;border:1px solid var(--ui1-border);border-radius:8px}
      #tn-meta input{width:17px;height:17px;accent-color:var(--ui1-accent)}
      #tn-meta .mc-kpi{flex:1 1 150px;background:var(--ui1-soft);border-radius:10px;padding:12px;font-size:13px}
      #tn-meta strong{display:block;font-size:21px;margin-top:4px}
      #tn-meta .mc-scroll{overflow:auto;max-width:100%}
      #tn-meta svg{display:block;width:100%;min-width:720px;height:auto;font-size:12px;color:var(--ui1-muted)}
      #tn-meta summary{font-weight:600;cursor:pointer;padding:10px 0}
      #tn-meta i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:5px}
      #tn-meta .mc-detail{font-size:13px;min-height:24px}
      #tn-meta table{width:100%;white-space:nowrap;font-size:13px}
      #tn-meta td,#tn-meta th{text-align:right;padding:8px}
      #tn-meta td:first-child,#tn-meta th:first-child{text-align:left}
    </style>
    <h3>Mensajes de Meta por día · ${data.year}</h3>
    <p>Servicio · Estimaciones obtenidas de las curvas de SocialHub y ajustadas al total de servicio de cada captura. Los días sin registro quedan en blanco.</p>
    <div class="mc-row"><label>Mes <select>${options}</select></label><label>Comparar con <select>${options}</select></label><label><input type="checkbox"> Mostrar todos los meses</label></div>
    <div class="mc-results"></div>
    <details><summary>Totales por categoría según las capturas</summary>
    <p>Las demás categorías solo se distinguen en los totales del período. Los cortes parciales no representan cierres mensuales.</p>
    <div class="mc-scroll"><table><thead><tr><th>Mes</th><th>Días</th><th>Servicio</th><th>Marketing</th><th>Utility</th><th>Autenticación</th><th>Total</th></tr></thead><tbody>${months.map(m=>`<tr><td>${name(m)}</td><td>${m.start}–${last(m)}${m.partial?' (último parcial)':''}</td>${[...m.counts,sum(m.counts)].map(n=>'<td>'+fmt(n)+'</td>').join('')}</tr>`).join('')}</tbody></table></div></details>`;
    const [a,b]=panel.querySelectorAll('select'), all=panel.querySelector('input'), out=panel.querySelector('.mc-results');
    a.value=first.month;b.value=(months[months.indexOf(first)+1]||months[0]).month;
    const colors=['#0d9c79','#4785e5','#e78325','#aa63d3','#ce5073','#109abd','#968229','#657988','#a05b40'];
    function draw(){
      const [left,right]=[a,b].map(s=>months.find(m=>m.month===+s.value));
      const lines=all.checked?months:[left,right];
      const start=Math.max(left.start,right.start), end=Math.min(...[left,right].map(m=>last(m)-Number(m.partial)));
      const [x,y]=[left,right].map(m=>sum(m.days.slice(start-m.start,end-m.start+1)));
      const max=Math.max(...lines.flatMap(m=>m.days)),step=Math.max(1000,Math.ceil(max/5000)*1000);
      const X=d=>62+(d-1)*27,Y=n=>246-n/step*44;
      const kpi=(label,value)=>`<div class="mc-kpi">${label}<strong>${value}</strong></div>`;
      let plot='';
      for(let i=0;i<=5;i++){
        const h=Y(i*step);
        plot+=`<path d="M62 ${h}H872" stroke="var(--ui1-border)"/><text x="54" y="${h+4}" text-anchor="end" fill="currentColor">${i?fmt(i*step/1000)+' mil':'0'}</text>`;
      }
      for(let d=1;d<=31;d++)plot+=`<text x="${X(d)}" y="268" text-anchor="middle" fill="currentColor">${d}</text>`;
      lines.forEach((m,i)=>{
        const pts=m.days.map((v,j)=>[X(j+m.start),Y(v)]);
        plot+=`<polyline points="${pts.join(' ')}" fill="none" stroke="${colors[i]}" stroke-width="${all.checked?1.9:2.7}" stroke-linejoin="round" ${!all.checked&&i?'stroke-dasharray="6 3"':''}/>`;
        pts.forEach(([cx,cy],j)=>{
          const partial=m.partial&&j===pts.length-1;
          plot+=`<circle cx="${cx}" cy="${cy}" r="${partial?4:all.checked?1.6:2.7}" fill="${partial?'var(--ui1-surface)':colors[i]}" stroke="${colors[i]}" stroke-width="1.5"/>`;
        });
      });
      const tag=(i,t)=>`<span><i style="background:${colors[i]}"></i>${t}</span>`;
      out.innerHTML=`<p>Comparación estimada del ${start} al ${end} · Solo días completos en ambos meses seleccionados</p>
        <div class="mc-row">${kpi(name(left),'≈ '+fmt(x))}${kpi(name(right),'≈ '+fmt(y))}${kpi('Variación frente a '+name(right),y?((x>y?'+':'')+((x/y-1)*100).toFixed(1).replace('.',',')+' %'):'—')}</div>
        <div class="mc-row mc-detail">${lines.map((m,i)=>tag(i,name(m)+' · '+m.start+'–'+last(m)+(m.partial?' (último día parcial)':''))).join('')}</div>
        <div class="mc-scroll"><svg viewBox="0 0 900 285" role="img" aria-label="Mensajes de servicio estimados por día del mes">${plot}<path stroke="currentColor" opacity=".45" stroke-dasharray="3 3" class="mc-guide"/></svg></div>
        <label>Día del mes <select>${Array.from({length:31},(_,j)=>'<option>'+(j+1)+'</option>').join('')}</select></label><div class="mc-row mc-detail mc-read" aria-live="polite"></div>
        <p>Desliza el cursor o selecciona un día para consultar los valores. El círculo vacío indica un día parcial.</p>`;
      const day=out.querySelector('select'),svg=out.querySelector('svg');
      function inspect(d){
        day.value=d;
        svg.querySelector('.mc-guide').setAttribute('d','M'+X(d)+' 20V246');
        out.querySelector('.mc-read').innerHTML=lines.map((m,i)=>{
          const v=m.days[d-m.start];
          return tag(i,name(m)+' · '+(v==null?'Sin dato':'≈ '+fmt(v)+(m.partial&&d===last(m)?' (parcial)':'')));
        }).join('');
      }
      day.onchange=()=>inspect(+day.value);
      svg.onpointermove=svg.onpointerdown=e=>{
        const r=svg.getBoundingClientRect();
        inspect(Math.max(1,Math.min(31,1+Math.round(((e.clientX-r.left)*900/r.width-62)/27))));
      };
      inspect(end);
    }
    for(const [ctrl,other] of [[a,b],[b,a]])ctrl.onchange=()=>{
      if(ctrl.value===other.value)other.value=months.find(m=>m.month!==+ctrl.value).month;
      draw();
    };
    all.onchange=draw;draw();
    const empty=host.querySelector('#ui1-empty-state');
    if(empty && months.some(m=>selected.includes(name(m))))empty.remove();
    host.prepend(panel);
  }

  function refresh() {
    integrateStateFilters();
    scheduled=false;
    const page=currentPage === 'Personal de Soporte'?'Personal':currentPage;
    buttons.forEach(b=>{const active=(b.dataset.ui1Label||buttonLabel(b))===page;b.classList.toggle('active',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
    header.classList.toggle('rp-scope',currentPage===repeatPage);
    const ownMonth=currentPage===repeatPage && host.querySelector('#rp-month');
    visiblePeriod.textContent = ownMonth ? (ownMonth.value==='all'?'Resumen general':ownMonth.selectedOptions[0]?.textContent)
      : ownScope[currentPage] ? 'Período propio de la sección' : (periodControl.options[periodControl.selectedIndex]?.textContent || '');
    subtitle.textContent=descriptions[currentPage]||'';
    periodControl.disabled=Boolean(ownScope[currentPage]);
    periodControl.title=ownScope[currentPage]||'Seleccionar período de los reportes';
    const context=host.querySelector('#ui1-view-context');if(context)context.remove();
    if(ownScope[currentPage]){const note=node('div','ui1-view-context',ownScope[currentPage]);note.id='ui1-view-context';host.prepend(note);}
    personnelPanel();
    teamPerformance();
    teamStates();
    departmentSLA();
    if (!host.querySelector('#tn-people')) {
      showDutyCalendar();incidentFollowup();emptyViews();foldExecutiveArchive();decorateControls();decorateTables();if(currentPage!==repeatPage&&currentPage!=='Genesys Cloud')sectionLinks();
    }
    let biRendered=false;
    try {
      if(typeof renderIntelligenceBIV4==='function')biRendered=renderIntelligenceBIV4(snapshot,host,currentPage,periodControl.value,name=>show(name),staff);
      host.querySelector('#tn-bi-v4-fallback')?.remove();
    } catch(error) {
      host.querySelector('#tn-exec-voice')?.remove();host.querySelector('#tn-bi-v4')?.remove();host.querySelector('#tn-capacity-v4')?.remove();
      if(!host.querySelector('#tn-bi-v4-fallback')){
        const note=node('div','ui1-view-context','La vista BI no se pudo mostrar. Se conserva la interfaz de referencia y las cifras del corte.');
        note.id='tn-bi-v4-fallback';note.setAttribute('role','status');host.prepend(note);
      }
      console.warn('Vista BI no disponible',error?.name||'Error');
    }
    if(biRendered)host.querySelector('#tn-intelligence-v3')?.remove();
    else if(typeof renderIntelligenceV3==='function')renderIntelligenceV3(snapshot,host,currentPage,periodControl.value,name=>show(name));
    organizeGenesysCloud();
    if(currentPage==='Genesys Cloud')sectionLinks();
    metaComparison();
    mountDatesV1(host,page,periodControl.value,snapshot,duty,staff,node);
    showCurrentMonthV1(host,page,periodControl.value,snapshot,node);
    host.querySelectorAll('svg.execPlot').forEach(svg=>{const h=svg.closest('.card')?.querySelector('h3');if(h?.id)svg.setAttribute('aria-labelledby',h.id);});
    if(pageBefore!==currentPage){announcer.textContent=currentPage;pageBefore=currentPage;}
    if(restoring){const control=document.getElementById(restoring.id);if(control&&control.isConnected){control.focus({preventScroll:true});window.scrollTo({top:restoring.y,behavior:'instant'});}restoring=null;}
    if(focusAfterNavigation){const gate=host.querySelector('#adminForm42');if(gate){if(!host.contains(document.activeElement))gate.querySelector('input')?.focus({preventScroll:true});}else title.focus({preventScroll:true});focusAfterNavigation=false;}
  }
  function queueRefresh(){if(scheduled)return;scheduled=true;requestAnimationFrame(refresh);}
  const previousShow=show;
  show=function(){const previousPage=currentPage;const result=arguments[0]===repeatPage?showRepeatPage():previousShow.apply(this,arguments);integrateStateFilters();if(previousPage!==currentPage){restoring=null;setMenu(false,false);focusAfterNavigation=true;}queueRefresh();return result;};
  document.addEventListener('change',e=>{
    if(e.target.closest?.('#tn-current-period,#tn-source-dates,#tn-people,#tn-bi-v4,#tn-exec-voice,#tn-capacity-v4,#tn-meta,#tn-performance,#tn-team-states'))return;
    if(host.contains(e.target)&&e.target.id&&!e.target.closest('.ui1-table-tools')&&e.target.id!=='ui1-section-select')restoring={id:e.target.id,y:window.scrollY};
    if(host.contains(e.target)||e.target===periodControl)queueRefresh();
  },true);
  host.addEventListener('click',e=>{if(!e.target.closest('#tn-current-period,#tn-source-dates,.ui1-table-tools,#ui1-section-links,#tn-people,#tn-sla,#tn-roster,#tn-bi-v4,#tn-exec-voice,#tn-capacity-v4,#tn-meta,#tn-performance,#tn-team-states'))queueRefresh();});
  menu.addEventListener('click',e=>{if(e.target.closest('button')){focusAfterNavigation=e.detail===0;setMenu(false,false);queueRefresh();}});
  let printState=[],printing=false;
  window.addEventListener('beforeprint',()=>{if(printing)return;printing=true;host.querySelector('#tn-people')?.dispatchEvent(new Event('tn-print'));printState=Array.from(host.querySelectorAll('details')).map(el=>[el,el.open]);printState.forEach(([el])=>{el.open=true;});});
  window.addEventListener('afterprint',()=>{printState.forEach(([el,open])=>{if(el.isConnected)el.open=open;});printState=[];printing=false;host.querySelector('#tn-people')?.dispatchEvent(new Event('tn-screen'));});
  refresh();
}
