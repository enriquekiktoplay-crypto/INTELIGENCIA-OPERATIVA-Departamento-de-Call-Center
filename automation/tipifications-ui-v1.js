/* Presentation only. All real operational values arrive in the encrypted snapshot. */
function tipificationsScopeV1(currentSnapshot, historySnapshots, globalPeriod, preferredMonth) {
  'use strict';
  const monthNames = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  const keyOf = snapshot => {
    if (snapshot?.kind !== 'tipifications' || snapshot.schemaVersion !== 1) return null;
    const first = String(snapshot.period?.from || ''), last = String(snapshot.period?.to || snapshot.date || '');
    return /^\d{4}-(?:0[1-9]|1[0-2])-\d{2}$/.test(first) && first.slice(0, 7) === last.slice(0, 7) ? first.slice(0, 7) : null;
  };
  const snapshots = new Map();
  Object.entries(historySnapshots || {}).forEach(([key, snapshot]) => {if (keyOf(snapshot) === key) snapshots.set(key, snapshot);});
  const currentKey = keyOf(currentSnapshot);
  if (currentKey) snapshots.set(currentKey, currentSnapshot);
  const availableMonths = [...snapshots.keys()].sort().map(key => ({key, monthName: monthNames[Number(key.slice(5, 7)) - 1], label: monthNames[Number(key.slice(5, 7)) - 1] + ' ' + key.slice(0, 4)}));
  const selectedPeriod = String(globalPeriod || '').replace(/\s*·.*$/, '').trim();
  const annual = ['annual','Acumulado disponible','Todos'].includes(selectedPeriod);
  const defaultKey = currentKey || availableMonths[availableMonths.length - 1]?.key || null;
  let monthKey;
  if (annual) monthKey = snapshots.has(preferredMonth) ? preferredMonth : defaultKey;
  else {
    const candidates = availableMonths.filter(item => item.monthName === selectedPeriod);
    monthKey = candidates[candidates.length - 1]?.key || null;
  }
  const selected = availableMonths.find(item => item.key === monthKey);
  return {snapshot: snapshots.get(monthKey) || null, monthKey, monthName: selected?.monthName || selectedPeriod, monthLabel: selected?.label || selectedPeriod, annual, availableMonths, requestedPeriod: selectedPeriod};
}

// Expand a selected source once. Historical rows share their category, queue and channel labels.
const historicalDailyCache = new WeakMap();
function tipificationDays(source, sourceKey) {
  if (Array.isArray(source.daily)) return source.daily;
  const pack = source.dailyPack;
  if (!pack || pack.version !== 1) return [];
  if (historicalDailyCache.has(pack)) return historicalDailyCache.get(pack);
  const daily = pack.days.map(({date,status,rows,totals}) => ({
    date, coverage:{status,notes:[]}, totals,
    rows:rows.map(([index,count,value,acwSeconds,handleSeconds]) => {
      const [id,name,kind,queueId,queue,channel] = pack.labels[index];
      return sourceKey === 'thor' ? {id,name:id,count,transferred:value}
        : {id,name,kind,queueId,queue,channel,count,handled:value,acwSeconds,handleSeconds};
    })
  }));
  historicalDailyCache.set(pack,daily);
  return daily;
}

function tipificationsViewV1(snapshot, filters, globalPeriod) {
  'use strict';
  const finite = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
  const day = value => {const date = String(value || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null; const parsed = new Date(date + 'T00:00:00Z'); return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null;};
  const sum = (rows, key) => rows.every(row => finite(row[key])) ? rows.reduce((total, row) => total + row[key], 0) : null;
  const observed = (rows, key) => rows.reduce((total, row) => total + (finite(row[key]) ? row[key] : 0), 0);
  const months = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  const sourceKey = filters?.source === 'thor' ? 'thor' : 'genesys';
  const first = day(snapshot?.period?.from), last = day(snapshot?.period?.to || snapshot?.date);
  const base = {sourceKey, first, last, source: snapshot?.[sourceKey] || null, rows: [], ranking: [], daily: [], notes: [], available: false};
  if (typeof snapshot?.monthlyOnly === 'boolean' && !base.source) return {...base,reason:'unclassified'};
  if (!snapshot || snapshot.kind !== 'tipifications' || snapshot.schemaVersion !== 1 || !first || !last || !base.source) return {...base, reason: 'load'};
  const month = months[Number(first.slice(5, 7)) - 1];
  const selectedPeriod = String(globalPeriod || '').replace(/\s*·.*$/, '').trim();
  if (selectedPeriod !== 'annual' && selectedPeriod !== month) return {...base, month, reason: 'period'};
  const from = day(filters?.from) || first, to = day(filters?.to) || last;
  if (from < first || to > last || from > to || from.slice(0, 7) !== first.slice(0, 7) || to.slice(0, 7) !== first.slice(0, 7)) return {...base, month, from, to, reason: 'range'};
  const source = base.source;
  const fullPeriod = from === first && to === last && !filters?.useDaily;
  const expectedDates = [];
  for (let cursor = new Date(from + 'T00:00:00Z'); cursor.toISOString().slice(0, 10) <= to; cursor.setUTCDate(cursor.getUTCDate() + 1)) expectedDates.push(cursor.toISOString().slice(0, 10));
  const dailyReports = tipificationDays(source,sourceKey);
  const matchRow = row => sourceKey === 'thor' || ((!filters?.channel || filters.channel === 'all' || row.channel === filters.channel) && (!filters?.queue || filters.queue === 'all' || row.queueId === filters.queue));
  const reportRows = report => Array.isArray(report?.rows) ? report.rows.filter(matchRow) : [];
  // Validated snapshots use partial for metric/classification coverage, never for a failed fetch.
  const completeEmpty = report => Array.isArray(report?.rows) && ['ok','partial','complete','verified','verified-empty','verified-with-records'].includes(report?.coverage?.status);
  const countFor = (rows, report) => rows.length || completeEmpty(report) ? sum(rows, 'count') : null;
  const daily = expectedDates.map(date => {
    const reports = dailyReports.filter(report => day(report.date) === date);
    const report = reports.length === 1 ? reports[0] : null;
    const rows = reportRows(report).filter(row => !filters?.category || row.id === filters.category);
    return {date, present: Boolean(report), count: report ? countFor(rows, report) : null, observedCount: report ? observed(rows, 'count') : null, missingCountRows: rows.filter(row => !finite(row.count)).length, report};
  });
  const selectedReports = fullPeriod ? (source.mtd ? [source.mtd] : []) : daily.filter(item => item.present).map(item => item.report);
  const rows = selectedReports.flatMap(reportRows);
  const missingDays = daily.filter(item => !item.present).map(item => item.date);
  const reportPresent = fullPeriod ? Boolean(source.mtd) : missingDays.length === 0;
  const emptyKnown = selectedReports.length > 0 && selectedReports.every(completeEmpty);
  const count = reportPresent && (rows.length > 0 || emptyKnown) ? sum(rows, 'count') : null;
  const observedCount = selectedReports.length ? observed(rows, 'count') : null;
  const missingCountRows = rows.filter(row => !finite(row.count)).length;
  const grouped = new Map();
  rows.forEach(row => {
    const key = JSON.stringify([row.id || '', sourceKey === 'genesys' ? row.channel || '' : '', sourceKey === 'genesys' ? row.queueId || '' : '']);
    if (!grouped.has(key)) grouped.set(key, {id: row.id || '', name: row.name || 'Sin nombre informado', kind: row.kind || '', queueId: row.queueId || '', queue: row.queue || 'Sin cola informada', channel: row.channel || 'Sin canal informado', items: []});
    grouped.get(key).items.push(row);
  });
  const summarize = group => {
    const value = reportPresent ? sum(group.items, 'count') : null, handled = reportPresent ? sum(group.items, 'handled') : null, handleSeconds = reportPresent ? sum(group.items, 'handleSeconds') : null;
    return {...group, count: value, observedCount: observed(group.items, 'count'), handled, handleSeconds, acwSeconds: reportPresent ? sum(group.items, 'acwSeconds') : null, transferred: reportPresent ? sum(group.items, 'transferred') : null, tmo: finite(handled) && handled > 0 && finite(handleSeconds) ? handleSeconds / handled : null, percentage: finite(count) && count > 0 && finite(value) ? value / count * 100 : null};
  };
  const tableRows = [...grouped.values()].map(summarize).sort((a, b) => b.observedCount - a.observedCount || String(a.name).localeCompare(String(b.name), 'es'));
  const categories = new Map();
  rows.forEach(row => {
    const key = row.id || row.name || '__sin_nombre__';
    if (!categories.has(key)) categories.set(key, {id: key, name: row.name || 'Sin nombre informado', kind: row.kind || '', items: []});
    categories.get(key).items.push(row);
  });
  const ranking = [...categories.values()].map(summarize).sort((a, b) => b.observedCount - a.observedCount || String(a.name).localeCompare(String(b.name), 'es'));
  const handled = reportPresent && (rows.length || emptyKnown) ? sum(rows, 'handled') : null;
  const handleSeconds = reportPresent && (rows.length || emptyKnown) ? sum(rows, 'handleSeconds') : null;
  const totals = selectedReports.map(report => report.totals || {});
  const thorMetric = key => reportPresent && totals.length ? sum(totals, key) : null;
  const taggedConversations = thorMetric('taggedConversations'), eligibleConversations = thorMetric('eligibleConversations');
  const coveragePct = fullPeriod && finite(source.mtd?.totals?.coveragePct) ? source.mtd.totals.coveragePct : finite(taggedConversations) && finite(eligibleConversations) && eligibleConversations > 0 ? taggedConversations / eligibleConversations * 100 : null;
  const notes = [...new Set(selectedReports.flatMap(report => Array.isArray(report.coverage?.notes) ? report.coverage.notes.map(String) : []))];
  if (missingCountRows) notes.push(missingCountRows + ' fila(s) del filtro no tienen conteo. Su ausencia no se interpreta como cero; el total y los porcentajes son N/D.');
  if (snapshot.monthlyOnly) notes.push('Archivo histórico con detalle mensual.');
  else if (missingDays.length) notes.push('Faltan observaciones diarias para ' + missingDays.join(', ') + '. El acumulado mensual y la serie diaria conservan sus coberturas independientes.');
  if (!fullPeriod && sourceKey === 'thor') notes.push('En un subrango se suman observaciones de consultas diarias. Las conversaciones etiquetadas y elegibles no equivalen a clientes ni a conversaciones únicas del período.');
  const allRows = [...(source.mtd?.rows || []), ...dailyReports.flatMap(report => report.rows || [])];
  const channels = [...new Set(['voice','message','email','chat',...allRows.map(row => row.channel).filter(Boolean)])];
  const queues = [...new Map(allRows.filter(row => row.queueId).map(row => [row.queueId, {id: row.queueId, name: row.queue || row.queueId}])).values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const distinctCodes = new Set(rows.filter(row => sourceKey === 'thor' || row.kind !== 'sin_codigo').map(row => row.id || row.name)).size;
  return {...base, available: true, month, from, to, fullPeriod, expectedDates, rows: tableRows, ranking, daily, notes, channels, queues, count, observedCount, missingCountRows, distinctCodes, handled, tmo: finite(handled) && handled > 0 && finite(handleSeconds) ? handleSeconds / handled : null, taggedConversations, eligibleConversations, coveragePct, distributionDifference: finite(count) && finite(taggedConversations) ? count - taggedConversations : null, dailyCoverage: daily.filter(item => item.present).length, coverageStatus: !reportPresent ? 'missing' : selectedReports.some(report => report.coverage?.status === 'partial') ? 'partial' : 'ok'};
}

function tipificationsMarkupV1(view, state) {
  'use strict';
  const safe = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  const nf = new Intl.NumberFormat('es-VE', {maximumFractionDigits: 0});
  const pf = new Intl.NumberFormat('es-VE', {maximumFractionDigits: 2});
  const number = value => finite(value) ? nf.format(value) : 'N/D';
  const percent = value => finite(value) ? pf.format(value) + ' %' : 'N/D';
  const date = value => value ? value.slice(0, 10).split('-').reverse().join('/') : 'N/D';
  const duration = value => finite(value) ? pf.format(value) + ' s' : 'N/D';
  const sourceName = view.sourceKey === 'thor' ? 'Thor · Dakso' : 'Genesys Cloud';
  const kpi = (label, value, detail) => '<div class="kpi tip1-kpi"><span>' + safe(label) + '</span><strong>' + safe(value) + '</strong><small>' + safe(detail) + '</small></div>';
  const option = (value, label, selected) => '<option value="' + safe(value) + '"' + (value === selected ? ' selected' : '') + '>' + safe(label) + '</option>';
  const sourceButtons = '<div class="tip1-sources" role="group" aria-label="Fuente de tipificaciones"><button type="button" class="action" data-tip1-source="genesys" aria-pressed="' + (view.sourceKey === 'genesys') + '">Genesys Cloud</button><button type="button" class="action" data-tip1-source="thor" aria-pressed="' + (view.sourceKey === 'thor') + '">Thor · Dakso</button></div>';
  const scope = view.scope;
  const monthChooser = scope && scope.availableMonths.length ? '<div class="card tip1-month-card"><label for="tip1-month">Mes de tipificaciones<select id="tip1-month">' + (!scope.monthKey ? option('', 'Selecciona un mes disponible…', '') : '') + scope.availableMonths.map(month => option(month.key, month.label, scope.monthKey)).join('') + '</select></label><label for="tip1-compare">Comparar con<select id="tip1-compare">' + option('', 'Sin comparación', state.compare || '') + scope.availableMonths.filter(m => m.key !== scope.monthKey).map(m => option(m.key,m.label,state.compare)).join('') + '</select></label></div>' : '';
  let comparison = view.comparisonMessage ? '<p class="card" role="status">'+safe(view.comparisonMessage)+'</p>' : '';
  if (view.comparison) {
    const {left,right,label} = view.comparison;
    const header = '<thead><tr><th>Tipificación</th><th>'+safe(scope.monthLabel)+'</th><th>'+safe(label)+'</th><th>Diferencia¹</th></tr></thead>';
    const entry = (name,a,b) => '<tr><th scope="row">'+safe(name)+'</th><td>'+number(a)+'</td><td>'+number(b)+'</td><td>'+number(finite(a)&&finite(b)?a-b:null)+'</td></tr>';
    const rows = entry('Total con conteo completo',left.count,right.count) + entry('Conteo observado',left.observedCount,right.observedCount);
    const values = v => new Map(v.ranking.map(row=>[row.id,row]));
    const one=values(left), two=values(right);
    const count=(map,id,v)=>map.has(id)?map.get(id).count:v.available && v.dailyCoverage===v.expectedDates.length?0:null;
    const ids=[...new Set([...one.keys(),...two.keys()])].sort((a,b)=>Math.max(one.get(b)?.observedCount||0,two.get(b)?.observedCount||0)-Math.max(one.get(a)?.observedCount||0,two.get(a)?.observedCount||0));
    comparison='<div class="card"><h3>Comparación por tipificación</h3><p>'+safe(scope.monthLabel)+' · '+date(left.from)+' – '+date(left.to)+' &nbsp; | &nbsp; '+safe(label)+' · '+date(right.from)+' – '+date(right.to)+'</p><p class="tip1-muted">Suma de los reportes diarios del rango, con la misma fuente, canal y cola. ¹ Mes principal menos mes de comparación. N/D indica información insuficiente.</p><div class="tip1-table-scroll"><table>'+header+'<tbody>'+rows+ids.map(id=>entry((one.get(id)||two.get(id)).name,count(one,id,left),count(two,id,right))).join('')+'</tbody></table></div></div>';
  }
  const opening = '<section id="tipifications-v1" aria-label="Tipificaciones operativas">' + sourceButtons + monthChooser;
  if (!view.available) {
    const message = view.reason === 'unclassified' ? 'Dakso no devuelve una distribución de tipificaciones para este mes.' : view.reason === 'range' ? 'Selecciona un rango válido entre ' + date(view.first) + ' y ' + date(view.last) + ', con fecha inicial igual o anterior a la final.' : scope && !scope.annual ? 'No hay tipificaciones disponibles para ' + scope.requestedPeriod + '. ' + (scope.availableMonths.length ? 'Puedes elegir uno de los meses cargados en el selector de esta sección.' : 'La sección permanece sin cifras hasta disponer de un corte validado.') : view.reason === 'period' ? 'No hay tipificaciones incorporadas para el período seleccionado. La cobertura disponible es del ' + date(view.first) + ' al ' + date(view.last) + '; no representa un histórico anual.' : 'No se pudo cargar el archivo de tipificaciones. Esta sección permanece sin cifras hasta disponer de un corte validado.';
    return opening + '<div class="card tip1-empty" role="status"><h3>' + (view.reason === 'range' ? 'Rango no válido' : 'Tipificaciones no disponibles') + '</h3><p>' + safe(message) + '</p>' + (view.reason === 'period' && !scope ? '<button type="button" class="action" data-tip1-cutoff>Ver corte disponible</button>' : view.reason === 'range' ? '<button type="button" class="action" data-tip1-reset>Restablecer rango del corte</button>' : '') + '</div></section>';
  }
  const filters = '<div class="card tip1-filter-card"><div class="tip1-scope"><strong>' + safe(sourceName) + '</strong><span>' + safe(date(view.from) + ' – ' + date(view.to)) + ' · America/Caracas</span></div><p class="tip1-muted">' + (view.fullPeriod ? 'Acumulado del mes al corte, consultado en la fuente.' : 'Suma de las consultas diarias del rango.') + ' Los filtros y porcentajes corresponden únicamente a este mes.</p><div class="tip1-filters"><label for="tip1-from">Desde<input id="tip1-from" type="date" min="' + safe(view.first) + '" max="' + safe(view.last) + '" value="' + safe(view.from) + '"></label><label for="tip1-to">Hasta<input id="tip1-to" type="date" min="' + safe(view.first) + '" max="' + safe(view.last) + '" value="' + safe(view.to) + '"></label>' + (view.sourceKey === 'genesys' ? '<label for="tip1-channel">Canal<select id="tip1-channel">' + option('all','Todos los canales',state.channel) + view.channels.map(value => option(value, ({voice:'Llamadas',message:'Mensajes',email:'Correo',chat:'Chat'})[value] || value, state.channel)).join('') + '</select></label><label for="tip1-queue">Cola<select id="tip1-queue">' + option('all','Todas las colas',state.queue) + view.queues.map(queue => option(queue.id,queue.name,state.queue)).join('') + '</select></label>' : '') + '<button type="button" class="action" data-tip1-reset>Restablecer filtros</button></div></div>';
  const countDetail = view.count === null ? 'N/D: conteos ausentes o cobertura del rango incompleta' : 'Suma de los conteos disponibles en las filas del filtro';
  let metrics = kpi(view.sourceKey === 'genesys' ? 'Cierres ACW' : 'Conteo de distribución', number(view.count), countDetail) + kpi(view.sourceKey === 'genesys' ? 'Cierres observados' : 'Conteo observado', number(view.observedCount), 'Solo valores conocidos; no completa los datos ausentes') + kpi('Tipificaciones observadas', number(view.distinctCodes), view.sourceKey === 'genesys' ? 'Códigos distintos; la fila sin código se conserva aparte' : 'Categorías distintas presentes en las filas del filtro') + kpi('Cobertura diaria', view.dailyCoverage + ' / ' + view.expectedDates.length, 'Días con una consulta disponible en el rango');
  if (view.sourceKey === 'genesys') metrics += kpi('Tramos manejados', number(view.handled), 'Tramos de atención; no son conversaciones únicas') + kpi('TMO ponderado', duration(view.tmo), 'Suma de tiempo de manejo / tramos manejados');
  else metrics += kpi('Conversaciones etiquetadas', number(view.taggedConversations), view.fullPeriod ? 'Valor informado para el acumulado del mes' : 'Suma de observaciones diarias del rango') + kpi('Cobertura de clasificación', percent(view.coveragePct), number(view.taggedConversations) + ' etiquetadas / ' + number(view.eligibleConversations) + ' elegibles');
  const maxRanking = Math.max(1, ...view.ranking.map(row => row.observedCount));
  const ranking = view.ranking.slice(0, 10).map(row => '<div class="tip1-bar-row"><span class="tip1-bar-label">' + safe(row.kind === 'no_resuelto' ? 'Código sin nombre · ' + row.id : row.name) + '</span><div class="tip1-track" aria-hidden="true"><span style="width:' + Math.min(100, row.observedCount / maxRanking * 100) + '%"></span></div><strong>' + safe(row.count === null ? number(row.observedCount) + ' obs. · N/D total' : number(row.count)) + '</strong></div>').join('');
  const maxDaily = Math.max(1, ...view.daily.map(item => finite(item.observedCount) ? item.observedCount : 0));
  const categories = [...new Map((view.comparison ? [...view.comparison.left.ranking,...view.comparison.right.ranking] : view.ranking).map(row=>[row.id,row])).values()];
  if (state.category && !categories.some(row => row.id === state.category)) {
    categories.push({id: state.category, name: state.category});
  }
  const picker = '<label>Tipificación de la tendencia<select id="tip1-category">' +
    option('', 'Todas', state.category || '') + categories.map(row => option(row.id, row.name, state.category)).join('') + '</select></label>';
  const daily = picker + '<div class="tip1-columns">' + view.daily.map(item => {
    const value = item.count === null ? (finite(item.observedCount) ? number(item.observedCount) + ' obs. · N/D total' : 'N/D') : number(item.count);
    const height = finite(item.observedCount) ? Math.max(0, item.observedCount * 100 / maxDaily) : 0;
    const label = date(item.date) + ' · ' + value;
    return '<span tabindex="0" class="tip1-column" aria-label="' + safe(label) + '" title="' + safe(label) + '"><small>' + safe(value) + '</small><i style="height:' + height + '%"></i><b>' + safe(item.date.slice(8)) + '</b></span>';
  }).join('') + '</div>';
  let dailyChart = '<div class="card"><h3>Observaciones diarias</h3><p class="tip1-muted">Consultas independientes de cada día.</p>'+daily+'</div>';
  if (view.comparison) {
    const {left,right,label,start,end,clipped}=view.comparison;
    const names=[scope.monthLabel,label];
    const colors=['#087e70','#6762ba'];
    const series=[left.daily,right.daily];
    const peak=Math.max(1,...series.flat().map(point=>point.observedCount || 0));
    const legend=names.map((name,i)=>'<span><i style="background:'+colors[i]+'"></i>'+safe(name)+'</span>').join('');
    const groups=left.daily.map((point,index)=>{
      const bars=series.map((points,i)=>{
        const item=points[index];
        const value=finite(item?.count)?number(item.count):finite(item?.observedCount)?number(item.observedCount)+' obs.':'N/D';
        const caption=names[i]+' · Día '+point.date.slice(8)+' · '+value;
        return '<span class="tip-pair-bar" tabindex="0" title="'+safe(caption)+'" aria-label="'+safe(caption)+'"><small>'+safe(value)+'</small><i style="background:'+colors[i]+';height:'+100*(item?.observedCount || 0)/peak+'%"></i></span>';
      }).join('');
      return '<div class="tip-pair-day">'+bars+'<b>'+point.date.slice(8)+'</b></div>';
    }).join('');
    dailyChart='<div class="card"><h3>Comparación diaria</h3><p>Días '+start+' al '+end+' de ambos meses.'+
      (clipped?' El último día corresponde al corte común disponible.':'')+
      '</p>'+picker+'<div class="tip-pair-legend">'+legend+'</div><div class="tip-pair-chart" role="group" aria-label="Conteos por día del mes">'+groups+'</div><small>N/D indica un día sin datos. «obs.» identifica un conteo parcial.</small></div>';
  }
  const distributionNote = view.sourceKey === 'thor' ? 'Thor muestra la distribución de output.support_item sin desglose de canal. El conteo de esta distribución no equivale a conversaciones únicas. Los porcentajes describen solo la distribución clasificada del filtro; la cobertura de conversaciones se presenta por separado.' : 'Genesys muestra los códigos de cierre devueltos por la fuente, desglosados por canal y cola. Cierres ACW cuenta tramos con trabajo posterior a la atención; tramos manejados y tiempos conservan sus métricas independientes. Los porcentajes usan la suma completa de las filas del filtro; si falta un conteo, se muestran N/D.';
  const reconciliation = view.source.reconciliation || {};
  const reconciliationText = finite(reconciliation.observedMtd) && finite(reconciliation.observedDaily) ? 'Conciliación de la fuente sin filtros: acumulado mensual observado ' + number(reconciliation.observedMtd) + '; suma diaria observada ' + number(reconciliation.observedDaily) + '; diferencia diaria − mensual ' + (finite(reconciliation.difference) && reconciliation.difference > 0 ? '+' : '') + number(reconciliation.difference) + '. ' + (reconciliation.reconciled === true ? 'Conciliado.' : 'No conciliado; se conservan ambos resultados sin ajustar.') : 'Conciliación entre acumulado mensual y días: N/D.';
  const difference = view.sourceKey === 'thor' && finite(view.distributionDifference) ? '<p>Diferencia entre el conteo de distribución del filtro y las conversaciones etiquetadas: <strong>' + safe((view.distributionDifference > 0 ? '+' : '') + number(view.distributionDifference)) + '</strong>. Son medidas de distinto alcance; no se fuerza su igualdad.</p>' : '';
  return opening + filters + (view.comparison ? dailyChart : '') + comparison + visitBreakdownV1(view) + '<div class="tip1-kpis">' + metrics + '</div><div class="tip1-charts"><div class="card"><h3>Principales tipificaciones</h3><p class="tip1-muted">Diez categorías con mayor conteo observado. Agrupadas por tipificación.</p>' + (ranking || '<p class="tip1-muted">Sin categorías en este filtro.</p>') + '</div>' + (view.comparison ? '' : dailyChart) + '</div><div class="card"><h3>Detalle completo de tipificaciones</h3><div class="tip1-search"><label for="tip1-search">Buscar en la tabla<input type="search" id="tip1-search" value="' + safe(state.search) + '" placeholder="Tipificación, código, cola o canal" autocomplete="off"></label><span id="tip1-table-count" aria-live="polite"></span></div><div id="tip1-table-host"></div><p class="tip1-muted">Los porcentajes mantienen el denominador del filtro. La búsqueda solo limita las filas mostradas.</p></div><details class="card tip1-quality"><summary>Fuente, alcance y calidad</summary><p>' + safe(distributionNote) + '</p>' + difference + '<p class="tip1-muted">Fuente: ' + safe(view.source.source || sourceName) + '. Corte disponible: ' + safe(date(view.first) + ' – ' + date(view.last)) + '. Los datos corresponden a un snapshot, no a una consulta en vivo.</p><p>' + safe(reconciliationText) + '</p>' + (view.notes.length ? '<ul>' + view.notes.map(note => '<li>' + safe(note) + '</li>').join('') + '</ul>' : '<p>Sin observaciones adicionales de cobertura en el rango seleccionado.</p>') + '</details></section>';
}

function tipificationsTableV1(view, query) {
  'use strict';
  const safe = value => String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
  const clean = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const nf = new Intl.NumberFormat('es-VE', {maximumFractionDigits: 2});
  const number = value => typeof value === 'number' && Number.isFinite(value) ? nf.format(value) : 'N/D';
  const q = clean(query).trim();
  const rows = view.rows.filter(row => !q || clean([row.name,row.id,row.channel,row.queue].join(' ')).includes(q));
  const headers = view.sourceKey === 'genesys' ? ['Tipificación / código','Canal','Cola','Cierres ACW','% del filtro','Tramos manejados','TMO','ACW total'] : ['Tipificación','Conteo de distribución','% de distribución','Transferidas'];
  const countCell = row => row.count === null ? 'N/D<small class="tip1-cell-note">' + safe(number(row.observedCount)) + ' observados</small>' : safe(number(row.count));
  const body = rows.map(row => {
    const name = '<th scope="row">' + safe(row.kind === 'no_resuelto' ? 'Código sin nombre' : row.name) + (view.sourceKey === 'genesys' ? '<small class="tip1-cell-note">' + safe(row.id) + '</small>' : '') + '</th>';
    const value = '<td class="tip1-num">' + countCell(row) + '</td><td class="tip1-num">' + safe(number(row.percentage) + (row.percentage === null ? '' : ' %')) + '</td>';
    return '<tr>' + name + (view.sourceKey === 'genesys' ? '<td>' + safe(({voice:'Llamadas',message:'Mensajes',email:'Correo',chat:'Chat'})[row.channel] || row.channel) + '</td><td>' + safe(row.queue) + '</td>' + value + '<td class="tip1-num">' + safe(number(row.handled)) + '</td><td class="tip1-num">' + safe(number(row.tmo) + (row.tmo === null ? '' : ' s')) + '</td><td class="tip1-num">' + safe(number(row.acwSeconds) + (row.acwSeconds === null ? '' : ' s')) + '</td>' : value + '<td class="tip1-num">' + safe(number(row.transferred)) + '</td>') + '</tr>';
  }).join('');
  return {count: rows.length, total: view.rows.length, html: rows.length ? '<div class="tablewrap tip1-table-scroll" role="region" aria-label="Detalle de tipificaciones" tabindex="0"><table data-ui1-decorated="true"><thead><tr>' + headers.map(header => '<th scope="col">' + safe(header) + '</th>').join('') + '</tr></thead><tbody>' + body + '</tbody></table></div>' : '<p class="tip1-empty" role="status">' + (q ? 'No hay filas que coincidan con la búsqueda.' : 'No hay filas disponibles para este filtro.') + '</p>'};
}

function visitBreakdownV1(view){
  if(view.sourceKey!=='thor'||view.comparison)return '';
  const total=view.ranking.find(r=>r.id==='estatus_visita');
  const valid=r=>r&&Number.isFinite(r.count)&&r.count>0&&Number.isFinite(r.transferred)&&r.transferred>=0&&r.transferred<=r.count;
  if(!valid(total))return '';
  const fmt=n=>n.toLocaleString('es-VE',{maximumFractionDigits:1});
  const line=(label,r)=>{
    const share=100*r.transferred/r.count;
    return '<tr><th scope="row">'+label+'</th><td>'+fmt(r.count)+'</td><td>'+fmt(r.transferred)+'</td><td>'+fmt(r.count-r.transferred)+'</td><td><div style="display:flex;align-items:center;gap:12px"><span style="width:100px;height:9px;background:#099884;border-radius:5px;overflow:hidden"><span style="display:block;background:#618bc7;height:100%;width:'+share+'%"></span></span>'+fmt(share)+' %</div></td></tr>';
  };
  const days=view.daily.map(d=>{const r=d.report?.rows?.find(x=>x.id==='estatus_visita');return valid(r)?line(d.date.slice(8)+'/'+d.date.slice(5,7),r):''}).join('');
  return '<div class="card"><h3>Estatus de visita</h3><p>De '+fmt(total.count)+' registros, '+fmt(total.count-total.transferred)+' quedaron sin transferencia ('+fmt(100*(total.count-total.transferred)/total.count)+' %). El desglose no distingue resoluciones de abandonos.</p><div style="overflow:auto"><table><thead><tr><th>Día</th><th>Total</th><th><span style="color:#618bc7">●</span> Transferidos</th><th><span style="color:#099884">●</span> Sin transferencia</th><th>% transferido</th></tr></thead><tbody>'+days+'</tbody><tfoot>'+line('Período',total)+'</tfoot></table></div><small>Solo días con registros de estatus de visita y transferencias informadas. El total corresponde al rango seleccionado.</small></div>';
}

function comparisonLabelsV1() {
  return ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
}

// The link selects an existing period only after the normal dashboard login.
function comparisonPeriodV1(search, control) {
  if (!search || !control?.options) return null;
  const keys = new URLSearchParams(search).getAll('comparativa');
  if (keys.length !== 1 || !/^2026-(0[1-9]|1[01])$/.test(keys[0])) return null;
  const label = comparisonLabelsV1()[Number(keys[0].slice(-2))-1];
  const option = Array.from(control.options).find(o =>
    !o.disabled && o.value.replace(/\s*·.*$/, '').trim() === label);
  return option?.value || null;
}

function liveChannelsV1(reports){
 const months={},sites={};
 for(const [period,source] of Object.entries(reports)){
  const groups=months[period]={},locations=sites[period]=Object.create(null);
  const add=(obj,key,values)=>{
   if(!Object.hasOwn(obj,key))obj[key]=Array(source.length).fill(0);
   values.forEach((n,i)=>{obj[key][i]+=n;});
  };
  for(const medium of ['voice','message','email']){
   groups[medium]={};
   for(const [queue,counts] of source[medium]){
    const group=/corporativ/i.test(queue)?'corporate':/admin/i.test(queue)?'admin':/ventas/i.test(queue)?'sales':/soporte/i.test(queue)?'support':'other';
    add(groups[medium],group,counts);
    if(group==='admin'){
     const name=queue.replace(/^.*?admin[_ ](?:mail[_ ])?/i,'').replace(/_/g,' ').trim();
     if(!locations[name])locations[name]={};
     add(locations[name],medium,counts);
    }
   }
  }
 }
 return {months,sites};
}
function equivalentCutsPanel(host, cuts, current, history, choice, selectedPeriod) {
  const section = document.createElement('section');
  section.className = 'card';
  section.id = 'equivalent-cuts';
  section.setAttribute('data-period', selectedPeriod);
  host.prepend(section);
  const heading = document.createElement('h3');
  heading.textContent = 'Comparar con el mismo corte del mes anterior';
  section.append(heading);
  const labels=comparisonLabelsV1();
  const selected = String(selectedPeriod || '').replace(/\s*·.*$/, '').trim();
  const monthIndex = ['annual','Acumulado disponible','Todos'].includes(selected) ? 11 : labels.indexOf(selected);
  const historical = monthIndex >= 0 && monthIndex < 11;
  if (historical) heading.textContent = 'Comparación diaria con el mes anterior';
  const key=offset=>new Date(Date.UTC(2026,monthIndex+offset,1)).toISOString().slice(0,7);
  const keys=[key(-1),key(0)];
  const periods = historical ? keys.map(k=>cuts?.history?.[k]) : [cuts?.months?.['11'],cuts?.months?.['12']];
  if (monthIndex<0 || periods.some((m,j)=>!Array.isArray(m?.days) || !m.days.length ||
      m.days.some((d,i)=>d.date!==keys[j]+'-'+String(i+1).padStart(2,'0'))) ||
      (!historical && periods[0].days.length!==periods[1].days.length)) {
    section.append('N/D · Comparación diaria pendiente para este corte.');
    return;
  }
  const names=keys.map(k=>labels[Number(k.slice(5))-1]+(monthIndex===0?' '+k.slice(0,4):''));
  const nf = new Intl.NumberFormat('es-VE', {maximumFractionDigits: 1});
  const format = n => Number.isFinite(n) ? nf.format(n) : 'N/D';
  const isGenesys = d => Object.hasOwn(d,'thorGenesys');
  const platform = d => isGenesys(d) ? 'Genesys' : 'DAKSO';
  const bySource = historical && isGenesys(periods[0].days[0]);
  const canSwitch=!historical&&keys.every(k=>cuts?.channelCuts?.live?.[k]);
  const live=canSwitch&&choice.feed!=='register';
  const source=live?liveChannelsV1(cuts.channelCuts.live):cuts?.channelCuts;
  const registry=source?.months;
  const available=keys.some(k=>registry?.[k]);
  const media=live?{all:'Todos los medios',message:'Mensajería',voice:'Voz',email:'Correo'}:{all:'Todos los medios',wa:'WhatsApp',voice:'Voz',email:'Correo',social:'Instagram'};
  const areas={all:'Todos los departamentos',admin:'Administrativo',support:'Soporte',sales:'Ventas',corporate:'Soporte Corporativo',social:'Redes sociales'};
  if(live)areas.other='Otras colas';
  const options = available ? {interactions:'Interacciones por medio y departamento'} : {};
  if (bySource) options.thorBySource = periods[1].days.every(isGenesys)
    ? 'Thor · Genesys' : 'Thor · Genesys y DAKSO';
  Object.assign(options,{thor:'Conversaciones de Thor · DAKSO',message:'Mensajes ofrecidos a Soporte',voice:'Llamadas ofrecidas a Soporte',payment:'Cierres por pago previamente procesado'});
  if (historical && periods.some(m=>m.days.some(d=>Object.hasOwn(d,'thorRegister')))) {
    options.thorRegister = 'Interacciones de Thor · registro de Contact Center';
  }
  // Before DAKSO, display the original daily register without combining sources.
  const useRegister = historical && periods[1].days.some(d=>d.thorRegister>0) &&
    !periods[1].days.some(d=>d.thor>0);
  const activeMetric = () => Object.hasOwn(options,choice.metric) ? choice.metric :
    (available ? 'interactions' : bySource ? 'thorBySource' : useRegister ? 'thorRegister' : 'thor');
  const controls = document.createElement('div');
  controls.className = 'cuts-controls';
  section.append(controls);
  function select(title) {
    const label=document.createElement('label'), input=document.createElement('select');
    label.textContent=title;
    input.setAttribute('aria-label',title);
    label.append(input);
    controls.append(label);
    return input;
  }
  if(canSwitch){
    const feed=select('Fuente de interacciones');
    feed.add(new Option('Genesys · ofrecidas','genesys'));
    if(cuts.channelCuts.months)feed.add(new Option('Registro histórico del Contact Center','register'));
    feed.value=live?'genesys':'register';
    feed.onchange=()=>{
     Object.assign(choice,{feed:feed.value,channel:'all',area:'all',site:'all',metric:'interactions'});
     section.remove();equivalentCutsPanel(host,cuts,current,history,choice,selectedPeriod);
    };
  }
  const picker = select('Indicador');
  for (const [key, text] of Object.entries(options)) picker.add(new Option(text,key));
  picker.value = activeMetric();
  let channel,department,site;
  const siteData=source?.sites;
  const sites=[...new Set(keys.flatMap(k=>Object.keys(siteData?.[k]||{})))].sort((a,b)=>a.localeCompare(b,'es'));
  const siteLabel=name=>name.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  function siteCount(date,name){
    const record=siteData?.[date.slice(0,7)]?.[name];
    if(!record)return null;
    const index=Number(date.slice(-2))-1;
    const series=channel.value==='all'?Object.values(record):[record[channel.value]];
    return strictSum(series.map(days=>days?.[index]));
  }
  const areaButtons=[];
  if(available){
    channel=select('Medio');
    department={value:choice.area||'all'};
    const bar=document.createElement('div');
    bar.className='cuts-areas';
    bar.setAttribute('role','group');
    bar.setAttribute('aria-label','Filtrar interacciones por departamento');
    const label=document.createElement('strong');
    label.textContent='Departamento';
    bar.append(label);
    section.append(bar);
    function fill(input,labels,selected){
      input.options.length=0;
      for(const [value,label] of Object.entries(labels))input.add(new Option(label,value));
      input.value=Object.hasOwn(labels,selected)?selected:'all';
    }
    fill(channel,media,choice.channel);
    if(sites.length){
      site=select('Sede');
      fill(site,{all:'Todas las sedes',...Object.fromEntries(sites.map(name=>[name,name]))},choice.site);
      site.onchange=()=>{choice.site=site.value;draw()};
    }
    const supports=(id,medium)=>id==='all'||keys.some(k=>
      Object.entries(registry?.[k]||{}).some(([key,group])=>(medium==='all'||medium===key)&&Object.hasOwn(group,id)));
    for(const [id,name] of Object.entries(areas)){
      if(!supports(id,'all'))continue;
      const button=document.createElement('button');
      button.type='button';
      button.textContent=id==='all'?'Todos':name;
      button.onclick=()=>{
        if(!supports(id,channel.value))choice.channel=channel.value='all';
        choice.area=department.value=id;
        syncAreas();
        choice.metric=picker.value='interactions';
        draw();
      };
      areaButtons.push({button,id});
      bar.append(button);
    }
    function syncAreas(){
      if(!Object.hasOwn(areas,department.value)||!supports(department.value,channel.value))choice.area=department.value='all';
      for(const {button,id} of areaButtons){
        button.title=supports(id,channel.value)?'Ver interacciones · '+areas[id]:'Ver '+areas[id]+' en todos los medios';
      }
    }
    syncAreas();
    channel.onchange=()=>{choice.channel=channel.value;syncAreas();choice.metric=picker.value='interactions';draw()};
  }
  const chart = document.createElement('div');
  chart.className = 'cuts-chart';
  section.append(chart);
  const strictSum = values => values.length && values.every(Number.isFinite) ? values.reduce((a,b)=>a+b,0) : null;
  function series(month, index) {
    const tips = keys[index]===current?.date?.slice(0,7) ? current : history?.[keys[index]];
    const metric=activeMetric();
    const reports=metric==='payment' && !historical && tips?.genesys ? tipificationDays(tips.genesys,'genesys') : [];
    return month.days.map(day => {
      if(metric==='interactions'){
        const period=registry?.[day.date.slice(0,7)];
        if(!period)return null;
        const group=department.value;
        if(group==='admin'&&site&&site.value!=='all')return siteCount(day.date,site.value);
        const list=channel.value==='all'?(live?['message','voice','email']:['wa','voice','email','social']):[channel.value];
        const values=[];
        for(const key of list){
          const rows=period[key];
          if(!rows)return null;
          for(const [id,counts] of Object.entries(rows)){
            if(group==='all'||group===id)values.push(counts[Number(day.date.slice(-2))-1]);
          }
        }
        return strictSum(values);
      }
      if (metric === 'thorBySource') return isGenesys(day) ? day.thorGenesys : day.thor;
      if (metric !== 'payment') return day[metric] ?? null;
      if (Object.hasOwn(day,'payment')) return day.payment;
      const report = reports.find(item => item.date === day.date);
      const rows = report?.coverage?.status === 'unavailable' ? null : report?.rows;
      if (!Array.isArray(rows)) return null;
      const matches = rows.filter(row => row.name === 'Pago previamente procesado');
      return matches.length ? strictSum(matches.map(row => row.count)) : 0;
    });
  }
  const mode=select('Vista del gráfico');
  mode.add(new Option('Por día','daily'));
  mode.add(new Option('Acumulado','sum'));
  mode.value=choice.mode||'daily';
  const common = Math.min(...periods.map(p=>p.days.length));
  let range;
  if (historical && periods.some(p=>p.days.length!==common)) {
    range=select('Período');
    range.add(new Option('Meses completos','full'));
    range.add(new Option('Mismos días · 1–'+common,'matched'));
    range.value=choice.range || 'full';
    range.onchange=()=>{choice.range=range.value;draw()};
  }
  mode.onchange=()=>{choice.mode=mode.value;draw()};
  function draw() {
    const metric=activeMetric();
    const combined = metric === 'thorBySource';
    const interactions=metric==='interactions';
    if(available){
      channel.parentElement.hidden=!interactions;
      if(site)site.parentElement.hidden=!interactions||department.value!=='admin';
      for(const {button,id} of areaButtons)button.setAttribute('aria-pressed',String(interactions&&department.value===id));
    }
    const administrative=interactions&&department.value==='admin'&&site;
    const selectedSite=administrative&&site.value!=='all'?site.value:'';
    const caption=interactions?'Interacciones · '+media[channel.value]+' · '+areas[department.value]+(selectedSite?' · '+siteLabel(selectedSite):''):options[metric];
    const matched=range?.value==='matched';
    const months=periods.map(p=>matched && p.days.length>common
      ? {...p.cuts?.[common],days:p.days.slice(0,common)} : p);
    const raw=months.map(series), size=Math.max(...raw.map(a=>a.length)), summed=mode.value==='sum';
    const unequal=raw[0].length!==raw[1].length;
    const values=summed ? raw.map(a=>a.map((_,i)=>strictSum(a.slice(0,i+1)))) : raw;
    const totals=raw.map(strictSum), support=['voice','message'].includes(metric);
    const observed=raw.map(a=>a.filter(Number.isFinite));
    const partial=(combined||interactions) && totals.some(n=>n===null);
    const colorFor = name => name==='Genesys' ? 'var(--thor-orange,#e87916)' : 'var(--thor-green,#099884)';
    const segments = months.map((m,j)=>{
      if (!combined) return [];
      const spans=[];
      for (const [i,d] of m.days.entries()) {
        const source=platform(d);
        if (!i || spans.at(-1).source!==source) spans.push({source,first:i,last:i});
        spans.at(-1).last=i;
      }
      return spans.map(s=>{
        const numbers=raw[j].slice(s.first,s.last+1).filter(Number.isFinite);
        const end=numbers.length && numbers.every((n,i)=>n===raw[j][s.first+i]) ? s.first+numbers.length-1 : s.last;
        const range=s.first===end ? 'día '+(s.first+1) : 'días '+(s.first+1)+'–'+(end+1);
        const incomplete=numbers.length!==s.last-s.first+1;
        return {...s,range,total:strictSum(numbers),incomplete};
      });
    });
    const breakdown=j=>segments[j].filter(s=>s.total!==null).map(s=>'<small class="cuts-source" style="--source:'+colorFor(s.source)+'">'+s.source+' · '+s.range+' · '+format(s.total)+(s.incomplete?' (parcial)':'')+'</small>').join('');
    const signed=n=>Number.isFinite(n)?(n>0?'+':'')+format(n):'N/D';
    const delta=(a,b)=>[a,b].every(Number.isFinite)&&a>0?signed(100*(b-a)/a)+' %':'N/D';
    const change=(a,b,unit='')=>[a,b].every(Number.isFinite)?signed(b-a)+unit:'N/D';
    const pct=n=>Number.isFinite(n)?format(n)+' %':'N/D';
    const supportValues=k=>months.map(m=>m.support?.[metric]?.[k]??null);
    const row=(title,pair,rate=false,dayIndex=null)=>{
      const outside=pair.includes(undefined);
      const cells=pair.map((n,j)=>{
        const source=combined && dayIndex!==null && months[j].days[dayIndex] ? platform(months[j].days[dayIndex]) : null;
        const tag=source ? '<small class="cuts-source" style="--source:'+colorFor(source)+'">'+(summed?'Día · ':'')+source+'</small>' : '';
        return '<td>'+(n===undefined?'—':rate?pct(n):format(n))+tag+'</td>';
      }).join('');
      return '<tr><th scope="row">'+title+'</th>'+cells+'<td>'+(outside?'—':change(...pair,rate?' pp':''))+'</td><td>'+(outside||rate?'—':delta(...pair))+'</td></tr>';
    };
    let rows=row(caption+' · '+(partial?'total completo':'suma diaria'),totals);
    if(metric==='payment' && months.some((m,i)=>Number.isFinite(m.paymentReported) && totals[i]!==m.paymentReported)){
      rows+=row('Cierres · reporte del período',months.map(m=>m.paymentReported??null));
    }
    if(support){
      const offered=supportValues('offered');
      if(offered.some((n,i)=>Number.isFinite(n)&&n!==totals[i]))rows+=row('Ofrecidas · reporte del período',offered);
      rows+=row('SLA',supportValues('sla'),true)+row('Abandono / ofrecidas',supportValues('abandonment'),true);
    }
    const peak=Math.max(1,...values.flat().filter(Number.isFinite)),base=10**Math.floor(Math.log10(peak/4));
    const step=Math.max(1,[1,2,2.5,5,10].find(n=>n*base>=peak/4)*base),top=Math.ceil(peak/step)*step;
    const x=i=>size===1?514:86+856*i/(size-1),y=v=>242-204*v/top;
    const colors=combined ? months.map(m=>colorFor(platform(m.days[0]))) : ['#618bc7','#099884'];
    const grid=Array.from({length:Math.round(top/step)+1},(_,i)=>'<path d="M86 '+y(i*step)+'H942" stroke="currentColor" opacity=".14"/><text x="76" y="'+(y(i*step)+5)+'" text-anchor="end">'+format(i*step)+'</text>').join('');
    const lines=values.map((a,j)=>{
      let path='',dots='',join=false,stroke=colors[j],paths='';
      const flush=()=>{
        if (path) paths+='<path d="'+path+'" fill="none" stroke="'+stroke+'" stroke-width="3.2" stroke-linejoin="round" '+(j?'':'stroke-dasharray="6 4"')+'/>';
        path='';
        join=false;
      };
      a.forEach((v,i)=>{
        const source=combined ? platform(months[j].days[i]) : null;
        const color=source ? colorFor(source) : colors[j];
        if (color!==stroke) {flush();stroke=color;}
        if(!Number.isFinite(v)){join=false;return}
        path+=(join?'L':'M')+x(i)+' '+y(v);join=true;
        dots+='<circle cx="'+x(i)+'" cy="'+y(v)+'" r="'+(i===a.length-1?5.2:size>20?3.5:3.9)+'" fill="'+color+'"><title>'+names[j]+' · día '+(i+1)+' · '+format(v)+(source?' · '+source:'')+'</title></circle>';
      });
      flush();
      return paths+dots;
    }).join('');
    const ticks=Array.from({length:size},(_,i)=>'<text x="'+x(i)+'" y="268" text-anchor="middle">'+(i+1)+'</text>').join('');
    const title=caption+(summed?' · acumulado':' · por día');
    const legend=combined ? '<div class="cuts-key">'+segments.map((spans,j)=>spans.filter(s=>s.total!==null).map(s=>
      '<span><i style="border-top:3px '+(j?'solid':'dashed')+' '+colorFor(s.source)+'"></i>'+names[j]+' · '+s.source+'</span>').join('')).join('')+'</div>'
      : names.map((n,i)=>'<span><b style="color:'+colors[i]+'">'+(i?'━━':'┅┅')+'</b> '+n+'</span>').join('　');
    const note=raw[1].every(Number.isFinite)&&Math.max(...raw[1])>0? 'Máximo diario de '+names[1].toLowerCase()+' · '+format(Math.max(...raw[1]))+' el día '+(raw[1].indexOf(Math.max(...raw[1]))+1):'';
    const header='<div class="cuts-summary">'+names.map((n,i)=>{
      const missing=(combined||interactions) && totals[i]===null;
      const periodLabel=missing && !observed[i].length ? 'sin registro' :
        missing ? observed[i].length+' de '+raw[i].length+' días · parcial' : 'días 1–'+raw[i].length;
      return '<div style="border-color:'+colors[i]+'"><small>'+n+' · '+periodLabel+'</small><strong>'+format(missing?strictSum(observed[i]):totals[i])+'</strong>'+breakdown(i)+'</div>';
    }).join('')+'<div><small>Variación del volumen</small><strong>'+delta(...totals)+'</strong><small>'+(partial?'Faltan días para comparar los totales':change(...totals)+' en volumen')+'</small></div></div>';
    const extent=partial ? 'Cobertura parcial' : historical && !matched ? 'Cierre mensual' : 'Corte · día '+size;
    const scope=unequal ? '<p class="cuts-scope">'+(partial?'Los meses tienen distinta duración.':'La variación compara los meses completos, de '+raw[0].length+' y '+raw[1].length+' días.')+' Elige «Mismos días» para comparar del 1 al '+common+'.</p>' : '';
    const graph='<div style="overflow-x:auto"><svg viewBox="0 0 960 282" role="img" aria-label="'+title+', días 1 al '+size+'" style="width:100%;min-width:'+(size>20?820:700)+'px;height:auto;display:block"><g fill="currentColor" font-size="15" font-weight="500">'+grid+ticks+'<path d="M'+x(size-1)+' 28V242" stroke="currentColor" stroke-dasharray="3 5" opacity=".5"/><text x="'+x(size-1)+'" y="21" text-anchor="end">'+extent+'</text></g>'+lines+'</svg></div>';
    const table=(h,b)=>'<div style="overflow:auto"><table><thead><tr><th>'+h+'</th><th>'+names[0]+'</th><th>'+names[1]+'</th><th>Diferencia</th><th>Variación relativa</th></tr></thead><tbody>'+b+'</tbody></table></div>';
    const info=[];
    if(interactions){
      if(live)info.push('Genesys Cloud · ofertas por cola y canal. Mensajería incluye los canales de mensaje registrados en Genesys. Las transferencias pueden generar varias ofertas.');else info.push('Fuente: registro diario de Contact Center. Se suman las gestiones por departamento. Un contacto transferido puede generar varias gestiones. THOR se consulta por separado en Indicador.');
      if(administrative){
        info.push('Cada sede suma los medios registrados. N/D indica que la sede no tiene un registro para el medio o período elegido.');
        if(!live&&channel.value==='all'){
          const missing=sites.filter(name=>(!selectedSite||name===selectedSite)&&keys.some(k=>siteData[k]?.[name]&&!siteData[k][name].email));
          if(missing.length)info.push('Sin desglose de correo para '+missing.map(siteLabel).join(' y ')+'.');
        }
      }else if(!live&&(department.value==='all'||department.value==='admin'))info.push('Administrativo reúne todas las sedes. Instagram se contabiliza aparte de WhatsApp.');
      if(partial)info.push('Faltan registros en la selección. Se muestran los subtotales disponibles y se omite la variación.');
    } else if (combined) {
      const mixed=segments.some(s=>s.length>1);
      info.push('Genesys en naranja corresponde al registro diario de Thor del Contact Center.'+(mixed?' DAKSO en verde incluye pruebas. Se usa una sola fuente por día.':''));
      if (mixed && summed) info.push('El acumulado continúa al cambiar de plataforma. El color identifica la fuente de cada día.');
      raw.forEach((a,j)=>{
        const gaps=a.flatMap((v,i)=>v===null?[i+1]:[]);
        if (gaps.length===a.length) info.push('Sin registro diario de Thor en '+names[j].toLowerCase()+'. No se calcula la variación mensual.');
        else if (gaps.length) info.push(names[j]+' sin registro los días '+gaps.join(', ')+'. El subtotal incluye únicamente los días disponibles.');
      });
    } else if (historical && periods.some(p=>p.genesysUnavailable)) {
      info.push('No se pudo cargar la serie histórica de Genesys. Se muestra el indicador seleccionado sin combinar fuentes.');
    }
    const siteSummary=administrative&&!selectedSite?'<h4>Comparación por sede · '+media[channel.value]+'</h4>'+
      table('Sede',sites.map(name=>row(siteLabel(name),months.map(m=>strictSum(m.days.map(day=>siteCount(day.date,name)))))).join('')):'';
    chart.innerHTML=header+scope+'<div style="font-size:16px;margin:14px 0 6px"><strong>'+title+'</strong>　'+legend+'</div>'+graph+
      (note?'<p>'+note+'</p>':'')+info.map(t=>'<p class="cuts-scope">'+t+'</p>').join('')+
      table('Indicador',rows)+siteSummary+'<small>Hora de Caracas · N/D indica datos no disponibles.'+(unequal?' El guion (—) indica que el día no existe en ese mes.':'')+(support?' Las tasas se comparan en puntos porcentuales (pp).':'')+'</small><details><summary>Valores '+(summed?'acumulados':'diarios')+'</summary>'+table('Día',Array.from({length:size},(_,i)=>row(i+1,[values[0][i],values[1][i]],false,i)).join(''))+'</details>';
    if(metric==='thorRegister'){
      const note=document.createElement('p');
      const differences=months.flatMap((m,i)=>Number.isFinite(m.registerReported) && m.registerReported!==totals[i]
        ? [names[i]+' · total mensual registrado '+format(m.registerReported)+', suma diaria '+format(totals[i]) + '.'] : []);
      note.textContent=['Fuente: registro diario de interacciones de Contact Center. Una fecha sin cifra queda como N/D.',...differences].join(' ');
      chart.append(note);
    }
    if(metric==='thor'){
      const coverage=document.createElement('p');
      coverage.textContent='Recontactos después de Thor · '+months.map((m,i)=>names[i]+' '+format(m.recontacts)+(m.recontacts===null&&m.customerReason?' ('+m.customerReason+')':'')).join(' · ');
      chart.append(coverage);
      if (historical) {
        const scope=document.createElement('p');
        const preview=months.flatMap((m,i)=>Number.isFinite(m.preview) ? [names[i]+' '+format(m.preview)] : []);
        scope.className='cuts-scope';
        scope.textContent='El volumen de DAKSO incluye las conversaciones de prueba'+(preview.length?' ('+preview.join(' · ')+').':'.')+
          (options.thorRegister?' Puedes consultar la serie histórica de Contact Center en Indicador.':'');
        chart.append(scope);
      }
      const reasons=[...new Set(months.map(m=>m.volumeReason).filter(Boolean))];
      for (const reason of reasons) {
        const explanation=document.createElement('p');
        explanation.className='cuts-scope';
        explanation.textContent='Nota de Thor · '+months.map((m,i)=>m.volumeReason===reason?names[i]:null).filter(Boolean).join(' y ')+' · '+reason;
        chart.append(explanation);
      }
    }
  }
  picker.onchange=()=>{choice.metric=picker.value;draw();};
  draw();
}

function installTipificationsV1(currentSnapshot, historySnapshots, cuts) {
  'use strict';
  historySnapshots = historySnapshots || {};
  const host = document.getElementById('content'), menu = document.getElementById('nav');
  if (!host || !menu || document.getElementById('tipifications-v1-style')) return;
  const PAGE = 'Tipificaciones';
  let selectedSource = 'genesys', preferredMonth = null, compareMonth = '', selectedSnapshot = null, state;
  const filtersByScope = new Map();
  const initialFilters = snapshot => ({source: selectedSource, from: snapshot?.period?.from?.slice(0, 10) || '', to: (snapshot?.period?.to || snapshot?.date || '').slice(0, 10), channel: 'all', queue: 'all', search: '', category: ''});
  const style = document.createElement('style');
  style.id = 'tipifications-v1-style';
  style.textContent = `
  #equivalent-cuts{--thor-orange:#dc640a;--thor-green:#008675}
  html[data-theme="dark"] #equivalent-cuts{--thor-orange:#ff973e;--thor-green:#32c7a6}
  #equivalent-cuts .cuts-key{display:flex;gap:8px 20px;flex-wrap:wrap;margin:12px 0 6px}
  #equivalent-cuts .cuts-key span{display:inline-flex;align-items:center;gap:7px;font-size:13px}
  #equivalent-cuts .cuts-key i{width:26px;display:inline-block}
  #equivalent-cuts .cuts-source{display:block;margin-top:5px;line-height:1.4;font-size:12px}
  #equivalent-cuts .cuts-source::before{content:"";display:inline-block;width:9px;height:9px;background:var(--source);border-radius:50%;margin-right:5px}
  @media print{#equivalent-cuts .cuts-source::before{print-color-adjust:exact}}
  #tipifications-v1{color:var(--ui1-text,inherit)}.tip1-sources{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 16px}.tip1-sources .action{border:1px solid var(--ui1-border,#72899b55);background:var(--card);color:inherit;border-radius:8px;padding:10px 18px}.tip1-sources [aria-pressed=true]{background:var(--ui1-accent,#087e60);border-color:var(--ui1-accent,#087e60);color:#fff}.tip1-scope{display:flex;gap:12px;justify-content:space-between;align-items:baseline;flex-wrap:wrap}.tip1-scope strong{font-size:17px}.tip1-scope span,.tip1-muted{font-size:12px;color:var(--muted,#63748a);line-height:1.6}.tip1-filters{display:flex;align-items:end;gap:12px;flex-wrap:wrap}.tip1-filters label,.tip1-search label{display:grid;gap:5px;font-size:12px;min-width:145px;flex:1}.tip1-filters input,.tip1-filters select,.tip1-search input{box-sizing:border-box;min-height:39px;max-width:100%;width:100%;border:1px solid var(--ui1-border,#72899b55);border-radius:7px;padding:8px 10px;background:var(--card);color:inherit}.tip1-filters .action{min-height:39px;margin:0}.tip1-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:12px;margin:0 0 20px}.tip1-kpi{display:flex;flex-direction:column;gap:7px;min-width:0}.tip1-kpi>span,.tip1-kpi small{font-size:11px;color:var(--muted,#63748a);line-height:1.5}.tip1-kpi strong{font-size:26px}.tip1-charts{display:grid;grid-template-columns:1fr 1fr;gap:18px;align-items:start}.tip1-charts>.card{min-width:0}.tip1-bar-row{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr) minmax(55px,max-content);gap:10px;align-items:center;margin:13px 0;font-size:12px}.tip1-bar-label{overflow-wrap:anywhere}.tip1-bar-row strong{font-size:11px;text-align:right;font-variant-numeric:tabular-nums;max-width:130px}.tip1-track{height:10px;border-radius:4px;overflow:hidden;background:var(--ui1-border,#72899b33)}.tip1-track>span{display:block;height:100%;border-radius:4px;background:var(--ui1-accent,#12a88a)}.tip1-day{grid-template-columns:90px minmax(0,1fr) minmax(55px,max-content)}.tip1-search{display:flex;align-items:end;gap:15px;flex-wrap:wrap;margin:0 0 14px}.tip1-search label{max-width:420px}.tip1-search>span{margin-left:auto;font-size:12px;color:var(--muted,#63748a)}.tip1-table-scroll{max-height:520px;overflow:auto;border:1px solid var(--ui1-border,#72899b55);border-radius:9px}.tip1-table-scroll table{width:100%;border-collapse:collapse;font-size:12px}.tip1-table-scroll th,.tip1-table-scroll td{padding:10px 12px;border-bottom:1px solid var(--ui1-border,#72899b55);vertical-align:top}.tip1-table-scroll th[scope=row]{font-weight:500;text-align:left;min-width:170px;max-width:300px;overflow-wrap:anywhere}.tip1-table-scroll thead th{background:var(--ui1-soft,var(--card));position:sticky;top:0;z-index:1}.tip1-num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.tip1-cell-note{display:block;font-size:10px;color:var(--muted,#63748a);margin-top:4px;overflow-wrap:anywhere}.tip1-quality summary{font-size:14px;font-weight:650;cursor:pointer}.tip1-quality p,.tip1-quality li{font-size:12px;line-height:1.65}.tip1-quality li+li{margin-top:7px}.tip1-empty{padding:22px;line-height:1.6}.tip1-shortcut{display:flex;gap:12px;justify-content:space-between;align-items:center;flex-wrap:wrap}.tip1-shortcut p{font-size:12px;margin:0;color:var(--muted,#63748a)}.tip1-shortcut .action{margin:0}
  .tip1-month-card{display:flex;align-items:center;gap:20px;flex-wrap:wrap}.tip1-month-card label{display:grid;gap:5px;font-size:12px;min-width:210px}.tip1-month-card select{min-height:39px;border:1px solid var(--ui1-border,#72899b55);border-radius:7px;padding:8px 10px;background:var(--card);color:inherit}.tip1-month-card p{flex:1;min-width:min(100%,240px);margin:0}
  @media(max-width:1100px){.tip1-charts{grid-template-columns:1fr}}@media(max-width:600px){.tip1-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.tip1-kpi strong{font-size:22px}.tip1-filters label{min-width:min(100%,160px)}.tip1-bar-row{grid-template-columns:minmax(0,1fr) minmax(80px,max-content)}.tip1-bar-label{grid-column:1/-1}.tip1-day{grid-template-columns:90px minmax(0,1fr) minmax(45px,max-content)}.tip1-day .tip1-bar-label{grid-column:auto}.tip1-scope span{width:100%}.tip1-search label{max-width:none;flex-basis:100%}.tip1-month-card label{width:100%}}
  #equivalent-cuts .cuts-areas{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:16px 0 12px}
  #equivalent-cuts .cuts-areas strong{font-size:14px;margin-right:5px}
  #equivalent-cuts .cuts-areas button{font:inherit;font-size:14px;font-weight:600;padding:9px 15px;border-radius:20px;border:1px solid var(--ui1-border,#8295a8);background:var(--ui1-soft,transparent);color:inherit;cursor:pointer}
  #equivalent-cuts .cuts-areas button:hover{border-color:var(--ui1-accent,#087e60)}
  #equivalent-cuts .cuts-areas button[aria-pressed=true]{background:#08765f;border-color:#08765f;color:white}
  #equivalent-cuts .cuts-areas button:focus-visible{outline:2px solid var(--ui1-accent,#087e60);outline-offset:3px}
  @media(max-width:560px){#equivalent-cuts .cuts-areas strong{width:100%}#equivalent-cuts .cuts-areas button{font-size:13px;padding:8px 12px}}
  #equivalent-cuts{min-width:0}#equivalent-cuts .cuts-controls label[hidden]{display:none!important}#equivalent-cuts .cuts-controls label{flex-basis:168px}#equivalent-cuts .cuts-controls label:first-child{flex:2 1 290px}.cuts-controls{display:flex;align-items:end;flex-wrap:wrap;gap:12px}.cuts-controls label{display:grid;gap:5px;min-width:0;font-size:12px;flex:1 1 150px}.cuts-controls label:first-child{flex:3 1 280px}.cuts-controls select{width:100%;min-height:36px;box-sizing:border-box}.cuts-scope{font-size:12px;line-height:1.5;color:var(--ui1-muted,var(--muted,inherit))}.cuts-chart details{margin-top:12px}.cuts-chart summary{cursor:pointer}.cuts-chart details>div{max-height:480px}.cuts-chart svg{display:block;margin-top:8px}
  .cuts-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:16px 0}.cuts-summary>div{border-left:3px solid var(--ui1-border,#788a99);padding:4px 10px}.cuts-summary small,.cuts-summary strong{display:block}.cuts-summary strong{font-variant-numeric:tabular-nums;font-size:clamp(16px,3vw,27px)}#equivalent-cuts select{max-width:100%;padding:6px}#equivalent-cuts td{text-align:right;font-variant-numeric:tabular-nums}@media(max-width:560px){.cuts-summary{gap:3px}.cuts-summary>div{padding:2px 5px}.cuts-summary small{font-size:10px}}
  .tip1-columns{display:flex;gap:5px;overflow:auto;padding:24px 2px 30px}.tip1-column{height:130px;min-width:38px;flex:1;position:relative;display:flex;align-items:center;justify-content:end;flex-direction:column;border-bottom:1px solid currentColor}.tip1-column i{background:var(--ui1-accent,#087e60);width:65%;border-radius:3px 3px 0 0;flex-shrink:0}.tip1-column b{position:absolute;top:100%;font-size:11px}.tip1-column small{font-size:10px;white-space:nowrap}.tip1-charts select{display:block;max-width:100%;margin:5px 0}
  .tip-pair-legend{display:flex;gap:16px;flex-wrap:wrap;margin:14px 0}.tip-pair-legend i{display:inline-block;width:13px;height:10px;margin-right:6px}.tip-pair-chart{display:flex;gap:10px;overflow:auto;padding:20px 0 32px}.tip-pair-day{flex:1;min-width:92px;display:flex;gap:3px;position:relative;border-bottom:1px solid currentColor}.tip-pair-day b{position:absolute;top:100%;text-align:center;width:100%}.tip-pair-bar{height:135px;flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end}.tip-pair-bar i{width:72%;flex-shrink:0}.tip-pair-bar small{white-space:nowrap;font-size:11px}
  @media print{.tip1-sources,.tip1-filters,.tip1-search,.tip1-month-card select{display:none}.tip1-charts{grid-template-columns:1fr 1fr}.tip1-table-scroll{max-height:none;overflow:visible}.tip1-table-scroll thead th{position:static}.tip1-quality{break-inside:auto}}
  `;
  document.head.append(style);
  let button = [...menu.querySelectorAll('button')].find(item => (item.dataset.page || item.textContent).trim() === PAGE);
  if (!button) {button = document.createElement('button'); button.type = 'button'; button.textContent = PAGE; button.dataset.page = PAGE; menu.append(button);}
  button.addEventListener('click', () => show(PAGE));
  let currentView;
  function updateTable() {
    const tableHost = document.getElementById('tip1-table-host'), counter = document.getElementById('tip1-table-count');
    if (!tableHost || !currentView?.available) return;
    const table = tipificationsTableV1(currentView, state.search);
    tableHost.innerHTML = table.html;
    if (counter) counter.textContent = table.count + ' de ' + table.total + ' filas';
  }
  function reset() {Object.assign(state, initialFilters(selectedSnapshot)); show(PAGE);}
  function render() {
    const scope = tipificationsScopeV1(currentSnapshot, historySnapshots, period.value, preferredMonth);
    selectedSnapshot = scope.snapshot;
    const key = selectedSource + '|' + (scope.monthKey || scope.requestedPeriod);
    if (!filtersByScope.has(key)) filtersByScope.set(key, initialFilters(selectedSnapshot));
    state = filtersByScope.get(key);
    currentView = {...tipificationsViewV1(selectedSnapshot, state, scope.annual ? 'annual' : scope.monthName), scope};
    const other = scope.availableMonths.find(m=>m.key===compareMonth && m.key!==scope.monthKey);
    state.compare = other?.key || '';
    if (other && selectedSnapshot) {
      const otherSnapshot = other.key===currentSnapshot?.period?.from?.slice(0,7)?currentSnapshot:historySnapshots[other.key];
      if (currentView.available) {
        const leftKey=scope.monthKey, rightKey=other.key;
        const start=currentView.from.slice(8);
        const requestedEnd=currentView.to.slice(8), cutoff=otherSnapshot.period.to.slice(8);
        const end=requestedEnd < cutoff ? requestedEnd : cutoff;
        if (start > end) currentView.comparisonMessage='El mes de comparación tiene datos hasta el día '+cutoff+'. Elige una fecha inicial anterior o igual a ese día.';
        else {
          const range=(snapshot,key)=>tipificationsViewV1(snapshot,{...state,from:key+'-'+start,to:key+'-'+end,useDaily:true},'annual');
          currentView.comparison={left:range(selectedSnapshot,leftKey),right:range(otherSnapshot,rightKey),label:other.label,
            start,end,clipped:end!==requestedEnd};
        }
      }
    }
    host.innerHTML = tipificationsMarkupV1(currentView, state);
    host.querySelectorAll('[data-tip1-source]').forEach(control => control.addEventListener('click', () => {selectedSource = control.dataset.tip1Source; show(PAGE);}));
    host.querySelectorAll('[data-tip1-reset]').forEach(control => control.addEventListener('click', reset));
    const compare = document.getElementById('tip1-compare');
    if (compare) compare.addEventListener('change',()=>{compareMonth=compare.value;show(PAGE);});
    const month = document.getElementById('tip1-month');
    if (month) month.addEventListener('change', () => {
      const selected = scope.availableMonths.find(item => item.key === month.value); if (!selected) return;
      if (scope.annual) preferredMonth = selected.key; else period.value = selected.monthName;
      const focused = document.activeElement === month; show(PAGE); if (focused) (document.getElementById('tip1-month') || document.getElementById('tip1-from') || document.getElementById('title'))?.focus({preventScroll: true});
    });
    if (selectedSnapshot?.monthlyOnly) {
      for (const id of ['tip1-from','tip1-to']) { const input=document.getElementById(id); if (input) input.disabled=true; }
      const card=host.querySelector('.tip1-columns')?.closest('.card');
      if (card) card.innerHTML='<h3>Detalle mensual</h3><p>El histórico de este mes contiene acumulados por tipificación. La serie diaria no está disponible.</p>';
    }
    const cutoff = host.querySelector('[data-tip1-cutoff]');
    if (cutoff) cutoff.addEventListener('click', () => {period.value = currentView.month; show(PAGE);});
    [['tip1-category','category'],['tip1-from','from'],['tip1-to','to'],['tip1-channel','channel'],['tip1-queue','queue']].forEach(([id, key]) => {
      const control = document.getElementById(id);
      if (control) control.addEventListener('change', () => {state[key] = control.value; const focused = document.activeElement === control; show(PAGE); if (focused) document.getElementById(id)?.focus({preventScroll: true});});
    });
    const search = document.getElementById('tip1-search');
    if (search) search.addEventListener('input', () => {state.search = search.value; updateTable();});
    updateTable();
  }
  const comparisonChoice = {};
  function shortcut() {
    if (currentPage === 'Dirección ejecutiva' && !host.querySelector('#adminForm42')) {
      const previous = host.querySelector('#equivalent-cuts');
      if (previous?.getAttribute('data-period') !== period.value) {
        previous?.remove();
        equivalentCutsPanel(host, cuts, currentSnapshot, historySnapshots, comparisonChoice, period.value);
      }
    }
    if (!['Genesys Cloud','Thor y Dakso'].includes(currentPage) || host.querySelector('#tip1-shortcut') || host.querySelector('#adminForm42')) return;
    const card = document.createElement('div'); card.id = 'tip1-shortcut'; card.className = 'card tip1-shortcut';
    const text = document.createElement('p'); text.textContent = 'Consulta el detalle de tipificaciones, su distribución y la cobertura del corte.';
    const open = document.createElement('button'); open.type = 'button'; open.className = 'action'; open.textContent = 'Ver tipificaciones';
    open.addEventListener('click', () => {selectedSource = currentPage === 'Thor y Dakso' ? 'thor' : 'genesys'; show(PAGE);});
    card.append(text, open); host.prepend(card);
  }
  const previousShow = show;
  show = function(name) {
    if (name !== PAGE) {const result = previousShow.apply(this, arguments); shortcut(); return result;}
    const changedPage = currentPage !== PAGE;
    if (changedPage) {if (typeof unlocked42 !== 'undefined') unlocked42 = null; if (typeof request42 !== 'undefined') request42++;}
    currentPage = PAGE;
    menu.querySelectorAll('button').forEach(item => item.classList.toggle('active', (item.dataset.page || item.textContent).trim() === PAGE));
    const title = document.getElementById('title'); if (title) title.textContent = PAGE;
    render();
    if (changedPage) window.scrollTo(0, 0);
  };
  // Legacy period listeners can redraw the page without invoking show().
  period.addEventListener('change', () => {
    if (currentPage === 'Dirección ejecutiva') setTimeout(() => {
      if (currentPage === 'Dirección ejecutiva') shortcut();
    }, 0);
  });
  const linked = comparisonPeriodV1(document.location?.search, period);
  if (linked) {
    period.value = linked;
    show('Dirección ejecutiva');
  } else shortcut();
}

if (typeof module !== 'undefined' && module.exports) module.exports = {tipificationsScopeV1, tipificationsViewV1, tipificationsMarkupV1, tipificationsTableV1, installTipificationsV1};
