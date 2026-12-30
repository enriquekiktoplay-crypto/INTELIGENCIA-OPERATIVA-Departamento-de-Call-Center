'use strict';
// Synchronize only the authenticated reader. Leave the rest of the shell unchanged.
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const page = path.join(root,'index.html');
const html = fs.readFileSync(page,'utf8');
// Both feeds are independently sealed. Keep the existing distribution path.
const followupFile = path.join(root, 'seguimiento-incidentes.enc.json');
const incident = JSON.parse(fs.readFileSync(followupFile, 'utf8'));
const support = JSON.parse(fs.readFileSync(path.join(root, 'reincidencias-soporte.enc.json'), 'utf8'));
const recipient = JSON.parse(html.match(/const dailyConfig65=(\{[^;]+\});/)[1]).publicKey;
function verifySeal(e) {
  const valid = (s,n) => typeof s==='string' && /^[A-Za-z0-9+/]+=*$/.test(s) &&
    (n ? Buffer.from(s,'base64').length===n : Buffer.from(s,'base64').length>16);
  if (!e || Object.keys(e).sort().join(',')!=='ciphertext,ephemeral,iv,publicKey,salt,version' ||
      e.version!==1 || e.publicKey!==recipient || !valid(e.ephemeral,91) || !valid(e.iv,12) ||
      !valid(e.salt,16) || !valid(e.ciphertext)) throw Error('Invalid encrypted follow-up');
}
const {supportFollowup:previous, ...original} = incident;
verifySeal(original);
verifySeal(support);
verifySeal(JSON.parse(fs.readFileSync(path.join(root,'thor-duration-history.enc.json'),'utf8')));
if (JSON.stringify(previous)!==JSON.stringify(support)) {
  if (!process.argv.includes('--pack-followups')) throw Error('Run --pack-followups to sync the encrypted support summary');
  fs.writeFileSync(followupFile,JSON.stringify({...original,supportFollowup:support})+'\n');
}
if (process.argv.includes('--pack-followups')) {
  console.log('Encrypted follow-ups ready');
  process.exit(0);
}
const source = fs.readFileSync(path.join(__dirname,'secure-loaders-v1.js'),'utf8');
function reader(text) {
  const start = text.indexOf('async function decryptOperationalEnvelopeV1(');
  const end = text.indexOf('async function loadIncidentFollowup(',start);
  if(start < 0 || end <= start || !text.slice(start,end).includes('async function loadExecutiveHistory(')) throw Error('Missing authenticated reader');
  return text.slice(start,end);
}
const periods=fs.readdirSync(root).map(k=>/^daily-(20\d\d-(?:0[1-9]|1[0-2]))\.enc\.json$/.exec(k)?.[1]).filter(k=>k&&k>'2026-12').sort();
const files=[];
for(const month of periods)for(const prefix of ['daily','tipificaciones','presence-daily']){
 const name=prefix+'-'+month+'.enc.json';
 verifySeal(JSON.parse(fs.readFileSync(path.join(root,name),'utf8')));files.push(name);
}
const replacement = reader(source).replace('const activePeriodV1=null;',()=> 'const activePeriodV1='+JSON.stringify(periods.at(-1)||null)+';');
if (/<\/script/i.test(replacement)) throw Error('Unsafe script boundary');
const built = html.replace(reader(html), () => replacement);
fs.writeFileSync(page, built);
const hashes = {};
for(const name of ['index.html','daily-2026-12.enc.json','tipificaciones-2026-12.enc.json','presence-daily-2026-12.enc.json','seguimiento-incidentes.enc.json','comparativa-ejecutiva-historica.enc.json','thor-genesys-days.enc.json','automation/tipifications-ui-v1.js','automation/secure-loaders-v1.js','automation/interface-update-v1.js','reincidencias-soporte.enc.json']){
  hashes[name] = crypto.createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex');
}
for(const name of [...files,'thor-duration-history.enc.json','automation/intelligence-v3.js','automation/period-contract.cjs'])hashes[name]=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex');
console.log('Dashboard SHA-256', JSON.stringify(hashes));
const testFiles=fs.readdirSync(path.join(root,'tests')).filter(n=>/\.test\.(?:cjs|js)$/.test(n)).map(n=>path.join(root,'tests',n));
require('node:child_process').execFileSync(process.execPath,['--test',...testFiles],{cwd:root,stdio:'inherit'});
