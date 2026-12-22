#!/usr/bin/env node
'use strict';
// Preserve the existing manifest. The real referencia.json is internal-only.
const fs=require('node:fs');
const [input,output]=process.argv.slice(2);
if(!input||!output||input===output)throw Error('Usage: node patch-manifest.cjs referencia.json referencia.next.json');
const document=JSON.parse(fs.readFileSync(input,'utf8'));
const entries=Array.isArray(document)?document:Array.isArray(document.files)?document.files:document.archivos;
if(!Array.isArray(entries)||entries.length===0)throw Error('Unsupported manifest schema');
const name=x=>typeof x==='string'?x:x?.path||x?.ruta||x?.name;
for(const must of ['automation/secure-loaders-v1.js','thor-duration-history.enc.json'])
  if(!entries.some(x=>name(x)===must))throw Error('Required manifest entry missing: '+must);
const target='esmt-2026-11.enc.json';
const sha256='c24e57cbbd7c21cf3997c7c13f7b65f123c5aa1f0f98e4643776ba623cd8b526';
let found=entries.find(x=>name(x)===target);
if(found){
  if(typeof found==='string')throw Error('Cannot attach SHA-256 to a string-only entry');
  if('sha256' in found)found.sha256=sha256;
  else if('hash' in found)found.hash=sha256;
  else if('SHA256' in found)found.SHA256=sha256;
  else found.sha256=sha256;
}else{
  const example=entries.find(x=>typeof x==='object');
  if(!example)throw Error('Object entries with SHA-256 are required');
  const entry={};
  if('ruta' in example)entry.ruta=target;
  else if('name' in example && !('path' in example))entry.name=target;
  else entry.path=target;
  if('hash' in example)entry.hash=sha256;
  else if('SHA256' in example)entry.SHA256=sha256;
  else entry.sha256=sha256;
  entries.push(entry);
}
fs.writeFileSync(output,JSON.stringify(document,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({files:entries.length,esmt:target,sha256,kept:['automation/secure-loaders-v1.js','thor-duration-history.enc.json']}));
