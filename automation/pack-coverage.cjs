'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),reader=path.join(__dirname,'secure-loaders-v1.js');
const input=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const data=require('./coverage.cjs').build(input);
require('./secure-loaders-v1.js').validateSectionCoverageV1(data);
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'tn-series-'));
try{
 const src=path.join(dir,'raw.json'),dest=path.join(dir,'sealed.json');
 fs.writeFileSync(src,JSON.stringify(data),{mode:0o600});
 require('node:child_process').execFileSync(process.execPath,[path.join(__dirname,'seal-snapshot.cjs'),src,dest,path.join(root,'index.html')]);
 const line=fs.readFileSync(dest,'utf8').trim(),env=JSON.parse(line);
 assert(env.version===1&&env.ciphertext.length>32&&env.publicKey);
 const code=fs.readFileSync(reader,'utf8'),re=/^const sectionEnvelopeV1=(?:null|\{[^\n]+\});$/gm;
 assert.equal(code.match(re)?.length,1);
 fs.writeFileSync(reader,code.replace(re,()=> 'const sectionEnvelopeV1='+line+';'));
}finally{fs.rmSync(dir,{recursive:true,force:true})}
