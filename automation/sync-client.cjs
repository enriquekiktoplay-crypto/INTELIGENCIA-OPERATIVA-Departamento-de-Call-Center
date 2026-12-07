#!/usr/bin/env node
/* Synchronize public loader/validation code embedded in the encrypted dashboard shell. */
'use strict';
const fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),file=path.join(root,'index.html');
let html=fs.readFileSync(file,'utf8');
const read=name=>{
  const source=fs.readFileSync(path.join(__dirname,name),'utf8').trimEnd();
  if(source.toLowerCase().includes(String.fromCharCode(60)+'/script'))throw Error('Unsafe script terminator in '+name);
  return source;
};
const loaderStart=html.indexOf('/* Authenticated loaders.');
const oldLoaderStart=loaderStart>=0?loaderStart:html.indexOf('let daily65=null;');
const loaderEnd=html.indexOf('\nasync function patchDec49',oldLoaderStart);
if(oldLoaderStart<0||loaderEnd<=oldLoaderStart)throw Error('Daily loader anchors not found');
html=html.slice(0,oldLoaderStart)+read('secure-loaders-v1.js')+'\n'+html.slice(loaderEnd);
const marker='/* Tipifications validation module V1. */';
const dataStart=html.indexOf(marker);
const revisionStart=dataStart>=0?dataStart:html.indexOf('/* Authenticated revision loader.');
const revisionEnd=html.indexOf("document.getElementById('login').onsubmit",revisionStart);
if(revisionStart<0||revisionEnd<=revisionStart)throw Error('Revision loader anchors not found');
html=html.slice(0,revisionStart)+marker+'\n'+read('tipifications-data-v1.js')+'\n'+read('load-update-v2.js')+'\n'+html.slice(revisionEnd);
const original='await loadDaily65(key);await loadClose48(key);';
const updated='await loadDaily65(key);await loadTipificationsV1(key);await loadClose48(key);';
if(html.includes(original))html=html.replace(original,updated);
else if(!html.includes(updated))throw Error('Login loader sequence not found');
const release=JSON.parse(fs.readFileSync(path.join(root,'release.json'),'utf8'));
html=html.replace(/V1\.(?:48|49|50)\.0 · 07 DIC 2026 · (?:Interfaz actualizada|Tipificaciones Thor y Genesys|Tipificaciones noviembre y diciembre)/g,'V'+release.version+' · 07 DIC 2026 · Tipificaciones noviembre y diciembre');
fs.writeFileSync(file,html);
console.log('Public client modules synchronized. Encrypted payloads and keys preserved.');
