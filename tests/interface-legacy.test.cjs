/* Test installed interface hooks using synthetic data and DOM substitutes only. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(process.argv[2]||path.join(__dirname,'../index.html'),'utf8');
const start=html.indexOf('"function install49(');assert(start>=0,'Serialized install49 must exist');
let end=start+1;for(;end<html.length;end++){if(html[end]==='\\'){end++;continue}if(html[end]==='"')break;}
const source=JSON.parse(html.slice(start,end+1));
new Function('return ('+source+');');
const escape=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let checks=0;function test(label,fn){fn();checks++;console.log('PASS '+label)}
function filterFixture(){
 const begin=source.indexOf(' window.applyFilter49='),finish=source.indexOf(' window.dec49q=',begin);assert(begin>=0&&finish>begin);
 const calls=[],nodes=new Map(),document={activeElement:null,getElementById:id=>nodes.get(id)},window={};
 const select=new Function('window','document','escA',source.slice(begin,finish)+';return select;')(window,document,escape);
 return {calls,nodes,document,window,select};
}
test('filter labels and option values have stable, escaped identities',()=>{
 const f=filterFixture(),markup=f.select('Canal',['Todos','A&B'],'A&B','dec49q');
 assert(markup.includes('<label for="filter49-dec49q">'));assert(markup.includes('id="filter49-dec49q"'));assert(markup.includes('data-filter-handler="dec49q"'));assert(markup.includes('value="A&amp;B" selected'));assert(markup.includes('onchange="applyFilter49(this)"'));
});
test('filter redraw restores the focused control without scrolling or stealing other focus',()=>{
 const f=filterFixture(),control={id:'filter49-dec49q',dataset:{filterHandler:'dec49q'},value:'Voz'};f.document.activeElement=control;
 f.window.dec49q=value=>{f.calls.push(value);f.nodes.set(control.id,{focus:options=>f.calls.push(options)});};
 f.window.applyFilter49(control);assert.deepEqual(f.calls,['Voz',{preventScroll:true}]);
 f.calls.length=0;f.document.activeElement={id:'elsewhere'};f.window.applyFilter49(control);assert.deepEqual(f.calls,['Voz']);
});
test('one global-period renderer canonicalizes values and preserves supplemental listeners',()=>{
 const begin=source.indexOf(' period.onchange=()=>{'),finish=source.indexOf('\n if(all57)',begin);assert(begin>=0&&finish>begin);
 const calls=[],extra=()=>calls.push('supplemental'),period={value:'Noviembre · cerrado',options:[{value:'Noviembre'},{value:'Diciembre'}],listeners:[extra],onchange:()=>calls.push('obsolete')};
 new Function('period','canonicalPeriod55','show','currentPage',source.slice(begin,finish))(period,v=>String(v).replace(/\s*·.*$/,''),page=>calls.push([page,period.value]),'Genesys Cloud');
 period.onchange();period.listeners.forEach(fn=>fn());assert.deepEqual(calls,[['Genesys Cloud','Noviembre'],'supplemental']);
 assert(!source.includes('period.addEventListener("change",()=>{const v=canonicalPeriod55'));
});
function rankingFixture(limit){
 const begin=source.indexOf('function agents(){'),finish=source.indexOf('\n const t=d.thor',begin);assert(begin>=0&&finish>begin);
 const data=Array.from({length:60},(_,i)=>({id:'test-'+i,name:'Synthetic '+i,dept:'Test',ch:'Voz',a:i+1,h:2,ms:120000,tr:null,out:null})),spy={};
 const prelude=`let ad="Todos",ac="Todos",agentCity53="Todas las sedes",agentName53="Todos",agentLimit53=limit,am="Contestadas",ao="Más destacado";
 const channels=["Voz","Mensajería","Correo"],period={value:"Diciembre"};
 const allAgents=()=>data,agentCityOf53=()=>"Sin ciudad identificada",avg=(s,n)=>Number.isFinite(s)&&n>0?s/n:null,fmt=v=>v==null?"N/D":String(v),dur=v=>String(v)+"ms",annualMode=()=>false,cutLabel=()=>"Synthetic period",escA=String;
 const select=()=>"",k=()=>"",note=()=>"",card=(t,b)=>b,agentTrend56=()=>"";
 const exPlot=()=>{spy.exPlot=true;return ""};
 const rankBars40=(rows,limit,format)=>{spy.graphTotal=rows.length;spy.graphLimit=limit;spy.graphShown=limit==="all"?rows.length:Math.min(rows.length,Number(limit));return ""};
 const table=(headers,rows)=>{spy.tableShown=rows.length;return ""};`;
 new Function('data','limit','spy',prelude+source.slice(begin,finish)+';agents();')(data,limit,spy);return spy;
}
test('ranking honors 50 and Todos consistently with the detail table',()=>{
 let r=rankingFixture('50');assert.equal(r.graphTotal,60);assert.equal(r.graphShown,50);assert.equal(r.tableShown,50);assert.equal(r.exPlot,undefined);
 r=rankingFixture('Todos');assert.equal(r.graphShown,60);assert.equal(r.tableShown,60);assert.equal(r.graphLimit,'all');
});
function routeFixture(name,month){
 const begin=source.indexOf(' show=function(n){if(n==="Odoo"'),finish=source.indexOf('\n const b=document.createElement("button")',begin);assert(begin>=0&&finish>begin);
 const calls=[],host={innerHTML:'',insertAdjacentHTML:(where,markup)=>calls.push({where,markup})},frame={title:''},title={textContent:''};
 const document={getElementById:id=>({content:host,usersStates41:frame,title}[id]),querySelectorAll:()=>[]};
 const window={scrollTo:()=>{}},period={value:month};
 const prelude='let show,currentPage=name,unlocked42=null,request42=0;const states=()=>"December snapshot",origShow=n=>{calls.push(n);host.innerHTML="Original module"},escA=String;';
 new Function('name','document','window','period','calls','host',prelude+source.slice(begin,finish)+';show(name);')(name,document,window,period,calls,host);
 return {calls,host,frame,title};
}
test('historical states explicitly retain their own November scope',()=>{
 const r=routeFixture('Estados usuarios','Enero');assert.equal(r.calls[0],'Estados usuarios');assert.equal(r.calls.length,2);assert(r.calls[1].markup.includes('histórico de noviembre de 2026'));assert(r.calls[1].markup.includes('<strong>Enero</strong>'));assert(r.frame.title.includes('noviembre de 2026'));
});
test('December states keep the current module without a historical banner',()=>{
 const r=routeFixture('Estados usuarios','Diciembre');assert.equal(r.calls.length,0);assert.equal(r.host.innerHTML,'December snapshot');
});
test('financial and impact modules continue through the original authorization route',()=>{
 for(const name of ['Gestión financiera','Impacto evolutivos']){const r=routeFixture(name,'annual');assert.deepEqual(r.calls,[name]);assert.equal(r.host.innerHTML,'Original module');}
});
console.log(checks+' legacy interface checks passed');
