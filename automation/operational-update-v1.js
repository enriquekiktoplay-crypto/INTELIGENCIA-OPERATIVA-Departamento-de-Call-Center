/* Thundernet operational snapshot v1. Public helper: no company data or secret keys.
 * Run only after pinning the reviewed Git blob SHA. No network or side effects.
 * ECDH P-256 + HKDF-SHA256 session key must be generated with a CSPRNG
 * in native cryptography, never Math.random. Every key/IV is single-use.
 */
function hex(s){if(!/^[a-f0-9]+$/i.test(s)||s.length%2)throw Error("Invalid hex");return Uint8Array.from(s.match(/../g).map(x=>parseInt(x,16)))}
const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function b64dec(s){if(!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(s))throw Error("Invalid base64");let p=0,k=0,o=[];for(const x of s){if(x==="=")break;p=(p<<6)|alphabet.indexOf(x);k+=6;if(k>=8){k-=8;o.push((p>>k)&255)}}return Uint8Array.from(o)}
function b64enc(a){let o="";for(let i=0;i<a.length;i+=3){let x=(a[i]<<16)|((a[i+1]||0)<<8)|(a[i+2]||0);o+=alphabet[(x>>18)&63]+alphabet[(x>>12)&63]+(i+1<a.length?alphabet[(x>>6)&63]:"=")+(i+2<a.length?alphabet[x&63]:"=")}return o}
function utf8(s){const o=[];for(const c of s){let x=c.codePointAt(0);if(x<128)o.push(x);else if(x<2048)o.push(192|(x>>6),128|(x&63));else if(x<65536)o.push(224|(x>>12),128|((x>>6)&63),128|(x&63));else o.push(240|(x>>18),128|((x>>12)&63),128|((x>>6)&63),128|(x&63))}return Uint8Array.from(o)}
function aesGcm(key,iv,plain){
 const mul=(a,b)=>{let r=0;for(let i=0;i<8;i++){if(b&1)r^=a;a=((a<<1)^((a&128)?0x11b:0))&255;b>>=1;}return r};
 const rot=(x,n)=>((x<<n)|(x>>(8-n)))&255;
 const sb=Uint8Array.from({length:256},(_,x)=>{let y=1;if(x===0)y=0;else{let a=x,n=254;while(n){if(n&1)y=mul(y,a);a=mul(a,a);n>>=1}}return y^rot(y,1)^rot(y,2)^rot(y,3)^rot(y,4)^99});
 if(key.length!==32||iv.length!==12)throw Error("AES-256-GCM key/iv length");
 const ks=new Uint8Array(240);ks.set(key);let j=32,rc=1;while(j<240){let t=Array.from(ks.slice(j-4,j));if(j%32===0){t=[sb[t[1]]^rc,sb[t[2]],sb[t[3]],sb[t[0]]];rc=mul(rc,2)}else if(j%32===16)t=t.map(x=>sb[x]);for(let a=0;a<4;a++){ks[j]=ks[j-32]^t[a];j++}}
 function block(v){let s=Uint8Array.from(v);for(let a=0;a<16;a++)s[a]^=ks[a];for(let round=1;round<=14;round++){s=s.map(x=>sb[x]);let q=s.slice();for(let c=0;c<4;c++)for(let r=0;r<4;r++)s[4*c+r]=q[4*((c+r)%4)+r];if(round!==14){for(let c=0;c<4;c++){let a=s.slice(c*4,c*4+4),z=a[0]^a[1]^a[2]^a[3];for(let r=0;r<4;r++)s[c*4+r]=a[r]^z^mul(a[r]^a[(r+1)%4],2)}}for(let a=0;a<16;a++)s[a]^=ks[round*16+a]}return s}
 const bi=x=>x.reduce((n,b)=>(n<<8n)|BigInt(b),0n);
 const H=bi(block(new Uint8Array(16))),R=0xe1000000000000000000000000000000n;function gm(x,y){let v=y,z=0n;for(let a=127;a>=0;a--){if((x>>BigInt(a))&1n)z^=v;v=(v>>1n)^((v&1n)?R:0n)}return z}
 const ctr=new Uint8Array(16);ctr.set(iv);ctr[15]=1;const mask=bi(block(ctr));let y=0n;const out=new Uint8Array(plain.length+16);
 for(let a=0;a<plain.length;a+=16){for(let n=15;n>=12;n--){ctr[n]++;if(ctr[n]!==0)break}const e=block(ctr),p=new Uint8Array(16);for(let n=0;n<16&&a+n<plain.length;n++)p[n]=out[a+n]=plain[a+n]^e[n];y=gm(y^bi(p),H)}
 y=gm(y^BigInt(plain.length*8),H)^mask;for(let n=15;n>=0;n--){out[plain.length+n]=Number(y&255n);y>>=8n}return out
}
function selfTest(){
 const expected="4703d418c1e0c41c85489d80bde4766293c79527e46e496b207eff9e01741ead21318cdf8be434bf5c8d55c6a4aa0617de618077ccdec77fed49b3b0f9c57e6504";
 const actual=Array.from(aesGcm(Uint8Array.from({length:32},(_,i)=>i),Uint8Array.from({length:12},(_,i)=>i),Uint8Array.from({length:49},(_,i)=>i)),x=>x.toString(16).padStart(2,"0")).join("");
 if(actual!==expected)throw Error("Native AES-GCM cross-check vector failed");return true
}
function parse(r){return typeof r?.text==="string"?JSON.parse(r.text):r}
function adaptGenesys(input,j){
 const a=input?.structuredContent??input;
 if(!Array.isArray(a?.datos))return a;
 if(a.unidad_duraciones!=="segundos")throw Error("Unexpected Genesys duration unit");
 const ms=x=>Number.isFinite(x)?Math.round(x*1000):null;
 const metrics=r=>{const m=Object.fromEntries(Object.entries(r.metricas??{}).map(([k,v])=>[k,{...v,sum:ms(v.sum_s)}]));if(Number.isFinite(r.llamadas_salientes))m.nOutbound={count:r.llamadas_salientes};return m};
 if(j<3)return {...a,colas:a.datos.map(r=>({nombre:r.cola,metricas:metrics(r)}))};
 if(j<7)return {...a,agentes:a.datos.map(r=>({id:r.agente_id,nombre:r.agente,metricas:metrics(r)}))};
 // Coverage must be checked against an independently obtained expected user count.
 if(!Number.isInteger(a.usuarios_consultados))throw Error("Genesys presence requires independently verified expected user count");
 return {...a,agentes:a.datos.map(r=>({id:r.agente_id,nombre:r.agente,estados:[...r.presencia_general.map(e=>({tipo:"tSystemPresence",estado:e.estado,milisegundos:ms(e.duracion_s)})),...r.estado_enrutamiento.map(e=>({tipo:"tAgentRoutingStatus",estado:e.estado,milisegundos:ms(e.duracion_s)}))]}))};
}
function normalize(date,raw,whatsappDaily){
 if(!/^2026-12-(0[1-9]|[12][0-9]|3[01])$/.test(date))throw Error("Unsupported month; never overwrite December with another month");
 const z=raw.map((r,j)=>j<8?adaptGenesys(parse(r),j):parse(r)),day=Number(date.slice(8)),label=["Voz","Mensajería","Correo"];
 const n=x=>Number.isFinite(x)?x:null,m=(x,k,p="count")=>n(x?.metricas?.[k]?.[p]);
 if(z.length!==9)throw Error("Required reports: three queue channels, voice inbound/outbound, message and email agent reports, presence, Dakso");
 const q=z.slice(0,3).flatMap((a,j)=>{if(!Array.isArray(a.colas)||!a.colas.length)throw Error("Missing queues "+label[j]);return a.colas.map(r=>[label[j],r.nombre,m(r,"nOffered"),m(r,"tAnswered"),m(r,"tAbandon"),m(r,"tWait"),m(r,"tWait","sum"),m(r,"tHandle"),m(r,"tHandle","sum"),m(r,"oServiceLevel","numerator"),m(r,"oServiceLevel","denominator"),m(r,"nTransferred"),m(r,"tAnswered","sum"),m(r,"tAnswered")])});
 for(const j of [3,4,5,6,7])if(!Array.isArray(z[j].agentes)||!z[j].agentes.length)throw Error("Missing agent data "+j);
 const voice=new Map();for(const [j,out] of [[3,false],[4,true]])for(const a of z[j].agentes){if(!voice.has(a.id))voice.set(a.id,[a.id,a.nombre,"Voz",null,null,null,null,null]);const r=voice.get(a.id);if(out){r[4]=m(a,"tHandle");r[5]=m(a,"tHandle","sum");r[7]=m(a,"nOutbound")}else{r[3]=m(a,"tAnswered")}const tr=m(a,"nTransferred");if(tr!==null)r[6]=(r[6]??0)+tr}
 const agents=[...voice.values(),...z.slice(5,7).flatMap((a,j)=>a.agentes.map(r=>[r.id,r.nombre,label[j+1],m(r,"tAnswered"),m(r,"tHandle"),m(r,"tHandle","sum"),m(r,"nTransferred"),m(r,"nOutbound")]))];
 const names={OFFLINE:"Desconectado",AVAILABLE:"Disponible",ON_QUEUE:"En la cola",AWAY:"Ausente",BUSY:"Ocupado",MEAL:"Comida",BREAK:"Descanso",TRAINING:"Capacitación",MEETING:"Reunión",IDLE:"En espera",INTERACTING:"Interactuando",NOT_RESPONDING:"No responde",OFF_QUEUE:"Fuera de cola",COMMUNICATING:"Comunicando"};
 const state={users:z[7].usuarios_consultados,rows:z[7].agentes.map(a=>[a.id,a.nombre,a.estados.filter(e=>["tSystemPresence","tAgentRoutingStatus"].includes(e.tipo)&&Number.isFinite(e.milisegundos)).map(e=>[e.tipo==="tSystemPresence"?"P":"R",names[e.estado]??e.estado,e.milisegundos])]),coverage:"Presencia general y enrutamiento; no se asignan nombres a UUID de presencias personalizadas."};
 if(state.rows.length!==state.users)throw Error("Incomplete presence coverage");
 const sec=z[8].data.sections,v=sec.volume.data,o=sec.outcomes.data,c=sec.cost.data,cust=sec.customers.data,dim=sec.dimensions.data;
 const pair=(a,k)=>Array.isArray(a)?a.map(r=>[r[k],r.count]):[];
 const thor={total:v.conversations,resolved:o.resolvedByVirtualAgent,transferred:o.transferred,abandoned:o.abandoned,failed:o.failedByVirtualAgent??o.failed??null,resolvedConfirmed:o.resolvedConfirmed??null,resolvedUnconfirmed:o.resolvedUnconfirmed??null,noNeed:o.noNeed??null,outcomesTotal:o.outcomesTotal??null,methodSince:o.methodSince??null,methodNote:o.methodNote??null,rate:o.autoResolutionPct,messages:v.messages,credit:c.totalCredits,recontacts:cust.recontactAfterVirtualAgent,preview:v.previewConversations,hour:v.byHour.map(r=>[String(r.hour).padStart(2,"0")+":00",r.count]),cities:pair(dim?.city?.top,"value"),cityCoverage:n(dim?.city?.coveragePct),motives:pair(dim?.support_item?.top,"value"),transfers:pair(o.transfersByDestination,"destination"),days:v.byDay.map(r=>r.count),complete:day===31};
 if(v.byDay.length!==day||v.byDay.some((r,i)=>r.date!=="2026-12-"+String(i+1).padStart(2,"0")||!Number.isFinite(r.count))||thor.days.reduce((a,b)=>a+b,0)!==thor.total)throw Error("Dakso month/day reconciliation failed");
 if(!Array.isArray(whatsappDaily)||whatsappDaily.length!==day||whatsappDaily.some(x=>!Number.isFinite(x)||x<0)||whatsappDaily.reduce((a,b)=>a+b,0)!==v.byChannel.find(x=>x.channel==="whatsapp_genesys")?.count)throw Error("WhatsApp daily/monthly reconciliation failed");
 return {date,q,agents,state,thor,whatsappDaily,coverage:{queues:"month-to-date",agent:"month-to-date",states:"general and routing; custom presence omitted",thor:"month-to-date; daily WhatsApp from same-date report",chat:"Separate chat coverage must be verified before publishing",finance:"unchanged"}}
}
function seal(data,session,publicKey){
 selfTest();
 const {version,ephemeral,salt,iv,keyHex}=session;
 if(version!==1||b64dec(salt).length!==16||b64dec(iv).length!==12||b64dec(ephemeral).length<80||b64dec(publicKey).length<80)throw Error("Invalid session");
 const plain=utf8(JSON.stringify(data));const encrypted=aesGcm(hex(keyHex),b64dec(iv),plain);
 if(encrypted.length!==plain.length+16)throw Error("Invalid ciphertext size");
 return JSON.stringify({version,publicKey,ephemeral,salt,iv,ciphertext:b64enc(encrypted)})
}
return {normalize,seal,selfTest};