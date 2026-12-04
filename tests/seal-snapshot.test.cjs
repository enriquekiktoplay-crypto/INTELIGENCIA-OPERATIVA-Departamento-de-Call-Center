'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
const cli=path.resolve(__dirname,'../automation/seal-snapshot.cjs');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'thundernet-seal-test-'));
const input=path.join(dir,'input.json'),index=path.join(dir,'index.html'),output=path.join(dir,'snapshot.enc.json');
const recipient=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const publicKey=recipient.publicKey.export({format:'der',type:'spki'}).toString('base64');
const snapshot={date:'2026-12-03',q:[],agents:[],thor:{test:'Mensajería · confidencial'},missing:null,zero:0};
fs.writeFileSync(input,JSON.stringify(snapshot));fs.writeFileSync(index,'<script>const dailyConfig65='+JSON.stringify({publicKey})+';</script>');
const invoke=(i=input,o=output,h=index)=>spawnSync(process.execPath,[cli,i,o,h],{encoding:'utf8'});
function decrypt(envelope,privateKey=recipient.privateKey){
 const ephemeral=crypto.createPublicKey({key:Buffer.from(envelope.ephemeral,'base64'),format:'der',type:'spki'});
 const shared=crypto.diffieHellman({privateKey,publicKey:ephemeral});
 const key=Buffer.from(crypto.hkdfSync('sha256',shared,Buffer.from(envelope.salt,'base64'),Buffer.from('thundernet-operational-v1'),32));
 const c=Buffer.from(envelope.ciphertext,'base64'),d=crypto.createDecipheriv('aes-256-gcm',key,Buffer.from(envelope.iv,'base64'));
 d.setAuthTag(c.subarray(-16));return JSON.parse(Buffer.concat([d.update(c.subarray(0,-16)),d.final()]).toString());
}
async function main(){
 let checks=0;const pass=label=>{checks++;console.log('PASS '+label)};
 assert.equal(invoke().status,0);const first=JSON.parse(fs.readFileSync(output,'utf8'));assert.deepEqual(decrypt(first),snapshot);pass('native ECDH/HKDF/AES-GCM roundtrip with Unicode, null and zero');
 assert.deepEqual(Object.keys(first).sort(),['version','publicKey','ephemeral','salt','iv','ciphertext'].sort());assert.equal(first.version,1);assert.equal(first.publicKey,publicKey);assert.equal(Buffer.from(first.salt,'base64').length,16);assert.equal(Buffer.from(first.iv,'base64').length,12);pass('envelope shape and recipient binding');
 assert.equal(invoke().status,0);const second=JSON.parse(fs.readFileSync(output,'utf8'));assert.notEqual(first.ephemeral,second.ephemeral);assert.notEqual(first.salt,second.salt);assert.notEqual(first.iv,second.iv);assert.notEqual(first.ciphertext,second.ciphertext);pass('fresh ephemeral key, salt and IV on each seal');
 const tampered={...first};const corrupted=Buffer.from(tampered.ciphertext,'base64');corrupted[0]^=1;tampered.ciphertext=corrupted.toString('base64');assert.throws(()=>decrypt(tampered));assert.throws(()=>decrypt(first,crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey));pass('tampering and a different recipient key fail authentication');
 const subtle=crypto.webcrypto.subtle;
 const privateKey=await subtle.importKey('pkcs8',recipient.privateKey.export({format:'der',type:'pkcs8'}),{name:'ECDH',namedCurve:'P-256'},false,['deriveBits']);
 const ephemeral=await subtle.importKey('spki',Buffer.from(first.ephemeral,'base64'),{name:'ECDH',namedCurve:'P-256'},false,[]);
 const bits=await subtle.deriveBits({name:'ECDH',public:ephemeral},privateKey,256),hkdf=await subtle.importKey('raw',bits,'HKDF',false,['deriveKey']);
 const aes=await subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:Buffer.from(first.salt,'base64'),info:Buffer.from('thundernet-operational-v1')},hkdf,{name:'AES-GCM',length:256},false,['decrypt']);
 const plain=await subtle.decrypt({name:'AES-GCM',iv:Buffer.from(first.iv,'base64')},aes,Buffer.from(first.ciphertext,'base64'));assert.deepEqual(JSON.parse(Buffer.from(plain).toString()),snapshot);pass('browser WebCrypto-compatible decryption');
 const original=fs.readFileSync(input,'utf8');assert.notEqual(invoke(input,input).status,0);assert.notEqual(invoke(input,path.join(dir,'.','input.json')).status,0);fs.symlinkSync(input,path.join(dir,'input-link.json'));assert.notEqual(invoke(input,path.join(dir,'input-link.json')).status,0);assert.equal(fs.readFileSync(input,'utf8'),original);assert.notEqual(invoke(input,index).status,0);pass('input aliases, symlinks and dashboard cannot be overwritten');
 fs.writeFileSync(input,JSON.stringify({...snapshot,date:'2026-12-99'}));assert.notEqual(invoke().status,0);fs.writeFileSync(input,JSON.stringify({...snapshot,date:'2026-12-00'}));assert.notEqual(invoke().status,0);fs.writeFileSync(input,JSON.stringify(snapshot));pass('invalid cutoff days are rejected');
 const other=crypto.generateKeyPairSync('ec',{namedCurve:'secp384r1'}).publicKey.export({format:'der',type:'spki'}).toString('base64');fs.writeFileSync(index,'const dailyConfig65='+JSON.stringify({publicKey:other})+';');assert.notEqual(invoke().status,0);pass('unsupported recipient curve is rejected');
 console.log(checks+' envelope checks passed');
}
main().finally(()=>fs.rmSync(dir,{recursive:true,force:true})).catch(error=>{console.error(error);process.exitCode=1});
