const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function setup(){
 const context=vm.createContext({
  period:{value:'Noviembre'},
  filtered:()=>'<p>Original</p>',
  document:{createElement:()=>({innerHTML:'',querySelectorAll:()=>[]})},
  card:(title,body)=>'<section><h3>'+title+'</h3>'+body+'</section>',
  k:rows=>JSON.stringify(rows),table:(headers,rows)=>JSON.stringify({headers,rows}),note:s=>'<p>'+s+'</p>'
 });
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../automation/finance-update-v2.js'),'utf8'),context);
 const data={finance:{invoice:{number:'SYNTHETIC-01',month:'Noviembre',periodLabel:'Mes sintético',issueDate:'Fecha sintética',usage:123.45,fee:1.55,total:125,paymentLabel:'Estado sintético',paymentStatus:'Solo una prueba'},priorEstimates:[{month:'Noviembre',total:130}]}};
 context.installFinancialUpdateV2(data);return context;
}
test('actual invoice amount stays in administrator financial renderer',()=>{
 const c=setup(),finance=c.filtered('Gestión financiera');
 assert.ok(finance.includes('SYNTHETIC-01'));assert.ok(finance.includes('125'));
 assert.ok(finance.includes('no se suma de nuevo'));
 const whatsapp=c.filtered('WhatsApp');
 assert.ok(!whatsapp.includes('125'));assert.ok(!whatsapp.includes('SYNTHETIC-01'));
 assert.ok(whatsapp.includes('acceso de administrador habitual'));
});
test('other periods and views preserve the existing output',()=>{
 const c=setup();assert.equal(c.filtered('Odoo'),'<p>Original</p>');
 c.period.value='Diciembre';assert.equal(c.filtered('Gestión financiera'),'<p>Original</p>');
});
