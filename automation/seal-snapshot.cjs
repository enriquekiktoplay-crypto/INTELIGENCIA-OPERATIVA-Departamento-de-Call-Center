#!/usr/bin/env node
/* Encrypt an operational snapshot with the public dashboard recipient key.
 * No password or private recipient key is required. Never commit the input JSON.
 * Usage: node automation/seal-snapshot.cjs input-private.json output.enc.json [index.html]
 */
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const [input,output,index='index.html',flag,targetMonth]=process.argv.slice(2);
if((flag!==undefined||targetMonth!==undefined)&&(flag!=='--target-month'||typeof targetMonth!=='string'||process.argv.length!==7))throw Error('Use --target-month YYYY-MM after index.html');
if(!input||!output)throw new Error('Provide separate input and output paths');
const canonical=p=>fs.existsSync(p)?fs.realpathSync(p):path.join(fs.realpathSync(path.dirname(path.resolve(p))),path.basename(p));
if(canonical(input)===canonical(output)||canonical(index)===canonical(output))throw new Error('Input, output and dashboard paths must be separate');
const html=fs.readFileSync(index,'utf8');
const config=JSON.parse(html.match(/const dailyConfig65=(\{[^;]+\});/)?.[1]||'null');
if(!config?.publicKey)throw new Error('Dashboard public key not found');
const snapshot=JSON.parse(fs.readFileSync(input,'utf8'));
if(targetMonth!==undefined){
 const kind=snapshot.kind==='daily-presence'?'presence':snapshot.kind==='tipifications'?'tipifications':!snapshot.kind&&Array.isArray(snapshot.q)?'operational':null;
 require('./period-contract.cjs').assertOutput(snapshot.date??snapshot.cutoff,targetMonth,kind,output);
}
if(snapshot.equivalentCuts){
  require('./equivalent-cuts.cjs').validate(snapshot.equivalentCuts);
  if(snapshot.date!==snapshot.equivalentCuts.cutoff)throw Error('Corte comparativo incompatible');
}
if(snapshot.kind==='document-review-v1'){
 require('./secure-loaders-v1.js').validateReviewV1(snapshot);
}else if(snapshot.kind==='expense-forecast-v1'){
 const {date,month,usage,fee,total,provider,reference}=snapshot;
 if(!/^20\d\d-\d\d-\d\d$/.test(date)||month!==date.slice(0,7)||provider!=='360dialog'||!/^EPR[0-9]+$/.test(reference)||
 ![usage,fee,total].every(n=>Number.isFinite(n)&&n>=0)||Math.round(total*100)!==Math.round(usage*100)+Math.round(fee*100))throw Error('Previsión sin conciliar');
}else if(snapshot.kind==='section-coverage-v1'){
  require('./secure-loaders-v1.js').validateSectionCoverageV1(snapshot);
}else if(snapshot.kind==='support-followup-v1'){
  require('./secure-loaders-v1.js').validateSupportFollowup(snapshot);
}else if(snapshot.kind==='thor-duration-history'){
  require('./secure-loaders-v1.js').validateThorDurationHistoryV3(snapshot);
}else if(snapshot.kind==='incident-followup'){
  const validDate=value=>typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(value+'T00:00:00Z').toJSON()?.slice(0,10)===value;
  const fields=['date','type','status','title','source','update','next'];
  if(!validDate(snapshot.date)||!Array.isArray(snapshot.items)||!snapshot.items.length||
     !snapshot.items.every(row=>row && fields.every(k=>typeof row[k]==='string' && row[k].trim()) &&
       validDate(row.date) && row.date<=snapshot.date && ['Incidente','Proyecto'].includes(row.type)))throw Error('Seguimiento de incidentes inválido');
}else if(snapshot.kind==='executive-history'){
  require('./secure-loaders-v1.js').validateExecutiveHistory(snapshot);
}else if(snapshot.kind==='thor-genesys-days'){
  require('./secure-loaders-v1.js').validateThorGenesysDays(snapshot);
}else if(snapshot.kind==='equivalent-cuts'){
  require('./equivalent-cuts.cjs').validate(snapshot);
}else if(snapshot.kind==='daily-presence'){
  require('./daily-presence.cjs').validate(snapshot,targetMonth??'2026-12');
}else if(snapshot.kind==='tipifications'){
  require('./tipifications-data-v1.js').validateTipificationsV1(snapshot,undefined,targetMonth);
}else if((targetMonth===undefined&&!/^2026-12-(0[1-9]|[12][0-9]|3[01])$/.test(snapshot.date))||!Array.isArray(snapshot.q)||!Array.isArray(snapshot.agents)||!snapshot.thor)throw new Error('Invalid snapshot');
const recipient=crypto.createPublicKey({key:Buffer.from(config.publicKey,'base64'),type:'spki',format:'der'});
if(recipient.asymmetricKeyType!=='ec'||recipient.asymmetricKeyDetails?.namedCurve!=='prime256v1')throw new Error('Dashboard recipient must use ECDH P-256');
const ephemeral=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const shared=crypto.diffieHellman({privateKey:ephemeral.privateKey,publicKey:recipient});
const salt=crypto.randomBytes(16),iv=crypto.randomBytes(12);
const key=Buffer.from(crypto.hkdfSync('sha256',shared,salt,Buffer.from('thundernet-operational-v1'),32));
const cipher=crypto.createCipheriv('aes-256-gcm',key,iv);
// These archives use the authenticated reader with gzip support.
const json=Buffer.from(JSON.stringify(snapshot),'utf8');
const payload=snapshot.kind==='document-review-v1' || snapshot.kind==='section-coverage-v1' || snapshot.kind==='executive-history' || snapshot.kind==='tipifications' && (targetMonth!==undefined||snapshot.date.startsWith('2026-12-'))
  ? require('node:zlib').gzipSync(json,{level:9}) : json;
const ciphertext=Buffer.concat([cipher.update(payload),cipher.final(),cipher.getAuthTag()]);
const envelope={version:1,publicKey:config.publicKey,ephemeral:ephemeral.publicKey.export({type:'spki',format:'der'}).toString('base64'),salt:salt.toString('base64'),iv:iv.toString('base64'),ciphertext:ciphertext.toString('base64')};
shared.fill(0);key.fill(0);
fs.writeFileSync(output,JSON.stringify(envelope)+'\n',{mode:0o644});
console.log(JSON.stringify({output,date:snapshot.date??snapshot.cutoff,bytes:fs.statSync(output).size,sha256:crypto.createHash('sha256').update(fs.readFileSync(output)).digest('hex')}));
