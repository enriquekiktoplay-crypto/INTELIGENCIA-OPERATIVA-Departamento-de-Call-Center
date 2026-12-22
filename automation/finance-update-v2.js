/* Presentation only. Values and invoice metadata arrive inside the authenticated payload. */
function installFinancialUpdateV2(revisionData) {
  'use strict';
  const invoice = revisionData && revisionData.finance && revisionData.finance.invoice;
  if (!invoice || !Number.isFinite(invoice.total) || !Number.isFinite(invoice.usage) || !Number.isFinite(invoice.fee) || Math.round((invoice.usage + invoice.fee) * 100) !== Math.round(invoice.total * 100)) throw new Error('Factura inválida');
  const safe = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = value => Number(value).toLocaleString('es-VE', {style:'currency', currency:'USD'});
  const sourceNote = 'Factura '+safe(invoice.number)+' · servicio '+safe(invoice.periodLabel)+' · emitida '+safe(invoice.issueDate)+'. Estado de pago: '+safe(invoice.paymentStatus)+'.';
  const invoicePanel = () => card('WhatsApp · factura 360dialog', k([
    ['Total facturado', money(invoice.total)], ['Consumo de WhatsApp', money(invoice.usage)], ['Comisión de transacción', money(invoice.fee)], ['Estado', invoice.paymentLabel]
  ]) + table(['Documento','Período de servicio','Emisión','Total USD'], [[safe(invoice.number), safe(invoice.periodLabel), safe(invoice.issueDate),money(invoice.total)]]) + note(sourceNote+' El consumo y la comisión ya están incluidos en el total. La estimación anterior de Meta para este mes se conserva solo como referencia y queda sustituida por esta factura; no se suma de nuevo. La factura no acredita por sí sola el pago.'));
  const costReference = month => {
    const estimates = revisionData.finance.priorEstimates || [];
    const rows = estimates.filter(x => month === 'annual' || x.month === month).map(x => x.month === invoice.month ? [x.month,money(invoice.total),'Factura '+safe(invoice.number),'Importe aplicado'] : [x.month,money(x.total),'Estimación según mensajes','Pendiente de factura']);
    if (!rows.some(x=>x[0]===invoice.month) && (month==='annual'||month===invoice.month)) rows.push([invoice.month,money(invoice.total),'Factura '+safe(invoice.number),'Importe aplicado']);
    return card('WhatsApp · importes por fuente', table(['Mes','USD','Fuente','Tratamiento'],rows)+note('Se distinguen importes facturados y estimaciones. No se suman como un total pagado ni se duplican con ESMT.'));
  };
  const esmt = revisionData && revisionData.finance && revisionData.finance.esmtInvoice;
  const esmtValid = esmt && esmt.kind === 'financial-invoice-esmt-v1' &&
    esmt.number === '1665' && esmt.serviceMonth === '2026-11' &&
    Array.isArray(esmt.lines) && esmt.lines.length === 13 &&
    Math.round(esmt.lines.reduce((sum, x) => sum + x.amount, 0)*100) === Math.round(esmt.total*100) &&
    esmt.total === 20068.55;
  const esmtPanel = () => {
    const summary = [['Total facturado',money(esmt.total)],['Periodo de servicio','Noviembre 2026'],
      ['Fecha de emisión',safe(esmt.issueDate)],['Vencimiento',safe(esmt.dueDate)],
      ['Pago',safe(esmt.paymentLabel)]];
    const rows = esmt.lines.map(x => [safe(x.category),safe(x.description),
      Number(x.quantity).toLocaleString('es-VE'),money(x.amount)]);
    return card('Noviembre 2026 · ESMT Consulting · factura '+safe(esmt.number),
      k(summary)+table(['Categoría','Concepto','Cantidad','USD'],rows)+
      note('Importe validado contra factura #1665. Incluye descuento de US$ 2.460,00. El estado de pago no está verificado. No sumar como gasto pagado ni duplicar los consumos de WhatsApp con 360dialog. Documento original y datos bancarios excluidos.'));
  };
  const previousFiltered = filtered;
  filtered = function(name) {
    let out = previousFiltered(name);
    if (!['Gestión financiera','WhatsApp'].includes(name)) return out;
    const month=String(period.value || '');
    const novemberSelected=['Noviembre','2026-11'].includes(month);
    const allPeriods=month==='annual';
    if(esmtValid && name==='Gestión financiera' && (allPeriods || novemberSelected))
      out=esmtPanel()+out;
    if (!(allPeriods || month===invoice.month || (invoice.month==='2026-11' && novemberSelected))) return out;
    out=out.replace('Noviembre: captura de cierre suministrada; importe real pendiente de conciliación.','Noviembre: consumo conciliado con la factura 360dialog '+safe(invoice.number)+'.')
      .replace('Desde octubre el consumo Meta se paga directamente a Meta, separado de ESMT; conciliación de importes reales pendiente.','Consumo de WhatsApp separado de ESMT desde octubre; noviembre conciliado con 360dialog.');
    const holder=document.createElement('div');holder.innerHTML=out;
    if(esmtValid && name==='Gestión financiera' && allPeriods){
      const billing=[...holder.querySelectorAll('.card')].find(el =>
        (el.querySelector('h3')?.textContent||'').trim()==='Facturación');
      if(billing && !billing.querySelector('[data-esmt-november]')){
        const november=document.createElement('div');
        november.setAttribute('data-esmt-november','1665');
        november.className='esmt-november-ledger-row';
        november.innerHTML='<span>Noviembre · ESMT</span><span class="esmt-ledger-note">Factura #1665 · emisión diciembre 2026</span><strong>'+money(esmt.total)+'</strong>';
        billing.append(november);
      }
    }
    for(const el of Array.from(holder.querySelectorAll('.card'))) {
      const title=el.querySelector('h3')?.textContent?.trim()||'';
      if (title==='Meta directo · estimación'||title==='Meta · estimación base desde octubre') el.remove();
    }
    const current=name==='Gestión financiera'
      ?invoicePanel()+costReference(novemberSelected?'2026-11':month)
      :card('WhatsApp · conciliación de noviembre',note('La estimación anterior de Meta para noviembre quedó sustituida por una factura conciliada. El importe aplicado y su desglose están en Gestión financiera, con el acceso de administrador habitual. El simulador conserva estimaciones de referencia y no se utiliza como total facturado.'));
    if(esmtValid && name==='Gestión financiera'){
      const style='<style>.esmt-november-ledger-row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:14px;padding:14px 10px;border-top:1px solid #72899b55;font-size:.86rem}.esmt-november-ledger-row>span:first-child{font-weight:700}.esmt-ledger-note{font-size:.76rem;opacity:.75}.esmt-november-ledger-row strong{font-variant-numeric:tabular-nums;white-space:nowrap}@media(max-width:680px){.esmt-november-ledger-row{align-items:flex-start;flex-direction:column;gap:5px}}</style>';
      holder.insertAdjacentHTML('afterbegin',style);
    }
    return '<section id="finance-reconciled-v2"'+(name==='Gestión financiera'?' data-invoice="'+safe(invoice.number)+'"':'')+'>'+current+'</section>'+holder.innerHTML;
  };
  // Refresh the active view only after the full installation chain has completed.
}
