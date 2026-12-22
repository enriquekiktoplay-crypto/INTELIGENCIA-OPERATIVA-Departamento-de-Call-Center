#!/usr/bin/env node
'use strict';
// Reference implementation for the internal container. Do not deploy without
// mapping its paths and existing container workflow. No fixed file-count limit.
const fs=require('node:fs');
const fsp=fs.promises;
const crypto=require('node:crypto');
const path=require('node:path');
const {randomUUID}=crypto;
const root=path.resolve(process.env.TN_SYNC_ROOT||'/srv/thundernet-dashboard');
const manifestPath=path.resolve(process.env.TN_SYNC_MANIFEST||path.join(root,'referencia.json'));
const repo=process.env.TN_SYNC_REPO||'enriquekiktoplay-crypto/INTELIGENCIA-OPERATIVA-Departamento-de-Call-Center';
const actual=path.join(root,'actual');
const releases=path.join(root,'releases');
const required=['automation/secure-loaders-v1.js','thor-duration-history.enc.json','esmt-2026-11.enc.json'];
function die(message){throw new Error(message);}
function selectFiles(manifest) {
  const files=Array.isArray(manifest)?manifest:Array.isArray(manifest.files)?manifest.files:manifest.archivos;
  if(!Array.isArray(files)||files.length===0)die('Unsupported reference.json schema: expected files or archivos array');
  const seen=new Set();
  return files.map(entry=>{
    const filename=typeof entry==='string'?entry:entry.path||entry.ruta||entry.name;
    const expected=entry.sha256||entry.hash||entry.SHA256;
    if(typeof filename!=='string'||!filename||filename.startsWith('/')||filename.split('/').some(s=>s==='.'||s==='..'||!s)||
       !/^[a-zA-Z0-9_.() -]+(?:\/[a-zA-Z0-9_.() -]+)*$/.test(filename))die('Unsafe manifest path');
    if(seen.has(filename))die('Duplicate file in manifest: '+filename);
    seen.add(filename);
    if(!/^[a-f0-9]{64}$/i.test(expected||''))die('SHA-256 missing for '+filename);
    return {path:filename,sha256:expected.toLowerCase()};
  });
}
async function main(){
  const manifest=JSON.parse(await fsp.readFile(manifestPath,'utf8'));
  const entries=selectFiles(manifest);
  for(const name of required)if(!entries.some(e=>e.path===name))die('Required file missing from manifest: '+name);
  const revision=process.env.TN_SYNC_SHA||manifest.revision||manifest.commit||manifest.sha;
  if(!/^[0-9a-f]{40}$/i.test(revision||''))die('Set TN_SYNC_SHA to the reviewed 40-character Git commit');
  if(!/^[\w.-]+\/[\w.-]+$/.test(repo))die('Invalid repository');
  await fsp.mkdir(releases,{recursive:true});
  const finalDir=path.join(releases,revision);
  const stage=path.join(releases,'.staging-'+randomUUID());
  const nextLink=path.join(root,'.actual-next-'+randomUUID());
  let createdStage=false;
  try {
    await fsp.mkdir(stage);createdStage=true;
    for(const e of entries){
      const url='https://raw.githubusercontent.com/'+repo+'/'+revision+'/'+e.path.split('/').map(encodeURIComponent).join('/');
      const response=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000)});
      if(!response.ok)die('HTTP '+response.status+' for '+e.path);
      const len=Number(response.headers.get('content-length')||0);
      if(len>30000000)die('File too large: '+e.path);
      const bytes=Buffer.from(await response.arrayBuffer());
      if(bytes.length>30000000)die('File too large: '+e.path);
      const checksum=crypto.createHash('sha256').update(bytes).digest('hex');
      if(checksum!==e.sha256)die('SHA-256 mismatch for '+e.path);
      const dest=path.join(stage,e.path);
      await fsp.mkdir(path.dirname(dest),{recursive:true});
      await fsp.writeFile(dest,bytes,{flag:'wx',mode:0o644});
    }
    // Reuse the existing internal content/encryption validator through an adapter.
    // SHA-256 alone cannot replace the pre-existing validar.cjs checks.
    const adapter=process.env.TN_SYNC_VALIDATOR;
    if(!adapter||!path.isAbsolute(adapter))die('TN_SYNC_VALIDATOR absolute path is required; do not bypass the existing validator');
    const validate=require(adapter);
    if(typeof validate!=='function')die('TN_SYNC_VALIDATOR must export an async validator function');
    await validate({stage,files:entries,revision});
    // Publish only after every file is present and verified. Never mutate actual in place.
    try {await fsp.rename(stage,finalDir);createdStage=false;}
    catch(err){if(err.code!=='EEXIST'&&err.code!=='ENOTEMPTY')throw err;
      // An existing release must also be validated; never trust cached files blindly.
      for(const e of entries){
        const dest=path.join(finalDir,e.path);
        const stat=await fsp.lstat(dest);
        if(!stat.isFile()||stat.isSymbolicLink())die('Existing release has an unsafe file: '+e.path);
        const actualHash=crypto.createHash('sha256').update(await fsp.readFile(dest)).digest('hex');
        if(actualHash!==e.sha256)die('Existing release checksum mismatch: '+e.path);
      }
      await fsp.rm(stage,{recursive:true,force:true});createdStage=false;}
    const existing=await fsp.lstat(actual).catch(e=>e.code==='ENOENT'?null:Promise.reject(e));
    if(existing&&!existing.isSymbolicLink())die('actual must be a symlink: migrate the existing directory in a controlled maintenance window');
    await fsp.symlink(path.relative(root,finalDir),nextLink,'dir');
    await fsp.rename(nextLink,actual); // POSIX atomic symlink switch.
    process.stdout.write(JSON.stringify({status:'ok',revision,verified:entries.length})+'\n');
  }finally{
    await fsp.rm(nextLink,{force:true}).catch(()=>{});
    if(createdStage)await fsp.rm(stage,{recursive:true,force:true}).catch(()=>{});
  }
}
if(require.main===module)main().catch(err=>{console.error('Sync blocked:',err.message);process.exitCode=1;});
module.exports={selectFiles};
