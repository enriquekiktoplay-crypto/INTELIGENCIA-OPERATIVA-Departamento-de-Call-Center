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
const replaceSpan=(startMarker,endMarker,replacement)=>{
  const start=html.indexOf(startMarker);
  const end=html.indexOf(endMarker,start);
  if(start<0||end<0||end<=start||html.indexOf(startMarker,start+1)>=0)throw Error('Missing or duplicate synchronization anchor: '+startMarker);
  html=html.slice(0,start)+replacement+html.slice(end);
};
const marker='/* Tipifications validation module V1. */';
const revisionMarker='/* Authenticated revision loader.';
const data=read('tipifications-data-v1.js');
replaceSpan(marker,revisionMarker,marker+'\n'+data+'\n');
const revisionSource=read('load-update-v2.js');
const loaderStartMarker='async function loadRevisionV2(key) {';
const viewStartMarker='function patchRevisionV2(';
const loaderBegin=revisionSource.indexOf(loaderStartMarker);
const viewBegin=revisionSource.indexOf(viewStartMarker,loaderBegin);
if(loaderBegin<0||viewBegin<=loaderBegin)throw Error('Source revision functions missing');
const revisionLoader=revisionSource.slice(loaderBegin,viewBegin);
const revisionPatch=revisionSource.slice(viewBegin);
replaceSpan(loaderStartMarker,'const dutyEnvelopeV1=',revisionLoader);
replaceSpan(viewStartMarker,"document.getElementById('login').onsubmit",revisionPatch);
const original='await loadDaily65(key);await loadClose48(key);';
const updated='await loadDaily65(key);await loadTipificationsV1(key);await loadClose48(key);';
if(html.includes(original))html=html.replace(original,updated);
else if(!html.includes(updated))throw Error('Login loader sequence not found');
const release=JSON.parse(fs.readFileSync(path.join(root,'release.json'),'utf8'));
html=html.replace(/V1\.\d+\.\d+ · 07 DIC 2026/g,'V'+release.version+' · 07 DIC 2026');
fs.writeFileSync(file,html);
console.log('Public client modules synchronized. Encrypted payloads and keys preserved.');
