const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {queues,personnel,build}=require('../automation/coverage.cjs');
const {validateSectionCoverageV1}=require('../automation/secure-loaders-v1.js');
const inputs=()=>{
 const rows=[[['MSG_Admin_A',4],['Q_Mail_Soporte',1]],[['Q_Mail_Soporte',1]],[['MSG_Admin_A',4]]];
 const reports={};for(const m of ['q','nov'])for(const c of ['voice','message','email'])reports[m+c]=rows;
 const date='2020-01-02',pulse=granularity=>({tz:'America/Caracas',filtersApplied:{organizationId:'tenant',channel:'whatsapp_genesys',from:'2020-01-01',to:date,granularity},conversationsTimeline:{'2020-01-01T04:00:00Z':1,'2020-01-02T04:00:00Z':4},totalConversations:5});
 const users={datos:[{agente_id:'a',agente:'Demo',division:'Soporte',licencias:[],estado_cuenta:'active'},{agente_id:'b',estado_cuenta:'inactive'}],consulta_licencias:{fecha:'2020-01-03',registros:1,sin_usuario_visible:0}};
 return {reports,date,users,day:pulse('day'),hour:pulse('hour')};
};
test('Daily queue totals must match independent month report by queue',()=>{
 assert.throws(()=>queues([[['a',1]],[]],1));assert.throws(()=>queues([[['a',1]],[['a',1],['a',1]]],1));
 assert.throws(()=>queues([[],[['a',2]]],1));
});
test('New year uses separate months and only active licensed inventory',()=>{
 const d=validateSectionCoverageV1(build(inputs()));assert.deepEqual(Object.keys(d.reports),['2020-01','2019-12']);assert.equal(d.staff.inactive,1);assert.equal(d.staff.rows.length,1);
 const x=inputs();x.users.datos[0].licencias=null;assert.throws(()=>personnel(x.users));
});
test('Pulse cannot substitute missing buckets or cross channels',()=>{
 const x=inputs();x.hour.filtersApplied.channel='other';assert.throws(()=>build(x));
 const y=inputs();y.hour.conversationsTimeline['2020-01-02T04:00:00Z']=2;assert.throws(()=>build(y));
 const v=build(inputs());assert.equal(v.pulse.observedHourBuckets,2);v.reports['2020-01'].voice[0][1].pop();assert.throws(()=>validateSectionCoverageV1(v));
});
test('Site, department and channel series retain individual day positions',()=>{
 const c=vm.createContext({});vm.runInContext(fs.readFileSync('automation/tipifications-ui-v1.js','utf8'),c);
 const x=c.liveChannelsV1(build(inputs()).reports);
 assert.equal(x.months['2020-01'].message.admin[1],4);assert.equal(x.sites['2020-01'].A.email[0],0);assert.equal(x.months['2020-01'].email.support[0],1);
});
test('Rollover accepts one consistent January, rejects missing dates, mismatched rosters and December data',()=>{
 const fixtures=fs.readFileSync('tests/secure-loaders.test.cjs','utf8');
 const ctx=vm.createContext({});
 vm.runInContext(fixtures.slice(fixtures.indexOf('const dates ='),fixtures.indexOf('async function environment')),ctx);
 const date='2027-01-02',op=ctx.dailyFixture(date),tips=ctx.tipificationsFixture(date);
 const p={kind:'daily-presence',month:'2027-01',cutoff:date,days:['2027-01-01',date].map(date=>({date,rows:op.state.rows}))};
 const check=require('../automation/secure-loaders-v1.js').checkPeriodV1;
 assert.equal(check('2027-01',op,tips,p).op.date,date);
 assert.throws(()=>check('2026-12',op,tips,p));
 assert.throws(()=>check('2027-01',op,tips,{...p,days:[]}));
 assert.throws(()=>check('2027-01',op,tips,{...p,days:p.days.map(d=>({...d,rows:[]}))}));
});
test('Application scripts compile in production order without redeclaring bindings',()=>{
 const shell=fs.readFileSync('index.html','utf8');
 for(const m of shell.matchAll(/<script(?: [^>]*)?>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);
 new vm.Script(['dashboard-update-v2','finance-update-v2','quality-update-v2','tipifications-ui-v1','interface-update-v1','intelligence-v3'].map(n=>fs.readFileSync('automation/'+n+'.js','utf8')).join('\n'));
});
test('New daily series supports channel and branch filters and preserves historical selector',()=>{
 class El{
  constructor(){this.children=[];this.options=[];this.dataset={};this.value='';this.innerHTML=''}
  append(...nodes){for(const n of nodes){n.parentElement=this;this.children.push(n)}}
  prepend(n){n.parentElement=this;this.children.unshift(n)}
  add(n){this.options.push(n)}
  setAttribute(k,v){this[k]=v}
  remove(){this.parentElement.children=this.parentElement.children.filter(n=>n!==this)}
 }
 const c=vm.createContext({document:{createElement:()=>new El()},Option:class{constructor(t,v){this.value=v}}});
 vm.runInContext(fs.readFileSync('automation/tipifications-ui-v1.js','utf8'),c);
 const host=new El(),choice={},m=v=>({days:[1,2].map(n=>({date:'2026-'+v+'-0'+n}))});
 const sample=build(inputs()).reports['2020-01'];
 const cuts={months:{11:m('11'),12:m('12')},channelCuts:{live:{'2026-11':sample,'2026-12':sample},months:{'2026-11':{wa:{support:[1,2]}}}}};
 c.equivalentCutsPanel(host,cuts,null,{},choice,'Diciembre');
 const [,controls,bar,chart]=host.children[0].children;
 bar.children.find(e=>e.textContent==='Administrativo').onclick();
 const [source,metric,channel,site]=controls.children.map(e=>e.children[0]);
 site.value='A';site.onchange();channel.value='email';channel.onchange();
 assert.match(chart.innerHTML,/Correo/);assert.match(chart.innerHTML,/Genesys Cloud/);assert.match(chart.innerHTML,/<svg/);
 source.value='register';source.onchange();
 assert.match(host.children[0].children.at(-1).innerHTML,/registro diario de Contact Center/);
});
test('All source labels use their own dates and do not substitute the global cutoff',()=>{
 const c=vm.createContext({});vm.runInContext(fs.readFileSync('automation/interface-update-v1.js','utf8'),c);
 const labels=c.sectionDatesV1({date:'2026-12-09',supportFollowup:{date:'2026-12-08'},metaDailyV1:{months:[{month:12,start:1,days:[1,2,3],partial:true}]}},null,{date:'2026-12-10'});
 assert.equal(Object.keys(labels).length,18);
 assert.match(labels.WhatsApp,/3.12.2026.*parcial/);assert.match(labels['Reincidencias de soporte'],/08.12.2026/);
 assert.match(labels.Personal,/10.12.2026/);assert.match(labels['Genesys Cloud'],/09.12.2026/);
});

test('Document review validates rows and filters by menu and reporting period',()=>{
 const {validateReviewV1}=require('../automation/secure-loaders-v1.js');
 const report={kind:'document-review-v1',date:'2026-02-01',records:[{pages:['Demo'],months:['Enero'],title:'Prueba',note:'Origen',columns:['Nombre','Valor'],chart:1,rows:[['A',5],['B',10]]}]};
 assert.equal(validateReviewV1(report),report);
 const c=vm.createContext({});vm.runInContext(fs.readFileSync('automation/interface-update-v1.js','utf8'),c);
 const node=(tag,cls,text)=>({tag,cls,text,style:{},children:[],append(...a){this.children.push(...a)},setAttribute(){}});
 const scope=node('div');
 for(const [page,month] of [['Otra','annual'],['Demo','Febrero']])c.reviewCardsV1(scope,page,month,report,node);
 assert.equal(scope.children.length,0);
 for(const period of ['Enero','annual'])c.reviewCardsV1(scope,'Demo',period,report,node);
 assert.equal(scope.children.length,2);
 assert.match(JSON.stringify(scope),/50%/);
 for(const row of [['A',-1],['A'],['<x>',5],['A','N.D.']]){
  report.records[0].rows=[row];assert.throws(()=>validateReviewV1(report));
 }
});
