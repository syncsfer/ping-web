import * as C from '../src/app/crypto.js';import assert from 'node:assert';
const p=C.newPhrase();let t=performance.now();const a=C.identity(p),b=C.identity(C.newPhrase()),x=C.identity(C.newPhrase());console.log('identity ms',((performance.now()-t)/3).toFixed(1));
assert.deepEqual(C.identity(p).kem.publicKey,a.kem.publicKey);
const m=()=>({id:C.newId(),ts:Date.now(),body:{text:'hi'}}),box=C.introBox(b.pub,1);
const e=await C.seal(a,b.pub,box,m(),b.kem.publicKey);assert.equal((await C.open(b,e)).body.text,'hi');
await assert.rejects(C.open(x,e));
// each lock alone is not enough
await assert.rejects(C.open({...b,kem:x.kem},e));await assert.rejects(C.open({...b,priv:x.priv},e));
assert.equal((await C.open(b,await C.seal(a,b.pub,box,m()))).body.text,'hi');
const card=await C.sealCard(b);assert.deepEqual(await C.openCard(b.pub,card),b.kem.publicKey);await assert.rejects(C.openCard(a.pub,card));
const q=await C.quickCopy(new Uint8Array(32).fill(7),p),qe=C.sealQuick(q);assert.equal(await C.openQuick(new Uint8Array(32).fill(7),qe),p);
const inv=await C.inviteFor(b.pub,'maya'),k=await C.inviteKeys(inv),ie=await C.sealInvite(k,b.pub);assert.equal(await C.openInvite(inv,k.key,ie),b.pub);
console.log('sizes',[e,card,qe,ie].map(v=>v.content.length));
t=performance.now();for(let i=0;i<50;i++)await C.seal(a,b.pub,box,m(),b.kem.publicKey);console.log('seal ms',((performance.now()-t)/50).toFixed(1));t=performance.now();for(let i=0;i<50;i++)await C.open(b,e);console.log('open ms',((performance.now()-t)/50).toFixed(1));{ const eph=C.callOffer(),{cipherText:ct,sharedSecret:s}=C.callAnswer(eph.publicKey),o={id:C.newId(),offerer:a.pub,answerer:b.pub,ek:eph.publicKey,ct},k=C.callKeys(s,o),l=C.callKeys(C.callOpen(ct,eph),o);
assert.deepEqual(k(a.pub,'audio'),l(a.pub,'audio'));const all=[k(a.pub,'audio'),k(a.pub,'video'),k(b.pub,'audio'),k(b.pub,'video'),C.callKeys(s,{...o,id:C.newId()})(a.pub,'audio')].map(String);assert.equal(new Set(all).size,5);assert.notDeepEqual(C.callKeys(C.callOpen(ct,C.callOffer()),o)(a.pub,'audio'),k(a.pub,'audio'));assert.throws(()=>C.callAnswer(new Uint8Array(1184).fill(255)));
const f=C.safetyCode;assert.equal(f(a.pub,a.kem.publicKey,b.pub,b.kem.publicKey),f(b.pub,b.kem.publicKey,a.pub,a.kem.publicKey));assert.notEqual(f(a.pub,a.kem.publicKey,b.pub,x.kem.publicKey),f(a.pub,a.kem.publicKey,b.pub,b.kem.publicKey)); }
console.log('PQ OK');
