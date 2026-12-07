/* Synthetic fixtures only. Real connector responses stay outside the public repo. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const helper = new Function(fs.readFileSync(path.join(__dirname, '../automation/operational-update-v1.js'), 'utf8'))();
const clone = x => JSON.parse(JSON.stringify(x));
const date = '2026-12-03';
const interval = {inicio:'2026-12-01T00:00:00-04:00', fin_exclusivo:'2026-12-04T00:00:00-04:00', zona_horaria:'America/Caracas', unidad_duraciones:'segundos'};
const report = (datos, canal, direccion) => ({...interval, canal, direccion, datos});
function fixture() {
  const q = {cola_id:'q', cola:'Cola de prueba', metricas:{nOffered:{count:9},tAnswered:{count:7,sum_s:8.75}, tWait:{count:9,sum_s:12.125},tHandle:{count:8,sum_s:120.125},oServiceLevel:{numerator:5,denominator:7}}};
  const inbound = {agente_id:'a',agente:'Agente A',contestadas_acd:7,asa_s:1.25,llamadas_salientes:null,metricas:{tHandle:{count:8,sum_s:120.125}}};
  const outbound = {agente_id:'a',agente:'Agente A',contestadas_acd:null,llamadas_salientes:2,metricas:{tHandle:{count:3,sum_s:10.5}}};
  const message = {agente_id:'b',agente:'Agente B',contestadas_acd:4,asa_s:null,llamadas_salientes:null,metricas:{tHandle:{count:5,sum_s:12.75}}};
  const states = report([
    {agente_id:'a',agente:'Agente A',presencia_general:[{estado:'AVAILABLE',duracion_s:3600.5}],estado_enrutamiento:[{estado:'IDLE',duracion_s:null},{estado:'INTERACTING',duracion_s:259202}]},
    {agente_id:'b',agente:'Agente B',presencia_general:[],estado_enrutamiento:[]}
  ]);
  const dakso = {data:{sections:{volume:{data:{conversations:6,messages:8,previewConversations:0,byDay:[{date:'2026-12-01',count:1},{date:'2026-12-02',count:2},{date:'2026-12-03',count:3}],byHour:[{hour:8,count:6}],byChannel:[{channel:'whatsapp_genesys',count:6}]}},outcomes:{data:{resolvedByVirtualAgent:3,resolvedConfirmed:2,resolvedUnconfirmed:1,noNeed:1,outcomesTotal:7,transferred:2,failedByVirtualAgent:1,abandoned:0,autoResolutionPct:50,transfersByDestination:[]}},cost:{data:{totalCredits:10}},customers:{data:{recontactAfterVirtualAgent:0}},dimensions:{data:{}}}}};
  dakso.success=true;dakso.data.period={from:'2026-12-01',to:date,tz:'America/Caracas',days:3,dataAsOf:null};
  Object.values(dakso.data.sections).forEach(s=>s.status='ok');
  return {raw:[report([q],'voice'),report([],'message'),report([],'email'),report([inbound],'voice','inbound'),report([outbound],'voice','outbound'),report([message],'message','inbound'),report([],'email','inbound'),states,dakso],evidence:{presenceRoster:{datos:[{agente_id:'a'},{agente_id:'b'}]},chatQueues:report([],'chat'),chatAgents:report([],'chat','inbound')},daily:[1,2,3]};
}
const run = f => helper.normalize(date,f.raw,f.daily,f.evidence);
let count = 0;
function test(name,fn){fn();count++;console.log('PASS '+name);}
test('current connector counts, seconds, nulls, and independent dimensions',()=>{
 const d=run(fixture());
 assert.equal(d.q[0][6],12125);assert.equal(d.q[0][8],120125);assert.equal(d.q[0][12],8750);
 assert.equal(d.q[0][4],null);assert.equal(d.q[0][11],null);
 assert.deepEqual(d.agents[0].slice(3),[7,3,10500,null,2]);
 assert.equal(d.agents[1][3],4);assert.equal(d.agents[1][7],null);
 assert.equal(d.agentDetail[0].handleMs,120125);assert.equal(d.agentDetail[0].answerWaitMs,8750);
 assert.equal(d.state.users,2);assert.equal(d.state.verification.exactIdMatch,true);
 assert.equal(d.state.rows[0][2][0][2],3600500);assert.equal(d.state.rows[0][2][1][2],null);
 assert.equal(d.state.consistency.withoutGeneral,1);assert.equal(d.state.consistency.withoutRouting,1);
 assert.deepEqual(d.state.consistency.routingOverInterval,['a']);
 assert.equal(d.coverage.chat,'verified-empty');
 assert.equal(d.thor.noNeed,1);assert.equal(d.thor.failed,1);
});
test('wrapped MCP data and text-only legacy responses',()=>{
 const f=fixture();f.raw=f.raw.map((r,i)=>i%2?{content:[{type:'text',text:JSON.stringify(r)}]}:{structuredContent:r,isError:false});
 assert.equal(run(f).agents[0][3],7);
});
test('reject source errors even if data exists',()=>{const f=fixture();f.raw[0]={isError:true,structuredContent:f.raw[0]};assert.throws(()=>run(f),/source report/i);});
test('preserve zero counts while nulls stay null',()=>{const f=fixture();f.raw[3].datos[0].contestadas_acd=0;f.raw[4].datos[0].llamadas_salientes=0;const d=run(f);assert.equal(d.agents[0][3],0);assert.equal(d.agents[0][7],0);assert.equal(d.agents[1][7],null);});
test('do not accept silently truncated presence despite matching self-reported count',()=>{const f=fixture();f.raw[7].datos.pop();f.raw[7].usuarios_consultados=1;assert.throws(()=>run(f),/presence coverage/i);});
test('equal presence row counts do not hide duplicate or substituted IDs',()=>{const f=fixture();f.raw[7].datos[1].agente_id='a';assert.throws(()=>run(f),/duplicate presence coverage/i);const g=fixture();g.raw[7].datos[1].agente_id='c';assert.throws(()=>run(g),/presence coverage/i);});
test('presence count alone is not independent coverage evidence',()=>{const f=fixture();delete f.evidence.presenceRoster;f.raw[7].usuarios_consultados=2;assert.throws(()=>run(f),/independently queried/i);});
test('batch provenance must reconcile IDs exactly',()=>{const f=fixture();f.raw[7].cobertura_verificada={fuente:'listar_usuarios',ids_esperados:['a','b'],lotes:[{ids_solicitados:['a','b'],ids_recibidos:['a']}]};assert.throws(()=>run(f),/presence batch/i);});
test('unexpected unit, interval, channel and direction fail closed',()=>{
 for(const [j,key,value,pattern] of [[0,'unidad_duraciones','milisegundos',/duration unit/i],[1,'fin_exclusivo','2026-12-03T00:00:00-04:00',/interval/i],[2,'canal','voice',/channel/i],[4,'direccion','inbound',/direction/i]]){const f=fixture();f.raw[j][key]=value;assert.throws(()=>run(f),pattern);}
});
test('conflicting agent top-level and metric counts are not silently chosen',()=>{const f=fixture();f.raw[3].datos[0].metricas.tAnswered={count:8,sum_s:8.75};assert.throws(()=>run(f),/count conflict/i);});
test('chat is explicitly queried, including empty-channel evidence',()=>{const f=fixture();delete f.evidence.chatAgents;assert.throws(()=>run(f),/Both chat/i);});
test('nonempty chat stays represented as its own channel',()=>{const f=fixture();f.evidence.chatQueues.datos=clone(f.raw[0].datos);f.evidence.chatAgents.datos=clone(f.raw[5].datos);const d=run(f);assert.equal(d.coverage.chat,'verified-with-records');assert.equal(d.q.at(-1)[0],'Chat');assert.equal(d.agents.at(-1)[2],'Chat');});
test('DAKSO dates, timezone and consumed-section availability are verified',()=>{
 for(const [key,value] of [['from','2026-11-01'],['to','2026-12-02'],['tz','UTC'],['days',2]]){const f=fixture();f.raw[8].data.period[key]=value;assert.throws(()=>run(f),/DAKSO interval/i);}
 const f=fixture();f.raw[8].data.sections.outcomes.status='unavailable';assert.throws(()=>run(f),/required section unavailable/i);
});
test('DAKSO partial coverage reason survives normalization',()=>{const f=fixture();f.raw[8].data.sections.volume.status='partial';f.raw[8].data.sections.volume.reason='Period boundary effect';const d=run(f);assert.equal(d.thor.source.sections.volume.status,'partial');assert.equal(d.thor.source.sections.volume.reason,'Period boundary effect');});
test('current-cutoff coverage and extraction time remain distinct from the DAKSO data cutoff',()=>{
 const f=fixture(),cutoff='2026-12-06',queriedAt='2026-12-07T10:14:00-04:00';
 for(const r of [...f.raw.slice(0,8),f.evidence.chatQueues,f.evidence.chatAgents])r.fin_exclusivo='2026-12-07T00:00:00-04:00';
 const source=f.raw[8].data,volume=source.sections.volume;
 source.period={from:'2026-12-01',to:cutoff,tz:'America/Caracas',days:6,dataAsOf:null};
 volume.status='partial';volume.reason='Cross-period conversations';
 volume.data.byDay=[1,2,3,4,5,6].map((count,i)=>({date:'2026-12-0'+(i+1),count}));
 volume.data.conversations=21;volume.data.byHour[0].count=21;volume.data.byChannel[0].count=21;
 source.sections.outcomes.status='partial';source.sections.outcomes.reason='Outcome coverage is partial';
 source.sections.quality={status:'unavailable',reason:'No quality evaluations available'};
 f.evidence.queriedAt=queriedAt;f.daily=[1,2,3,4,5,6];
 const d=helper.normalize(cutoff,f.raw,f.daily,f.evidence);
 assert.equal(d.date,cutoff);assert.equal(d.queriedAt,queriedAt);assert.equal(d.thor.source.queriedAt,queriedAt);
 assert.deepEqual(d.thor.period,source.period);assert.deepEqual(d.thor.source.period,source.period);assert.equal(d.thor.period.dataAsOf,null);
 assert.deepEqual(d.thor.coverage,{volumeStatus:'partial',outcomesStatus:'partial',reason:'Cross-period conversations Outcome coverage is partial No quality evaluations available',qualityStatus:'unavailable'});
 assert.equal(d.thor.total,21);assert.equal(d.thor.resolved,3);assert.equal(d.thor.rate,50);
 const noTimestamp=fixture(),plain=run(noTimestamp);assert.equal(plain.queriedAt,null);assert.equal(plain.thor.source.queriedAt,null);assert.equal(plain.thor.period.to,date);assert.equal(plain.thor.coverage.qualityStatus,null);
});
test('extraction metadata requires a timestamp with timezone and cannot replace a mismatched report interval',()=>{
 for(const value of ['2026-12-07','2026-12-07T10:14:00','not-a-date','2026-13-07T10:14:00Z',123]){const f=fixture();f.evidence.queriedAt=value;assert.throws(()=>run(f),/extraction timestamp/i);}
 const f=fixture();f.evidence.queriedAt='2026-12-07T14:14:00.000Z';f.raw[8].data.period.to='2026-12-06';assert.throws(()=>run(f),/DAKSO interval/i);
});
test('MTD daily total reconciliation remains strict',()=>{const f=fixture();f.raw[8].data.sections.volume.data.byDay[2].count=4;assert.throws(()=>run(f),/month\/day reconciliation/i);});
test('WhatsApp mismatch is visible and never rewritten to force balance',()=>{const f=fixture();f.daily=[1,2,4];const d=run(f);assert.equal(d.whatsappDaily,null);assert.deepEqual(d.whatsapp.observedDaily,[1,2,4]);assert.equal(d.whatsapp.total,6);assert.equal(d.whatsapp.difference,1);assert.equal(d.whatsapp.reconciled,false);assert.equal(d.whatsapp.dailyStatus,'not-reconciled');});
test('matching WhatsApp daily series is usable',()=>{const d=run(fixture());assert.deepEqual(d.whatsappDaily,[1,2,3]);assert.equal(d.whatsapp.reconciled,true);});
test('legacy millisecond schema stays compatible with independent coverage',()=>{
 const f=fixture();f.raw[0]={colas:[{nombre:'Cola de prueba',metricas:{nOffered:{count:9},tAnswered:{count:7,sum:8750},tWait:{count:9,sum:12125},tHandle:{count:8,sum:120125},oServiceLevel:{numerator:5,denominator:7}}}]};
 f.raw[3]={agentes:[{id:'a',nombre:'Agente A',metricas:{tAnswered:{count:7,sum:8750},tHandle:{count:8,sum:120125}}}]};
 const d=run(f);assert.equal(d.q[0][8],120125);assert.equal(d.agents[0][3],7);assert.equal(d.agentDetail[0].handleMs,120125);
});
test('seal is interoperable with native AES-GCM for UTF-8 JSON',()=>{
 assert.equal(helper.selfTest(),true);
 const key=crypto.randomBytes(32),iv=crypto.randomBytes(12),salt=crypto.randomBytes(16);
 const pub=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'}).publicKey.export({format:'der',type:'spki'}).toString('base64');
 const data={text:'Mensajería · prueba',missing:null,zero:0};
 const e=JSON.parse(helper.seal(data,{version:1,ephemeral:pub,salt:salt.toString('base64'),iv:iv.toString('base64'),keyHex:key.toString('hex')},pub));
 const encrypted=Buffer.from(e.ciphertext,'base64'),decipher=crypto.createDecipheriv('aes-256-gcm',key,iv);decipher.setAuthTag(encrypted.subarray(-16));
 const result=JSON.parse(Buffer.concat([decipher.update(encrypted.subarray(0,-16)),decipher.final()]).toString());assert.deepEqual(result,data);
});
console.log(count+' synthetic checks passed');
