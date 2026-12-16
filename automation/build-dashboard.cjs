'use strict';
// Synchronize only the authenticated reader. Leave the rest of the shell unchanged.
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const page = path.join(root,'index.html');
const html = fs.readFileSync(page,'utf8');
const source = fs.readFileSync(path.join(__dirname,'secure-loaders-v1.js'),'utf8');
function reader(text) {
  const start = text.indexOf('async function decryptOperationalEnvelopeV1(');
  const end = text.indexOf('async function loadIncidentFollowup(',start);
  if(start < 0 || end <= start || !text.slice(start,end).includes('async function loadExecutiveHistory(')) throw Error('Missing authenticated reader');
  return text.slice(start,end);
}
const replacement = reader(source);
if (/<\/script/i.test(replacement)) throw Error('Unsafe script boundary');
const built = html.replace(reader(html), () => replacement);
fs.writeFileSync(page, built);
const hashes = {};
for(const name of ['index.html','daily-2026-12.enc.json','tipificaciones-2026-12.enc.json','presence-daily-2026-12.enc.json','seguimiento-incidentes.enc.json','comparativa-ejecutiva-historica.enc.json','thor-genesys-days.enc.json','automation/tipifications-ui-v1.js','automation/secure-loaders-v1.js','automation/interface-update-v1.js','reincidencias-soporte.enc.json']){
  hashes[name] = crypto.createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex');
}
console.log('Dashboard SHA-256', JSON.stringify(hashes));
