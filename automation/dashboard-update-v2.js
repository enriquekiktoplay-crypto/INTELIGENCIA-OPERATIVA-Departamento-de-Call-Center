/* THOR presentation adapter. Business values are supplied only after decryption. */
function installDashboardUpdateV2(snapshot, revisionData) {
  'use strict';
  if (window.__dashboardUpdateV2) {
    window.__dashboardUpdateV2.replace(snapshot, revisionData);
    return;
  }
  let currentSnapshot = snapshot || {};
  let revision = revisionData || {};
  const monthNames = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  const number = new Intl.NumberFormat('es-VE', {maximumFractionDigits: 2});
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const finite = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
  const first = (...values) => values.map(finite).find(v => v !== null) ?? null;
  const fmt = value => finite(value) === null ? 'N/D' : number.format(value);
  const pct = value => finite(value) === null ? 'N/D' : number.format(value) + ' %';
  const strictSum = values => values.length > 0 && values.every(v => finite(v) !== null) ? values.reduce((a,b) => a+b, 0) : null;
  const dateLabel = value => /^\d{4}-\d{2}-\d{2}/.test(String(value)) ? String(value).slice(0,10).split('-').reverse().join('/') : String(value || 'N/D');
  const selectedPeriod = () => String(period.value || 'annual');
  const isUpdatedPeriod = () => selectedPeriod() === 'annual' || monthNames.indexOf(selectedPeriod()) >= 7;
  const box = (title, body, extra='') => '<section class="card thorv2-card '+extra+'"><h3>'+esc(title)+'</h3>'+body+'</section>';
  const info = text => '<p class="thorv2-note">'+esc(text)+'</p>';
  const metric = (label, value, detail, kind='') => '<div class="thorv2-metric '+kind+'"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(detail)+'</small></div>';
  const grid = items => '<div class="thorv2-grid">'+items.join('')+'</div>';
  const dataTable = (headers, rows, caption='') => '<div class="tablewrap thorv2-table"><table>'+(caption?'<caption>'+esc(caption)+'</caption>':'')+'<thead><tr>'+headers.map(v=>'<th scope="col">'+esc(v)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  const fields = [
    ['resolvedConfirmed','Resoluciones confirmadas'],
    ['resolvedUnconfirmed','Resoluciones sin confirmar'],
    ['noNeed','Sin necesidad de atención'],
    ['transferred','Transferencias'],
    ['failedByVirtualAgent','Fallidas'],
    ['abandoned','Abandonos'],
    ['outcomesTotal','Total de desenlaces']
  ];

  function normalizeRow(row) {
    const o = row.outcomes || row.thor || row;
    const v = row.volume || row;
    const month = /^2026-\d{2}$/.test(String(row.month)) ? row.month : /^2026-\d{2}$/.test(String(row.period)) ? row.period : '2026-'+String(monthNames.indexOf(row.label || row.month)+1).padStart(2,'0');
    const idx = Number(month.slice(5))-1;
    const out = {
      resolvedByVirtualAgent: first(o.resolvedByVirtualAgent,o.resolved),
      resolvedConfirmed: finite(o.resolvedConfirmed),
      resolvedUnconfirmed: finite(o.resolvedUnconfirmed),
      transferred: finite(o.transferred),
      failedByVirtualAgent: first(o.failedByVirtualAgent,o.failed),
      noNeed: finite(o.noNeed),
      abandoned: finite(o.abandoned),
      outcomesTotal: finite(o.outcomesTotal),
      autoResolutionPct: first(o.autoResolutionPct,o.rate),
      methodSince: o.methodSince || row.methodSince || '',
      methodNote: o.methodNote || row.methodNote || '',
      firstOutcomeAt: o.firstOutcomeAt || '',
      noEnd: finite(o.noEnd)
    };
    out.decisionDenominator = strictSum([out.resolvedConfirmed,out.resolvedUnconfirmed,out.transferred,out.failedByVirtualAgent]);
    // The recorded split is the sole basis for the confirmed rate.
    out.confirmedRatePct = out.decisionDenominator > 0 ? 100*out.resolvedConfirmed/out.decisionDenominator : null;
    out.calculatedAutoPct = out.decisionDenominator > 0 && out.resolvedByVirtualAgent !== null ? 100*out.resolvedByVirtualAgent/out.decisionDenominator : null;
    const conversations = first(v.conversations,v.total);
    const previewConversations = first(v.previewConversations,v.preview);
    const volume = {
      conversations,
      previewConversations,
      productionConversations: first(v.productionConversations, conversations !== null && previewConversations !== null && conversations >= previewConversations ? conversations-previewConversations : null),
      whatsappConversations: first(v.whatsappConversations,v.whatsappTotal)
    };
    const interval = typeof row.period === 'object' && row.period ? row.period : {};
    return {
      ...row,
      month,
      label: row.label || monthNames[idx] || row.month || 'Período',
      period: {from:interval.from || row.start || month+'-01',to:interval.to || row.end || (idx === 11 ? currentSnapshot.date : '')},
      outcomes:out,
      volume,
      coverage:row.coverage || {reason:row.coverageNote || ''},
      source:row.source || {}
    };
  }

  function historyRows() {
    const rows = (Array.isArray(revision.thorHistory) ? revision.thorHistory : []).map(normalizeRow).filter(r=>/^2026-(0[89]|1[012])$/.test(r.month));
    const cutoff = String(currentSnapshot.date || '');
    if (/^2026-12-\d{2}$/.test(cutoff) && currentSnapshot.thor) {
      const prior = rows.find(r=>r.month === '2026-12');
      const sameCutoff=prior?.period.to===cutoff;
      const dailyCoverage=currentSnapshot.thor.coverage && typeof currentSnapshot.thor.coverage==='object' ? currentSnapshot.thor.coverage : sameCutoff ? prior.coverage : {volumeStatus:'Ver fuente',outcomesStatus:'Ver fuente',reason:'Acumulado actualizado al '+dateLabel(cutoff)+'. La cobertura detallada de esta consulta debe verificarse con el reporte de origen.'};
      const daily = normalizeRow({
        ...(prior || {}), month:'2026-12',label:'Diciembre',period:{from:'2026-12-01',to:cutoff},
        coverage:dailyCoverage,
        source:{...(prior?.source || {}),...(currentSnapshot.thor.source || {}),queriedAt:currentSnapshot.queriedAt || currentSnapshot.generatedAt || (sameCutoff ? prior?.source?.queriedAt : '')},
        outcomes:{...(prior?.outcomes || {}),...currentSnapshot.thor,
          resolvedByVirtualAgent:first(currentSnapshot.thor.resolvedByVirtualAgent,currentSnapshot.thor.resolved),
          failedByVirtualAgent:first(currentSnapshot.thor.failedByVirtualAgent,currentSnapshot.thor.failed),
          autoResolutionPct:first(currentSnapshot.thor.autoResolutionPct,currentSnapshot.thor.rate)
        },
        volume:{...(prior?.volume || {}),...currentSnapshot.thor,
          conversations:first(currentSnapshot.thor.total,currentSnapshot.thor.conversations,prior?.volume.conversations),
          previewConversations:first(currentSnapshot.thor.preview,currentSnapshot.thor.previewConversations,prior?.volume.previewConversations),
          productionConversations:first(currentSnapshot.thor.productionConversations,
            first(currentSnapshot.thor.total,currentSnapshot.thor.conversations)!==null && first(currentSnapshot.thor.preview,currentSnapshot.thor.previewConversations)!==null ? first(currentSnapshot.thor.total,currentSnapshot.thor.conversations)-first(currentSnapshot.thor.preview,currentSnapshot.thor.previewConversations) : null),
          whatsappConversations:first(currentSnapshot.thor.whatsappConversations,currentSnapshot.whatsapp?.total,currentSnapshot.whatsappTotal,prior?.volume.whatsappConversations)
        }
      });
      const i=rows.findIndex(r=>r.month === '2026-12');
      if(i>=0)rows[i]=daily;else rows.push(daily);
    }
    return rows.sort((a,b)=>a.month.localeCompare(b.month));
  }

  function chosenRows() {
    const rows = historyRows();
    return selectedPeriod() === 'annual' ? rows : rows.filter(r=>r.label === selectedPeriod());
  }

  function combined(rows) {
    if(rows.length === 1)return rows[0];
    const outcomes = {};
    for(const key of ['resolvedByVirtualAgent','resolvedConfirmed','resolvedUnconfirmed','transferred','failedByVirtualAgent','noNeed','abandoned','outcomesTotal'])outcomes[key]=strictSum(rows.map(r=>r.outcomes[key]));
    outcomes.decisionDenominator=strictSum(rows.map(r=>r.outcomes.decisionDenominator));
    outcomes.confirmedRatePct=outcomes.decisionDenominator>0 && finite(outcomes.resolvedConfirmed)!==null?100*outcomes.resolvedConfirmed/outcomes.decisionDenominator:null;
    outcomes.autoResolutionPct=outcomes.decisionDenominator>0 && finite(outcomes.resolvedByVirtualAgent)!==null?100*outcomes.resolvedByVirtualAgent/outcomes.decisionDenominator:null;
    const volume={};
    for(const key of ['conversations','productionConversations','previewConversations','whatsappConversations'])volume[key]=strictSum(rows.map(r=>r.volume[key]));
    return {label:'Acumulado de períodos disponibles',outcomes,volume};
  }

  function scopeText(rows) {
    if(!rows.length)return 'No hay un reporte reclasificado verificado para este período. N/D indica ausencia de dato.';
    if(selectedPeriod() === 'annual')return 'Acumulado reclasificado de '+rows.map(r=>r.label.toLowerCase()).join(', ')+'. Cada mes mantiene su cobertura; enero–julio se conserva en el histórico y no se incorpora a estas tasas.';
    const r=rows[0];
    return r.label+' 2026 · '+dateLabel(r.period.from)+' al '+dateLabel(r.period.to)+'. '+(r.coverage.reason || r.coverage.note || 'Consulta la cobertura de volumen y desenlaces en las fuentes.');
  }

  function summaryCards(rows, compact) {
    const t=combined(rows),o=t.outcomes || {},v=t.volume || {};
    const annual=selectedPeriod() === 'annual';
    if(compact)return grid([
      metric('Resoluciones confirmadas',fmt(o.resolvedConfirmed),'Confirmación observada en el desenlace','thorv2-confirmed'),
      metric('Tasa de resolución confirmada',pct(o.confirmedRatePct),'Confirmadas / base de decisiones','thorv2-confirmed'),
      metric('Transferencias',fmt(o.transferred),'Desenlaces transferidos a atención humana'),
      metric('Conversaciones de producción',fmt(v.productionConversations),'Volumen excluyendo pruebas')
    ])+info('Resultados de atención y volumen tienen bases distintas. Consulta el desglose para ver resoluciones sin confirmar, otras categorías y la tasa DAKSO.')+
      '<details class="thorv2-detail thorv2-executive-detail"><summary>Todos los indicadores, tasas y metodología</summary>'+summaryCards(rows,false)+rateDetail(rows)+'</details>';
    const cards=[
      metric('Resoluciones confirmadas',fmt(o.resolvedConfirmed),'Confirmación observada en el desenlace','thorv2-confirmed'),
      metric('Resoluciones sin confirmar',fmt(o.resolvedUnconfirmed),'Clasificadas por el agente virtual; sin confirmación','thorv2-unconfirmed'),
      metric('Sin necesidad de atención',fmt(o.noNeed),'Categoría separada; excluida de resolución','thorv2-none'),
      metric('Transferencias',fmt(o.transferred),'Desenlaces transferidos a atención humana'),
      metric('Fallidas',fmt(o.failedByVirtualAgent),'Fallo registrado por el agente virtual'),
      metric('Abandonos',fmt(o.abandoned),'Desenlaces de abandono')
    ];
    const rates=grid([
      metric('Tasa de resolución confirmada',pct(o.confirmedRatePct),'Confirmadas / base de decisiones','thorv2-confirmed'),
      metric(annual?'Tasa DAKSO · ponderada':'Tasa DAKSO · proveedor',pct(o.autoResolutionPct),'Autogestiones / base de decisiones'),
      metric('Base de decisiones',fmt(o.decisionDenominator),'Confirmadas + sin confirmar + transferencias + fallidas')
    ]);
    return grid(cards)+rates+info('Autogestiones = confirmadas + sin confirmar. Sin necesidad y abandonos quedan fuera de ambas tasas. Volumen de conversaciones y desenlaces tienen bases distintas; no se suman ni equivalen a clientes únicos.')+
      (compact?'':grid([
        metric('Conversaciones registradas',fmt(v.conversations),'Volumen de plataforma; incluye pruebas cuando constan'),
        metric('Conversaciones de producción',fmt(v.productionConversations),'Volumen excluyendo pruebas'),
        metric('Pruebas (preview)',fmt(v.previewConversations),'Desglose del volumen reportado'),
        metric('WhatsApp sin pruebas',fmt(v.whatsappConversations),'Canal whatsapp_genesys'),
        metric('Total de desenlaces',fmt(o.outcomesTotal),'Suma reportada por el módulo de resultados'),
        metric('Autogestiones DAKSO',fmt(o.resolvedByVirtualAgent),'Confirmadas + sin confirmar; sin sumar noNeed')
      ]));
  }

  function rateDetail(rows) {
    return '<details class="thorv2-detail"><summary>Fórmulas, denominadores y cobertura</summary>'+dataTable(
      ['Período','Base de decisiones','Confirmadas / base','Autogestiones / base','Tasa DAKSO reportada'],
      rows.map(r=>[r.label,fmt(r.outcomes.decisionDenominator),fmt(r.outcomes.resolvedConfirmed)+' / '+fmt(r.outcomes.decisionDenominator),fmt(r.outcomes.resolvedByVirtualAgent)+' / '+fmt(r.outcomes.decisionDenominator),pct(r.outcomes.autoResolutionPct)])
    )+info('Base de decisiones = resoluciones confirmadas + resoluciones sin confirmar + transferencias + fallidas. En acumulado se suman numeradores y denominadores compatibles; no se promedian porcentajes mensuales. Un denominador cero o incompleto se muestra N/D.')+
      rows.map(r=>info(r.label+': '+(r.coverage.reason || r.coverage.note || '')+' '+(r.outcomes.firstOutcomeAt?'Primer desenlace disponible: '+dateLabel(r.outcomes.firstOutcomeAt)+'. ':'')+(r.outcomes.methodSince?'Método vigente desde '+dateLabel(r.outcomes.methodSince)+'. ':'')+(r.outcomes.methodNote || ''))).join('')+'</details>';
  }

  function outcomeBars(rows) {
    const t=combined(rows),o=t.outcomes || {},keys=fields.filter(([key])=>key!=='outcomesTotal');
    const max=Math.max(1,...keys.map(([key])=>finite(o[key]) || 0));
    return '<div class="thorv2-bars" role="group" aria-label="Desenlaces clasificados">'+keys.map(([key,label])=>'<div class="thorv2-bar"><span>'+esc(label)+'</span><div class="thorv2-track">'+(finite(o[key])===null?'':'<span style="width:'+Math.min(100,o[key]/max*100)+'%" class="'+(key==='resolvedConfirmed'?'thorv2-bar-confirmed':key==='resolvedUnconfirmed'?'thorv2-bar-unconfirmed':key==='noNeed'?'thorv2-bar-none':'')+'"></span>')+'</div><strong>'+esc(fmt(o[key]))+'</strong></div>').join('')+'</div>';
  }

  function operationalDetails() {
    if(selectedPeriod()!=='Diciembre' || !currentSnapshot.thor)return '';
    const t=currentSnapshot.thor;
    const pairs=value=>Array.isArray(value)?value.filter(row=>Array.isArray(row)&&row.length>=2&&row[0]!=null).map(row=>[String(row[0]),finite(row[1])]):[];
    const plot=(rows,label)=>{
      const max=Math.max(1,...rows.map(row=>row[1] || 0));
      return '<div class="thorv2-bars" role="group" aria-label="'+esc(label)+'">'+rows.map(([name,value])=>'<div class="thorv2-bar"><span>'+esc(name)+'</span><div class="thorv2-track">'+(value===null?'':'<span style="width:'+Math.min(100,value/max*100)+'%"></span>')+'</div><strong>'+esc(fmt(value))+'</strong></div>').join('')+'</div>';
    };
    const hour=pairs(t.hour),cities=pairs(t.cities),motives=pairs(t.motives),transfers=pairs(t.transfers);
    function hourlyChart(rows) {
      const values = new Map(rows);
      const hours = Array.from({length:24}, (_,i)=>String(i).padStart(2,'0')+':00');
      const known = hours.map(h=>values.get(h)).filter(v=>finite(v)!==null);
      const peak = known.length ? Math.max(...known) : null;
      const bars = hours.map((h,i)=>{
        const n = finite(values.get(h)), height = n===null ? 0 : 85*n/Math.max(peak||0,1);
        const x = 34+i*20;
        const mark = n===null ? '<text x="'+x+'" y="98" text-anchor="middle" fill="currentColor">–</text>' : '<rect x="'+(x-7)+'" y="'+(103-height)+'" width="14" height="'+Math.max(height,1)+'" rx="2" fill="var(--ui1-accent,#087e60)"/>';
        return '<g><title>'+h+' · '+fmt(n)+'</title>'+mark+'</g>'+((i%3===0||i===23)?'<text x="'+x+'" y="120" text-anchor="middle" fill="currentColor">'+h.slice(0,2)+'</text>':'');
      }).join('');
      const peakHours = hours.filter(h=>peak!==null && values.get(h)===peak);
      return '<p>'+ (peak>0?'Máximo observado · <strong>'+fmt(peak)+'</strong> conversaciones a las '+peakHours.join(', '):'Sin pico de actividad observado')+'</p><svg role="img" aria-label="Conversaciones por hora, de 0 a 23 horas" viewBox="0 0 520 126" style="width:100%;font-size:11px"><path d="M22 103H506" fill="none" stroke="currentColor" opacity=".3"/>'+bars+'</svg><details><summary>Ver valores por hora</summary>'+dataTable(['Hora de Venezuela','Conversaciones'],hours.map(h=>[h,fmt(values.get(h))]))+'</details>';
    }
    const sections=[];
    const empty=()=>'<div class="thorv2-empty"><strong>N/D</strong>'+info('Sin registros disponibles para este desglose en el período. No equivale a cero.')+'</div>';
    sections.push(box('Conversaciones por hora',hour.length?hourlyChart(hour)+info('Acumulado del período por hora local de Venezuela; no equivale a clientes únicos.'):empty()));
    sections.push(box('Ciudades · cobertura '+pct(t.cityCoverage),cities.length?plot(cities,'Registros por ciudad')+info('Ciudades identificadas por la fuente, con la cobertura indicada; no representa la cartera de clientes.'):empty()));
    sections.push(box('Motivos de soporte',motives.length?dataTable(['Motivo','Registros'],motives.map(([name,value])=>[name,fmt(value)])):empty()));
    sections.push(box('Transferencias por destino',transfers.length?dataTable(['Destino','Transferencias'],transfers.map(([name,value])=>[name,fmt(value)])):empty()));
    return sections.length?'<section id="thorv2-operational"><h3>Detalle operativo · corte '+esc(dateLabel(currentSnapshot.date))+'</h3><div class="execCharts">'+sections.join('')+'</div></section>':'';
  }

  function comparisons(rows) {
    const originals=Array.isArray(revision.thorPrevious)?revision.thorPrevious:[];
    const items=rows.map(r=>{
      const previous=r.previous || originals.find(x=>x.month===r.month || x.label===r.label);
      if(!previous)return {row:r,previous:null};
      return {row:r,previous:normalizeRow({...previous,month:r.month,label:r.label})};
    });
    const body=items.map(({row:r,previous:p})=>{
      if(!p)return '<h4>'+esc(r.label)+'</h4>'+info('Captura anterior comparable no disponible. Se conserva el histórico original; no se reconstruyen valores previos ni variaciones.');
      const samePeriod=String(p.period.from)===String(r.period.from) && String(p.period.to)===String(r.period.to);
      const comparable=previousComparable(p,r,samePeriod);
      const comparisonFields=[['resolvedByVirtualAgent','Autogestiones DAKSO'],...fields];
      const tableRows=comparisonFields.map(([key,label])=>{
        const old=finite(p.outcomes[key]),now=finite(r.outcomes[key]);
        const delta=comparable&&old!==null&&now!==null?now-old:null;
        return [label,fmt(old),fmt(now),delta===null?'No comparable':(delta>0?'+':'')+number.format(delta)];
      });
      return '<h4>'+esc(r.label)+'</h4>'+info('Anterior: '+dateLabel(p.period.from)+' al '+dateLabel(p.period.to)+'. Actual: '+dateLabel(r.period.from)+' al '+dateLabel(r.period.to)+'. '+(comparable?'La diferencia muestra reclasificación sobre el mismo período.':'Las fechas o la cobertura difieren; no se calcula variación.'))+dataTable(['Indicador','Captura anterior','Reclasificado','Variación'],tableRows);
    }).join('');
    return '<details class="thorv2-detail" id="thorv2-comparison"><summary>Comparar captura anterior y clasificación actual</summary>'+info('Las capturas anteriores se conservan como evidencia. Los informes institucionales emitidos mantienen sus cifras originales. La clasificación actual separa confirmación, ausencia de necesidad, abandono y falla. Una diferencia por reclasificación no acredita una mejora operativa causal.')+body+'</details>';
  }

  function previousComparable(previous,row,samePeriod) {
    // A collector can explicitly confirm equivalence after comparing source scopes.
    return samePeriod && (row.comparablePrevious===true || previous.comparable===true);
  }

  function sourceDetails(rows) {
    const status=value=>({ok:'Completo',partial:'Parcial',unavailable:'No disponible'}[value] || value || 'Ver fuente');
    const tableRows=rows.map(r=>[r.label,dateLabel(r.period.from)+' al '+dateLabel(r.period.to),status(r.coverage.volumeStatus),status(r.coverage.outcomesStatus),r.coverage.reason || r.coverage.note || 'Sin observación adicional',r.source.queriedAt || revision.generatedAt || 'N/D']);
    const dailyNote=rows.some(r=>r.month==='2026-12') && currentSnapshot.whatsapp?.reconciled===false ? info(currentSnapshot.whatsapp.note || 'El detalle diario de WhatsApp no concilia con el agregado. Se muestra el total de la consulta mensual; la serie diaria queda pendiente.') : '';
    return '<details class="thorv2-detail"><summary>Fuentes y alcance por período</summary>'+dataTable(['Mes','Consulta','Volumen','Desenlaces','Cobertura','Captura'],tableRows)+info('Fuente: DAKSO, report_virtual_agent_performance; zona America/Caracas. El histórico Excel/Genesys y las conversaciones WhatsApp conservan su propio alcance en los gráficos históricos. La clasificación de desenlaces no sustituye el conteo de esas fuentes.')+dailyNote+'</details>';
  }

  function detailedView() {
    const rows=chosenRows();
    const periodName=selectedPeriod()==='annual'?'Períodos disponibles':selectedPeriod()+' 2026';
    const title='THOR y DAKSO · '+periodName;
    const intro='<header class="thorv2-page-head"><p class="thorv2-eyebrow">INTELIGENCIA OPERATIVA · AGENTE VIRTUAL</p>'+
      '<h2>'+esc(title)+'</h2>'+info(scopeText(rows))+
      '<p class="thorv2-principle">Las conversaciones, los desenlaces y las transferencias tienen bases de medición distintas. No representan clientes únicos ni se suman entre fuentes.</p></header>';
    if(!rows.length)return '<div id="thorv2-view" class="thorv2-organized">'+intro+box('Datos del período',info('No se cuenta con indicadores verificados para la selección. Se conserva N/D, sin imputar ceros.'))+'</div>';
    const totals=combined(rows),o=totals.outcomes||{},v=totals.volume||{};
    const overview=grid([
      metric('Conversaciones de producción',fmt(v.productionConversations),'Volumen sin pruebas'),
      metric('Resoluciones confirmadas',fmt(o.resolvedConfirmed),'Desenlace confirmado','thorv2-confirmed'),
      metric('Tasa confirmada',pct(o.confirmedRatePct),'Confirmadas / base de decisiones','thorv2-confirmed'),
      metric('Transferencias',fmt(o.transferred),'Derivadas a atención humana')
    ]);
    const nav='<nav class="thorv2-jump" aria-label="Apartados de THOR">'+
      '<a href="#thorv2-results">Desenlaces</a>'+
      '<a href="#thorv2-more">Indicadores</a>'+
      '<a href="#thorv2-evidence">Fuentes y calidad</a>'+
      '</nav>';
    const monthly=rows.length>1?'<details class="thorv2-expand"><summary>Evolución mensual · comparar desenlaces</summary>'+
      dataTable(['Mes','Confirmadas','Sin confirmar','Sin necesidad','Transferidas','Fallidas','Abandonos','Total desenlaces','Tasa confirmada','Tasa DAKSO'],
      rows.map(r=>[r.label,...fields.map(([key])=>fmt(r.outcomes[key])),pct(r.outcomes.confirmedRatePct),pct(r.outcomes.autoResolutionPct)]))+
      '</details>':'';
    const ops=operationalDetails();
    return '<div id="thorv2-view" class="thorv2-organized" data-period="'+esc(selectedPeriod())+'">'+
      intro+nav+
      '<section class="thorv2-block" aria-label="Resumen de resultados">'+
      '<div class="thorv2-section-title"><h3>01 · Resumen ejecutivo</h3><p>Indicadores principales del período seleccionado</p></div>'+
      overview+'</section>'+
      '<section class="thorv2-block" id="thorv2-results">'+
      '<div class="thorv2-section-title"><h3>02 · ¿Qué pasó con las conversaciones?</h3><p>Distribución por tipo de desenlace</p></div>'+
      box('Desenlaces registrados',outcomeBars(rows))+
      '</section>'+
      '<section class="thorv2-block" id="thorv2-more">'+
      '<div class="thorv2-section-title"><h3>03 · Análisis detallado</h3><p>Consulta el desglose solo cuando lo necesites</p></div>'+
      '<details class="thorv2-expand"><summary>Todos los indicadores y tasas</summary>'+summaryCards(rows,false)+rateDetail(rows)+'</details>'+
      monthly+
      (ops?'<details class="thorv2-expand"><summary>Actividad operativa · horarios, ciudades y motivos</summary>'+ops+'</details>':'')+
      '</section>'+
      '<section class="thorv2-block" id="thorv2-evidence">'+
      '<div class="thorv2-section-title"><h3>04 · Fuentes y confiabilidad</h3><p>Cobertura, metodología y trazabilidad sin alterar las cifras originales</p></div>'+
      '<details class="thorv2-expand"><summary>Reclasificación y captura anterior</summary>'+comparisons(rows)+'</details>'+
      '<details class="thorv2-expand"><summary>Origen de los datos y cobertura</summary>'+sourceDetails(rows)+'</details>'+
      '</section></div>';
  }

  function executiveView() {
    const rows=chosenRows();
    return '<section id="thorv2-executive" class="card thorv2-card" data-period="'+esc(selectedPeriod())+'"><h3>THOR · resultados verificados</h3>'+info(scopeText(rows))+(rows.length?summaryCards(rows,true):'')+'<button type="button" class="action thorv2-open-detail" id="thorv2-open-detail">Ver detalle de THOR</button></section>';
  }

  const historyOpen=new Map();
  function rememberHistory() {
    const disclosure=document.getElementById('thorv2-history-disclosure');
    if(disclosure)historyOpen.set(disclosure.dataset.scope,disclosure.open);
  }
  function organizeHistory() {
    if(!['Thor y Dakso','Dirección ejecutiva'].includes(currentPage))return;
    const host=document.getElementById('content'),history=document.getElementById('thor-history60');
    if(!host || !history || !host.contains(history))return;
    let disclosure=document.getElementById('thorv2-history-disclosure');
    const scope=currentPage+'|'+selectedPeriod();
    if(!disclosure) {
      disclosure=document.createElement('details');
      disclosure.id='thorv2-history-disclosure';
      disclosure.className='card thorv2-history-disclosure';
      disclosure.dataset.scope=scope;
      disclosure.open=historyOpen.has(scope)?historyOpen.get(scope):!isUpdatedPeriod();
      const summary=document.createElement('summary');
      summary.textContent='Histórico y transición Genesys → DAKSO';
      disclosure.append(summary);
      const explanation=document.createElement('p');
      explanation.className='thorv2-note';
      explanation.textContent='Volumen histórico por fuente y detalle diario. Conserva sus fechas de cobertura y se consulta por separado de los desenlaces de atención.';
      disclosure.append(explanation);
      disclosure.addEventListener('toggle',()=>historyOpen.set(scope,disclosure.open));
      host.append(disclosure);
    }
    // Move the existing node: its chart interactions, data, and listeners remain intact.
    if(history.parentElement!==disclosure)disclosure.append(history);
  }

  function refreshExecutive() {
    if(currentPage!=='Dirección ejecutiva' || !isUpdatedPeriod())return;
    const host=document.getElementById('content');if(!host)return;
    // Remove only prior outcome/volume cards. Preserve historic source KPIs and day comparisons.
    for(const node of [...host.querySelectorAll('.card')]) {
      if(node.id==='thorv2-executive' || node.closest('#thorv2-executive'))continue;
      const heading=node.querySelector(':scope > h3');
      const title=(heading?.textContent || '').trim();
      if(!title)continue;
      if(node.querySelector('#thorDailyCompare64,#execThor61,#execDakso61'))continue;
      const oldThor=/\b(?:thor|dakso)\b/i.test(title) && !/ciudades|demanda diaria/i.test(title);
      const oldOutcomes=/^Entrantes y autogesti[oó]n/i.test(title);
      const oldCoverage=/^Hist[oó]rico mensual\s*·\s*fuente y cobertura/i.test(title) && /Conversaciones/.test(node.textContent);
      if(oldThor || oldOutcomes || oldCoverage)node.remove();
    }
    const old=document.getElementById('thorv2-executive');
    if(old && old.dataset.period===selectedPeriod() && old.dataset.revision===String(revision.generatedAt || currentSnapshot.date || ''))return;
    const container=document.createElement('div');container.innerHTML=executiveView();
    const section=container.firstElementChild;
    section.querySelector('#thorv2-open-detail')?.addEventListener('click',()=>show('Thor y Dakso'));
    section.dataset.revision=String(revision.generatedAt || currentSnapshot.date || '');
    if(old)old.replaceWith(section);
    else {
      const anchor=document.getElementById('execKpis61');
      if(anchor)anchor.insertAdjacentElement('afterend',section);else host.prepend(section);
    }
  }

  const previousFiltered=filtered;
  filtered=function(name) {
    if(name!=='Thor y Dakso')return previousFiltered(name);
    if(isUpdatedPeriod())return detailedView();
    return '<div class="thorv2-legacy-scope">'+info('Histórico anterior a la reclasificación. Para enero–julio se conservan los registros originales y su cobertura; no se atribuyen resoluciones confirmadas que la fuente no informa.')+'</div>'+previousFiltered(name);
  };
  const previousShow=show;
  show=function(name) {
    rememberHistory();
    const result=previousShow(name);
    refreshExecutive();
    organizeHistory();
    return result;
  };
  let scheduled=false;
  function scheduleRefresh() {
    if(scheduled)return;
    scheduled=true;
    setTimeout(()=>{scheduled=false;refreshExecutive();organizeHistory();},0);
  }
  period.addEventListener('change',scheduleRefresh);
  const style=document.createElement('style');style.id='dashboard-update-v2-style';
  style.textContent='.thorv2-card{min-width:0}.thorv2-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:12px;margin:14px 0}.thorv2-metric{min-width:0;border:1px solid #72899b55;border-top:3px solid var(--teal,#237786);border-radius:10px;padding:15px;display:flex;flex-direction:column;gap:8px}.thorv2-metric>span{font-size:.84rem;line-height:1.4}.thorv2-metric strong{font-size:clamp(1.3rem,2.2vw,1.9rem);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.thorv2-metric small{font-size:.76rem;line-height:1.45;opacity:.8}.thorv2-confirmed{border-top-color:#12a88a}.thorv2-unconfirmed{border-top-color:#d49a35}.thorv2-none{border-top-color:#72899b}.thorv2-note{font-size:.82rem;line-height:1.6;color:var(--muted,#63748a);margin:12px 0}.thorv2-detail{border-top:1px solid #72899b44;margin-top:12px;padding-top:5px}.thorv2-detail>summary{font-size:.88rem;font-weight:600;line-height:1.5}.thorv2-table{overflow-x:auto;max-width:100%}.thorv2-table th,.thorv2-table td{font-size:.8rem;vertical-align:top}.thorv2-table caption{text-align:left;padding:10px 0;font-size:.8rem}.thorv2-bar{display:grid;grid-template-columns:minmax(125px,28%) minmax(0,1fr) minmax(60px,max-content);gap:12px;align-items:center;padding:10px 0;font-size:.84rem}.thorv2-bar strong{text-align:right;font-variant-numeric:tabular-nums}.thorv2-track{height:18px;overflow:hidden;background:#72899b25;border-radius:4px}.thorv2-track>span{display:block;height:100%;background:var(--teal,#237786);border-radius:4px}.thorv2-track>.thorv2-bar-confirmed{background:#12a88a}.thorv2-track>.thorv2-bar-unconfirmed{background:#d49a35}.thorv2-track>.thorv2-bar-none{background:#72899b}@media(max-width:600px){.thorv2-bar{grid-template-columns:minmax(0,1fr) minmax(65px,max-content);gap:8px}.thorv2-bar>span{grid-column:1/-1}.thorv2-grid{gap:9px}.thorv2-metric{padding:12px}}';
  document.head.append(style);
  const layoutStyle=document.createElement('style');layoutStyle.id='dashboard-update-v2-layout-style';
  layoutStyle.textContent='#thorv2-executive>.thorv2-grid{grid-template-columns:repeat(4,minmax(0,1fr))}#thorv2-executive .thorv2-open-detail{margin-top:14px;cursor:pointer}#thorv2-executive .thorv2-executive-detail{margin-top:16px}#thorv2-history-disclosure{margin-top:20px}#thorv2-history-disclosure>summary{cursor:pointer;font-size:1rem;font-weight:650;line-height:1.5;list-style-position:inside}#thorv2-history-disclosure[open]>summary{margin-bottom:12px}.thorv2-empty{padding:18px 0;min-height:100px}.thorv2-empty>strong{font-size:1.25rem;color:var(--muted,#63748a)}#thorv2-view summary:focus-visible,#thorv2-executive summary:focus-visible,#thorv2-history-disclosure>summary:focus-visible,#thorv2-open-detail:focus-visible{outline:3px solid var(--teal,#237786);outline-offset:4px;border-radius:4px}@media(max-width:1100px){#thorv2-executive>.thorv2-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:440px){#thorv2-executive>.thorv2-grid{grid-template-columns:1fr}}';
  document.head.append(layoutStyle);
  const tidyStyle=document.createElement('style');
  tidyStyle.id='thorv2-organized-style';
  tidyStyle.textContent='#thorv2-view.thorv2-organized{display:flex;flex-direction:column;gap:22px;min-width:0}#thorv2-view .thorv2-page-head{padding:22px 24px;background:linear-gradient(135deg,var(--panel,#eef6f6),transparent);border:1px solid #72899b40;border-radius:14px}#thorv2-view .thorv2-eyebrow{font-size:.7rem;letter-spacing:.11em;font-weight:750;color:var(--teal,#237786);margin:0 0 8px}#thorv2-view .thorv2-page-head h2{font-size:clamp(1.3rem,2.8vw,1.9rem);margin:0}#thorv2-view .thorv2-principle{font-size:.82rem;line-height:1.55;margin:10px 0 0;opacity:.8}#thorv2-view .thorv2-jump{display:flex;gap:8px;flex-wrap:wrap}#thorv2-view .thorv2-jump a{display:inline-block;padding:9px 13px;border:1px solid #72899b66;border-radius:999px;font-size:.84rem;font-weight:600;text-decoration:none;color:inherit;background:var(--card-bg,transparent)}#thorv2-view .thorv2-jump a:hover,#thorv2-view .thorv2-jump a:focus-visible{border-color:var(--teal,#237786);outline-offset:2px}#thorv2-view .thorv2-block{min-width:0;scroll-margin-top:24px}#thorv2-view .thorv2-section-title{margin:0 0 12px}#thorv2-view .thorv2-section-title h3{margin:0 0 3px;font-size:1.08rem}#thorv2-view .thorv2-section-title p{margin:0;font-size:.8rem;opacity:.75}#thorv2-view .thorv2-block>.thorv2-grid{grid-template-columns:repeat(4,minmax(0,1fr));margin:0}#thorv2-view .thorv2-expand{border:1px solid #72899b55;border-radius:11px;margin:10px 0;background:var(--card-bg,transparent);padding:0 15px}#thorv2-view .thorv2-expand>summary{cursor:pointer;padding:16px 2px;font-size:.9rem;font-weight:650;line-height:1.5}#thorv2-view .thorv2-expand[open]{padding-bottom:14px}#thorv2-view .thorv2-expand[open]>summary{border-bottom:1px solid #72899b38;margin-bottom:12px}#thorv2-view .thorv2-expand:focus-within{border-color:var(--teal,#237786)}#thorv2-view .thorv2-block>.thorv2-card{margin:0}#thorv2-view .thorv2-expand #thorv2-operational{padding-top:8px}#thorv2-view .thorv2-expand #thorv2-operational>h3{font-size:1rem}#thorv2-view .thorv2-expand .thorv2-detail{max-width:100%}@media(max-width:1050px){#thorv2-view .thorv2-block>.thorv2-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:620px){#thorv2-view .thorv2-page-head{padding:17px}#thorv2-view .thorv2-block>.thorv2-grid{grid-template-columns:1fr 1fr;gap:8px}#thorv2-view .thorv2-jump a{flex:1;text-align:center}#thorv2-view .thorv2-metric{padding:10px}#thorv2-view .thorv2-metric strong{font-size:1.15rem}}@media(max-width:380px){#thorv2-view .thorv2-block>.thorv2-grid{grid-template-columns:1fr}}';
  document.head.append(tidyStyle);

  window.__dashboardUpdateV2={
    version:2,
    refresh:()=>show(currentPage),
    replace:(nextSnapshot,nextRevision)=>{currentSnapshot=nextSnapshot || {};revision=nextRevision || {};show(currentPage);}
  };
  show(currentPage);
}
