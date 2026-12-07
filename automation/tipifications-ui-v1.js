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
  if (!snapshot || snapshot.kind !== 'tipifications' || snapshot.schemaVersion !== 1 || !first || !last || !base.source) return {...base, reason: 'load'};
  const month = months[Number(first.slice(5, 7)) - 1];
  const selectedPeriod = String(globalPeriod || '').replace(/\s*·.*$/, '').trim();
  if (selectedPeriod !== 'annual' && selectedPeriod !== month) return {...base, month, reason: 'period'};
  const from = day(filters?.from) || first, to = day(filters?.to) || last;
  if (from < first || to > last || from > to || from.slice(0, 7) !== first.slice(0, 7) || to.slice(0, 7) !== first.slice(0, 7)) return {...base, month, from, to, reason: 'range'};
  const source = base.source;
  const fullPeriod = from === first && to === last;
  const expectedDates = [];
  for (let cursor = new Date(from + 'T00:00:00Z'); cursor.toISOString().slice(0, 10) <= to; cursor.setUTCDate(cursor.getUTCDate() + 1)) expectedDates.push(cursor.toISOString().slice(0, 10));
  const dailyReports = Array.isArray(source.daily) ? source.daily : [];
  const matchRow = row => sourceKey === 'thor' || ((!filters?.channel || filters.channel === 'all' || row.channel === filters.channel) && (!filters?.queue || filters.queue === 'all' || row.queueId === filters.queue));
  const reportRows = report => Array.isArray(report?.rows) ? report.rows.filter(matchRow) : [];
  // Validated snapshots use partial for metric/classification coverage, never for a failed fetch.
  const completeEmpty = report => Array.isArray(report?.rows) && ['ok','partial','complete','verified','verified-empty','verified-with-records'].includes(report?.coverage?.status);
  const countFor = (rows, report) => rows.length || completeEmpty(report) ? sum(rows, 'count') : null;
  const daily = expectedDates.map(date => {
    const reports = dailyReports.filter(report => day(report.date) === date);
    const report = reports.length === 1 ? reports[0] : null;
    const rows = reportRows(report);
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
  if (missingDays.length) notes.push('Faltan observaciones diarias para ' + missingDays.join(', ') + '. El acumulado mensual y la serie diaria conservan sus coberturas independientes.');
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
  const monthChooser = scope && scope.availableMonths.length && (scope.annual || !view.available && view.reason !== 'range') ? '<div class="card tip1-month-card"><label for="tip1-month">Mes de tipificaciones<select id="tip1-month">' + (!scope.monthKey ? option('', 'Selecciona un mes disponible…', '') : '') + scope.availableMonths.map(month => option(month.key, month.label, scope.monthKey)).join('') + '</select></label><p class="tip1-muted">Las tipificaciones se consultan por mes. Esta vista muestra únicamente el mes elegido y conserva sus propios conteos, cobertura y fechas; no suma noviembre y diciembre.</p></div>' : '';
  const opening = '<section id="tipifications-v1" aria-label="Tipificaciones operativas">' + sourceButtons + monthChooser;
  if (!view.available) {
    const message = view.reason === 'range' ? 'Selecciona un rango válido entre ' + date(view.first) + ' y ' + date(view.last) + ', con fecha inicial igual o anterior a la final.' : scope && !scope.annual ? 'No hay tipificaciones disponibles para ' + scope.requestedPeriod + '. ' + (scope.availableMonths.length ? 'Puedes elegir uno de los meses cargados en el selector de esta sección.' : 'La sección permanece sin cifras hasta disponer de un corte validado.') : view.reason === 'period' ? 'No hay tipificaciones incorporadas para el período seleccionado. La cobertura disponible es del ' + date(view.first) + ' al ' + date(view.last) + '; no representa un histórico anual.' : 'No se pudo cargar el archivo de tipificaciones. Esta sección permanece sin cifras hasta disponer de un corte validado.';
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
  const daily = view.daily.map(item => '<div class="tip1-bar-row tip1-day"><span class="tip1-bar-label">' + safe(date(item.date)) + '</span><div class="tip1-track" aria-hidden="true">' + (finite(item.observedCount) ? '<span style="width:' + Math.min(100, item.observedCount / maxDaily * 100) + '%"></span>' : '') + '</div><strong>' + safe(item.count === null ? (finite(item.observedCount) ? number(item.observedCount) + ' obs. · N/D total' : 'N/D') : number(item.count)) + '</strong></div>').join('');
  const distributionNote = view.sourceKey === 'thor' ? 'Thor muestra la distribución de output.support_item sin desglose de canal. El conteo de esta distribución no equivale a conversaciones únicas. Los porcentajes describen solo la distribución clasificada del filtro; la cobertura de conversaciones se presenta por separado.' : 'Genesys muestra los códigos de cierre devueltos por la fuente, desglosados por canal y cola. Cierres ACW cuenta tramos con trabajo posterior a la atención; tramos manejados y tiempos conservan sus métricas independientes. Los porcentajes usan la suma completa de las filas del filtro; si falta un conteo, se muestran N/D.';
  const reconciliation = view.source.reconciliation || {};
  const reconciliationText = finite(reconciliation.observedMtd) && finite(reconciliation.observedDaily) ? 'Conciliación de la fuente sin filtros: acumulado mensual observado ' + number(reconciliation.observedMtd) + '; suma diaria observada ' + number(reconciliation.observedDaily) + '; diferencia diaria − mensual ' + (finite(reconciliation.difference) && reconciliation.difference > 0 ? '+' : '') + number(reconciliation.difference) + '. ' + (reconciliation.reconciled === true ? 'Conciliado.' : 'No conciliado; se conservan ambos resultados sin ajustar.') : 'Conciliación entre acumulado mensual y días: N/D.';
  const difference = view.sourceKey === 'thor' && finite(view.distributionDifference) ? '<p>Diferencia entre el conteo de distribución del filtro y las conversaciones etiquetadas: <strong>' + safe((view.distributionDifference > 0 ? '+' : '') + number(view.distributionDifference)) + '</strong>. Son medidas de distinto alcance; no se fuerza su igualdad.</p>' : '';
  return opening + filters + '<div class="tip1-kpis">' + metrics + '</div><div class="tip1-charts"><div class="card"><h3>Principales tipificaciones</h3><p class="tip1-muted">Diez categorías con mayor conteo observado. Agrupadas por tipificación.</p>' + (ranking || '<p class="tip1-muted">Sin categorías en este filtro.</p>') + '</div><div class="card"><h3>Observaciones diarias</h3><p class="tip1-muted">Consultas independientes de cada día. Se muestran los datos observados aunque no concilien con el acumulado mensual.</p>' + daily + '</div></div><div class="card"><h3>Detalle completo de tipificaciones</h3><div class="tip1-search"><label for="tip1-search">Buscar en la tabla<input type="search" id="tip1-search" value="' + safe(state.search) + '" placeholder="Tipificación, código, cola o canal" autocomplete="off"></label><span id="tip1-table-count" aria-live="polite"></span></div><div id="tip1-table-host"></div><p class="tip1-muted">Los porcentajes mantienen el denominador del filtro. La búsqueda solo limita las filas mostradas.</p></div><details class="card tip1-quality" open><summary>Fuente, alcance y calidad</summary><p>' + safe(distributionNote) + '</p>' + difference + '<p class="tip1-muted">Fuente: ' + safe(view.source.source || sourceName) + '. Corte disponible: ' + safe(date(view.first) + ' – ' + date(view.last)) + '. Los datos corresponden a un snapshot, no a una consulta en vivo.</p><p>' + safe(reconciliationText) + '</p>' + (view.notes.length ? '<ul>' + view.notes.map(note => '<li>' + safe(note) + '</li>').join('') + '</ul>' : '<p>Sin observaciones adicionales de cobertura en el rango seleccionado.</p>') + '</details></section>';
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

function installTipificationsV1(currentSnapshot, historySnapshots) {
  'use strict';
  historySnapshots = historySnapshots || {};
  const host = document.getElementById('content'), menu = document.getElementById('nav');
  if (!host || !menu || document.getElementById('tipifications-v1-style')) return;
  const PAGE = 'Tipificaciones';
  let selectedSource = 'genesys', preferredMonth = null, selectedSnapshot = null, state;
  const filtersByScope = new Map();
  const initialFilters = snapshot => ({source: selectedSource, from: snapshot?.period?.from?.slice(0, 10) || '', to: (snapshot?.period?.to || snapshot?.date || '').slice(0, 10), channel: 'all', queue: 'all', search: ''});
  const style = document.createElement('style');
  style.id = 'tipifications-v1-style';
  style.textContent = `
  #tipifications-v1{color:var(--ui1-text,inherit)}.tip1-sources{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 16px}.tip1-sources .action{border:1px solid var(--ui1-border,#72899b55);background:var(--card);color:inherit;border-radius:8px;padding:10px 18px}.tip1-sources [aria-pressed=true]{background:var(--ui1-accent,#087e60);border-color:var(--ui1-accent,#087e60);color:#fff}.tip1-scope{display:flex;gap:12px;justify-content:space-between;align-items:baseline;flex-wrap:wrap}.tip1-scope strong{font-size:17px}.tip1-scope span,.tip1-muted{font-size:12px;color:var(--muted,#63748a);line-height:1.6}.tip1-filters{display:flex;align-items:end;gap:12px;flex-wrap:wrap}.tip1-filters label,.tip1-search label{display:grid;gap:5px;font-size:12px;min-width:145px;flex:1}.tip1-filters input,.tip1-filters select,.tip1-search input{box-sizing:border-box;min-height:39px;max-width:100%;width:100%;border:1px solid var(--ui1-border,#72899b55);border-radius:7px;padding:8px 10px;background:var(--card);color:inherit}.tip1-filters .action{min-height:39px;margin:0}.tip1-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:12px;margin:0 0 20px}.tip1-kpi{display:flex;flex-direction:column;gap:7px;min-width:0}.tip1-kpi>span,.tip1-kpi small{font-size:11px;color:var(--muted,#63748a);line-height:1.5}.tip1-kpi strong{font-size:26px}.tip1-charts{display:grid;grid-template-columns:1fr 1fr;gap:18px;align-items:start}.tip1-charts>.card{min-width:0}.tip1-bar-row{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr) minmax(55px,max-content);gap:10px;align-items:center;margin:13px 0;font-size:12px}.tip1-bar-label{overflow-wrap:anywhere}.tip1-bar-row strong{font-size:11px;text-align:right;font-variant-numeric:tabular-nums;max-width:130px}.tip1-track{height:10px;border-radius:4px;overflow:hidden;background:var(--ui1-border,#72899b33)}.tip1-track>span{display:block;height:100%;border-radius:4px;background:var(--ui1-accent,#12a88a)}.tip1-day{grid-template-columns:90px minmax(0,1fr) minmax(55px,max-content)}.tip1-search{display:flex;align-items:end;gap:15px;flex-wrap:wrap;margin:0 0 14px}.tip1-search label{max-width:420px}.tip1-search>span{margin-left:auto;font-size:12px;color:var(--muted,#63748a)}.tip1-table-scroll{max-height:520px;overflow:auto;border:1px solid var(--ui1-border,#72899b55);border-radius:9px}.tip1-table-scroll table{width:100%;border-collapse:collapse;font-size:12px}.tip1-table-scroll th,.tip1-table-scroll td{padding:10px 12px;border-bottom:1px solid var(--ui1-border,#72899b55);vertical-align:top}.tip1-table-scroll th[scope=row]{font-weight:500;text-align:left;min-width:170px;max-width:300px;overflow-wrap:anywhere}.tip1-table-scroll thead th{background:var(--ui1-soft,var(--card));position:sticky;top:0;z-index:1}.tip1-num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.tip1-cell-note{display:block;font-size:10px;color:var(--muted,#63748a);margin-top:4px;overflow-wrap:anywhere}.tip1-quality summary{font-size:14px;font-weight:650;cursor:pointer}.tip1-quality p,.tip1-quality li{font-size:12px;line-height:1.65}.tip1-quality li+li{margin-top:7px}.tip1-empty{padding:22px;line-height:1.6}.tip1-shortcut{display:flex;gap:12px;justify-content:space-between;align-items:center;flex-wrap:wrap}.tip1-shortcut p{font-size:12px;margin:0;color:var(--muted,#63748a)}.tip1-shortcut .action{margin:0}
  .tip1-month-card{display:flex;align-items:center;gap:20px;flex-wrap:wrap}.tip1-month-card label{display:grid;gap:5px;font-size:12px;min-width:210px}.tip1-month-card select{min-height:39px;border:1px solid var(--ui1-border,#72899b55);border-radius:7px;padding:8px 10px;background:var(--card);color:inherit}.tip1-month-card p{flex:1;min-width:min(100%,240px);margin:0}
  @media(max-width:1100px){.tip1-charts{grid-template-columns:1fr}}@media(max-width:600px){.tip1-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.tip1-kpi strong{font-size:22px}.tip1-filters label{min-width:min(100%,160px)}.tip1-bar-row{grid-template-columns:minmax(0,1fr) minmax(80px,max-content)}.tip1-bar-label{grid-column:1/-1}.tip1-day{grid-template-columns:90px minmax(0,1fr) minmax(45px,max-content)}.tip1-day .tip1-bar-label{grid-column:auto}.tip1-scope span{width:100%}.tip1-search label{max-width:none;flex-basis:100%}.tip1-month-card label{width:100%}}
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
    host.innerHTML = tipificationsMarkupV1(currentView, state);
    host.querySelectorAll('[data-tip1-source]').forEach(control => control.addEventListener('click', () => {selectedSource = control.dataset.tip1Source; show(PAGE);}));
    host.querySelectorAll('[data-tip1-reset]').forEach(control => control.addEventListener('click', reset));
    const month = document.getElementById('tip1-month');
    if (month) month.addEventListener('change', () => {
      const selected = scope.availableMonths.find(item => item.key === month.value); if (!selected) return;
      if (scope.annual) preferredMonth = selected.key; else period.value = selected.monthName;
      const focused = document.activeElement === month; show(PAGE); if (focused) (document.getElementById('tip1-month') || document.getElementById('tip1-from') || document.getElementById('title'))?.focus({preventScroll: true});
    });
    const cutoff = host.querySelector('[data-tip1-cutoff]');
    if (cutoff) cutoff.addEventListener('click', () => {period.value = currentView.month; show(PAGE);});
    [['tip1-from','from'],['tip1-to','to'],['tip1-channel','channel'],['tip1-queue','queue']].forEach(([id, key]) => {
      const control = document.getElementById(id);
      if (control) control.addEventListener('change', () => {state[key] = control.value; const focused = document.activeElement === control; show(PAGE); if (focused) document.getElementById(id)?.focus({preventScroll: true});});
    });
    const search = document.getElementById('tip1-search');
    if (search) search.addEventListener('input', () => {state.search = search.value; updateTable();});
    updateTable();
  }
  function shortcut() {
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
  shortcut();
}

if (typeof module !== 'undefined' && module.exports) module.exports = {tipificationsScopeV1, tipificationsViewV1, tipificationsMarkupV1, tipificationsTableV1, installTipificationsV1};
