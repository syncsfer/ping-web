// SendBloc for Node 22 or later. How to use it: https://www.sendbloc.com/developers.html
// Copyright (c) 2026 SendBloc. MIT License: https://www.sendbloc.com/sdk/LICENSE
var define_OLD_default=["wss://relay.damus.io","wss://nos.lol","wss://relay.primal.net","wss://offchain.pub","wss://nostr.mom"];var define_RELAYS_default=["wss://nos.lol","wss://relay.primal.net","wss://offchain.pub","wss://nostr.mom","wss://nostr.bitcoiner.social","wss://nostr.data.haus",
"wss://relay.ditto.pub","wss://nostr-01.yakihonne.com","wss://freelay.sovbit.host","wss://no.str.cr","wss://nostr.azzamo.net","wss://airfry.utxo.one","wss://rel\
ay.dreamith.to","wss://relay.satlantis.io","wss://relay.bnos.space"];var kept={},__localStorage=new Proxy(kept,{deleteProperty:(o,k)=>delete o[k],get:(o,k)=>k==="removeItem"?n=>{delete o[n]}:o[k]}),__document={hidden:!0,createElement:()=>({
getContext:()=>({measureText:()=>({width:1})})})};import path2 from"node:path";import fs2 from"node:fs/promises";import*as nc from"node:crypto";var crypto2=nc&&typeof nc=="object"&&"webcrypto"in nc?nc.webcrypto:nc&&typeof nc=="object"&&"randomBytes"in nc?nc:void 0;function isBytes(a){return a instanceof Uint8Array||ArrayBuffer.isView(a)&&a.constructor.name==="Uint8Array"}function anumber(n){if(!Number.isSafeInteger(n)||n<
0)throw new Error("positive integer expected, got "+n)}function abytes(b,...lengths){if(!isBytes(b))throw new Error("Uint8Array expected");if(lengths.length>0&&
!lengths.includes(b.length))throw new Error("Uint8Array expected of length "+lengths+", got length="+b.length)}function ahash(h){if(typeof h!="function"||typeof h.
create!="function")throw new Error("Hash should be wrapped by utils.createHasher");anumber(h.outputLen),anumber(h.blockLen)}function aexists(instance,checkFinished=!0){
if(instance.destroyed)throw new Error("Hash instance has been destroyed");if(checkFinished&&instance.finished)throw new Error("Hash#digest() has already been ca\
lled")}function aoutput(out,instance){abytes(out);let min=instance.outputLen;if(out.length<min)throw new Error("digestInto() expects output buffer of length at \
least "+min)}function u32(arr){return new Uint32Array(arr.buffer,arr.byteOffset,Math.floor(arr.byteLength/4))}function clean(...arrays){for(let i=0;i<arrays.length;i++)arrays[i].
fill(0)}function createView(arr){return new DataView(arr.buffer,arr.byteOffset,arr.byteLength)}function rotr(word,shift){return word<<32-shift|word>>>shift}function rotl(word,shift){
return word<<shift|word>>>32-shift>>>0}var isLE=new Uint8Array(new Uint32Array([287454020]).buffer)[0]===68;function byteSwap(word){return word<<24&4278190080|word<<
8&16711680|word>>>8&65280|word>>>24&255}function byteSwap32(arr){for(let i=0;i<arr.length;i++)arr[i]=byteSwap(arr[i]);return arr}var swap32IfBE=isLE?u=>u:byteSwap32,hasHexBuiltin=typeof Uint8Array.from(
[]).toHex=="function"&&typeof Uint8Array.fromHex=="function",hexes=Array.from({length:256},(_,i)=>i.toString(16).padStart(2,"0"));function bytesToHex(bytes){if(abytes(
bytes),hasHexBuiltin)return bytes.toHex();let hex="";for(let i=0;i<bytes.length;i++)hex+=hexes[bytes[i]];return hex}var asciis={_0:48,_9:57,A:65,F:70,a:97,f:102};
function asciiToBase16(ch){if(ch>=asciis._0&&ch<=asciis._9)return ch-asciis._0;if(ch>=asciis.A&&ch<=asciis.F)return ch-(asciis.A-10);if(ch>=asciis.a&&ch<=asciis.
f)return ch-(asciis.a-10)}function hexToBytes(hex){if(typeof hex!="string")throw new Error("hex string expected, got "+typeof hex);if(hasHexBuiltin)return Uint8Array.
fromHex(hex);let hl=hex.length,al=hl/2;if(hl%2)throw new Error("hex string expected, got unpadded hex of length "+hl);let array=new Uint8Array(al);for(let ai=0,
hi=0;ai<al;ai++,hi+=2){let n1=asciiToBase16(hex.charCodeAt(hi)),n2=asciiToBase16(hex.charCodeAt(hi+1));if(n1===void 0||n2===void 0){let char=hex[hi]+hex[hi+1];throw new Error(
'hex string expected, got non-hex character "'+char+'" at index '+hi)}array[ai]=n1*16+n2}return array}function utf8ToBytes(str){if(typeof str!="string")throw new Error("string expected");return new Uint8Array(new TextEncoder().encode(str))}function toBytes(data){return typeof data=="string"&&(data=utf8ToBytes(data)),abytes(data),data}function kdfInputToBytes(data){return typeof data=="string"&&(data=
utf8ToBytes(data)),abytes(data),data}function concatBytes(...arrays){let sum=0;for(let i=0;i<arrays.length;i++){let a=arrays[i];abytes(a),sum+=a.length}let res=new Uint8Array(
sum);for(let i=0,pad2=0;i<arrays.length;i++){let a=arrays[i];res.set(a,pad2),pad2+=a.length}return res}function checkOpts(defaults,opts){if(opts!==void 0&&{}.toString.
call(opts)!=="[object Object]")throw new Error("options should be object or undefined");return Object.assign(defaults,opts)}var Hash=class{};function createHasher(hashCons){
let hashC=msg=>hashCons().update(toBytes(msg)).digest(),tmp=hashCons();return hashC.outputLen=tmp.outputLen,hashC.blockLen=tmp.blockLen,hashC.create=()=>hashCons(),
hashC}function randomBytes(bytesLength=32){if(crypto2&&typeof crypto2.getRandomValues=="function")return crypto2.getRandomValues(new Uint8Array(bytesLength));if(crypto2&&
typeof crypto2.randomBytes=="function")return Uint8Array.from(crypto2.randomBytes(bytesLength));throw new Error("crypto.getRandomValues must be defined")}function setBigUint64(view,byteOffset,value,isLE3){if(typeof view.setBigUint64=="function")return view.setBigUint64(byteOffset,value,isLE3);let _32n2=BigInt(32),
_u32_max=BigInt(4294967295),wh=Number(value>>_32n2&_u32_max),wl=Number(value&_u32_max),h=isLE3?4:0,l=isLE3?0:4;view.setUint32(byteOffset+h,wh,isLE3),view.setUint32(
byteOffset+l,wl,isLE3)}function Chi(a,b,c){return a&b^~a&c}function Maj(a,b,c){return a&b^a&c^b&c}var HashMD=class extends Hash{constructor(blockLen,outputLen,padOffset,isLE3){
super(),this.finished=!1,this.length=0,this.pos=0,this.destroyed=!1,this.blockLen=blockLen,this.outputLen=outputLen,this.padOffset=padOffset,this.isLE=isLE3,this.
buffer=new Uint8Array(blockLen),this.view=createView(this.buffer)}update(data){aexists(this),data=toBytes(data),abytes(data);let{view,buffer,blockLen}=this,len=data.
length;for(let pos=0;pos<len;){let take2=Math.min(blockLen-this.pos,len-pos);if(take2===blockLen){let dataView=createView(data);for(;blockLen<=len-pos;pos+=blockLen)
this.process(dataView,pos);continue}buffer.set(data.subarray(pos,pos+take2),this.pos),this.pos+=take2,pos+=take2,this.pos===blockLen&&(this.process(view,0),this.
pos=0)}return this.length+=data.length,this.roundClean(),this}digestInto(out){aexists(this),aoutput(out,this),this.finished=!0;let{buffer,view,blockLen,isLE:isLE3}=this,
{pos}=this;buffer[pos++]=128,clean(this.buffer.subarray(pos)),this.padOffset>blockLen-pos&&(this.process(view,0),pos=0);for(let i=pos;i<blockLen;i++)buffer[i]=0;
setBigUint64(view,blockLen-8,BigInt(this.length*8),isLE3),this.process(view,0);let oview=createView(out),len=this.outputLen;if(len%4)throw new Error("_sha2: out\
putLen should be aligned to 32bit");let outLen=len/4,state=this.get();if(outLen>state.length)throw new Error("_sha2: outputLen bigger than state");for(let i=0;i<
outLen;i++)oview.setUint32(4*i,state[i],isLE3)}digest(){let{buffer,outputLen}=this;this.digestInto(buffer);let res=buffer.slice(0,outputLen);return this.destroy(),
res}_cloneInto(to){to||(to=new this.constructor),to.set(...this.get());let{blockLen,buffer,length,finished,destroyed,pos}=this;return to.destroyed=destroyed,to.
finished=finished,to.length=length,to.pos=pos,length%blockLen&&to.buffer.set(buffer),to}clone(){return this._cloneInto()}},SHA256_IV=Uint32Array.from([1779033703,
3144134277,1013904242,2773480762,1359893119,2600822924,528734635,1541459225]);var SHA512_IV=Uint32Array.from([1779033703,4089235720,3144134277,2227873595,1013904242,4271175723,2773480762,1595750129,1359893119,2917565137,2600822924,725511199,
528734635,4215389547,1541459225,327033209]);var U32_MASK64=BigInt(4294967295),_32n=BigInt(32);function fromBig(n,le=!1){return le?{h:Number(n&U32_MASK64),l:Number(n>>_32n&U32_MASK64)}:{h:Number(n>>_32n&U32_MASK64)|
0,l:Number(n&U32_MASK64)|0}}function split(lst,le=!1){let len=lst.length,Ah=new Uint32Array(len),Al=new Uint32Array(len);for(let i=0;i<len;i++){let{h,l}=fromBig(
lst[i],le);[Ah[i],Al[i]]=[h,l]}return[Ah,Al]}var shrSH=(h,_l,s)=>h>>>s,shrSL=(h,l,s)=>h<<32-s|l>>>s,rotrSH=(h,l,s)=>h>>>s|l<<32-s,rotrSL=(h,l,s)=>h<<32-s|l>>>s,rotrBH=(h,l,s)=>h<<64-s|l>>>s-32,rotrBL=(h,l,s)=>h>>>
s-32|l<<64-s;var rotlSH=(h,l,s)=>h<<s|l>>>32-s,rotlSL=(h,l,s)=>l<<s|h>>>32-s,rotlBH=(h,l,s)=>l<<s-32|h>>>64-s,rotlBL=(h,l,s)=>h<<s-32|l>>>64-s;function add(Ah,Al,Bh,Bl){let l=(Al>>>
0)+(Bl>>>0);return{h:Ah+Bh+(l/2**32|0)|0,l:l|0}}var add3L=(Al,Bl,Cl)=>(Al>>>0)+(Bl>>>0)+(Cl>>>0),add3H=(low,Ah,Bh,Ch)=>Ah+Bh+Ch+(low/2**32|0)|0,add4L=(Al,Bl,Cl,Dl)=>(Al>>>
0)+(Bl>>>0)+(Cl>>>0)+(Dl>>>0),add4H=(low,Ah,Bh,Ch,Dh)=>Ah+Bh+Ch+Dh+(low/2**32|0)|0,add5L=(Al,Bl,Cl,Dl,El)=>(Al>>>0)+(Bl>>>0)+(Cl>>>0)+(Dl>>>0)+(El>>>0),add5H=(low,Ah,Bh,Ch,Dh,Eh)=>Ah+
Bh+Ch+Dh+Eh+(low/2**32|0)|0;var SHA256_K=Uint32Array.from([1116352408,1899447441,3049323471,3921009573,961987163,1508970993,2453635748,2870763221,3624381080,310598401,607225278,1426881987,
1925078388,2162078206,2614888103,3248222580,3835390401,4022224774,264347078,604807628,770255983,1249150122,1555081692,1996064986,2554220882,2821834349,2952996808,
3210313671,3336571891,3584528711,113926993,338241895,666307205,773529912,1294757372,1396182291,1695183700,1986661051,2177026350,2456956037,2730485921,2820302411,
3259730800,3345764771,3516065817,3600352804,4094571909,275423344,430227734,506948616,659060556,883997877,958139571,1322822218,1537002063,1747873779,1955562222,2024104815,
2227730452,2361852424,2428436474,2756734187,3204031479,3329325298]),SHA256_W=new Uint32Array(64),SHA256=class extends HashMD{constructor(outputLen=32){super(64,
outputLen,8,!1),this.A=SHA256_IV[0]|0,this.B=SHA256_IV[1]|0,this.C=SHA256_IV[2]|0,this.D=SHA256_IV[3]|0,this.E=SHA256_IV[4]|0,this.F=SHA256_IV[5]|0,this.G=SHA256_IV[6]|
0,this.H=SHA256_IV[7]|0}get(){let{A,B,C,D,E,F:F2,G,H}=this;return[A,B,C,D,E,F2,G,H]}set(A,B,C,D,E,F2,G,H){this.A=A|0,this.B=B|0,this.C=C|0,this.D=D|0,this.E=E|0,
this.F=F2|0,this.G=G|0,this.H=H|0}process(view,offset){for(let i=0;i<16;i++,offset+=4)SHA256_W[i]=view.getUint32(offset,!1);for(let i=16;i<64;i++){let W15=SHA256_W[i-
15],W2=SHA256_W[i-2],s0=rotr(W15,7)^rotr(W15,18)^W15>>>3,s1=rotr(W2,17)^rotr(W2,19)^W2>>>10;SHA256_W[i]=s1+SHA256_W[i-7]+s0+SHA256_W[i-16]|0}let{A,B,C,D,E,F:F2,
G,H}=this;for(let i=0;i<64;i++){let sigma1=rotr(E,6)^rotr(E,11)^rotr(E,25),T1=H+sigma1+Chi(E,F2,G)+SHA256_K[i]+SHA256_W[i]|0,T2=(rotr(A,2)^rotr(A,13)^rotr(A,22))+
Maj(A,B,C)|0;H=G,G=F2,F2=E,E=D+T1|0,D=C,C=B,B=A,A=T1+T2|0}A=A+this.A|0,B=B+this.B|0,C=C+this.C|0,D=D+this.D|0,E=E+this.E|0,F2=F2+this.F|0,G=G+this.G|0,H=H+this.
H|0,this.set(A,B,C,D,E,F2,G,H)}roundClean(){clean(SHA256_W)}destroy(){this.set(0,0,0,0,0,0,0,0),clean(this.buffer)}};var K512=split(["0x428a2f98d728ae22","0x7137449123ef65cd","0xb5c0fbcfec4d3b2f","0xe9b5dba58189dbbc","0x3956c25bf348b538","0x59f111f1b605d019","0x923f82a4af194f9\
b","0xab1c5ed5da6d8118","0xd807aa98a3030242","0x12835b0145706fbe","0x243185be4ee4b28c","0x550c7dc3d5ffb4e2","0x72be5d74f27b896f","0x80deb1fe3b1696b1","0x9bdc06a\
725c71235","0xc19bf174cf692694","0xe49b69c19ef14ad2","0xefbe4786384f25e3","0x0fc19dc68b8cd5b5","0x240ca1cc77ac9c65","0x2de92c6f592b0275","0x4a7484aa6ea6e483","0\
x5cb0a9dcbd41fbd4","0x76f988da831153b5","0x983e5152ee66dfab","0xa831c66d2db43210","0xb00327c898fb213f","0xbf597fc7beef0ee4","0xc6e00bf33da88fc2","0xd5a79147930a\
a725","0x06ca6351e003826f","0x142929670a0e6e70","0x27b70a8546d22ffc","0x2e1b21385c26c926","0x4d2c6dfc5ac42aed","0x53380d139d95b3df","0x650a73548baf63de","0x766a\
0abb3c77b2a8","0x81c2c92e47edaee6","0x92722c851482353b","0xa2bfe8a14cf10364","0xa81a664bbc423001","0xc24b8b70d0f89791","0xc76c51a30654be30","0xd192e819d6ef5218",
"0xd69906245565a910","0xf40e35855771202a","0x106aa07032bbd1b8","0x19a4c116b8d2d0c8","0x1e376c085141ab53","0x2748774cdf8eeb99","0x34b0bcb5e19b48a8","0x391c0cb3c5\
c95a63","0x4ed8aa4ae3418acb","0x5b9cca4f7763e373","0x682e6ff3d6b2b8a3","0x748f82ee5defb2fc","0x78a5636f43172f60","0x84c87814a1f0ab72","0x8cc702081a6439ec","0x90\
befffa23631e28","0xa4506cebde82bde9","0xbef9a3f7b2c67915","0xc67178f2e372532b","0xca273eceea26619c","0xd186b8c721c0c207","0xeada7dd6cde0eb1e","0xf57d4f7fee6ed17\
8","0x06f067aa72176fba","0x0a637dc5a2c898a6","0x113f9804bef90dae","0x1b710b35131c471b","0x28db77f523047d84","0x32caab7b40c72493","0x3c9ebe0a15c9bebc","0x431d67c\
49c100d4c","0x4cc5d4becb3e42b6","0x597f299cfc657e2a","0x5fcb6fab3ad6faec","0x6c44198c4a475817"].map(n=>BigInt(n))),SHA512_Kh=K512[0],SHA512_Kl=K512[1],SHA512_W_H=new Uint32Array(
80),SHA512_W_L=new Uint32Array(80),SHA512=class extends HashMD{constructor(outputLen=64){super(128,outputLen,16,!1),this.Ah=SHA512_IV[0]|0,this.Al=SHA512_IV[1]|
0,this.Bh=SHA512_IV[2]|0,this.Bl=SHA512_IV[3]|0,this.Ch=SHA512_IV[4]|0,this.Cl=SHA512_IV[5]|0,this.Dh=SHA512_IV[6]|0,this.Dl=SHA512_IV[7]|0,this.Eh=SHA512_IV[8]|
0,this.El=SHA512_IV[9]|0,this.Fh=SHA512_IV[10]|0,this.Fl=SHA512_IV[11]|0,this.Gh=SHA512_IV[12]|0,this.Gl=SHA512_IV[13]|0,this.Hh=SHA512_IV[14]|0,this.Hl=SHA512_IV[15]|
0}get(){let{Ah,Al,Bh,Bl,Ch,Cl,Dh,Dl,Eh,El,Fh,Fl,Gh,Gl,Hh,Hl}=this;return[Ah,Al,Bh,Bl,Ch,Cl,Dh,Dl,Eh,El,Fh,Fl,Gh,Gl,Hh,Hl]}set(Ah,Al,Bh,Bl,Ch,Cl,Dh,Dl,Eh,El,Fh,Fl,Gh,Gl,Hh,Hl){
this.Ah=Ah|0,this.Al=Al|0,this.Bh=Bh|0,this.Bl=Bl|0,this.Ch=Ch|0,this.Cl=Cl|0,this.Dh=Dh|0,this.Dl=Dl|0,this.Eh=Eh|0,this.El=El|0,this.Fh=Fh|0,this.Fl=Fl|0,this.
Gh=Gh|0,this.Gl=Gl|0,this.Hh=Hh|0,this.Hl=Hl|0}process(view,offset){for(let i=0;i<16;i++,offset+=4)SHA512_W_H[i]=view.getUint32(offset),SHA512_W_L[i]=view.getUint32(
offset+=4);for(let i=16;i<80;i++){let W15h=SHA512_W_H[i-15]|0,W15l=SHA512_W_L[i-15]|0,s0h=rotrSH(W15h,W15l,1)^rotrSH(W15h,W15l,8)^shrSH(W15h,W15l,7),s0l=rotrSL(
W15h,W15l,1)^rotrSL(W15h,W15l,8)^shrSL(W15h,W15l,7),W2h=SHA512_W_H[i-2]|0,W2l=SHA512_W_L[i-2]|0,s1h=rotrSH(W2h,W2l,19)^rotrBH(W2h,W2l,61)^shrSH(W2h,W2l,6),s1l=rotrSL(
W2h,W2l,19)^rotrBL(W2h,W2l,61)^shrSL(W2h,W2l,6),SUMl=add4L(s0l,s1l,SHA512_W_L[i-7],SHA512_W_L[i-16]),SUMh=add4H(SUMl,s0h,s1h,SHA512_W_H[i-7],SHA512_W_H[i-16]);SHA512_W_H[i]=
SUMh|0,SHA512_W_L[i]=SUMl|0}let{Ah,Al,Bh,Bl,Ch,Cl,Dh,Dl,Eh,El,Fh,Fl,Gh,Gl,Hh,Hl}=this;for(let i=0;i<80;i++){let sigma1h=rotrSH(Eh,El,14)^rotrSH(Eh,El,18)^rotrBH(
Eh,El,41),sigma1l=rotrSL(Eh,El,14)^rotrSL(Eh,El,18)^rotrBL(Eh,El,41),CHIh=Eh&Fh^~Eh&Gh,CHIl=El&Fl^~El&Gl,T1ll=add5L(Hl,sigma1l,CHIl,SHA512_Kl[i],SHA512_W_L[i]),
T1h=add5H(T1ll,Hh,sigma1h,CHIh,SHA512_Kh[i],SHA512_W_H[i]),T1l=T1ll|0,sigma0h=rotrSH(Ah,Al,28)^rotrBH(Ah,Al,34)^rotrBH(Ah,Al,39),sigma0l=rotrSL(Ah,Al,28)^rotrBL(
Ah,Al,34)^rotrBL(Ah,Al,39),MAJh=Ah&Bh^Ah&Ch^Bh&Ch,MAJl=Al&Bl^Al&Cl^Bl&Cl;Hh=Gh|0,Hl=Gl|0,Gh=Fh|0,Gl=Fl|0,Fh=Eh|0,Fl=El|0,{h:Eh,l:El}=add(Dh|0,Dl|0,T1h|0,T1l|0),
Dh=Ch|0,Dl=Cl|0,Ch=Bh|0,Cl=Bl|0,Bh=Ah|0,Bl=Al|0;let All=add3L(T1l,sigma0l,MAJl);Ah=add3H(All,T1h,sigma0h,MAJh),Al=All|0}({h:Ah,l:Al}=add(this.Ah|0,this.Al|0,Ah|
0,Al|0)),{h:Bh,l:Bl}=add(this.Bh|0,this.Bl|0,Bh|0,Bl|0),{h:Ch,l:Cl}=add(this.Ch|0,this.Cl|0,Ch|0,Cl|0),{h:Dh,l:Dl}=add(this.Dh|0,this.Dl|0,Dh|0,Dl|0),{h:Eh,l:El}=
add(this.Eh|0,this.El|0,Eh|0,El|0),{h:Fh,l:Fl}=add(this.Fh|0,this.Fl|0,Fh|0,Fl|0),{h:Gh,l:Gl}=add(this.Gh|0,this.Gl|0,Gh|0,Gl|0),{h:Hh,l:Hl}=add(this.Hh|0,this.
Hl|0,Hh|0,Hl|0),this.set(Ah,Al,Bh,Bl,Ch,Cl,Dh,Dl,Eh,El,Fh,Fl,Gh,Gl,Hh,Hl)}roundClean(){clean(SHA512_W_H,SHA512_W_L)}destroy(){clean(this.buffer),this.set(0,0,0,
0,0,0,0,0,0,0,0,0,0,0,0,0)}};var sha256=createHasher(()=>new SHA256);var sha512=createHasher(()=>new SHA512);var HMAC=class extends Hash{constructor(hash,_key){super(),this.finished=!1,this.destroyed=!1,ahash(hash);let key=toBytes(_key);if(this.iHash=hash.create(),typeof this.
iHash.update!="function")throw new Error("Expected instance of class which extends utils.Hash");this.blockLen=this.iHash.blockLen,this.outputLen=this.iHash.outputLen;
let blockLen=this.blockLen,pad2=new Uint8Array(blockLen);pad2.set(key.length>blockLen?hash.create().update(key).digest():key);for(let i=0;i<pad2.length;i++)pad2[i]^=
54;this.iHash.update(pad2),this.oHash=hash.create();for(let i=0;i<pad2.length;i++)pad2[i]^=106;this.oHash.update(pad2),clean(pad2)}update(buf){return aexists(this),
this.iHash.update(buf),this}digestInto(out){aexists(this),abytes(out,this.outputLen),this.finished=!0,this.iHash.digestInto(out),this.oHash.update(out),this.oHash.
digestInto(out),this.destroy()}digest(){let out=new Uint8Array(this.oHash.outputLen);return this.digestInto(out),out}_cloneInto(to){to||(to=Object.create(Object.
getPrototypeOf(this),{}));let{oHash,iHash,finished,destroyed,blockLen,outputLen}=this;return to=to,to.finished=finished,to.destroyed=destroyed,to.blockLen=blockLen,
to.outputLen=outputLen,to.oHash=oHash._cloneInto(to.oHash),to.iHash=iHash._cloneInto(to.iHash),to}clone(){return this._cloneInto()}destroy(){this.destroyed=!0,this.
oHash.destroy(),this.iHash.destroy()}},hmac=(hash,key,message)=>new HMAC(hash,key).update(message).digest();hmac.create=(hash,key)=>new HMAC(hash,key);var _0n=BigInt(0),_1n=BigInt(1);function _abool2(value,title=""){if(typeof value!="boolean"){let prefix=title&&`"${title}"`;throw new Error(prefix+"expected boolean, got type="+typeof value)}return value}
function _abytes2(value,length,title=""){let bytes=isBytes(value),len=value?.length,needsLen=length!==void 0;if(!bytes||needsLen&&len!==length){let prefix=title&&
`"${title}" `,ofLen=needsLen?` of length ${length}`:"",got=bytes?`length=${len}`:`type=${typeof value}`;throw new Error(prefix+"expected Uint8Array"+ofLen+", go\
t "+got)}return value}function numberToHexUnpadded(num2){let hex=num2.toString(16);return hex.length&1?"0"+hex:hex}function hexToNumber(hex){if(typeof hex!="str\
ing")throw new Error("hex string expected, got "+typeof hex);return hex===""?_0n:BigInt("0x"+hex)}function bytesToNumberBE(bytes){return hexToNumber(bytesToHex(
bytes))}function bytesToNumberLE(bytes){return abytes(bytes),hexToNumber(bytesToHex(Uint8Array.from(bytes).reverse()))}function numberToBytesBE(n,len){return hexToBytes(
n.toString(16).padStart(len*2,"0"))}function numberToBytesLE(n,len){return numberToBytesBE(n,len).reverse()}function ensureBytes(title,hex,expectedLength){let res;if(typeof hex=="string")try{res=hexToBytes(hex)}catch(e){throw new Error(title+" must be hex string or Ui\
nt8Array, cause: "+e)}else if(isBytes(hex))res=Uint8Array.from(hex);else throw new Error(title+" must be hex string or Uint8Array");let len=res.length;if(typeof expectedLength==
"number"&&len!==expectedLength)throw new Error(title+" of length "+expectedLength+" expected, got "+len);return res}var isPosBig=n=>typeof n=="bigint"&&_0n<=n;function inRange(n,min,max){return isPosBig(n)&&isPosBig(min)&&isPosBig(max)&&min<=n&&n<max}function aInRange(title,n,min,max){
if(!inRange(n,min,max))throw new Error("expected valid "+title+": "+min+" <= n < "+max+", got "+n)}function bitLen(n){let len;for(len=0;n>_0n;n>>=_1n,len+=1);return len}var bitMask=n=>(_1n<<BigInt(n))-_1n;function createHmacDrbg(hashLen,qByteLen,hmacFn){if(typeof hashLen!="number"||hashLen<2)throw new Error("hashLen must be a n\
umber");if(typeof qByteLen!="number"||qByteLen<2)throw new Error("qByteLen must be a number");if(typeof hmacFn!="function")throw new Error("hmacFn must be a fun\
ction");let u8n=len=>new Uint8Array(len),u8of=byte=>Uint8Array.of(byte),v=u8n(hashLen),k=u8n(hashLen),i=0,reset=()=>{v.fill(1),k.fill(0),i=0},h=(...b)=>hmacFn(k,
v,...b),reseed=(seed=u8n(0))=>{k=h(u8of(0),seed),v=h(),seed.length!==0&&(k=h(u8of(1),seed),v=h())},gen2=()=>{if(i++>=1e3)throw new Error("drbg: tried 1000 value\
s");let len=0,out=[];for(;len<qByteLen;){v=h();let sl=v.slice();out.push(sl),len+=v.length}return concatBytes(...out)};return(seed,pred)=>{reset(),reseed(seed);
let res;for(;!(res=pred(gen2()));)reseed();return reset(),res}}function _validateObject(object,fields,optFields={}){if(!object||typeof object!="object")throw new Error("expected valid options object");function checkField(fieldName,expectedType,isOpt){
let val=object[fieldName];if(isOpt&&val===void 0)return;let current=typeof val;if(current!==expectedType||val===null)throw new Error(`param "${fieldName}" is in\
valid: expected ${expectedType}, got ${current}`)}Object.entries(fields).forEach(([k,v])=>checkField(k,v,!1)),Object.entries(optFields).forEach(([k,v])=>checkField(
k,v,!0))}function memoized(fn){let map=new WeakMap;return(arg,...args)=>{let val=map.get(arg);if(val!==void 0)return val;let computed=fn(arg,...args);return map.set(arg,
computed),computed}}var _0n2=BigInt(0),_1n2=BigInt(1),_2n=BigInt(2),_3n=BigInt(3),_4n=BigInt(4),_5n=BigInt(5),_7n=BigInt(7),_8n=BigInt(8),_9n=BigInt(9),_16n=BigInt(16);function mod(a,b){
let result=a%b;return result>=_0n2?result:b+result}function pow2(x,power,modulo){let res=x;for(;power-- >_0n2;)res*=res,res%=modulo;return res}function invert(number,modulo){if(number===_0n2)throw new Error("inv\
ert: expected non-zero number");if(modulo<=_0n2)throw new Error("invert: expected positive modulus, got "+modulo);let a=mod(number,modulo),b=modulo,x=_0n2,y=_1n2,
u=_1n2,v=_0n2;for(;a!==_0n2;){let q=b/a,r=b%a,m=x-u*q,n=y-v*q;b=a,a=r,x=u,y=v,u=m,v=n}if(b!==_1n2)throw new Error("invert: does not exist");return mod(x,modulo)}
function assertIsSquare(Fp,root,n){if(!Fp.eql(Fp.sqr(root),n))throw new Error("Cannot find square root")}function sqrt3mod4(Fp,n){let p1div4=(Fp.ORDER+_1n2)/_4n,
root=Fp.pow(n,p1div4);return assertIsSquare(Fp,root,n),root}function sqrt5mod8(Fp,n){let p5div8=(Fp.ORDER-_5n)/_8n,n2=Fp.mul(n,_2n),v=Fp.pow(n2,p5div8),nv=Fp.mul(
n,v),i=Fp.mul(Fp.mul(nv,_2n),v),root=Fp.mul(nv,Fp.sub(i,Fp.ONE));return assertIsSquare(Fp,root,n),root}function sqrt9mod16(P){let Fp_=Field(P),tn=tonelliShanks(
P),c1=tn(Fp_,Fp_.neg(Fp_.ONE)),c2=tn(Fp_,c1),c3=tn(Fp_,Fp_.neg(c1)),c4=(P+_7n)/_16n;return(Fp,n)=>{let tv1=Fp.pow(n,c4),tv2=Fp.mul(tv1,c1),tv3=Fp.mul(tv1,c2),tv4=Fp.
mul(tv1,c3),e1=Fp.eql(Fp.sqr(tv2),n),e2=Fp.eql(Fp.sqr(tv3),n);tv1=Fp.cmov(tv1,tv2,e1),tv2=Fp.cmov(tv4,tv3,e2);let e3=Fp.eql(Fp.sqr(tv2),n),root=Fp.cmov(tv1,tv2,
e3);return assertIsSquare(Fp,root,n),root}}function tonelliShanks(P){if(P<_3n)throw new Error("sqrt is not defined for small field");let Q2=P-_1n2,S=0;for(;Q2%_2n===
_0n2;)Q2/=_2n,S++;let Z=_2n,_Fp=Field(P);for(;FpLegendre(_Fp,Z)===1;)if(Z++>1e3)throw new Error("Cannot find square root: probably non-prime P");if(S===1)return sqrt3mod4;
let cc=_Fp.pow(Z,Q2),Q1div2=(Q2+_1n2)/_2n;return function(Fp,n){if(Fp.is0(n))return n;if(FpLegendre(Fp,n)!==1)throw new Error("Cannot find square root");let M=S,
c=Fp.mul(Fp.ONE,cc),t=Fp.pow(n,Q2),R=Fp.pow(n,Q1div2);for(;!Fp.eql(t,Fp.ONE);){if(Fp.is0(t))return Fp.ZERO;let i=1,t_tmp=Fp.sqr(t);for(;!Fp.eql(t_tmp,Fp.ONE);)if(i++,
t_tmp=Fp.sqr(t_tmp),i===M)throw new Error("Cannot find square root");let exponent=_1n2<<BigInt(M-i-1),b=Fp.pow(c,exponent);M=i,c=Fp.sqr(b),t=Fp.mul(t,c),R=Fp.mul(
R,b)}return R}}function FpSqrt(P){return P%_4n===_3n?sqrt3mod4:P%_8n===_5n?sqrt5mod8:P%_16n===_9n?sqrt9mod16(P):tonelliShanks(P)}var FIELD_FIELDS=["create","isValid","is0","neg","inv","sqrt","sqr","eql","add","sub","mul","pow","div","addN","subN","mulN","sqrN"];function validateField(field){
let initial={ORDER:"bigint",MASK:"bigint",BYTES:"number",BITS:"number"},opts=FIELD_FIELDS.reduce((map,val)=>(map[val]="function",map),initial);return _validateObject(
field,opts),field}function FpPow(Fp,num2,power){if(power<_0n2)throw new Error("invalid exponent, negatives unsupported");if(power===_0n2)return Fp.ONE;if(power===
_1n2)return num2;let p=Fp.ONE,d=num2;for(;power>_0n2;)power&_1n2&&(p=Fp.mul(p,d)),d=Fp.sqr(d),power>>=_1n2;return p}function FpInvertBatch(Fp,nums,passZero=!1){
let inverted=new Array(nums.length).fill(passZero?Fp.ZERO:void 0),multipliedAcc=nums.reduce((acc,num2,i)=>Fp.is0(num2)?acc:(inverted[i]=acc,Fp.mul(acc,num2)),Fp.
ONE),invertedAcc=Fp.inv(multipliedAcc);return nums.reduceRight((acc,num2,i)=>Fp.is0(num2)?acc:(inverted[i]=Fp.mul(acc,inverted[i]),Fp.mul(acc,num2)),invertedAcc),
inverted}function FpLegendre(Fp,n){let p1mod2=(Fp.ORDER-_1n2)/_2n,powered=Fp.pow(n,p1mod2),yes=Fp.eql(powered,Fp.ONE),zero=Fp.eql(powered,Fp.ZERO),no=Fp.eql(powered,Fp.neg(
Fp.ONE));if(!yes&&!zero&&!no)throw new Error("invalid Legendre symbol result");return yes?1:zero?0:-1}function nLength(n,nBitLength){nBitLength!==void 0&&anumber(nBitLength);let _nBitLength=nBitLength!==void 0?nBitLength:n.toString(2).length,nByteLength=Math.ceil(
_nBitLength/8);return{nBitLength:_nBitLength,nByteLength}}function Field(ORDER,bitLenOrOpts,isLE3=!1,opts={}){if(ORDER<=_0n2)throw new Error("invalid field: exp\
ected ORDER > 0, got "+ORDER);let _nbitLength,_sqrt,modFromBytes=!1,allowedLengths;if(typeof bitLenOrOpts=="object"&&bitLenOrOpts!=null){if(opts.sqrt||isLE3)throw new Error(
"cannot specify opts in two arguments");let _opts=bitLenOrOpts;_opts.BITS&&(_nbitLength=_opts.BITS),_opts.sqrt&&(_sqrt=_opts.sqrt),typeof _opts.isLE=="boolean"&&
(isLE3=_opts.isLE),typeof _opts.modFromBytes=="boolean"&&(modFromBytes=_opts.modFromBytes),allowedLengths=_opts.allowedLengths}else typeof bitLenOrOpts=="number"&&
(_nbitLength=bitLenOrOpts),opts.sqrt&&(_sqrt=opts.sqrt);let{nBitLength:BITS,nByteLength:BYTES}=nLength(ORDER,_nbitLength);if(BYTES>2048)throw new Error("invalid\
 field: expected ORDER of <= 2048 bytes");let sqrtP,f=Object.freeze({ORDER,isLE:isLE3,BITS,BYTES,MASK:bitMask(BITS),ZERO:_0n2,ONE:_1n2,allowedLengths,create:num2=>mod(
num2,ORDER),isValid:num2=>{if(typeof num2!="bigint")throw new Error("invalid field element: expected bigint, got "+typeof num2);return _0n2<=num2&&num2<ORDER},is0:num2=>num2===
_0n2,isValidNot0:num2=>!f.is0(num2)&&f.isValid(num2),isOdd:num2=>(num2&_1n2)===_1n2,neg:num2=>mod(-num2,ORDER),eql:(lhs,rhs)=>lhs===rhs,sqr:num2=>mod(num2*num2,
ORDER),add:(lhs,rhs)=>mod(lhs+rhs,ORDER),sub:(lhs,rhs)=>mod(lhs-rhs,ORDER),mul:(lhs,rhs)=>mod(lhs*rhs,ORDER),pow:(num2,power)=>FpPow(f,num2,power),div:(lhs,rhs)=>mod(
lhs*invert(rhs,ORDER),ORDER),sqrN:num2=>num2*num2,addN:(lhs,rhs)=>lhs+rhs,subN:(lhs,rhs)=>lhs-rhs,mulN:(lhs,rhs)=>lhs*rhs,inv:num2=>invert(num2,ORDER),sqrt:_sqrt||
(n=>(sqrtP||(sqrtP=FpSqrt(ORDER)),sqrtP(f,n))),toBytes:num2=>isLE3?numberToBytesLE(num2,BYTES):numberToBytesBE(num2,BYTES),fromBytes:(bytes,skipValidation=!0)=>{
if(allowedLengths){if(!allowedLengths.includes(bytes.length)||bytes.length>BYTES)throw new Error("Field.fromBytes: expected "+allowedLengths+" bytes, got "+bytes.
length);let padded=new Uint8Array(BYTES);padded.set(bytes,isLE3?0:padded.length-bytes.length),bytes=padded}if(bytes.length!==BYTES)throw new Error("Field.fromBy\
tes: expected "+BYTES+" bytes, got "+bytes.length);let scalar=isLE3?bytesToNumberLE(bytes):bytesToNumberBE(bytes);if(modFromBytes&&(scalar=mod(scalar,ORDER)),!skipValidation&&
!f.isValid(scalar))throw new Error("invalid field element: outside of range 0..ORDER");return scalar},invertBatch:lst=>FpInvertBatch(f,lst),cmov:(a,b,c)=>c?b:a});
return Object.freeze(f)}function getFieldBytesLength(fieldOrder){if(typeof fieldOrder!="bigint")throw new Error("field order must be bigint");let bitLength=fieldOrder.toString(2).length;
return Math.ceil(bitLength/8)}function getMinHashLength(fieldOrder){let length=getFieldBytesLength(fieldOrder);return length+Math.ceil(length/2)}function mapHashToField(key,fieldOrder,isLE3=!1){
let len=key.length,fieldLen=getFieldBytesLength(fieldOrder),minLen=getMinHashLength(fieldOrder);if(len<16||len<minLen||len>1024)throw new Error("expected "+minLen+
"-1024 bytes of input, got "+len);let num2=isLE3?bytesToNumberLE(key):bytesToNumberBE(key),reduced=mod(num2,fieldOrder-_1n2)+_1n2;return isLE3?numberToBytesLE(reduced,
fieldLen):numberToBytesBE(reduced,fieldLen)}var _0n3=BigInt(0),_1n3=BigInt(1);function negateCt(condition,item){let neg=item.negate();return condition?neg:item}function normalizeZ(c,points2){let invertedZs=FpInvertBatch(
c.Fp,points2.map(p=>p.Z));return points2.map((p,i)=>c.fromAffine(p.toAffine(invertedZs[i])))}function validateW(W,bits){if(!Number.isSafeInteger(W)||W<=0||W>bits)
throw new Error("invalid window size, expected [1.."+bits+"], got W="+W)}function calcWOpts(W,scalarBits){validateW(W,scalarBits);let windows=Math.ceil(scalarBits/
W)+1,windowSize=2**(W-1),maxNumber=2**W,mask=bitMask(W),shiftBy=BigInt(W);return{windows,windowSize,mask,maxNumber,shiftBy}}function calcOffsets(n,window2,wOpts){
let{windowSize,mask,maxNumber,shiftBy}=wOpts,wbits=Number(n&mask),nextN=n>>shiftBy;wbits>windowSize&&(wbits-=maxNumber,nextN+=_1n3);let offsetStart=window2*windowSize,
offset=offsetStart+Math.abs(wbits)-1,isZero=wbits===0,isNeg=wbits<0,isNegF=window2%2!==0;return{nextN,offset,isZero,isNeg,isNegF,offsetF:offsetStart}}function validateMSMPoints(points2,c){
if(!Array.isArray(points2))throw new Error("array expected");points2.forEach((p,i)=>{if(!(p instanceof c))throw new Error("invalid point at index "+i)})}function validateMSMScalars(scalars,field){
if(!Array.isArray(scalars))throw new Error("array of scalars expected");scalars.forEach((s,i)=>{if(!field.isValid(s))throw new Error("invalid scalar at index "+
i)})}var pointPrecomputes=new WeakMap,pointWindowSizes=new WeakMap;function getW(P){return pointWindowSizes.get(P)||1}function assert0(n){if(n!==_0n3)throw new Error(
"invalid wNAF")}var wNAF=class{constructor(Point2,bits){this.BASE=Point2.BASE,this.ZERO=Point2.ZERO,this.Fn=Point2.Fn,this.bits=bits}_unsafeLadder(elm,n,p=this.
ZERO){let d=elm;for(;n>_0n3;)n&_1n3&&(p=p.add(d)),d=d.double(),n>>=_1n3;return p}precomputeWindow(point,W){let{windows,windowSize}=calcWOpts(W,this.bits),points2=[],
p=point,base=p;for(let window2=0;window2<windows;window2++){base=p,points2.push(base);for(let i=1;i<windowSize;i++)base=base.add(p),points2.push(base);p=base.double()}
return points2}wNAF(W,precomputes,n){if(!this.Fn.isValid(n))throw new Error("invalid scalar");let p=this.ZERO,f=this.BASE,wo=calcWOpts(W,this.bits);for(let window2=0;window2<
wo.windows;window2++){let{nextN,offset,isZero,isNeg,isNegF,offsetF}=calcOffsets(n,window2,wo);n=nextN,isZero?f=f.add(negateCt(isNegF,precomputes[offsetF])):p=p.
add(negateCt(isNeg,precomputes[offset]))}return assert0(n),{p,f}}wNAFUnsafe(W,precomputes,n,acc=this.ZERO){let wo=calcWOpts(W,this.bits);for(let window2=0;window2<
wo.windows&&n!==_0n3;window2++){let{nextN,offset,isZero,isNeg}=calcOffsets(n,window2,wo);if(n=nextN,!isZero){let item=precomputes[offset];acc=acc.add(isNeg?item.
negate():item)}}return assert0(n),acc}getPrecomputes(W,point,transform){let comp=pointPrecomputes.get(point);return comp||(comp=this.precomputeWindow(point,W),W!==
1&&(typeof transform=="function"&&(comp=transform(comp)),pointPrecomputes.set(point,comp))),comp}cached(point,scalar,transform){let W=getW(point);return this.wNAF(
W,this.getPrecomputes(W,point,transform),scalar)}unsafe(point,scalar,transform,prev){let W=getW(point);return W===1?this._unsafeLadder(point,scalar,prev):this.wNAFUnsafe(
W,this.getPrecomputes(W,point,transform),scalar,prev)}createCache(P,W){validateW(W,this.bits),pointWindowSizes.set(P,W),pointPrecomputes.delete(P)}hasCache(elm){
return getW(elm)!==1}};function mulEndoUnsafe(Point2,point,k1,k2){let acc=point,p1=Point2.ZERO,p2=Point2.ZERO;for(;k1>_0n3||k2>_0n3;)k1&_1n3&&(p1=p1.add(acc)),k2&
_1n3&&(p2=p2.add(acc)),acc=acc.double(),k1>>=_1n3,k2>>=_1n3;return{p1,p2}}function pippenger(c,fieldN,points2,scalars){validateMSMPoints(points2,c),validateMSMScalars(
scalars,fieldN);let plength=points2.length,slength=scalars.length;if(plength!==slength)throw new Error("arrays of points and scalars must have equal length");let zero=c.
ZERO,wbits=bitLen(BigInt(plength)),windowSize=1;wbits>12?windowSize=wbits-3:wbits>4?windowSize=wbits-2:wbits>0&&(windowSize=2);let MASK=bitMask(windowSize),buckets=new Array(
Number(MASK)+1).fill(zero),lastBits=Math.floor((fieldN.BITS-1)/windowSize)*windowSize,sum=zero;for(let i=lastBits;i>=0;i-=windowSize){buckets.fill(zero);for(let j=0;j<
slength;j++){let scalar=scalars[j],wbits2=Number(scalar>>BigInt(i)&MASK);buckets[wbits2]=buckets[wbits2].add(points2[j])}let resI=zero;for(let j=buckets.length-
1,sumI=zero;j>0;j--)sumI=sumI.add(buckets[j]),resI=resI.add(sumI);if(sum=sum.add(resI),i!==0)for(let j=0;j<windowSize;j++)sum=sum.double()}return sum}function createField(order,field,isLE3){if(field){if(field.ORDER!==order)throw new Error("Field.ORDER must match order: Fp == p, Fn == n");return validateField(
field),field}else return Field(order,{isLE:isLE3})}function _createCurveFields(type,CURVE,curveOpts={},FpFnLE){if(FpFnLE===void 0&&(FpFnLE=type==="edwards"),!CURVE||
typeof CURVE!="object")throw new Error(`expected valid ${type} CURVE object`);for(let p of["p","n","h"]){let val=CURVE[p];if(!(typeof val=="bigint"&&val>_0n3))throw new Error(
`CURVE.${p} must be positive bigint`)}let Fp=createField(CURVE.p,curveOpts.Fp,FpFnLE),Fn=createField(CURVE.n,curveOpts.Fn,FpFnLE),params=["Gx","Gy","a",type==="\
weierstrass"?"b":"d"];for(let p of params)if(!Fp.isValid(CURVE[p]))throw new Error(`CURVE.${p} must be valid field element of CURVE.Fp`);return CURVE=Object.freeze(
Object.assign({},CURVE)),{CURVE,Fp,Fn}}var divNearest=(num2,den)=>(num2+(num2>=0?den:-den)/_2n2)/den;function _splitEndoScalar(k,basis,n){let[[a1,b1],[a2,b2]]=basis,c1=divNearest(b2*k,n),c2=divNearest(
-b1*k,n),k1=k-c1*a1-c2*a2,k2=-c1*b1-c2*b2,k1neg=k1<_0n4,k2neg=k2<_0n4;k1neg&&(k1=-k1),k2neg&&(k2=-k2);let MAX_NUM=bitMask(Math.ceil(bitLen(n)/2))+_1n4;if(k1<_0n4||
k1>=MAX_NUM||k2<_0n4||k2>=MAX_NUM)throw new Error("splitScalar (endomorphism): failed, k="+k);return{k1neg,k1,k2neg,k2}}function validateSigFormat(format){if(![
"compact","recovered","der"].includes(format))throw new Error('Signature format must be "compact", "recovered", or "der"');return format}function validateSigOpts(opts,def){
let optsn={};for(let optName of Object.keys(def))optsn[optName]=opts[optName]===void 0?def[optName]:opts[optName];return _abool2(optsn.lowS,"lowS"),_abool2(optsn.
prehash,"prehash"),optsn.format!==void 0&&validateSigFormat(optsn.format),optsn}var DERErr=class extends Error{constructor(m=""){super(m)}},DER={Err:DERErr,_tlv:{
encode:(tag,data)=>{let{Err:E}=DER;if(tag<0||tag>256)throw new E("tlv.encode: wrong tag");if(data.length&1)throw new E("tlv.encode: unpadded data");let dataLen=data.
length/2,len=numberToHexUnpadded(dataLen);if(len.length/2&128)throw new E("tlv.encode: long form length too big");let lenLen=dataLen>127?numberToHexUnpadded(len.
length/2|128):"";return numberToHexUnpadded(tag)+lenLen+len+data},decode(tag,data){let{Err:E}=DER,pos=0;if(tag<0||tag>256)throw new E("tlv.encode: wrong tag");if(data.
length<2||data[pos++]!==tag)throw new E("tlv.decode: wrong tlv");let first=data[pos++],isLong=!!(first&128),length=0;if(!isLong)length=first;else{let lenLen=first&
127;if(!lenLen)throw new E("tlv.decode(long): indefinite length not supported");if(lenLen>4)throw new E("tlv.decode(long): byte length is too big");let lengthBytes=data.
subarray(pos,pos+lenLen);if(lengthBytes.length!==lenLen)throw new E("tlv.decode: length bytes not complete");if(lengthBytes[0]===0)throw new E("tlv.decode(long)\
: zero leftmost byte");for(let b of lengthBytes)length=length<<8|b;if(pos+=lenLen,length<128)throw new E("tlv.decode(long): not minimal encoding")}let v=data.subarray(
pos,pos+length);if(v.length!==length)throw new E("tlv.decode: wrong value length");return{v,l:data.subarray(pos+length)}}},_int:{encode(num2){let{Err:E}=DER;if(num2<
_0n4)throw new E("integer: negative integers are not allowed");let hex=numberToHexUnpadded(num2);if(Number.parseInt(hex[0],16)&8&&(hex="00"+hex),hex.length&1)throw new E(
"unexpected DER parsing assertion: unpadded hex");return hex},decode(data){let{Err:E}=DER;if(data[0]&128)throw new E("invalid signature integer: negative");if(data[0]===
0&&!(data[1]&128))throw new E("invalid signature integer: unnecessary leading zero");return bytesToNumberBE(data)}},toSig(hex){let{Err:E,_int:int,_tlv:tlv}=DER,
data=ensureBytes("signature",hex),{v:seqBytes,l:seqLeftBytes}=tlv.decode(48,data);if(seqLeftBytes.length)throw new E("invalid signature: left bytes after parsin\
g");let{v:rBytes,l:rLeftBytes}=tlv.decode(2,seqBytes),{v:sBytes,l:sLeftBytes}=tlv.decode(2,rLeftBytes);if(sLeftBytes.length)throw new E("invalid signature: left\
 bytes after parsing");return{r:int.decode(rBytes),s:int.decode(sBytes)}},hexFromSig(sig){let{_tlv:tlv,_int:int}=DER,rs=tlv.encode(2,int.encode(sig.r)),ss=tlv.encode(
2,int.encode(sig.s)),seq=rs+ss;return tlv.encode(48,seq)}},_0n4=BigInt(0),_1n4=BigInt(1),_2n2=BigInt(2),_3n2=BigInt(3),_4n2=BigInt(4);function _normFnElement(Fn,key){
let{BYTES:expected}=Fn,num2;if(typeof key=="bigint")num2=key;else{let bytes=ensureBytes("private key",key);try{num2=Fn.fromBytes(bytes)}catch{throw new Error(`i\
nvalid private key: expected ui8a of size ${expected}, got ${typeof key}`)}}if(!Fn.isValidNot0(num2))throw new Error("invalid private key: out of range [1..N-1]");
return num2}function weierstrassN(params,extraOpts={}){let validated=_createCurveFields("weierstrass",params,extraOpts),{Fp,Fn}=validated,CURVE=validated.CURVE,
{h:cofactor,n:CURVE_ORDER}=CURVE;_validateObject(extraOpts,{},{allowInfinityPoint:"boolean",clearCofactor:"function",isTorsionFree:"function",fromBytes:"functio\
n",toBytes:"function",endo:"object",wrapPrivateKey:"boolean"});let{endo}=extraOpts;if(endo&&(!Fp.is0(CURVE.a)||typeof endo.beta!="bigint"||!Array.isArray(endo.basises)))
throw new Error('invalid endo: expected "beta": bigint and "basises": array');let lengths=getWLengths(Fp,Fn);function assertCompressionIsSupported(){if(!Fp.isOdd)
throw new Error("compression is not supported: Field does not have .isOdd()")}function pointToBytes2(_c,point,isCompressed){let{x,y}=point.toAffine(),bx=Fp.toBytes(
x);if(_abool2(isCompressed,"isCompressed"),isCompressed){assertCompressionIsSupported();let hasEvenY=!Fp.isOdd(y);return concatBytes(pprefix(hasEvenY),bx)}else return concatBytes(
Uint8Array.of(4),bx,Fp.toBytes(y))}function pointFromBytes(bytes){_abytes2(bytes,void 0,"Point");let{publicKey:comp,publicKeyUncompressed:uncomp}=lengths,length=bytes.
length,head=bytes[0],tail=bytes.subarray(1);if(length===comp&&(head===2||head===3)){let x=Fp.fromBytes(tail);if(!Fp.isValid(x))throw new Error("bad point: is no\
t on curve, wrong x");let y2=weierstrassEquation(x),y;try{y=Fp.sqrt(y2)}catch(sqrtError){let err=sqrtError instanceof Error?": "+sqrtError.message:"";throw new Error(
"bad point: is not on curve, sqrt error"+err)}assertCompressionIsSupported();let isYOdd=Fp.isOdd(y);return(head&1)===1!==isYOdd&&(y=Fp.neg(y)),{x,y}}else if(length===
uncomp&&head===4){let L=Fp.BYTES,x=Fp.fromBytes(tail.subarray(0,L)),y=Fp.fromBytes(tail.subarray(L,L*2));if(!isValidXY(x,y))throw new Error("bad point: is not o\
n curve");return{x,y}}else throw new Error(`bad point: got length ${length}, expected compressed=${comp} or uncompressed=${uncomp}`)}let encodePoint=extraOpts.toBytes||
pointToBytes2,decodePoint=extraOpts.fromBytes||pointFromBytes;function weierstrassEquation(x){let x2=Fp.sqr(x),x3=Fp.mul(x2,x);return Fp.add(Fp.add(x3,Fp.mul(x,
CURVE.a)),CURVE.b)}function isValidXY(x,y){let left=Fp.sqr(y),right=weierstrassEquation(x);return Fp.eql(left,right)}if(!isValidXY(CURVE.Gx,CURVE.Gy))throw new Error(
"bad curve params: generator point");let _4a3=Fp.mul(Fp.pow(CURVE.a,_3n2),_4n2),_27b2=Fp.mul(Fp.sqr(CURVE.b),BigInt(27));if(Fp.is0(Fp.add(_4a3,_27b2)))throw new Error(
"bad curve params: a or b");function acoord(title,n,banZero=!1){if(!Fp.isValid(n)||banZero&&Fp.is0(n))throw new Error(`bad point coordinate ${title}`);return n}
function aprjpoint(other){if(!(other instanceof Point2))throw new Error("ProjectivePoint expected")}function splitEndoScalarN(k){if(!endo||!endo.basises)throw new Error(
"no endo");return _splitEndoScalar(k,endo.basises,Fn.ORDER)}let toAffineMemo=memoized((p,iz)=>{let{X,Y,Z}=p;if(Fp.eql(Z,Fp.ONE))return{x:X,y:Y};let is0=p.is0();
iz==null&&(iz=is0?Fp.ONE:Fp.inv(Z));let x=Fp.mul(X,iz),y=Fp.mul(Y,iz),zz=Fp.mul(Z,iz);if(is0)return{x:Fp.ZERO,y:Fp.ZERO};if(!Fp.eql(zz,Fp.ONE))throw new Error("\
invZ was invalid");return{x,y}}),assertValidMemo=memoized(p=>{if(p.is0()){if(extraOpts.allowInfinityPoint&&!Fp.is0(p.Y))return;throw new Error("bad point: ZERO")}
let{x,y}=p.toAffine();if(!Fp.isValid(x)||!Fp.isValid(y))throw new Error("bad point: x or y not field elements");if(!isValidXY(x,y))throw new Error("bad point: e\
quation left != right");if(!p.isTorsionFree())throw new Error("bad point: not in prime-order subgroup");return!0});function finishEndo(endoBeta,k1p,k2p,k1neg,k2neg){
return k2p=new Point2(Fp.mul(k2p.X,endoBeta),k2p.Y,k2p.Z),k1p=negateCt(k1neg,k1p),k2p=negateCt(k2neg,k2p),k1p.add(k2p)}class Point2{constructor(X,Y,Z){this.X=acoord(
"x",X),this.Y=acoord("y",Y,!0),this.Z=acoord("z",Z),Object.freeze(this)}static CURVE(){return CURVE}static fromAffine(p){let{x,y}=p||{};if(!p||!Fp.isValid(x)||!Fp.
isValid(y))throw new Error("invalid affine point");if(p instanceof Point2)throw new Error("projective point not allowed");return Fp.is0(x)&&Fp.is0(y)?Point2.ZERO:
new Point2(x,y,Fp.ONE)}static fromBytes(bytes){let P=Point2.fromAffine(decodePoint(_abytes2(bytes,void 0,"point")));return P.assertValidity(),P}static fromHex(hex){
return Point2.fromBytes(ensureBytes("pointHex",hex))}get x(){return this.toAffine().x}get y(){return this.toAffine().y}precompute(windowSize=8,isLazy=!0){return wnaf.
createCache(this,windowSize),isLazy||this.multiply(_3n2),this}assertValidity(){assertValidMemo(this)}hasEvenY(){let{y}=this.toAffine();if(!Fp.isOdd)throw new Error(
"Field doesn't support isOdd");return!Fp.isOdd(y)}equals(other){aprjpoint(other);let{X:X1,Y:Y1,Z:Z1}=this,{X:X2,Y:Y2,Z:Z2}=other,U1=Fp.eql(Fp.mul(X1,Z2),Fp.mul(
X2,Z1)),U2=Fp.eql(Fp.mul(Y1,Z2),Fp.mul(Y2,Z1));return U1&&U2}negate(){return new Point2(this.X,Fp.neg(this.Y),this.Z)}double(){let{a,b}=CURVE,b3=Fp.mul(b,_3n2),
{X:X1,Y:Y1,Z:Z1}=this,X3=Fp.ZERO,Y3=Fp.ZERO,Z3=Fp.ZERO,t0=Fp.mul(X1,X1),t1=Fp.mul(Y1,Y1),t2=Fp.mul(Z1,Z1),t3=Fp.mul(X1,Y1);return t3=Fp.add(t3,t3),Z3=Fp.mul(X1,
Z1),Z3=Fp.add(Z3,Z3),X3=Fp.mul(a,Z3),Y3=Fp.mul(b3,t2),Y3=Fp.add(X3,Y3),X3=Fp.sub(t1,Y3),Y3=Fp.add(t1,Y3),Y3=Fp.mul(X3,Y3),X3=Fp.mul(t3,X3),Z3=Fp.mul(b3,Z3),t2=Fp.
mul(a,t2),t3=Fp.sub(t0,t2),t3=Fp.mul(a,t3),t3=Fp.add(t3,Z3),Z3=Fp.add(t0,t0),t0=Fp.add(Z3,t0),t0=Fp.add(t0,t2),t0=Fp.mul(t0,t3),Y3=Fp.add(Y3,t0),t2=Fp.mul(Y1,Z1),
t2=Fp.add(t2,t2),t0=Fp.mul(t2,t3),X3=Fp.sub(X3,t0),Z3=Fp.mul(t2,t1),Z3=Fp.add(Z3,Z3),Z3=Fp.add(Z3,Z3),new Point2(X3,Y3,Z3)}add(other){aprjpoint(other);let{X:X1,
Y:Y1,Z:Z1}=this,{X:X2,Y:Y2,Z:Z2}=other,X3=Fp.ZERO,Y3=Fp.ZERO,Z3=Fp.ZERO,a=CURVE.a,b3=Fp.mul(CURVE.b,_3n2),t0=Fp.mul(X1,X2),t1=Fp.mul(Y1,Y2),t2=Fp.mul(Z1,Z2),t3=Fp.
add(X1,Y1),t4=Fp.add(X2,Y2);t3=Fp.mul(t3,t4),t4=Fp.add(t0,t1),t3=Fp.sub(t3,t4),t4=Fp.add(X1,Z1);let t5=Fp.add(X2,Z2);return t4=Fp.mul(t4,t5),t5=Fp.add(t0,t2),t4=
Fp.sub(t4,t5),t5=Fp.add(Y1,Z1),X3=Fp.add(Y2,Z2),t5=Fp.mul(t5,X3),X3=Fp.add(t1,t2),t5=Fp.sub(t5,X3),Z3=Fp.mul(a,t4),X3=Fp.mul(b3,t2),Z3=Fp.add(X3,Z3),X3=Fp.sub(t1,
Z3),Z3=Fp.add(t1,Z3),Y3=Fp.mul(X3,Z3),t1=Fp.add(t0,t0),t1=Fp.add(t1,t0),t2=Fp.mul(a,t2),t4=Fp.mul(b3,t4),t1=Fp.add(t1,t2),t2=Fp.sub(t0,t2),t2=Fp.mul(a,t2),t4=Fp.
add(t4,t2),t0=Fp.mul(t1,t4),Y3=Fp.add(Y3,t0),t0=Fp.mul(t5,t4),X3=Fp.mul(t3,X3),X3=Fp.sub(X3,t0),t0=Fp.mul(t3,t1),Z3=Fp.mul(t5,Z3),Z3=Fp.add(Z3,t0),new Point2(X3,
Y3,Z3)}subtract(other){return this.add(other.negate())}is0(){return this.equals(Point2.ZERO)}multiply(scalar){let{endo:endo2}=extraOpts;if(!Fn.isValidNot0(scalar))
throw new Error("invalid scalar: out of range");let point,fake,mul=n=>wnaf.cached(this,n,p=>normalizeZ(Point2,p));if(endo2){let{k1neg,k1,k2neg,k2}=splitEndoScalarN(
scalar),{p:k1p,f:k1f}=mul(k1),{p:k2p,f:k2f}=mul(k2);fake=k1f.add(k2f),point=finishEndo(endo2.beta,k1p,k2p,k1neg,k2neg)}else{let{p,f}=mul(scalar);point=p,fake=f}
return normalizeZ(Point2,[point,fake])[0]}multiplyUnsafe(sc){let{endo:endo2}=extraOpts,p=this;if(!Fn.isValid(sc))throw new Error("invalid scalar: out of range");
if(sc===_0n4||p.is0())return Point2.ZERO;if(sc===_1n4)return p;if(wnaf.hasCache(this))return this.multiply(sc);if(endo2){let{k1neg,k1,k2neg,k2}=splitEndoScalarN(
sc),{p1,p2}=mulEndoUnsafe(Point2,p,k1,k2);return finishEndo(endo2.beta,p1,p2,k1neg,k2neg)}else return wnaf.unsafe(p,sc)}multiplyAndAddUnsafe(Q2,a,b){let sum=this.
multiplyUnsafe(a).add(Q2.multiplyUnsafe(b));return sum.is0()?void 0:sum}toAffine(invertedZ){return toAffineMemo(this,invertedZ)}isTorsionFree(){let{isTorsionFree}=extraOpts;
return cofactor===_1n4?!0:isTorsionFree?isTorsionFree(Point2,this):wnaf.unsafe(this,CURVE_ORDER).is0()}clearCofactor(){let{clearCofactor}=extraOpts;return cofactor===
_1n4?this:clearCofactor?clearCofactor(Point2,this):cofactor<Fn.ORDER?this.multiplyUnsafe(cofactor):wnaf._unsafeLadder(this,cofactor)}isSmallOrder(){return this.
clearCofactor().is0()}toBytes(isCompressed=!0){return _abool2(isCompressed,"isCompressed"),this.assertValidity(),encodePoint(Point2,this,isCompressed)}toHex(isCompressed=!0){
return bytesToHex(this.toBytes(isCompressed))}toString(){return`<Point ${this.is0()?"ZERO":this.toHex()}>`}get px(){return this.X}get py(){return this.X}get pz(){
return this.Z}toRawBytes(isCompressed=!0){return this.toBytes(isCompressed)}_setWindowSize(windowSize){this.precompute(windowSize)}static normalizeZ(points2){return normalizeZ(
Point2,points2)}static msm(points2,scalars){return pippenger(Point2,Fn,points2,scalars)}static fromPrivateKey(privateKey){return Point2.BASE.multiply(_normFnElement(
Fn,privateKey))}}Point2.BASE=new Point2(CURVE.Gx,CURVE.Gy,Fp.ONE),Point2.ZERO=new Point2(Fp.ZERO,Fp.ONE,Fp.ZERO),Point2.Fp=Fp,Point2.Fn=Fn;let bits=Fn.BITS,wnaf=new wNAF(
Point2,extraOpts.endo?Math.ceil(bits/2):bits);return Point2.BASE.precompute(8),Point2}function pprefix(hasEvenY){return Uint8Array.of(hasEvenY?2:3)}function getWLengths(Fp,Fn){return{secretKey:Fn.BYTES,publicKey:1+Fp.BYTES,publicKeyUncompressed:1+2*Fp.BYTES,publicKeyHasPrefix:!0,signature:2*Fn.BYTES}}function ecdh(Point2,ecdhOpts={}){
let{Fn}=Point2,randomBytes_=ecdhOpts.randomBytes||randomBytes,lengths=Object.assign(getWLengths(Point2.Fp,Fn),{seed:getMinHashLength(Fn.ORDER)});function isValidSecretKey(secretKey){
try{return!!_normFnElement(Fn,secretKey)}catch{return!1}}function isValidPublicKey(publicKey,isCompressed){let{publicKey:comp,publicKeyUncompressed}=lengths;try{
let l=publicKey.length;return isCompressed===!0&&l!==comp||isCompressed===!1&&l!==publicKeyUncompressed?!1:!!Point2.fromBytes(publicKey)}catch{return!1}}function randomSecretKey(seed=randomBytes_(
lengths.seed)){return mapHashToField(_abytes2(seed,lengths.seed,"seed"),Fn.ORDER)}function getPublicKey(secretKey,isCompressed=!0){return Point2.BASE.multiply(_normFnElement(
Fn,secretKey)).toBytes(isCompressed)}function keygen(seed){let secretKey=randomSecretKey(seed);return{secretKey,publicKey:getPublicKey(secretKey)}}function isProbPub(item){
if(typeof item=="bigint")return!1;if(item instanceof Point2)return!0;let{secretKey,publicKey,publicKeyUncompressed}=lengths;if(Fn.allowedLengths||secretKey===publicKey)
return;let l=ensureBytes("key",item).length;return l===publicKey||l===publicKeyUncompressed}function getSharedSecret(secretKeyA,publicKeyB,isCompressed=!0){if(isProbPub(
secretKeyA)===!0)throw new Error("first arg must be private key");if(isProbPub(publicKeyB)===!1)throw new Error("second arg must be public key");let s=_normFnElement(
Fn,secretKeyA);return Point2.fromHex(publicKeyB).multiply(s).toBytes(isCompressed)}return Object.freeze({getPublicKey,getSharedSecret,keygen,Point:Point2,utils:{
isValidSecretKey,isValidPublicKey,randomSecretKey,isValidPrivateKey:isValidSecretKey,randomPrivateKey:randomSecretKey,normPrivateKeyToScalar:key=>_normFnElement(
Fn,key),precompute(windowSize=8,point=Point2.BASE){return point.precompute(windowSize,!1)}},lengths})}function ecdsa(Point2,hash,ecdsaOpts={}){ahash(hash),_validateObject(
ecdsaOpts,{},{hmac:"function",lowS:"boolean",randomBytes:"function",bits2int:"function",bits2int_modN:"function"});let randomBytes4=ecdsaOpts.randomBytes||randomBytes,
hmac2=ecdsaOpts.hmac||((key,...msgs)=>hmac(hash,key,concatBytes(...msgs))),{Fp,Fn}=Point2,{ORDER:CURVE_ORDER,BITS:fnBits}=Fn,{keygen,getPublicKey,getSharedSecret,
utils:utils2,lengths}=ecdh(Point2,ecdsaOpts),defaultSigOpts={prehash:!1,lowS:typeof ecdsaOpts.lowS=="boolean"?ecdsaOpts.lowS:!1,format:void 0,extraEntropy:!1},defaultSigOpts_format="\
compact";function isBiggerThanHalfOrder(number){let HALF=CURVE_ORDER>>_1n4;return number>HALF}function validateRS(title,num2){if(!Fn.isValidNot0(num2))throw new Error(
`invalid signature ${title}: out of range 1..Point.Fn.ORDER`);return num2}function validateSigLength(bytes,format){validateSigFormat(format);let size=lengths.signature,
sizer=format==="compact"?size:format==="recovered"?size+1:void 0;return _abytes2(bytes,sizer,`${format} signature`)}class Signature{constructor(r,s,recovery){this.
r=validateRS("r",r),this.s=validateRS("s",s),recovery!=null&&(this.recovery=recovery),Object.freeze(this)}static fromBytes(bytes,format=defaultSigOpts_format){validateSigLength(
bytes,format);let recid;if(format==="der"){let{r:r2,s:s2}=DER.toSig(_abytes2(bytes));return new Signature(r2,s2)}format==="recovered"&&(recid=bytes[0],format="c\
ompact",bytes=bytes.subarray(1));let L=Fn.BYTES,r=bytes.subarray(0,L),s=bytes.subarray(L,L*2);return new Signature(Fn.fromBytes(r),Fn.fromBytes(s),recid)}static fromHex(hex,format){
return this.fromBytes(hexToBytes(hex),format)}addRecoveryBit(recovery){return new Signature(this.r,this.s,recovery)}recoverPublicKey(messageHash){let FIELD_ORDER=Fp.
ORDER,{r,s,recovery:rec}=this;if(rec==null||![0,1,2,3].includes(rec))throw new Error("recovery id invalid");if(CURVE_ORDER*_2n2<FIELD_ORDER&&rec>1)throw new Error(
"recovery id is ambiguous for h>1 curve");let radj=rec===2||rec===3?r+CURVE_ORDER:r;if(!Fp.isValid(radj))throw new Error("recovery id 2 or 3 invalid");let x=Fp.
toBytes(radj),R=Point2.fromBytes(concatBytes(pprefix((rec&1)===0),x)),ir=Fn.inv(radj),h=bits2int_modN(ensureBytes("msgHash",messageHash)),u1=Fn.create(-h*ir),u2=Fn.
create(s*ir),Q2=Point2.BASE.multiplyUnsafe(u1).add(R.multiplyUnsafe(u2));if(Q2.is0())throw new Error("point at infinify");return Q2.assertValidity(),Q2}hasHighS(){
return isBiggerThanHalfOrder(this.s)}toBytes(format=defaultSigOpts_format){if(validateSigFormat(format),format==="der")return hexToBytes(DER.hexFromSig(this));let r=Fn.
toBytes(this.r),s=Fn.toBytes(this.s);if(format==="recovered"){if(this.recovery==null)throw new Error("recovery bit must be present");return concatBytes(Uint8Array.
of(this.recovery),r,s)}return concatBytes(r,s)}toHex(format){return bytesToHex(this.toBytes(format))}assertValidity(){}static fromCompact(hex){return Signature.
fromBytes(ensureBytes("sig",hex),"compact")}static fromDER(hex){return Signature.fromBytes(ensureBytes("sig",hex),"der")}normalizeS(){return this.hasHighS()?new Signature(
this.r,Fn.neg(this.s),this.recovery):this}toDERRawBytes(){return this.toBytes("der")}toDERHex(){return bytesToHex(this.toBytes("der"))}toCompactRawBytes(){return this.
toBytes("compact")}toCompactHex(){return bytesToHex(this.toBytes("compact"))}}let bits2int=ecdsaOpts.bits2int||function(bytes){if(bytes.length>8192)throw new Error(
"input is too large");let num2=bytesToNumberBE(bytes),delta=bytes.length*8-fnBits;return delta>0?num2>>BigInt(delta):num2},bits2int_modN=ecdsaOpts.bits2int_modN||
function(bytes){return Fn.create(bits2int(bytes))},ORDER_MASK=bitMask(fnBits);function int2octets(num2){return aInRange("num < 2^"+fnBits,num2,_0n4,ORDER_MASK),
Fn.toBytes(num2)}function validateMsgAndHash(message,prehash){return _abytes2(message,void 0,"message"),prehash?_abytes2(hash(message),void 0,"prehashed message"):
message}function prepSig(message,privateKey,opts){if(["recovered","canonical"].some(k=>k in opts))throw new Error("sign() legacy options not supported");let{lowS,
prehash,extraEntropy}=validateSigOpts(opts,defaultSigOpts);message=validateMsgAndHash(message,prehash);let h1int=bits2int_modN(message),d=_normFnElement(Fn,privateKey),
seedArgs=[int2octets(d),int2octets(h1int)];if(extraEntropy!=null&&extraEntropy!==!1){let e=extraEntropy===!0?randomBytes4(lengths.secretKey):extraEntropy;seedArgs.
push(ensureBytes("extraEntropy",e))}let seed=concatBytes(...seedArgs),m=h1int;function k2sig(kBytes){let k=bits2int(kBytes);if(!Fn.isValidNot0(k))return;let ik=Fn.
inv(k),q=Point2.BASE.multiply(k).toAffine(),r=Fn.create(q.x);if(r===_0n4)return;let s=Fn.create(ik*Fn.create(m+r*d));if(s===_0n4)return;let recovery=(q.x===r?0:
2)|Number(q.y&_1n4),normS=s;return lowS&&isBiggerThanHalfOrder(s)&&(normS=Fn.neg(s),recovery^=1),new Signature(r,normS,recovery)}return{seed,k2sig}}function sign2(message,secretKey,opts={}){
message=ensureBytes("message",message);let{seed,k2sig}=prepSig(message,secretKey,opts);return createHmacDrbg(hash.outputLen,Fn.BYTES,hmac2)(seed,k2sig)}function tryParsingSig(sg){
let sig,isHex=typeof sg=="string"||isBytes(sg),isObj=!isHex&&sg!==null&&typeof sg=="object"&&typeof sg.r=="bigint"&&typeof sg.s=="bigint";if(!isHex&&!isObj)throw new Error(
"invalid signature, expected Uint8Array, hex string or Signature instance");if(isObj)sig=new Signature(sg.r,sg.s);else if(isHex){try{sig=Signature.fromBytes(ensureBytes(
"sig",sg),"der")}catch(derError){if(!(derError instanceof DER.Err))throw derError}if(!sig)try{sig=Signature.fromBytes(ensureBytes("sig",sg),"compact")}catch{return!1}}
return sig||!1}function verify(signature,message,publicKey,opts={}){let{lowS,prehash,format}=validateSigOpts(opts,defaultSigOpts);if(publicKey=ensureBytes("publ\
icKey",publicKey),message=validateMsgAndHash(ensureBytes("message",message),prehash),"strict"in opts)throw new Error("options.strict was renamed to lowS");let sig=format===
void 0?tryParsingSig(signature):Signature.fromBytes(ensureBytes("sig",signature),format);if(sig===!1)return!1;try{let P=Point2.fromBytes(publicKey);if(lowS&&sig.
hasHighS())return!1;let{r,s}=sig,h=bits2int_modN(message),is=Fn.inv(s),u1=Fn.create(h*is),u2=Fn.create(r*is),R=Point2.BASE.multiplyUnsafe(u1).add(P.multiplyUnsafe(
u2));return R.is0()?!1:Fn.create(R.x)===r}catch{return!1}}function recoverPublicKey(signature,message,opts={}){let{prehash}=validateSigOpts(opts,defaultSigOpts);
return message=validateMsgAndHash(message,prehash),Signature.fromBytes(signature,"recovered").recoverPublicKey(message).toBytes()}return Object.freeze({keygen,getPublicKey,
getSharedSecret,utils:utils2,lengths,Point:Point2,sign:sign2,verify,recoverPublicKey,Signature,hash})}function _weierstrass_legacy_opts_to_new(c){let CURVE={a:c.a,b:c.b,p:c.Fp.ORDER,n:c.n,h:c.h,Gx:c.Gx,Gy:c.Gy},Fp=c.Fp,allowedLengths=c.allowedPrivateKeyLengths?Array.
from(new Set(c.allowedPrivateKeyLengths.map(l=>Math.ceil(l/2)))):void 0,Fn=Field(CURVE.n,{BITS:c.nBitLength,allowedLengths,modFromBytes:c.wrapPrivateKey}),curveOpts={
Fp,Fn,allowInfinityPoint:c.allowInfinityPoint,endo:c.endo,isTorsionFree:c.isTorsionFree,clearCofactor:c.clearCofactor,fromBytes:c.fromBytes,toBytes:c.toBytes};return{
CURVE,curveOpts}}function _ecdsa_legacy_opts_to_new(c){let{CURVE,curveOpts}=_weierstrass_legacy_opts_to_new(c),ecdsaOpts={hmac:c.hmac,randomBytes:c.randomBytes,
lowS:c.lowS,bits2int:c.bits2int,bits2int_modN:c.bits2int_modN};return{CURVE,curveOpts,hash:c.hash,ecdsaOpts}}function _ecdsa_new_output_to_legacy(c,_ecdsa){let Point2=_ecdsa.Point;return Object.assign({},_ecdsa,{ProjectivePoint:Point2,CURVE:Object.assign({},c,nLength(Point2.
Fn.ORDER,Point2.Fn.BITS))})}function weierstrass(c){let{CURVE,curveOpts,hash,ecdsaOpts}=_ecdsa_legacy_opts_to_new(c),Point2=weierstrassN(CURVE,curveOpts),signs=ecdsa(
Point2,hash,ecdsaOpts);return _ecdsa_new_output_to_legacy(c,signs)}function createCurve(curveDef,defHash){let create=hash=>weierstrass({...curveDef,hash});return{...create(defHash),create}}var secp256k1_CURVE={p:BigInt("0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2f"),n:BigInt("0xfffffffffffffffffffffffffffffffebaaedce6af48a03b\
bfd25e8cd0364141"),h:BigInt(1),a:BigInt(0),b:BigInt(7),Gx:BigInt("0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798"),Gy:BigInt("0x483ada7726a3\
c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8")},secp256k1_ENDO={beta:BigInt("0x7ae96a2b657c07106e64479eac3434e99cf0497512f58995c1396c28719501ee"),basises:[
[BigInt("0x3086d221a7d46bcde86c90e49284eb15"),-BigInt("0xe4437ed6010e88286f547fa90abfe4c3")],[BigInt("0x114ca50f7a8e2f3f657c1108d9d44cfd8"),BigInt("0x3086d221a7\
d46bcde86c90e49284eb15")]]},_0n5=BigInt(0),_1n5=BigInt(1),_2n3=BigInt(2);function sqrtMod(y){let P=secp256k1_CURVE.p,_3n3=BigInt(3),_6n=BigInt(6),_11n=BigInt(11),
_22n=BigInt(22),_23n=BigInt(23),_44n=BigInt(44),_88n=BigInt(88),b2=y*y*y%P,b3=b2*b2*y%P,b6=pow2(b3,_3n3,P)*b3%P,b9=pow2(b6,_3n3,P)*b3%P,b11=pow2(b9,_2n3,P)*b2%P,
b22=pow2(b11,_11n,P)*b11%P,b44=pow2(b22,_22n,P)*b22%P,b88=pow2(b44,_44n,P)*b44%P,b176=pow2(b88,_88n,P)*b88%P,b220=pow2(b176,_44n,P)*b44%P,b223=pow2(b220,_3n3,P)*
b3%P,t1=pow2(b223,_23n,P)*b22%P,t2=pow2(t1,_6n,P)*b2%P,root=pow2(t2,_2n3,P);if(!Fpk1.eql(Fpk1.sqr(root),y))throw new Error("Cannot find square root");return root}
var Fpk1=Field(secp256k1_CURVE.p,{sqrt:sqrtMod}),secp256k1=createCurve({...secp256k1_CURVE,Fp:Fpk1,lowS:!0,endo:secp256k1_ENDO},sha256);function taggedHash(tag,...messages){
let tagH=sha256(utf8ToBytes(tag));return sha256(concatBytes(tagH,tagH,...messages))}var pointToBytes=point=>point.toBytes(!0).slice(1),Pointk1=secp256k1.Point,hasEven=y=>y%
_2n3===_0n5;function schnorrGetExtPubKey(priv){let{Fn,BASE}=Pointk1,d_=_normFnElement(Fn,priv),p=BASE.multiply(d_);return{scalar:hasEven(p.y)?d_:Fn.neg(d_),bytes:pointToBytes(
p)}}function lift_x(x){let Fp=Fpk1;if(!Fp.isValidNot0(x))throw new Error("invalid x: Fail if x \u2265 p");let xx=Fp.create(x*x),c=Fp.create(xx*x+BigInt(7)),y=Fp.
sqrt(c);hasEven(y)||(y=Fp.neg(y));let p=Pointk1.fromAffine({x,y});return p.assertValidity(),p}var num=bytesToNumberBE;function challenge(...args){return Pointk1.
Fn.create(num(taggedHash("BIP0340/challenge",...args)))}function schnorrGetPublicKey(secretKey){return schnorrGetExtPubKey(secretKey).bytes}function schnorrSign(message,secretKey,auxRand=randomBytes(
32)){let{Fn}=Pointk1,m=ensureBytes("message",message),{bytes:px,scalar:d}=schnorrGetExtPubKey(secretKey),a=ensureBytes("auxRand",auxRand,32),t=Fn.toBytes(d^num(
taggedHash("BIP0340/aux",a))),rand=taggedHash("BIP0340/nonce",t,px,m),{bytes:rx,scalar:k}=schnorrGetExtPubKey(rand),e=challenge(rx,px,m),sig=new Uint8Array(64);
if(sig.set(rx,0),sig.set(Fn.toBytes(Fn.create(k+e*d)),32),!schnorrVerify(sig,m,px))throw new Error("sign: Invalid signature produced");return sig}function schnorrVerify(signature,message,publicKey){
let{Fn,BASE}=Pointk1,sig=ensureBytes("signature",signature,64),m=ensureBytes("message",message),pub=ensureBytes("publicKey",publicKey,32);try{let P=lift_x(num(pub)),
r=num(sig.subarray(0,32));if(!inRange(r,_1n5,secp256k1_CURVE.p))return!1;let s=num(sig.subarray(32,64));if(!inRange(s,_1n5,secp256k1_CURVE.n))return!1;let e=challenge(
Fn.toBytes(r),pointToBytes(P),m),R=BASE.multiplyUnsafe(s).add(P.multiplyUnsafe(Fn.neg(e))),{x,y}=R.toAffine();return!(R.is0()||!hasEven(y)||x!==r)}catch{return!1}}
var schnorr=(()=>{let randomSecretKey=(seed=randomBytes(48))=>mapHashToField(seed,secp256k1_CURVE.n);secp256k1.utils.randomSecretKey;function keygen(seed){let secretKey=randomSecretKey(
seed);return{secretKey,publicKey:schnorrGetPublicKey(secretKey)}}return{keygen,getPublicKey:schnorrGetPublicKey,sign:schnorrSign,verify:schnorrVerify,Point:Pointk1,
utils:{randomSecretKey,randomPrivateKey:randomSecretKey,taggedHash,lift_x,pointToBytes,numberToBytesBE,bytesToNumberBE,mod},lengths:{secretKey:32,publicKey:32,publicKeyHasPrefix:!1,
signature:64,seed:48}}})();function isBytes2(a){return a instanceof Uint8Array||ArrayBuffer.isView(a)&&a.constructor.name==="Uint8Array"}function isArrayOf(isString,arr){return Array.isArray(arr)?arr.length===0?!0:isString?arr.every(item=>typeof item=="string"):arr.every(item=>Number.isSafeInteger(
item)):!1}function afn(input){if(typeof input!="function")throw new Error("function expected");return!0}function astr(label4,input){if(typeof input!="string")throw new Error(
`${label4}: string expected`);return!0}function anumber2(n){if(!Number.isSafeInteger(n))throw new Error(`invalid integer: ${n}`)}function aArr(input){if(!Array.
isArray(input))throw new Error("array expected")}function astrArr(label4,input){if(!isArrayOf(!0,input))throw new Error(`${label4}: array of strings expected`)}
function anumArr(label4,input){if(!isArrayOf(!1,input))throw new Error(`${label4}: array of numbers expected`)}function chain(...args){let id=a=>a,wrap=(a,b)=>c=>a(
b(c)),encode=args.map(x=>x.encode).reduceRight(wrap,id),decode=args.map(x=>x.decode).reduce(wrap,id);return{encode,decode}}function alphabet(letters){let lettersA=typeof letters==
"string"?letters.split(""):letters,len=lettersA.length;astrArr("alphabet",lettersA);let indexes=new Map(lettersA.map((l,i)=>[l,i]));return{encode:digits2=>(aArr(
digits2),digits2.map(i=>{if(!Number.isSafeInteger(i)||i<0||i>=len)throw new Error(`alphabet.encode: digit index outside alphabet "${i}". Allowed: ${letters}`);return lettersA[i]})),
decode:input=>(aArr(input),input.map(letter=>{astr("alphabet.decode",letter);let i=indexes.get(letter);if(i===void 0)throw new Error(`Unknown letter: "${letter}\
". Allowed: ${letters}`);return i}))}}function join(separator=""){return astr("join",separator),{encode:from=>(astrArr("join.decode",from),from.join(separator)),
decode:to=>(astr("join.decode",to),to.split(separator))}}function padding(bits,chr="="){return anumber2(bits),astr("padding",chr),{encode(data){for(astrArr("pad\
ding.encode",data);data.length*bits%8;)data.push(chr);return data},decode(input){astrArr("padding.decode",input);let end=input.length;if(end*bits%8)throw new Error(
"padding: invalid, string should have whole number of bytes");for(;end>0&&input[end-1]===chr;end--)if((end-1)*bits%8===0)throw new Error("padding: invalid, stri\
ng has too much padding");return input.slice(0,end)}}}function convertRadix(data,from,to){if(from<2)throw new Error(`convertRadix: invalid from=${from}, base cannot be less than 2`);if(to<2)throw new Error(`convert\
Radix: invalid to=${to}, base cannot be less than 2`);if(aArr(data),!data.length)return[];let pos=0,res=[],digits2=Array.from(data,d=>{if(anumber2(d),d<0||d>=from)
throw new Error(`invalid integer: ${d}`);return d}),dlen=digits2.length;for(;;){let carry=0,done=!0;for(let i=pos;i<dlen;i++){let digit=digits2[i],fromCarry=from*
carry,digitBase=fromCarry+digit;if(!Number.isSafeInteger(digitBase)||fromCarry/from!==carry||digitBase-digit!==fromCarry)throw new Error("convertRadix: carry ov\
erflow");let div=digitBase/to;carry=digitBase%to;let rounded=Math.floor(div);if(digits2[i]=rounded,!Number.isSafeInteger(rounded)||rounded*to+carry!==digitBase)
throw new Error("convertRadix: carry overflow");if(done)rounded?done=!1:pos=i;else continue}if(res.push(carry),done)break}for(let i=0;i<data.length-1&&data[i]===
0;i++)res.push(0);return res.reverse()}var gcd=(a,b)=>b===0?a:gcd(b,a%b),radix2carry=(from,to)=>from+(to-gcd(from,to)),powers=(()=>{let res=[];for(let i=0;i<40;i++)
res.push(2**i);return res})();function convertRadix2(data,from,to,padding2){if(aArr(data),from<=0||from>32)throw new Error(`convertRadix2: wrong from=${from}`);
if(to<=0||to>32)throw new Error(`convertRadix2: wrong to=${to}`);if(radix2carry(from,to)>32)throw new Error(`convertRadix2: carry overflow from=${from} to=${to}\
 carryBits=${radix2carry(from,to)}`);let carry=0,pos=0,max=powers[from],mask=powers[to]-1,res=[];for(let n of data){if(anumber2(n),n>=max)throw new Error(`conve\
rtRadix2: invalid data word=${n} from=${from}`);if(carry=carry<<from|n,pos+from>32)throw new Error(`convertRadix2: carry overflow pos=${pos} from=${from}`);for(pos+=
from;pos>=to;pos-=to)res.push((carry>>pos-to&mask)>>>0);let pow=powers[pos];if(pow===void 0)throw new Error("invalid carry");carry&=pow-1}if(carry=carry<<to-pos&
mask,!padding2&&pos>=from)throw new Error("Excess padding");if(!padding2&&carry>0)throw new Error(`Non-zero padding: ${carry}`);return padding2&&pos>0&&res.push(
carry>>>0),res}function radix(num2){anumber2(num2);let _256=2**8;return{encode:bytes=>{if(!isBytes2(bytes))throw new Error("radix.encode input should be Uint8Ar\
ray");return convertRadix(Array.from(bytes),_256,num2)},decode:digits2=>(anumArr("radix.decode",digits2),Uint8Array.from(convertRadix(digits2,num2,_256)))}}function radix2(bits,revPadding=!1){
if(anumber2(bits),bits<=0||bits>32)throw new Error("radix2: bits should be in (0..32]");if(radix2carry(8,bits)>32||radix2carry(bits,8)>32)throw new Error("radix\
2: carry overflow");return{encode:bytes=>{if(!isBytes2(bytes))throw new Error("radix2.encode input should be Uint8Array");return convertRadix2(Array.from(bytes),
8,bits,!revPadding)},decode:digits2=>(anumArr("radix2.decode",digits2),Uint8Array.from(convertRadix2(digits2,bits,8,revPadding)))}}function unsafeWrapper(fn){return afn(
fn),function(...args){try{return fn.apply(null,args)}catch{}}}function checksum(len,fn){return anumber2(len),afn(fn),{encode(data){if(!isBytes2(data))throw new Error(
"checksum.encode: input should be Uint8Array");let sum=fn(data).slice(0,len),res=new Uint8Array(data.length+len);return res.set(data),res.set(sum,data.length),res},
decode(data){if(!isBytes2(data))throw new Error("checksum.decode: input should be Uint8Array");let payload=data.slice(0,-len),oldChecksum=data.slice(-len),newChecksum=fn(
payload).slice(0,len);for(let i=0;i<len;i++)if(newChecksum[i]!==oldChecksum[i])throw new Error("Invalid checksum");return payload}}}var utils={alphabet,chain,checksum,
convertRadix,convertRadix2,radix,radix2,join,padding};var genBase58=abc=>chain(radix(58),alphabet(abc),join("")),base58=genBase58("123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz");var createBase58check=sha2562=>chain(checksum(4,data=>sha2562(sha2562(data))),base58);var BECH_ALPHABET=chain(alphabet("qpzry9x8gf2tvdw0s3jn54khce6mua7l"),join("")),POLYMOD_GENERATORS=[996825010,642813549,513874426,1027748829,705979059];function bech32Polymod(pre){
let b=pre>>25,chk=(pre&33554431)<<5;for(let i=0;i<POLYMOD_GENERATORS.length;i++)(b>>i&1)===1&&(chk^=POLYMOD_GENERATORS[i]);return chk}function bechChecksum(prefix,words,encodingConst=1){
let len=prefix.length,chk=1;for(let i=0;i<len;i++){let c=prefix.charCodeAt(i);if(c<33||c>126)throw new Error(`Invalid prefix (${prefix})`);chk=bech32Polymod(chk)^
c>>5}chk=bech32Polymod(chk);for(let i=0;i<len;i++)chk=bech32Polymod(chk)^prefix.charCodeAt(i)&31;for(let v of words)chk=bech32Polymod(chk)^v;for(let i=0;i<6;i++)
chk=bech32Polymod(chk);return chk^=encodingConst,BECH_ALPHABET.encode(convertRadix2([chk%powers[30]],30,5,!1))}function genBech32(encoding){let ENCODING_CONST=encoding===
"bech32"?1:734539939,_words=radix2(5),fromWords=_words.decode,toWords=_words.encode,fromWordsUnsafe=unsafeWrapper(fromWords);function encode(prefix,words,limit=90){
astr("bech32.encode prefix",prefix),isBytes2(words)&&(words=Array.from(words)),anumArr("bech32.encode",words);let plen=prefix.length;if(plen===0)throw new TypeError(
`Invalid prefix length ${plen}`);let actualLength=plen+7+words.length;if(limit!==!1&&actualLength>limit)throw new TypeError(`Length ${actualLength} exceeds limi\
t ${limit}`);let lowered=prefix.toLowerCase(),sum=bechChecksum(lowered,words,ENCODING_CONST);return`${lowered}1${BECH_ALPHABET.encode(words)}${sum}`}function decode(str,limit=90){
astr("bech32.decode input",str);let slen=str.length;if(slen<8||limit!==!1&&slen>limit)throw new TypeError(`invalid string length: ${slen} (${str}). Expected (8.\
.${limit})`);let lowered=str.toLowerCase();if(str!==lowered&&str!==str.toUpperCase())throw new Error("String must be lowercase or uppercase");let sepIndex=lowered.
lastIndexOf("1");if(sepIndex===0||sepIndex===-1)throw new Error('Letter "1" must be present between prefix and data only');let prefix=lowered.slice(0,sepIndex),
data=lowered.slice(sepIndex+1);if(data.length<6)throw new Error("Data must be at least 6 characters long");let words=BECH_ALPHABET.decode(data).slice(0,-6),sum=bechChecksum(
prefix,words,ENCODING_CONST);if(!data.endsWith(sum))throw new Error(`Invalid checksum in ${str}: expected "${sum}"`);return{prefix,words}}let decodeUnsafe=unsafeWrapper(
decode);function decodeToBytes(str){let{prefix,words}=decode(str,!1);return{prefix,words,bytes:fromWords(words)}}function encodeFromBytes(prefix,bytes){return encode(
prefix,toWords(bytes))}return{encode,decode,encodeFromBytes,decodeToBytes,decodeUnsafe,fromWords,fromWordsUnsafe,toWords}}var bech32=genBech32("bech32");var _0n6=BigInt(0),_1n6=BigInt(1),_2n4=BigInt(2),_7n2=BigInt(7),_256n=BigInt(256),_0x71n=BigInt(113),SHA3_PI=[],SHA3_ROTL=[],_SHA3_IOTA=[];for(let round=0,R=_1n6,
x=1,y=0;round<24;round++){[x,y]=[y,(2*x+3*y)%5],SHA3_PI.push(2*(5*y+x)),SHA3_ROTL.push((round+1)*(round+2)/2%64);let t=_0n6;for(let j=0;j<7;j++)R=(R<<_1n6^(R>>_7n2)*
_0x71n)%_256n,R&_2n4&&(t^=_1n6<<(_1n6<<BigInt(j))-_1n6);_SHA3_IOTA.push(t)}var IOTAS=split(_SHA3_IOTA,!0),SHA3_IOTA_H=IOTAS[0],SHA3_IOTA_L=IOTAS[1],rotlH=(h,l,s)=>s>
32?rotlBH(h,l,s):rotlSH(h,l,s),rotlL=(h,l,s)=>s>32?rotlBL(h,l,s):rotlSL(h,l,s);function keccakP(s,rounds=24){let B=new Uint32Array(10);for(let round=24-rounds;round<
24;round++){for(let x=0;x<10;x++)B[x]=s[x]^s[x+10]^s[x+20]^s[x+30]^s[x+40];for(let x=0;x<10;x+=2){let idx1=(x+8)%10,idx0=(x+2)%10,B0=B[idx0],B1=B[idx0+1],Th=rotlH(
B0,B1,1)^B[idx1],Tl=rotlL(B0,B1,1)^B[idx1+1];for(let y=0;y<50;y+=10)s[x+y]^=Th,s[x+y+1]^=Tl}let curH=s[2],curL=s[3];for(let t=0;t<24;t++){let shift=SHA3_ROTL[t],
Th=rotlH(curH,curL,shift),Tl=rotlL(curH,curL,shift),PI=SHA3_PI[t];curH=s[PI],curL=s[PI+1],s[PI]=Th,s[PI+1]=Tl}for(let y=0;y<50;y+=10){for(let x=0;x<10;x++)B[x]=
s[y+x];for(let x=0;x<10;x++)s[y+x]^=~B[(x+2)%10]&B[(x+4)%10]}s[0]^=SHA3_IOTA_H[round],s[1]^=SHA3_IOTA_L[round]}clean(B)}var Keccak=class _Keccak extends Hash{constructor(blockLen,suffix,outputLen,enableXOF=!1,rounds=24){
if(super(),this.pos=0,this.posOut=0,this.finished=!1,this.destroyed=!1,this.enableXOF=!1,this.blockLen=blockLen,this.suffix=suffix,this.outputLen=outputLen,this.
enableXOF=enableXOF,this.rounds=rounds,anumber(outputLen),!(0<blockLen&&blockLen<200))throw new Error("only keccak-f1600 function is supported");this.state=new Uint8Array(
200),this.state32=u32(this.state)}clone(){return this._cloneInto()}keccak(){swap32IfBE(this.state32),keccakP(this.state32,this.rounds),swap32IfBE(this.state32),
this.posOut=0,this.pos=0}update(data){aexists(this),data=toBytes(data),abytes(data);let{blockLen,state}=this,len=data.length;for(let pos=0;pos<len;){let take2=Math.
min(blockLen-this.pos,len-pos);for(let i=0;i<take2;i++)state[this.pos++]^=data[pos++];this.pos===blockLen&&this.keccak()}return this}finish(){if(this.finished)return;
this.finished=!0;let{state,suffix,pos,blockLen}=this;state[pos]^=suffix,(suffix&128)!==0&&pos===blockLen-1&&this.keccak(),state[blockLen-1]^=128,this.keccak()}writeInto(out){
aexists(this,!1),abytes(out),this.finish();let bufferOut=this.state,{blockLen}=this;for(let pos=0,len=out.length;pos<len;){this.posOut>=blockLen&&this.keccak();
let take2=Math.min(blockLen-this.posOut,len-pos);out.set(bufferOut.subarray(this.posOut,this.posOut+take2),pos),this.posOut+=take2,pos+=take2}return out}xofInto(out){
if(!this.enableXOF)throw new Error("XOF is not possible for this instance");return this.writeInto(out)}xof(bytes){return anumber(bytes),this.xofInto(new Uint8Array(
bytes))}digestInto(out){if(aoutput(out,this),this.finished)throw new Error("digest() was already called");return this.writeInto(out),this.destroy(),out}digest(){
return this.digestInto(new Uint8Array(this.outputLen))}destroy(){this.destroyed=!0,clean(this.state)}_cloneInto(to){let{blockLen,suffix,outputLen,rounds,enableXOF}=this;
return to||(to=new _Keccak(blockLen,suffix,outputLen,enableXOF,rounds)),to.state32.set(this.state32),to.pos=this.pos,to.posOut=this.posOut,to.finished=this.finished,
to.rounds=rounds,to.suffix=suffix,to.outputLen=outputLen,to.enableXOF=enableXOF,to.destroyed=this.destroyed,to}},gen=(suffix,blockLen,outputLen)=>createHasher(()=>new Keccak(
blockLen,suffix,outputLen));var keccak_256=gen(1,136,256/8);function extract(hash,ikm,salt){return ahash(hash),salt===void 0&&(salt=new Uint8Array(hash.outputLen)),hmac(hash,toBytes(salt),toBytes(ikm))}var HKDF_COUNTER=Uint8Array.
from([0]),EMPTY_BUFFER=Uint8Array.of();function expand(hash,prk,info,length=32){ahash(hash),anumber(length);let olen=hash.outputLen;if(length>255*olen)throw new Error(
"Length should be <= 255*HashLen");let blocks=Math.ceil(length/olen);info===void 0&&(info=EMPTY_BUFFER);let okm=new Uint8Array(blocks*olen),HMAC2=hmac.create(hash,
prk),HMACTmp=HMAC2._cloneInto(),T=new Uint8Array(HMAC2.outputLen);for(let counter=0;counter<blocks;counter++)HKDF_COUNTER[0]=counter+1,HMACTmp.update(counter===
0?EMPTY_BUFFER:T).update(info).update(HKDF_COUNTER).digestInto(T),okm.set(T,olen*counter),HMAC2._cloneInto(HMACTmp);return HMAC2.destroy(),HMACTmp.destroy(),clean(
T,HKDF_COUNTER),okm.slice(0,length)}var hkdf=(hash,ikm,salt,info,length)=>expand(hash,extract(hash,ikm,salt),info,length);function pbkdf2Init(hash,_password,_salt,_opts){ahash(hash);let opts=checkOpts({dkLen:32,asyncTick:10},_opts),{c,dkLen,asyncTick}=opts;if(anumber(c),anumber(dkLen),
anumber(asyncTick),c<1)throw new Error("iterations (c) should be >= 1");let password=kdfInputToBytes(_password),salt=kdfInputToBytes(_salt),DK=new Uint8Array(dkLen),
PRF=hmac.create(hash,password),PRFSalt=PRF._cloneInto().update(salt);return{c,dkLen,asyncTick,DK,PRF,PRFSalt}}function pbkdf2Output(PRF,PRFSalt,DK,prfW,u){return PRF.
destroy(),PRFSalt.destroy(),prfW&&prfW.destroy(),clean(u),DK}function pbkdf2(hash,password,salt,opts){let{c,dkLen,DK,PRF,PRFSalt}=pbkdf2Init(hash,password,salt,
opts),prfW,arr=new Uint8Array(4),view=createView(arr),u=new Uint8Array(PRF.outputLen);for(let ti=1,pos=0;pos<dkLen;ti++,pos+=PRF.outputLen){let Ti=DK.subarray(pos,
pos+PRF.outputLen);view.setInt32(0,ti,!1),(prfW=PRFSalt._cloneInto(prfW)).update(arr).digestInto(u),Ti.set(u.subarray(0,Ti.length));for(let ui=1;ui<c;ui++){PRF.
_cloneInto(prfW).update(u).digestInto(u);for(let i=0;i<Ti.length;i++)Ti[i]^=u[i]}}return pbkdf2Output(PRF,PRFSalt,DK,prfW,u)}var isJapanese=wordlist2=>wordlist2[0]==="\u3042\u3044\u3053\u304F\u3057\u3093";function nfkd(str){if(typeof str!="string")throw new TypeError("invalid mnemonic\
 type: "+typeof str);return str.normalize("NFKD")}function normalize(str){let norm=nfkd(str),words=norm.split(" ");if(![12,15,18,21,24].includes(words.length))throw new Error(
"Invalid mnemonic");return{nfkd:norm,words}}function aentropy(ent){abytes(ent,16,20,24,28,32)}function generateMnemonic(wordlist2,strength=128){if(anumber(strength),
strength%32!==0||strength>256)throw new TypeError("Invalid entropy");return entropyToMnemonic(randomBytes(strength/8),wordlist2)}var calcChecksum=entropy=>{let bitsLeft=8-
entropy.length/4;return new Uint8Array([sha256(entropy)[0]>>bitsLeft<<bitsLeft])};function getCoder(wordlist2){if(!Array.isArray(wordlist2)||wordlist2.length!==
2048||typeof wordlist2[0]!="string")throw new Error("Wordlist: expected array of 2048 strings");return wordlist2.forEach(i=>{if(typeof i!="string")throw new Error(
"wordlist: non-string element: "+i)}),utils.chain(utils.checksum(1,calcChecksum),utils.radix2(11,!0),utils.alphabet(wordlist2))}function mnemonicToEntropy(mnemonic,wordlist2){
let{words}=normalize(mnemonic),entropy=getCoder(wordlist2).decode(words);return aentropy(entropy),entropy}function entropyToMnemonic(entropy,wordlist2){return aentropy(
entropy),getCoder(wordlist2).encode(entropy).join(isJapanese(wordlist2)?"\u3000":" ")}function validateMnemonic(mnemonic,wordlist2){try{mnemonicToEntropy(mnemonic,
wordlist2)}catch{return!1}return!0}var psalt=passphrase=>nfkd("mnemonic"+passphrase);function mnemonicToSeedSync(mnemonic,passphrase=""){return pbkdf2(sha512,normalize(mnemonic).nfkd,psalt(passphrase),{c:2048,dkLen:64})}var wordlist=`abandon
ability
able
about
above
absent
absorb
abstract
absurd
abuse
access
accident
account
accuse
achieve
acid
acoustic
acquire
across
act
action
actor
actress
actual
adapt
add
addict
address
adjust
admit
adult
advance
advice
aerobic
affair
afford
afraid
again
age
agent
agree
ahead
aim
air
airport
aisle
alarm
album
alcohol
alert
alien
all
alley
allow
almost
alone
alpha
already
also
alter
always
amateur
amazing
among
amount
amused
analyst
anchor
ancient
anger
angle
angry
animal
ankle
announce
annual
another
answer
antenna
antique
anxiety
any
apart
apology
appear
apple
approve
april
arch
arctic
area
arena
argue
arm
armed
armor
army
around
arrange
arrest
arrive
arrow
art
artefact
artist
artwork
ask
aspect
assault
asset
assist
assume
asthma
athlete
atom
attack
attend
attitude
attract
auction
audit
august
aunt
author
auto
autumn
average
avocado
avoid
awake
aware
away
awesome
awful
awkward
axis
baby
bachelor
bacon
badge
bag
balance
balcony
ball
bamboo
banana
banner
bar
barely
bargain
barrel
base
basic
basket
battle
beach
bean
beauty
because
become
beef
before
begin
behave
behind
believe
below
belt
bench
benefit
best
betray
better
between
beyond
bicycle
bid
bike
bind
biology
bird
birth
bitter
black
blade
blame
blanket
blast
bleak
bless
blind
blood
blossom
blouse
blue
blur
blush
board
boat
body
boil
bomb
bone
bonus
book
boost
border
boring
borrow
boss
bottom
bounce
box
boy
bracket
brain
brand
brass
brave
bread
breeze
brick
bridge
brief
bright
bring
brisk
broccoli
broken
bronze
broom
brother
brown
brush
bubble
buddy
budget
buffalo
build
bulb
bulk
bullet
bundle
bunker
burden
burger
burst
bus
business
busy
butter
buyer
buzz
cabbage
cabin
cable
cactus
cage
cake
call
calm
camera
camp
can
canal
cancel
candy
cannon
canoe
canvas
canyon
capable
capital
captain
car
carbon
card
cargo
carpet
carry
cart
case
cash
casino
castle
casual
cat
catalog
catch
category
cattle
caught
cause
caution
cave
ceiling
celery
cement
census
century
cereal
certain
chair
chalk
champion
change
chaos
chapter
charge
chase
chat
cheap
check
cheese
chef
cherry
chest
chicken
chief
child
chimney
choice
choose
chronic
chuckle
chunk
churn
cigar
cinnamon
circle
citizen
city
civil
claim
clap
clarify
claw
clay
clean
clerk
clever
click
client
cliff
climb
clinic
clip
clock
clog
close
cloth
cloud
clown
club
clump
cluster
clutch
coach
coast
coconut
code
coffee
coil
coin
collect
color
column
combine
come
comfort
comic
common
company
concert
conduct
confirm
congress
connect
consider
control
convince
cook
cool
copper
copy
coral
core
corn
correct
cost
cotton
couch
country
couple
course
cousin
cover
coyote
crack
cradle
craft
cram
crane
crash
crater
crawl
crazy
cream
credit
creek
crew
cricket
crime
crisp
critic
crop
cross
crouch
crowd
crucial
cruel
cruise
crumble
crunch
crush
cry
crystal
cube
culture
cup
cupboard
curious
current
curtain
curve
cushion
custom
cute
cycle
dad
damage
damp
dance
danger
daring
dash
daughter
dawn
day
deal
debate
debris
decade
december
decide
decline
decorate
decrease
deer
defense
define
defy
degree
delay
deliver
demand
demise
denial
dentist
deny
depart
depend
deposit
depth
deputy
derive
describe
desert
design
desk
despair
destroy
detail
detect
develop
device
devote
diagram
dial
diamond
diary
dice
diesel
diet
differ
digital
dignity
dilemma
dinner
dinosaur
direct
dirt
disagree
discover
disease
dish
dismiss
disorder
display
distance
divert
divide
divorce
dizzy
doctor
document
dog
doll
dolphin
domain
donate
donkey
donor
door
dose
double
dove
draft
dragon
drama
drastic
draw
dream
dress
drift
drill
drink
drip
drive
drop
drum
dry
duck
dumb
dune
during
dust
dutch
duty
dwarf
dynamic
eager
eagle
early
earn
earth
easily
east
easy
echo
ecology
economy
edge
edit
educate
effort
egg
eight
either
elbow
elder
electric
elegant
element
elephant
elevator
elite
else
embark
embody
embrace
emerge
emotion
employ
empower
empty
enable
enact
end
endless
endorse
enemy
energy
enforce
engage
engine
enhance
enjoy
enlist
enough
enrich
enroll
ensure
enter
entire
entry
envelope
episode
equal
equip
era
erase
erode
erosion
error
erupt
escape
essay
essence
estate
eternal
ethics
evidence
evil
evoke
evolve
exact
example
excess
exchange
excite
exclude
excuse
execute
exercise
exhaust
exhibit
exile
exist
exit
exotic
expand
expect
expire
explain
expose
express
extend
extra
eye
eyebrow
fabric
face
faculty
fade
faint
faith
fall
false
fame
family
famous
fan
fancy
fantasy
farm
fashion
fat
fatal
father
fatigue
fault
favorite
feature
february
federal
fee
feed
feel
female
fence
festival
fetch
fever
few
fiber
fiction
field
figure
file
film
filter
final
find
fine
finger
finish
fire
firm
first
fiscal
fish
fit
fitness
fix
flag
flame
flash
flat
flavor
flee
flight
flip
float
flock
floor
flower
fluid
flush
fly
foam
focus
fog
foil
fold
follow
food
foot
force
forest
forget
fork
fortune
forum
forward
fossil
foster
found
fox
fragile
frame
frequent
fresh
friend
fringe
frog
front
frost
frown
frozen
fruit
fuel
fun
funny
furnace
fury
future
gadget
gain
galaxy
gallery
game
gap
garage
garbage
garden
garlic
garment
gas
gasp
gate
gather
gauge
gaze
general
genius
genre
gentle
genuine
gesture
ghost
giant
gift
giggle
ginger
giraffe
girl
give
glad
glance
glare
glass
glide
glimpse
globe
gloom
glory
glove
glow
glue
goat
goddess
gold
good
goose
gorilla
gospel
gossip
govern
gown
grab
grace
grain
grant
grape
grass
gravity
great
green
grid
grief
grit
grocery
group
grow
grunt
guard
guess
guide
guilt
guitar
gun
gym
habit
hair
half
hammer
hamster
hand
happy
harbor
hard
harsh
harvest
hat
have
hawk
hazard
head
health
heart
heavy
hedgehog
height
hello
helmet
help
hen
hero
hidden
high
hill
hint
hip
hire
history
hobby
hockey
hold
hole
holiday
hollow
home
honey
hood
hope
horn
horror
horse
hospital
host
hotel
hour
hover
hub
huge
human
humble
humor
hundred
hungry
hunt
hurdle
hurry
hurt
husband
hybrid
ice
icon
idea
identify
idle
ignore
ill
illegal
illness
image
imitate
immense
immune
impact
impose
improve
impulse
inch
include
income
increase
index
indicate
indoor
industry
infant
inflict
inform
inhale
inherit
initial
inject
injury
inmate
inner
innocent
input
inquiry
insane
insect
inside
inspire
install
intact
interest
into
invest
invite
involve
iron
island
isolate
issue
item
ivory
jacket
jaguar
jar
jazz
jealous
jeans
jelly
jewel
job
join
joke
journey
joy
judge
juice
jump
jungle
junior
junk
just
kangaroo
keen
keep
ketchup
key
kick
kid
kidney
kind
kingdom
kiss
kit
kitchen
kite
kitten
kiwi
knee
knife
knock
know
lab
label
labor
ladder
lady
lake
lamp
language
laptop
large
later
latin
laugh
laundry
lava
law
lawn
lawsuit
layer
lazy
leader
leaf
learn
leave
lecture
left
leg
legal
legend
leisure
lemon
lend
length
lens
leopard
lesson
letter
level
liar
liberty
library
license
life
lift
light
like
limb
limit
link
lion
liquid
list
little
live
lizard
load
loan
lobster
local
lock
logic
lonely
long
loop
lottery
loud
lounge
love
loyal
lucky
luggage
lumber
lunar
lunch
luxury
lyrics
machine
mad
magic
magnet
maid
mail
main
major
make
mammal
man
manage
mandate
mango
mansion
manual
maple
marble
march
margin
marine
market
marriage
mask
mass
master
match
material
math
matrix
matter
maximum
maze
meadow
mean
measure
meat
mechanic
medal
media
melody
melt
member
memory
mention
menu
mercy
merge
merit
merry
mesh
message
metal
method
middle
midnight
milk
million
mimic
mind
minimum
minor
minute
miracle
mirror
misery
miss
mistake
mix
mixed
mixture
mobile
model
modify
mom
moment
monitor
monkey
monster
month
moon
moral
more
morning
mosquito
mother
motion
motor
mountain
mouse
move
movie
much
muffin
mule
multiply
muscle
museum
mushroom
music
must
mutual
myself
mystery
myth
naive
name
napkin
narrow
nasty
nation
nature
near
neck
need
negative
neglect
neither
nephew
nerve
nest
net
network
neutral
never
news
next
nice
night
noble
noise
nominee
noodle
normal
north
nose
notable
note
nothing
notice
novel
now
nuclear
number
nurse
nut
oak
obey
object
oblige
obscure
observe
obtain
obvious
occur
ocean
october
odor
off
offer
office
often
oil
okay
old
olive
olympic
omit
once
one
onion
online
only
open
opera
opinion
oppose
option
orange
orbit
orchard
order
ordinary
organ
orient
original
orphan
ostrich
other
outdoor
outer
output
outside
oval
oven
over
own
owner
oxygen
oyster
ozone
pact
paddle
page
pair
palace
palm
panda
panel
panic
panther
paper
parade
parent
park
parrot
party
pass
patch
path
patient
patrol
pattern
pause
pave
payment
peace
peanut
pear
peasant
pelican
pen
penalty
pencil
people
pepper
perfect
permit
person
pet
phone
photo
phrase
physical
piano
picnic
picture
piece
pig
pigeon
pill
pilot
pink
pioneer
pipe
pistol
pitch
pizza
place
planet
plastic
plate
play
please
pledge
pluck
plug
plunge
poem
poet
point
polar
pole
police
pond
pony
pool
popular
portion
position
possible
post
potato
pottery
poverty
powder
power
practice
praise
predict
prefer
prepare
present
pretty
prevent
price
pride
primary
print
priority
prison
private
prize
problem
process
produce
profit
program
project
promote
proof
property
prosper
protect
proud
provide
public
pudding
pull
pulp
pulse
pumpkin
punch
pupil
puppy
purchase
purity
purpose
purse
push
put
puzzle
pyramid
quality
quantum
quarter
question
quick
quit
quiz
quote
rabbit
raccoon
race
rack
radar
radio
rail
rain
raise
rally
ramp
ranch
random
range
rapid
rare
rate
rather
raven
raw
razor
ready
real
reason
rebel
rebuild
recall
receive
recipe
record
recycle
reduce
reflect
reform
refuse
region
regret
regular
reject
relax
release
relief
rely
remain
remember
remind
remove
render
renew
rent
reopen
repair
repeat
replace
report
require
rescue
resemble
resist
resource
response
result
retire
retreat
return
reunion
reveal
review
reward
rhythm
rib
ribbon
rice
rich
ride
ridge
rifle
right
rigid
ring
riot
ripple
risk
ritual
rival
river
road
roast
robot
robust
rocket
romance
roof
rookie
room
rose
rotate
rough
round
route
royal
rubber
rude
rug
rule
run
runway
rural
sad
saddle
sadness
safe
sail
salad
salmon
salon
salt
salute
same
sample
sand
satisfy
satoshi
sauce
sausage
save
say
scale
scan
scare
scatter
scene
scheme
school
science
scissors
scorpion
scout
scrap
screen
script
scrub
sea
search
season
seat
second
secret
section
security
seed
seek
segment
select
sell
seminar
senior
sense
sentence
series
service
session
settle
setup
seven
shadow
shaft
shallow
share
shed
shell
sheriff
shield
shift
shine
ship
shiver
shock
shoe
shoot
shop
short
shoulder
shove
shrimp
shrug
shuffle
shy
sibling
sick
side
siege
sight
sign
silent
silk
silly
silver
similar
simple
since
sing
siren
sister
situate
six
size
skate
sketch
ski
skill
skin
skirt
skull
slab
slam
sleep
slender
slice
slide
slight
slim
slogan
slot
slow
slush
small
smart
smile
smoke
smooth
snack
snake
snap
sniff
snow
soap
soccer
social
sock
soda
soft
solar
soldier
solid
solution
solve
someone
song
soon
sorry
sort
soul
sound
soup
source
south
space
spare
spatial
spawn
speak
special
speed
spell
spend
sphere
spice
spider
spike
spin
spirit
split
spoil
sponsor
spoon
sport
spot
spray
spread
spring
spy
square
squeeze
squirrel
stable
stadium
staff
stage
stairs
stamp
stand
start
state
stay
steak
steel
stem
step
stereo
stick
still
sting
stock
stomach
stone
stool
story
stove
strategy
street
strike
strong
struggle
student
stuff
stumble
style
subject
submit
subway
success
such
sudden
suffer
sugar
suggest
suit
summer
sun
sunny
sunset
super
supply
supreme
sure
surface
surge
surprise
surround
survey
suspect
sustain
swallow
swamp
swap
swarm
swear
sweet
swift
swim
swing
switch
sword
symbol
symptom
syrup
system
table
tackle
tag
tail
talent
talk
tank
tape
target
task
taste
tattoo
taxi
teach
team
tell
ten
tenant
tennis
tent
term
test
text
thank
that
theme
then
theory
there
they
thing
this
thought
three
thrive
throw
thumb
thunder
ticket
tide
tiger
tilt
timber
time
tiny
tip
tired
tissue
title
toast
tobacco
today
toddler
toe
together
toilet
token
tomato
tomorrow
tone
tongue
tonight
tool
tooth
top
topic
topple
torch
tornado
tortoise
toss
total
tourist
toward
tower
town
toy
track
trade
traffic
tragic
train
transfer
trap
trash
travel
tray
treat
tree
trend
trial
tribe
trick
trigger
trim
trip
trophy
trouble
truck
true
truly
trumpet
trust
truth
try
tube
tuition
tumble
tuna
tunnel
turkey
turn
turtle
twelve
twenty
twice
twin
twist
two
type
typical
ugly
umbrella
unable
unaware
uncle
uncover
under
undo
unfair
unfold
unhappy
uniform
unique
unit
universe
unknown
unlock
until
unusual
unveil
update
upgrade
uphold
upon
upper
upset
urban
urge
usage
use
used
useful
useless
usual
utility
vacant
vacuum
vague
valid
valley
valve
van
vanish
vapor
various
vast
vault
vehicle
velvet
vendor
venture
venue
verb
verify
version
very
vessel
veteran
viable
vibrant
vicious
victory
video
view
village
vintage
violin
virtual
virus
visa
visit
visual
vital
vivid
vocal
voice
void
volcano
volume
vote
voyage
wage
wagon
wait
walk
wall
walnut
want
warfare
warm
warrior
wash
wasp
waste
water
wave
way
wealth
weapon
wear
weasel
weather
web
wedding
weekend
weird
welcome
west
wet
whale
what
wheat
wheel
when
where
whip
whisper
wide
width
wife
wild
will
win
window
wine
wing
wink
winner
winter
wire
wisdom
wise
wish
witness
wolf
woman
wonder
wood
wool
word
work
world
worry
worth
wrap
wreck
wrestle
wrist
write
wrong
yard
year
yellow
you
young
youth
zebra
zero
zone
zoo`.split(`
`);var Rho160=Uint8Array.from([7,4,13,1,10,6,15,3,12,0,9,5,2,14,11,8]),Id160=Uint8Array.from(new Array(16).fill(0).map((_,i)=>i)),Pi160=Id160.map(i=>(9*i+5)%16),idxLR=(()=>{
let res=[[Id160],[Pi160]];for(let i=0;i<4;i++)for(let j of res)j.push(j[i].map(k=>Rho160[k]));return res})(),idxL=idxLR[0],idxR=idxLR[1],shifts160=[[11,14,15,12,
5,8,7,9,11,13,14,15,6,7,9,8],[12,13,11,15,6,9,9,7,12,15,11,13,7,8,7,7],[13,15,14,11,7,7,6,8,13,14,13,12,5,5,6,9],[14,11,12,14,8,6,5,5,15,12,15,14,9,9,8,6],[15,12,
13,13,9,5,8,6,14,11,12,11,8,6,5,5]].map(i=>Uint8Array.from(i)),shiftsL160=idxL.map((idx,i)=>idx.map(j=>shifts160[i][j])),shiftsR160=idxR.map((idx,i)=>idx.map(j=>shifts160[i][j])),
Kl160=Uint32Array.from([0,1518500249,1859775393,2400959708,2840853838]),Kr160=Uint32Array.from([1352829926,1548603684,1836072691,2053994217,0]);function ripemd_f(group,x,y,z){
return group===0?x^y^z:group===1?x&y|~x&z:group===2?(x|~y)^z:group===3?x&z|y&~z:x^(y|~z)}var BUF_160=new Uint32Array(16),RIPEMD160=class extends HashMD{constructor(){
super(64,20,8,!0),this.h0=1732584193,this.h1=-271733879,this.h2=-1732584194,this.h3=271733878,this.h4=-1009589776}get(){let{h0,h1,h2,h3,h4}=this;return[h0,h1,h2,
h3,h4]}set(h0,h1,h2,h3,h4){this.h0=h0|0,this.h1=h1|0,this.h2=h2|0,this.h3=h3|0,this.h4=h4|0}process(view,offset){for(let i=0;i<16;i++,offset+=4)BUF_160[i]=view.
getUint32(offset,!0);let al=this.h0|0,ar=al,bl=this.h1|0,br=bl,cl=this.h2|0,cr=cl,dl=this.h3|0,dr=dl,el=this.h4|0,er=el;for(let group=0;group<5;group++){let rGroup=4-
group,hbl=Kl160[group],hbr=Kr160[group],rl=idxL[group],rr=idxR[group],sl=shiftsL160[group],sr=shiftsR160[group];for(let i=0;i<16;i++){let tl=rotl(al+ripemd_f(group,
bl,cl,dl)+BUF_160[rl[i]]+hbl,sl[i])+el|0;al=el,el=dl,dl=rotl(cl,10)|0,cl=bl,bl=tl}for(let i=0;i<16;i++){let tr=rotl(ar+ripemd_f(rGroup,br,cr,dr)+BUF_160[rr[i]]+
hbr,sr[i])+er|0;ar=er,er=dr,dr=rotl(cr,10)|0,cr=br,br=tr}}this.set(this.h1+cl+dr|0,this.h2+dl+er|0,this.h3+el+ar|0,this.h4+al+br|0,this.h0+bl+cr|0)}roundClean(){
clean(BUF_160)}destroy(){this.destroyed=!0,clean(this.buffer),this.set(0,0,0,0,0)}},ripemd160=createHasher(()=>new RIPEMD160);var Point=secp256k1.ProjectivePoint,base58check=createBase58check(sha256);function bytesToNumber(bytes){abytes(bytes);let h=bytes.length===0?"0":bytesToHex(bytes);
return BigInt("0x"+h)}function numberToBytes(num2){if(typeof num2!="bigint")throw new Error("bigint expected");return hexToBytes(num2.toString(16).padStart(64,"\
0"))}var MASTER_SECRET=utf8ToBytes("Bitcoin seed"),BITCOIN_VERSIONS={private:76066276,public:76067358},HARDENED_OFFSET=2147483648,hash160=data=>ripemd160(sha256(
data)),fromU32=data=>createView(data).getUint32(0,!1),toU32=n=>{if(!Number.isSafeInteger(n)||n<0||n>2**32-1)throw new Error("invalid number, should be from 0 to\
 2**32-1, got "+n);let buf=new Uint8Array(4);return createView(buf).setUint32(0,n,!1),buf},HDKey=class _HDKey{get fingerprint(){if(!this.pubHash)throw new Error(
"No publicKey set!");return fromU32(this.pubHash)}get identifier(){return this.pubHash}get pubKeyHash(){return this.pubHash}get privateKey(){return this.privKeyBytes||
null}get publicKey(){return this.pubKey||null}get privateExtendedKey(){let priv=this.privateKey;if(!priv)throw new Error("No private key");return base58check.encode(
this.serialize(this.versions.private,concatBytes(new Uint8Array([0]),priv)))}get publicExtendedKey(){if(!this.pubKey)throw new Error("No public key");return base58check.
encode(this.serialize(this.versions.public,this.pubKey))}static fromMasterSeed(seed,versions=BITCOIN_VERSIONS){if(abytes(seed),8*seed.length<128||8*seed.length>
512)throw new Error("HDKey: seed length must be between 128 and 512 bits; 256 bits is advised, got "+seed.length);let I=hmac(sha512,MASTER_SECRET,seed);return new _HDKey(
{versions,chainCode:I.slice(32),privateKey:I.slice(0,32)})}static fromExtendedKey(base58key,versions=BITCOIN_VERSIONS){let keyBuffer=base58check.decode(base58key),
keyView=createView(keyBuffer),version=keyView.getUint32(0,!1),opt={versions,depth:keyBuffer[4],parentFingerprint:keyView.getUint32(5,!1),index:keyView.getUint32(
9,!1),chainCode:keyBuffer.slice(13,45)},key=keyBuffer.slice(45),isPriv=key[0]===0;if(version!==versions[isPriv?"private":"public"])throw new Error("Version mism\
atch");return isPriv?new _HDKey({...opt,privateKey:key.slice(1)}):new _HDKey({...opt,publicKey:key})}static fromJSON(json){return _HDKey.fromExtendedKey(json.xpriv)}constructor(opt){
if(this.depth=0,this.index=0,this.chainCode=null,this.parentFingerprint=0,!opt||typeof opt!="object")throw new Error("HDKey.constructor must not be called direc\
tly");if(this.versions=opt.versions||BITCOIN_VERSIONS,this.depth=opt.depth||0,this.chainCode=opt.chainCode||null,this.index=opt.index||0,this.parentFingerprint=
opt.parentFingerprint||0,!this.depth&&(this.parentFingerprint||this.index))throw new Error("HDKey: zero depth with non-zero index/parent fingerprint");if(opt.publicKey&&
opt.privateKey)throw new Error("HDKey: publicKey and privateKey at same time.");if(opt.privateKey){if(!secp256k1.utils.isValidPrivateKey(opt.privateKey))throw new Error(
"Invalid private key");this.privKey=typeof opt.privateKey=="bigint"?opt.privateKey:bytesToNumber(opt.privateKey),this.privKeyBytes=numberToBytes(this.privKey),this.
pubKey=secp256k1.getPublicKey(opt.privateKey,!0)}else if(opt.publicKey)this.pubKey=Point.fromHex(opt.publicKey).toRawBytes(!0);else throw new Error("HDKey: no p\
ublic or private key provided");this.pubHash=hash160(this.pubKey)}derive(path3){if(!/^[mM]'?/.test(path3))throw new Error('Path must start with "m" or "M"');if(/^[mM]'?$/.
test(path3))return this;let parts=path3.replace(/^[mM]'?\//,"").split("/"),child=this;for(let c of parts){let m=/^(\d+)('?)$/.exec(c),m1=m&&m[1];if(!m||m.length!==
3||typeof m1!="string")throw new Error("invalid child index: "+c);let idx=+m1;if(!Number.isSafeInteger(idx)||idx>=HARDENED_OFFSET)throw new Error("Invalid index");
m[2]==="'"&&(idx+=HARDENED_OFFSET),child=child.deriveChild(idx)}return child}deriveChild(index){if(!this.pubKey||!this.chainCode)throw new Error("No publicKey o\
r chainCode set");let data=toU32(index);if(index>=HARDENED_OFFSET){let priv=this.privateKey;if(!priv)throw new Error("Could not derive hardened child key");data=
concatBytes(new Uint8Array([0]),priv,data)}else data=concatBytes(this.pubKey,data);let I=hmac(sha512,this.chainCode,data),childTweak=bytesToNumber(I.slice(0,32)),
chainCode=I.slice(32);if(!secp256k1.utils.isValidPrivateKey(childTweak))throw new Error("Tweak bigger than curve order");let opt={versions:this.versions,chainCode,
depth:this.depth+1,parentFingerprint:this.fingerprint,index};try{if(this.privateKey){let added=mod(this.privKey+childTweak,secp256k1.CURVE.n);if(!secp256k1.utils.
isValidPrivateKey(added))throw new Error("The tweak was out of range or the resulted private key is invalid");opt.privateKey=added}else{let added=Point.fromHex(
this.pubKey).add(Point.fromPrivateKey(childTweak));if(added.equals(Point.ZERO))throw new Error("The tweak was equal to negative P, which made the result key inv\
alid");opt.publicKey=added.toRawBytes(!0)}return new _HDKey(opt)}catch{return this.deriveChild(index+1)}}sign(hash){if(!this.privateKey)throw new Error("No priv\
ateKey set!");return abytes(hash,32),secp256k1.sign(hash,this.privKey).toCompactRawBytes()}verify(hash,signature){if(abytes(hash,32),abytes(signature,64),!this.
publicKey)throw new Error("No publicKey set!");let sig;try{sig=secp256k1.Signature.fromCompact(signature)}catch{return!1}return secp256k1.verify(sig,hash,this.publicKey)}wipePrivateData(){
return this.privKey=void 0,this.privKeyBytes&&(this.privKeyBytes.fill(0),this.privKeyBytes=void 0),this}toJSON(){return{xpriv:this.privateExtendedKey,xpub:this.
publicExtendedKey}}serialize(version,key){if(!this.chainCode)throw new Error("No chainCode set");return abytes(key,33),concatBytes(toU32(version),new Uint8Array(
[this.depth]),toU32(this.parentFingerprint),toU32(this.index),this.chainCode,key)}};function isBytes3(a){return a instanceof Uint8Array||ArrayBuffer.isView(a)&&a.constructor.name==="Uint8Array"&&"BYTES_PER_ELEMENT"in a&&a.BYTES_PER_ELEMENT===1}
var atitle=title=>title?`"${title}" `:"";function anumber3(n,title=""){if(typeof n!="number")throw new TypeError(atitle(title)+"expected number, got "+typeof n);if(!Number.isSafeInteger(n)||n<0)throw new RangeError(
atitle(title)+"expected integer >= 0, got "+n);return n}function abytes2(value,length,title=""){if(isBytes3(value)&&(length===void 0||value.length===length))return value;length!==void 0&&anumber3(length,"length");let bytes=isBytes3(
value),ofLen=length!==void 0?` of length ${length}`:"",got=bytes?`length=${value.length}`:`type=${typeof value}`,message=atitle(title)+"expected Uint8Array"+ofLen+
", got "+got;throw bytes?new RangeError(message):new TypeError(message)}function randomBytes2(bytesLength=32){anumber3(bytesLength,"bytesLength");let cr=typeof globalThis=="object"?globalThis.crypto:null;if(typeof cr?.getRandomValues!=
"function")throw new Error("crypto.getRandomValues must be defined");if(bytesLength>65536)throw new RangeError(`"bytesLength" expected <= 65536, got ${bytesLength}`);
return cr.getRandomValues(new Uint8Array(bytesLength))}var SHA3_IOTA=(()=>{let t=new Int32Array(48);for(let round=0,R=1;round<24;round++)for(let j=0;j<7;j++)R=(R<<1^(R>>7)*113)&255,R&2&&(j===0?t[round]^=1:t[round+24]^=
1<<(1<<j-1)-1);return t})(),rotl2=(x,s)=>x<<s|x>>>32-s;function _keccakP1600BI(s,t,rounds=24){let v,c0,c1,c2,c3,c4,c5,c6,c7,c8,c9,d0,d1,d2,d3,d4,d5,d6,d7,d8,d9,
e0,e1,e2,e3,e4;c0=s[0]^s[10]^s[20]^s[30]^s[40],c1=s[1]^s[11]^s[21]^s[31]^s[41],c2=s[2]^s[12]^s[22]^s[32]^s[42],c3=s[3]^s[13]^s[23]^s[33]^s[43],c4=s[4]^s[14]^s[24]^
s[34]^s[44],c5=s[5]^s[15]^s[25]^s[35]^s[45],c6=s[6]^s[16]^s[26]^s[36]^s[46],c7=s[7]^s[17]^s[27]^s[37]^s[47],c8=s[8]^s[18]^s[28]^s[38]^s[48],c9=s[9]^s[19]^s[29]^
s[39]^s[49];let start=24-rounds;for(let round=start&-2;round<24;round++){if(round<start)t.set(s);else{let a=s,b=t;d0=rotl2(c3,1)^c8,d1=c2^c9,d2=rotl2(c5,1)^c0,d3=
c4^c1,d4=rotl2(c7,1)^c2,d5=c6^c3,d6=rotl2(c9,1)^c4,d7=c8^c5,d8=rotl2(c1,1)^c6,d9=c0^c7,e0=a[0]^d0,e1=rotl2(a[12]^d2,22),e2=rotl2(a[25]^d5,22),e3=rotl2(a[37]^d7,
11),e4=rotl2(a[48]^d8,7),v=e0^e1&e2^SHA3_IOTA[round],b[0]=v,c0=v,v=e1^~e2&e3,b[2]=v,c2=v,v=~e2^(e3|e4),b[4]=v,c4=v,v=e3^e4&e0,b[6]=v,c6=v,v=e4^(e0|e1),b[8]=v,c8=
v,e0=rotl2(a[6]^d6,14),e1=rotl2(a[18]^d8,10),e2=rotl2(a[21]^d1,2),e3=rotl2(a[33]^d3,23),e4=rotl2(a[45]^d5,31),v=e0^e1&e2,b[10]=v,c0^=v,v=e1^(e2|e3),b[12]=v,c2^=
v,v=e2^(~e3|e4),b[14]=v,c4^=v,v=e3^e4&e0,b[16]=v,c6^=v,v=e4^(e0|e1),b[18]=v,c8^=v,e0=rotl2(a[3]^d3,1),e1=rotl2(a[14]^d4,3),e2=rotl2(a[27]^d7,13),e3=rotl2(a[38]^
d8,4),e4=rotl2(a[40]^d0,9),v=e0^e1&e2,b[20]=v,c0^=v,v=e1^(e2|e3),b[22]=v,c2^=v,v=e2^e3&e4,b[24]=v,c4^=v,v=e3^(e4|~e0),b[26]=v,c6^=v,v=e4^(e0|e1),b[28]=v,c8^=v,e0=
rotl2(a[9]^d9,14),e1=rotl2(a[10]^d0,18),e2=rotl2(a[22]^d2,5),e3=rotl2(a[35]^d5,8),e4=rotl2(a[46]^d6,28),v=e0^(e1|e2),b[30]=v,c0^=v,v=e1^e2&~e3,b[32]=v,c2^=v,v=e2^
e3&e4,b[34]=v,c4^=v,v=e3^(e4|e0),b[36]=v,c6^=v,v=e4^e0&e1,b[38]=v,c8^=v,e0=rotl2(a[4]^d4,31),e1=rotl2(a[17]^d7,28),e2=rotl2(a[29]^d9,20),e3=rotl2(a[31]^d1,21),e4=
rotl2(a[42]^d2,1),v=e0^e1&e2,b[40]=v,c0^=v,v=e1^(e2|~e3),b[42]=v,c2^=v,v=e2^(e3|e4),b[44]=v,c4^=v,v=e3^e4&e0,b[46]=v,c6^=v,v=e4^(e0|e1),b[48]=v,c8^=v,e0=a[1]^d1,
e1=rotl2(a[13]^d3,22),e2=rotl2(a[24]^d4,21),e3=rotl2(a[36]^d6,10),e4=rotl2(a[49]^d9,7),v=e0^e1&e2^SHA3_IOTA[round+24],b[1]=v,c1=v,v=e1^~e2&e3,b[3]=v,c3=v,v=~e2^
(e3|e4),b[5]=v,c5=v,v=e3^e4&e0,b[7]=v,c7=v,v=e4^(e0|e1),b[9]=v,c9=v,e0=rotl2(a[7]^d7,14),e1=rotl2(a[19]^d9,10),e2=rotl2(a[20]^d0,1),e3=rotl2(a[32]^d2,22),e4=rotl2(
a[44]^d4,30),v=e0^e1&e2,b[11]=v,c1^=v,v=e1^(e2|e3),b[13]=v,c3^=v,v=e2^(~e3|e4),b[15]=v,c5^=v,v=e3^e4&e0,b[17]=v,c7^=v,v=e4^(e0|e1),b[19]=v,c9^=v,e0=a[2]^d2,e1=rotl2(
a[15]^d5,3),e2=rotl2(a[26]^d6,12),e3=rotl2(a[39]^d9,4),e4=rotl2(a[41]^d1,9),v=e0^e1&e2,b[21]=v,c1^=v,v=e1^(e2|e3),b[23]=v,c3^=v,v=e2^e3&e4,b[25]=v,c5^=v,v=e3^(e4|
~e0),b[27]=v,c7^=v,v=e4^(e0|e1),b[29]=v,c9^=v,e0=rotl2(a[8]^d8,13),e1=rotl2(a[11]^d1,18),e2=rotl2(a[23]^d3,5),e3=rotl2(a[34]^d4,7),e4=rotl2(a[47]^d7,28),v=e0^(e1|
e2),b[31]=v,c1^=v,v=e1^e2&~e3,b[33]=v,c3^=v,v=e2^e3&e4,b[35]=v,c5^=v,v=e3^(e4|e0),b[37]=v,c7^=v,v=e4^e0&e1,b[39]=v,c9^=v,e0=rotl2(a[5]^d5,31),e1=rotl2(a[16]^d6,
27),e2=rotl2(a[28]^d8,19),e3=rotl2(a[30]^d0,20),e4=rotl2(a[43]^d3,1),v=e0^e1&e2,b[41]=v,c1^=v,v=e1^(e2|~e3),b[43]=v,c3^=v,v=e2^(e3|e4),b[45]=v,c5^=v,v=e3^e4&e0,
b[47]=v,c7^=v,v=e4^(e0|e1),b[49]=v,c9^=v}round++;{let a=t,b=s;d0=rotl2(c3,1)^c8,d1=c2^c9,d2=rotl2(c5,1)^c0,d3=c4^c1,d4=rotl2(c7,1)^c2,d5=c6^c3,d6=rotl2(c9,1)^c4,
d7=c8^c5,d8=rotl2(c1,1)^c6,d9=c0^c7,e0=a[0]^d0,e1=rotl2(a[12]^d2,22),e2=rotl2(a[25]^d5,22),e3=rotl2(a[37]^d7,11),e4=rotl2(a[48]^d8,7),v=e0^e1&e2^SHA3_IOTA[round],
b[0]=v,c0=v,v=e1^~e2&e3,b[2]=v,c2=v,v=~e2^(e3|e4),b[4]=v,c4=v,v=e3^e4&e0,b[6]=v,c6=v,v=e4^(e0|e1),b[8]=v,c8=v,e0=rotl2(a[6]^d6,14),e1=rotl2(a[18]^d8,10),e2=rotl2(
a[21]^d1,2),e3=rotl2(a[33]^d3,23),e4=rotl2(a[45]^d5,31),v=e0^e1&e2,b[10]=v,c0^=v,v=e1^(e2|e3),b[12]=v,c2^=v,v=e2^(~e3|e4),b[14]=v,c4^=v,v=e3^e4&e0,b[16]=v,c6^=v,
v=e4^(e0|e1),b[18]=v,c8^=v,e0=rotl2(a[3]^d3,1),e1=rotl2(a[14]^d4,3),e2=rotl2(a[27]^d7,13),e3=rotl2(a[38]^d8,4),e4=rotl2(a[40]^d0,9),v=e0^e1&e2,b[20]=v,c0^=v,v=e1^
(e2|e3),b[22]=v,c2^=v,v=e2^e3&e4,b[24]=v,c4^=v,v=e3^(e4|~e0),b[26]=v,c6^=v,v=e4^(e0|e1),b[28]=v,c8^=v,e0=rotl2(a[9]^d9,14),e1=rotl2(a[10]^d0,18),e2=rotl2(a[22]^
d2,5),e3=rotl2(a[35]^d5,8),e4=rotl2(a[46]^d6,28),v=e0^(e1|e2),b[30]=v,c0^=v,v=e1^e2&~e3,b[32]=v,c2^=v,v=e2^e3&e4,b[34]=v,c4^=v,v=e3^(e4|e0),b[36]=v,c6^=v,v=e4^e0&
e1,b[38]=v,c8^=v,e0=rotl2(a[4]^d4,31),e1=rotl2(a[17]^d7,28),e2=rotl2(a[29]^d9,20),e3=rotl2(a[31]^d1,21),e4=rotl2(a[42]^d2,1),v=e0^e1&e2,b[40]=v,c0^=v,v=e1^(e2|~e3),
b[42]=v,c2^=v,v=e2^(e3|e4),b[44]=v,c4^=v,v=e3^e4&e0,b[46]=v,c6^=v,v=e4^(e0|e1),b[48]=v,c8^=v,e0=a[1]^d1,e1=rotl2(a[13]^d3,22),e2=rotl2(a[24]^d4,21),e3=rotl2(a[36]^
d6,10),e4=rotl2(a[49]^d9,7),v=e0^e1&e2^SHA3_IOTA[round+24],b[1]=v,c1=v,v=e1^~e2&e3,b[3]=v,c3=v,v=~e2^(e3|e4),b[5]=v,c5=v,v=e3^e4&e0,b[7]=v,c7=v,v=e4^(e0|e1),b[9]=
v,c9=v,e0=rotl2(a[7]^d7,14),e1=rotl2(a[19]^d9,10),e2=rotl2(a[20]^d0,1),e3=rotl2(a[32]^d2,22),e4=rotl2(a[44]^d4,30),v=e0^e1&e2,b[11]=v,c1^=v,v=e1^(e2|e3),b[13]=v,
c3^=v,v=e2^(~e3|e4),b[15]=v,c5^=v,v=e3^e4&e0,b[17]=v,c7^=v,v=e4^(e0|e1),b[19]=v,c9^=v,e0=a[2]^d2,e1=rotl2(a[15]^d5,3),e2=rotl2(a[26]^d6,12),e3=rotl2(a[39]^d9,4),
e4=rotl2(a[41]^d1,9),v=e0^e1&e2,b[21]=v,c1^=v,v=e1^(e2|e3),b[23]=v,c3^=v,v=e2^e3&e4,b[25]=v,c5^=v,v=e3^(e4|~e0),b[27]=v,c7^=v,v=e4^(e0|e1),b[29]=v,c9^=v,e0=rotl2(
a[8]^d8,13),e1=rotl2(a[11]^d1,18),e2=rotl2(a[23]^d3,5),e3=rotl2(a[34]^d4,7),e4=rotl2(a[47]^d7,28),v=e0^(e1|e2),b[31]=v,c1^=v,v=e1^e2&~e3,b[33]=v,c3^=v,v=e2^e3&e4,
b[35]=v,c5^=v,v=e3^(e4|e0),b[37]=v,c7^=v,v=e4^e0&e1,b[39]=v,c9^=v,e0=rotl2(a[5]^d5,31),e1=rotl2(a[16]^d6,27),e2=rotl2(a[28]^d8,19),e3=rotl2(a[30]^d0,20),e4=rotl2(
a[43]^d3,1),v=e0^e1&e2,b[41]=v,c1^=v,v=e1^(e2|~e3),b[43]=v,c3^=v,v=e2^(e3|e4),b[45]=v,c5^=v,v=e3^e4&e0,b[47]=v,c7^=v,v=e4^(e0|e1),b[49]=v,c9^=v}}}var setBytes=Uint8Array.prototype.set;var KECCAK_LC_MASK=4342146;function unshuffle32(x){let t=(x^x>>>1)&572662306;return x^=t^t<<1,t=(x^x>>>2)&202116108,x^=t^t<<2,t=(x^x>>>4)&15728880,x^=t^t<<4,t=(x^
x>>>8)&65280,x^t^t<<8}function shuffle32(x){let t=(x^x>>>8)&65280;return x^=t^t<<8,t=(x^x>>>4)&15728880,x^=t^t<<4,t=(x^x>>>2)&202116108,x^=t^t<<2,t=(x^x>>>1)&572662306,
x^t^t<<1}function initLCState(s){s.fill(0),s[2]=-1,s[3]=-1,s[14]=-1,s[15]=-1,s[16]=-1,s[17]=-1,s[28]=-1,s[29]=-1,s[34]=-1,s[35]=-1,s[44]=-1,s[45]=-1}function xorBytesBI(s,dstWord,src,srcOff,lanes){
for(let i=0;i<lanes;i++,dstWord+=2,srcOff+=8){let lo=unshuffle32(src[srcOff]|src[srcOff+1]<<8|src[srcOff+2]<<16|src[srcOff+3]<<24),hi=unshuffle32(src[srcOff+4]|
src[srcOff+5]<<8|src[srcOff+6]<<16|src[srcOff+7]<<24);s[dstWord]^=lo&65535|hi<<16,s[dstWord+1]^=lo>>>16|hi&4294901760}}function writeBILane(dst,dstOff,ev,od){let lo=shuffle32(
ev&65535|od<<16),hi=shuffle32(ev>>>16|od&4294901760);dst[dstOff]=lo,dst[dstOff+1]=lo>>>8,dst[dstOff+2]=lo>>>16,dst[dstOff+3]=lo>>>24,dst[dstOff+4]=hi,dst[dstOff+
5]=hi>>>8,dst[dstOff+6]=hi>>>16,dst[dstOff+7]=hi>>>24}function writeBIState(dst,dstOff,s,nLanes){writeBILane(dst,dstOff,s[0],s[1]),writeBILane(dst,dstOff+8,~s[2],
~s[3]),nLanes>=3&&writeBILane(dst,dstOff+16,s[4],s[5]),nLanes===4&&writeBILane(dst,dstOff+24,s[6],s[7])}function unpackBILanes(dst,dstOff,s,lanes){for(let lane=0;lane<
lanes;lane++){let m=KECCAK_LC_MASK>>>lane&1?-1:0;writeBILane(dst,dstOff+(lane<<3),s[lane<<1]^m,s[(lane<<1)+1]^m)}}function keccakAbsorbBI(s,t,buf,rate,ds,in1,in2=null,in3=null,in4=null,in5=null){
let rateLanes=rate>>>3;initLCState(s);let pos=0,absorb=src=>{let off=0,len=src.length;if(pos>0){let need=rate-pos;if(len<need){buf.set(src,pos),pos+=len;return}
buf.set(src.subarray(0,need),pos),xorBytesBI(s,0,buf,0,rateLanes),_keccakP1600BI(s,t),off=need,pos=0}for(;off+rate<=len;)xorBytesBI(s,0,src,off,rateLanes),_keccakP1600BI(
s,t),off+=rate;off<len&&(buf.set(src.subarray(off),0),pos=len-off)};absorb(in1),in2!==null&&absorb(in2),in3!==null&&absorb(in3),in4!==null&&absorb(in4),in5!==null&&
absorb(in5);let tailLanes=pos+8>>>3;buf.fill(0,pos,tailLanes<<3),buf[pos]=pos===rate-1?ds|128:ds,xorBytesBI(s,0,buf,0,tailLanes),pos<rate-1&&(s[(rateLanes<<1)-1]^=
-2147483648),_keccakP1600BI(s,t)}var abytesDoc=abytes2;var randomBytes3=randomBytes2;function equalBytes(a,b){if(a=abytes2(a),b=abytes2(b),a.length!==b.length)return!1;let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0}function copyBytes(bytes){
return new Uint8Array(abytes2(bytes))}function cleanBytes(...list2){for(let t of list2)if(Array.isArray(t))for(let b of t)b.fill(0);else t&&t.fill(0)}var N=256,Q=3329,Q_HALF=1664,F=3303,ROOT_OF_UNITY=17,QINV=-3327,F_MONT=512,PARAMS=Object.freeze({512:Object.freeze({N,Q,K:2,ETA1:3,ETA2:2,du:10,dv:4,RBGstrength:128}),
768:Object.freeze({N,Q,K:3,ETA1:2,ETA2:2,du:10,dv:4,RBGstrength:192}),1024:Object.freeze({N,Q,K:4,ETA1:2,ETA2:2,du:11,dv:5,RBGstrength:256})}),NTT_TABLES=(()=>{
let cmodQ=x=>{let r=(x%Q+Q)%Q;return r>Q_HALF?r-Q:r},pows=new Uint16Array(128),p=1;for(let i=0;i<128;i++)pows[i]=p,p=p*ROOT_OF_UNITY%Q;let zetasMont=new Int16Array(
128),z1=0;for(let i=0;i<128;i++){let brv=0;for(let b=0,x=i;b<7;b++,x>>=1)brv=brv<<1|x&1;let z=pows[brv];i===1&&(z1=z),zetasMont[i]=cmodQ(z*65536)}let gammasMont=new Int16Array(
128);for(let i=0;i<128;i++){let zm=zetasMont[64+(i>>1)];gammasMont[i]=i&1?-zm:zm}let z1fMont=cmodQ(z1*F*65536);return{zetasMont,gammasMont,z1fMont}})();function nttForward(a,off){
let{zetasMont}=NTT_TABLES,k=0;for(let len=128;len>=8;len>>=2){let half=len>>1,step2=len<<1;for(let start=0;start<N;start+=step2){let z0=zetasMont[++k],k1=k<<1,z1=zetasMont[k1],
z2=zetasMont[k1+1];for(let j=off+start,end=off+start+half;j<end;j++){let j1=j+half,j2=j+len,j3=j2+half,x0=a[j],x1=a[j1],x2=a[j2],x3=a[j3],p2=Math.imul(x2,z0),t2=p2-
Math.imul(Math.imul(p2,QINV)<<16>>16,Q)>>16,p3=Math.imul(x3,z0),t3=p3-Math.imul(Math.imul(p3,QINV)<<16>>16,Q)>>16,y0=x0+t2|0,y2=x0-t2|0,y1=x1+t3|0,y3=x1-t3|0,q1=Math.
imul(y1,z1),u1=q1-Math.imul(Math.imul(q1,QINV)<<16>>16,Q)>>16,q3=Math.imul(y3,z2),u3=q3-Math.imul(Math.imul(q3,QINV)<<16>>16,Q)>>16;a[j]=y0+u1|0,a[j1]=y0-u1|0,a[j2]=
y2+u3|0,a[j3]=y2-u3|0}}k+=N/len}for(let start=0;start<N;start+=4){let z=zetasMont[++k],j=off+start,x0=a[j],x2=a[j+2],p0=Math.imul(x2,z),t0=p0-Math.imul(Math.imul(
p0,QINV)<<16>>16,Q)>>16;a[j]=x0+t0|0,a[j+2]=x0-t0|0;let x1=a[j+1],x3=a[j+3],p1=Math.imul(x3,z),t1=p1-Math.imul(Math.imul(p1,QINV)<<16>>16,Q)>>16;a[j+1]=x1+t1|0,
a[j+3]=x1-t1|0}}function nttInverse(a,off){let{zetasMont,z1fMont}=NTT_TABLES,k=127;for(let start=0;start<N;start+=4){let z=zetasMont[k--],j=off+start,x0=a[j],x2=a[j+
2],d0=x2-x0|0,p0=Math.imul(d0,z);a[j]=x0+x2|0,a[j+2]=p0-Math.imul(Math.imul(p0,QINV)<<16>>16,Q)>>16;let x1=a[j+1],x3=a[j+3],d1=x3-x1|0,p1=Math.imul(d1,z);a[j+1]=
x1+x3|0,a[j+3]=p1-Math.imul(Math.imul(p1,QINV)<<16>>16,Q)>>16}for(let len=4;len<=16;len<<=2){let dbl=len<<1,step2=len<<2;for(let start=0,kp=128/len-1;start<N;start+=
step2,kp--){let kR=kp<<1,kL=kR+1,zL2=zetasMont[kL],zR2=zetasMont[kR],zP=zetasMont[kp];for(let j=off+start,end=off+start+len;j<end;j++){let j1=j+len,j2=j+dbl,j3=j2+
len,x0=a[j],x1=a[j1],x2=a[j2],x3=a[j3],y0=x0+x1|0,d0=x1-x0|0,p0=Math.imul(d0,zL2),y1=p0-Math.imul(Math.imul(p0,QINV)<<16>>16,Q)>>16,y2=x2+x3|0,d1=x3-x2|0,p1=Math.
imul(d1,zR2),y3=p1-Math.imul(Math.imul(p1,QINV)<<16>>16,Q)>>16;a[j]=y0+y2|0;let d2=y2-y0|0,p2=Math.imul(d2,zP);a[j2]=p2-Math.imul(Math.imul(p2,QINV)<<16>>16,Q)>>
16,a[j1]=y1+y3|0;let d3=y3-y1|0,p3=Math.imul(d3,zP);a[j3]=p3-Math.imul(Math.imul(p3,QINV)<<16>>16,Q)>>16}}}let zL=zetasMont[3],zR=zetasMont[2];for(let j=off,end=off+
64;j<end;j++){let j1=j+64,j2=j+128,j3=j+192,x0=a[j],x1=a[j1],x2=a[j2],x3=a[j3],y0=x0+x1|0,d0=x1-x0|0,p0=Math.imul(d0,zL),y1=p0-Math.imul(Math.imul(p0,QINV)<<16>>
16,Q)>>16,y2=x2+x3|0,d1=x3-x2|0,p1=Math.imul(d1,zR),y3=p1-Math.imul(Math.imul(p1,QINV)<<16>>16,Q)>>16,s0=y0+y2|0,pS0=Math.imul(s0,F_MONT);a[j]=pS0-Math.imul(Math.
imul(pS0,QINV)<<16>>16,Q)>>16;let d2=y2-y0|0,pD2=Math.imul(d2,z1fMont);a[j2]=pD2-Math.imul(Math.imul(pD2,QINV)<<16>>16,Q)>>16;let s1=y1+y3|0,pS1=Math.imul(s1,F_MONT);
a[j1]=pS1-Math.imul(Math.imul(pS1,QINV)<<16>>16,Q)>>16;let d3=y3-y1|0,pD3=Math.imul(d3,z1fMont);a[j3]=pD3-Math.imul(Math.imul(pD3,QINV)<<16>>16,Q)>>16}}function pack12(out,outOff,p,pOff){
for(let i=0;i<128;i++){let j=pOff+(i<<1),o=outOff+i*3,t0=p[j],t1=p[j+1];out[o]=t0,out[o+1]=t0>>8|t1<<4,out[o+2]=t1>>4}}function unpack12(out,outOff,src,srcOff){
for(let i=0;i<128;i++){let j=outOff+(i<<1),o=srcOff+i*3,b0=src[o],b1=src[o+1],b2=src[o+2],d0=(b0|(b1&15)<<8)-Q,d1=(b1>>4|b2<<4)-Q;out[j]=d0+(d0>>31&Q),out[j+1]=
d1+(d1>>31&Q)}}function unpack12Checked(out,outOff,src,srcOff,fn){for(let i=0;i<128;i++){let j=outOff+(i<<1),o=srcOff+i*3,b0=src[o],b1=src[o+1],b2=src[o+2],t0=b0|
(b1&15)<<8,t1=b1>>4|b2<<4;if(t0>=Q||t1>=Q)throw new Error(`ML-KEM.${fn}: wrong publicKey modulus`);out[j]=t0,out[j+1]=t1}}function compressPack1(out,outOff,p){for(let i=0;i<
32;i++){let j=i<<3,o=outOff+i,t0=(p[j]-833^p[j]-2497)>>>31,t1=(p[j+1]-833^p[j+1]-2497)>>>31,t2=(p[j+2]-833^p[j+2]-2497)>>>31,t3=(p[j+3]-833^p[j+3]-2497)>>>31,t4=(p[j+
4]-833^p[j+4]-2497)>>>31,t5=(p[j+5]-833^p[j+5]-2497)>>>31,t6=(p[j+6]-833^p[j+6]-2497)>>>31,t7=(p[j+7]-833^p[j+7]-2497)>>>31;out[o]=t0|t1<<1|t2<<2|t3<<3|t4<<4|t5<<
5|t6<<6|t7<<7}}function unpackDecompress1(out,src,srcOff){for(let i=0;i<32;i++){let j=i<<3,o=srcOff+i,b0=src[o];out[j]=-(b0&1)&1665,out[j+1]=-(b0>>1&1)&1665,out[j+
2]=-(b0>>2&1)&1665,out[j+3]=-(b0>>3&1)&1665,out[j+4]=-(b0>>4&1)&1665,out[j+5]=-(b0>>5&1)&1665,out[j+6]=-(b0>>6&1)&1665,out[j+7]=-(b0>>7)&1665}}function compressPack4(out,outOff,p){
for(let i=0;i<128;i++){let j=i<<1,o=outOff+i,t0=Math.imul(p[j],1260)+131068>>>18&15,t1=Math.imul(p[j+1],1260)+131068>>>18&15;out[o]=t0|t1<<4}}function unpackDecompress4(out,src,srcOff){
for(let i=0;i<128;i++){let j=i<<1,o=srcOff+i,b0=src[o];out[j]=Math.imul(b0&15,Q)+8>>>4,out[j+1]=Math.imul(b0>>4,Q)+8>>>4}}function compress10(x){let u=(x<<10)+1664,q=Math.imul(u>>7,20158)>>19;return q+(3328-(u-Math.imul(q,Q))>>>31)&1023}function compressPack10(out,outOff,p){for(let i=0;i<
64;i++){let j=i<<2,o=outOff+i*5,t0=compress10(p[j]),t1=compress10(p[j+1]),t2=compress10(p[j+2]),t3=compress10(p[j+3]);out[o]=t0,out[o+1]=t0>>8|t1<<2,out[o+2]=t1>>
6|t2<<4,out[o+3]=t2>>4|t3<<6,out[o+4]=t3>>2}}function unpackDecompress10(out,src,srcOff){for(let i=0;i<64;i++){let j=i<<2,o=srcOff+i*5,b0=src[o],b1=src[o+1],b2=src[o+
2],b3=src[o+3],b4=src[o+4];out[j]=Math.imul(b0|(b1&3)<<8,Q)+512>>>10,out[j+1]=Math.imul(b1>>2|(b2&15)<<6,Q)+512>>>10,out[j+2]=Math.imul(b2>>4|(b3&63)<<4,Q)+512>>>
10,out[j+3]=Math.imul(b3>>6|b4<<2,Q)+512>>>10}}function barrettCanon(v){let q=Math.imul(v,20159)+33554432>>26,r=v-Math.imul(q,Q)|0;return r+(r>>31&Q)|0}function barrettLarge(v){let q1=Math.imul(v>>14,20159)+
2048>>12,r1=v-Math.imul(q1,Q)|0,q2=Math.imul(r1,20159)+33554432>>26;return r1-Math.imul(q2,Q)|0}function canonModQ(v){let r=barrettLarge(v);return r+(r>>31&Q)|0}
function baseMulAccum(acc,a,aOff,b,bOff){let{gammasMont}=NTT_TABLES;for(let i=0;i<128;i++){let i2=i<<1,a0=a[aOff+i2],a1=a[aOff+i2+1],b0=b[bOff+i2],b1=b[bOff+i2+
1],p1=Math.imul(a1,b1),t1=p1-Math.imul(Math.imul(p1,QINV)<<16>>16,Q)>>16;acc[i2]=acc[i2]+Math.imul(a0,b0)+Math.imul(t1,gammasMont[i])|0,acc[i2+1]=acc[i2+1]+Math.
imul(a0,b1)+Math.imul(a1,b0)|0}}function precomputeBaseMulG(vec,outG,K){let{gammasMont}=NTT_TABLES;for(let j=0;j<K;j++){let vOff=j*N,gOff=j*128;for(let i=0;i<128;i++){
let p=Math.imul(vec[vOff+(i<<1)+1],gammasMont[i]);outG[gOff+i]=p-Math.imul(Math.imul(p,QINV)<<16>>16,Q)>>16}}}function baseMulAccumG(acc,a,b,bOff,bG,bGOff){for(let i=0;i<
128;i++){let i2=i<<1,a0=a[i2],a1=a[i2+1],b0=b[bOff+i2],b1=b[bOff+i2+1];acc[i2]=acc[i2]+Math.imul(a0,b0)+Math.imul(a1,bG[bGOff+i])|0,acc[i2+1]=acc[i2+1]+Math.imul(
a0,b1)+Math.imul(a1,b0)|0}}function baseMulDotG(out,a,aBase,b,bG,K){for(let i=0;i<128;i++){let i2=i<<1,c0=0,c1=0;for(let j=0;j<K;j++){let aj=aBase+j*N+i2,bj=j*N+
i2,a0=a[aj],a1=a[aj+1],b0=b[bj],b1=b[bj+1];c0=c0+Math.imul(a0,b0)+Math.imul(a1,bG[j*128+i])|0,c1=c1+Math.imul(a0,b1)+Math.imul(a1,b0)|0}out[i2]=barrettLarge(c0),
out[i2+1]=barrettLarge(c1)}}function reducePolyForINTT(acc){for(let i=0;i<N;i++)acc[i]=barrettLarge(acc[i])}function newSponge(){return{s:new Int32Array(50),t:new Int32Array(
50),tpl:new Int32Array(50),b:new Uint8Array(192)}}function cleanSponge(sp){cleanBytes(sp.s,sp.t,sp.tpl,sp.b)}function writeBIState64(dst,s){writeBILane(dst,0,s[0],
s[1]),writeBILane(dst,8,~s[2],~s[3]),writeBILane(dst,16,s[4],s[5]),writeBILane(dst,24,s[6],s[7]),writeBILane(dst,32,s[8],s[9]),writeBILane(dst,40,s[10],s[11]),writeBILane(
dst,48,s[12],s[13]),writeBILane(dst,56,~s[14],~s[15])}function hashG33(sp,seed,k,out){let{s,t}=sp;initLCState(s),xorBytesBI(s,0,seed,0,4);let lo4=unshuffle32(k|
1536);s[8]^=lo4&65535,s[9]^=lo4>>>16,s[17]^=-2147483648,_keccakP1600BI(s,t),writeBIState64(out,s)}function hashG64(sp,m,h,out){let{s,t}=sp;initLCState(s),xorBytesBI(
s,0,m,0,4),xorBytesBI(s,8,h,0,4),s[16]^=2,s[17]^=-2147483647,_keccakP1600BI(s,t),writeBIState64(out,s)}function hashH(sp,ek,out){keccakAbsorbBI(sp.s,sp.t,sp.b,136,
6,ek),writeBIState(out,0,sp.s,4)}function hashJ(sp,z,ct,out){keccakAbsorbBI(sp.s,sp.t,sp.b,136,31,z,ct),writeBIState(out,0,sp.s,4)}function initTpl32(tpl,seed,endWord){
initLCState(tpl),xorBytesBI(tpl,0,seed,0,4),tpl[endWord]^=-2147483648}function sampleNTTFromTpl(sp,tpl,out,off,x,y){let{s,t}=sp;s.set(tpl);let lo4=unshuffle32(x|
y<<8|2031616);s[8]^=lo4&65535,s[9]^=lo4>>>16;let j=0;for(;j<N;){_keccakP1600BI(s,t);for(let lane=0;lane<21&&j<N;lane+=3){let i0=lane<<1,m0=KECCAK_LC_MASK>>>lane&
1?-1:0,e0=s[i0]^m0,o0=s[i0+1]^m0,m1=KECCAK_LC_MASK>>>lane+1&1?-1:0,e1=s[i0+2]^m1,o1=s[i0+3]^m1,m2=KECCAK_LC_MASK>>>lane+2&1?-1:0,e2=s[i0+4]^m2,o2=s[i0+5]^m2;if(j<=
240){let w0=shuffle32(e0&65535|o0<<16),w1=shuffle32(e0>>>16|o0&4294901760),w2=shuffle32(e1&65535|o1<<16),w3=shuffle32(e1>>>16|o1&4294901760),w4=shuffle32(e2&65535|
o2<<16),w5=shuffle32(e2>>>16|o2&4294901760),d;d=w0&4095,out[off+j]=d,j+=d-Q>>>31,d=w0>>>12&4095,out[off+j]=d,j+=d-Q>>>31,d=(w0>>>24|w1<<8)&4095,out[off+j]=d,j+=
d-Q>>>31,d=w1>>>4&4095,out[off+j]=d,j+=d-Q>>>31,d=w1>>>16&4095,out[off+j]=d,j+=d-Q>>>31,d=(w1>>>28|w2<<4)&4095,out[off+j]=d,j+=d-Q>>>31,d=w2>>>8&4095,out[off+j]=
d,j+=d-Q>>>31,d=w2>>>20,out[off+j]=d,j+=d-Q>>>31,d=w3&4095,out[off+j]=d,j+=d-Q>>>31,d=w3>>>12&4095,out[off+j]=d,j+=d-Q>>>31,d=(w3>>>24|w4<<8)&4095,out[off+j]=d,
j+=d-Q>>>31,d=w4>>>4&4095,out[off+j]=d,j+=d-Q>>>31,d=w4>>>16&4095,out[off+j]=d,j+=d-Q>>>31,d=(w4>>>28|w5<<4)&4095,out[off+j]=d,j+=d-Q>>>31,d=w5>>>8&4095,out[off+
j]=d,j+=d-Q>>>31,d=w5>>>20,out[off+j]=d,j+=d-Q>>>31}else{let b=sp.b;writeBILane(b,0,e0,o0),writeBILane(b,8,e1,o1),writeBILane(b,16,e2,o2);for(let p=0;p<24&&j<N;p+=
3){let d1=b[p]|(b[p+1]&15)<<8;d1<Q&&(out[off+j++]=d1);let d2=b[p+1]>>4|b[p+2]<<4;d2<Q&&j<N&&(out[off+j++]=d2)}}}}}function cbd2(out,off,buf){for(let i=0;i<32;i++){let o=i<<2,j=off+(i<<3),t=buf[o]|buf[o+1]<<8|buf[o+2]<<16|buf[o+3]<<24,d=(t&1431655765)+(t>>>1&1431655765);out[j]=
(d&3)-(d>>>2&3),out[j+1]=(d>>>4&3)-(d>>>6&3),out[j+2]=(d>>>8&3)-(d>>>10&3),out[j+3]=(d>>>12&3)-(d>>>14&3),out[j+4]=(d>>>16&3)-(d>>>18&3),out[j+5]=(d>>>20&3)-(d>>>
22&3),out[j+6]=(d>>>24&3)-(d>>>26&3),out[j+7]=(d>>>28&3)-(d>>>30&3)}}function sampleCBD2(sp,tpl,out,off,nonce){let{s,t,b}=sp;s.set(tpl);let lo4=unshuffle32(nonce|7936);s[8]^=lo4&65535,s[9]^=lo4>>>16,_keccakP1600BI(s,t),unpackBILanes(
b,0,s,16),cbd2(out,off,b)}function selectKey(cipherText,cipherText2,Khat,Kbar){let diff=0;for(let i=0;i<cipherText.length;i++)diff|=cipherText[i]^cipherText2[i];let mask=diff-1>>31&255,out=new Uint8Array(
32);for(let i=0;i<32;i++)out[i]=Kbar[i]^mask&(Khat[i]^Kbar[i]);return out}function createKyber(params,coders){let{K,du,dv}=params,{cPackU,uDecompU,cPackV,uDecompV,
cbd1}=coders,dkPkeLen=384*K,pkLen=dkPkeLen+32,skLen=2*dkPkeLen+96,duBytes=32*du,dvBytes=32*dv,ctLen=K*duBytes+dvBytes,msgLen=32,seedLen=64,encryptCore=(tHat,A,rho,msg,seed,sponge)=>{
let rHatLen=K*N,rHatGLen=K*128,baseTmp=rHatLen+rHatGLen,basePolyE=baseTmp+N,baseTplSeed=basePolyE+N,slabLen=A===null?baseTplSeed+50+N+50:baseTplSeed+50,slab=new Int32Array(
slabLen),rHat=slab.subarray(0,rHatLen),rHatG=slab.subarray(rHatLen,baseTmp),tmp=slab.subarray(baseTmp,basePolyE),polyE=slab.subarray(basePolyE,baseTplSeed),tplSeed=slab.
subarray(baseTplSeed,baseTplSeed+50),polyA=A===null?slab.subarray(baseTplSeed+50,baseTplSeed+50+N):null,tplA=A===null?slab.subarray(baseTplSeed+50+N,slabLen):null;
try{initTpl32(tplSeed,seed,33),tplA!==null&&initTpl32(tplA,rho,41);for(let i=0;i<K;i++)cbd1(sponge,tplSeed,rHat,i*N,i),nttForward(rHat,i*N);precomputeBaseMulG(rHat,
rHatG,K);let cipherText=new Uint8Array(ctLen);for(let i=0;i<K;i++){if(A!==null)baseMulDotG(tmp,A,i*K*N,rHat,rHatG,K);else{tmp.fill(0);for(let j=0;j<K;j++)sampleNTTFromTpl(
sponge,tplA,polyA,0,i,j),baseMulAccumG(tmp,polyA,rHat,j*N,rHatG,j*128);reducePolyForINTT(tmp)}nttInverse(tmp,0),sampleCBD2(sponge,tplSeed,polyE,0,K+i);for(let m=0;m<
N;m++)tmp[m]=barrettCanon(tmp[m]+polyE[m]|0);cPackU(cipherText,i*duBytes,tmp)}baseMulDotG(tmp,tHat,0,rHat,rHatG,K),nttInverse(tmp,0),sampleCBD2(sponge,tplSeed,polyE,
0,2*K);for(let m=0;m<N;m++)tmp[m]=tmp[m]+polyE[m]|0;unpackDecompress1(polyE,msg,0);for(let m=0;m<N;m++)tmp[m]=barrettCanon(tmp[m]+polyE[m]|0);return cPackV(cipherText,
K*duBytes,tmp),cipherText}finally{slab.fill(0)}},decryptCore=(cipherText,privateKey)=>{let slab=new Int32Array(3*N),tmp=slab.subarray(0,N),polyU=slab.subarray(N,
2*N),polyS=slab.subarray(2*N,3*N);try{for(let i=0;i<K;i++)uDecompU(polyU,cipherText,i*duBytes),nttForward(polyU,0),unpack12(polyS,0,privateKey,i*384),baseMulAccum(
tmp,polyS,0,polyU,0);reducePolyForINTT(tmp),nttInverse(tmp,0),uDecompV(polyU,cipherText,K*duBytes);for(let m=0;m<N;m++)polyU[m]=barrettCanon(polyU[m]-tmp[m]|0);
let msg=new Uint8Array(msgLen);return compressPack1(msg,0,polyU),msg}finally{slab.fill(0)}},decapsCore=(cipherText,secretKey,tHat,A,rho,pkHash,sponge)=>{let z=secretKey.
subarray(skLen-32,skLen),kr=new Uint8Array(64),Kbar=new Uint8Array(32),msg,cipherText2;try{return msg=decryptCore(cipherText,secretKey),hashG64(sponge,msg,pkHash,
kr),cipherText2=encryptCore(tHat,A,rho,msg,kr.subarray(32,64),sponge),hashJ(sponge,z,cipherText,Kbar),selectKey(cipherText,cipherText2,kr.subarray(0,32),Kbar)}finally{
cleanBytes(kr,Kbar,msg,cipherText2)}},kemLengths=Object.freeze({secretKey:skLen,publicKey:pkLen,cipherText:ctLen,seed:seedLen,msg:msgLen,msgRand:msgLen});return Object.
freeze({info:Object.freeze({type:"ml-kem"}),lengths:kemLengths,keygen:seed=>{let ownSeed=seed===void 0,s=ownSeed?randomBytes3(seedLen):seed,sponge=newSponge(),seedHash=new Uint8Array(
64),sHatLen=K*N,sHatGLen=K*128,slab=new Int32Array(sHatLen+sHatGLen+3*N+100),sHat=slab.subarray(0,sHatLen),sHatG=slab.subarray(sHatLen,sHatLen+sHatGLen),polyE=slab.
subarray(sHatLen+sHatGLen,sHatLen+sHatGLen+N),polyA=slab.subarray(sHatLen+sHatGLen+N,sHatLen+sHatGLen+2*N),acc=slab.subarray(sHatLen+sHatGLen+2*N,sHatLen+sHatGLen+
3*N),tplSigma=slab.subarray(sHatLen+sHatGLen+3*N,sHatLen+sHatGLen+3*N+50),tplRho=slab.subarray(sHatLen+sHatGLen+3*N+50),publicKeyHash=new Uint8Array(32);try{abytesDoc(
s,seedLen,"seed"),hashG33(sponge,s.subarray(0,32),K,seedHash);let rho=seedHash.subarray(0,32),sigma=seedHash.subarray(32,64);initTpl32(tplSigma,sigma,33),initTpl32(
tplRho,rho,41);let publicKey=new Uint8Array(pkLen),secretKey=new Uint8Array(skLen);for(let i=0;i<K;i++){cbd1(sponge,tplSigma,sHat,i*N,i),nttForward(sHat,i*N);let base=i*
N;for(let m=0;m<N;m++)sHat[base+m]=barrettCanon(sHat[base+m]);pack12(secretKey,i*384,sHat,base)}precomputeBaseMulG(sHat,sHatG,K);for(let i=0;i<K;i++){cbd1(sponge,
tplSigma,polyE,0,K+i),nttForward(polyE,0),acc.fill(0);for(let j=0;j<K;j++)sampleNTTFromTpl(sponge,tplRho,polyA,0,j,i),baseMulAccumG(acc,polyA,sHat,j*N,sHatG,j*128);
for(let m=0;m<N;m++)acc[m]=canonModQ(acc[m]+polyE[m]|0);pack12(publicKey,i*384,acc,0)}return publicKey.set(rho,dkPkeLen),hashH(sponge,publicKey,publicKeyHash),secretKey.
set(publicKey,dkPkeLen),secretKey.set(publicKeyHash,dkPkeLen+pkLen),secretKey.set(s.subarray(32,64),skLen-32),{publicKey,secretKey}}finally{cleanSponge(sponge),
cleanBytes(seedHash,slab,publicKeyHash),ownSeed&&s.fill(0)}},getPublicKey:secretKey=>(abytesDoc(secretKey,skLen,"secretKey"),Uint8Array.from(secretKey.subarray(
dkPkeLen,dkPkeLen+pkLen))),encapsulate:(publicKey,msg)=>{let ownMsg=msg===void 0,m=ownMsg?randomBytes3(msgLen):msg,sponge=newSponge(),kr=new Uint8Array(64),pkHash=new Uint8Array(
32),tHat=new Int32Array(K*N);try{publicKey=copyBytes(abytesDoc(publicKey,pkLen,"publicKey")),abytesDoc(m,msgLen,"message");for(let i=0;i<K;i++)unpack12Checked(tHat,
i*N,publicKey,i*384,"encapsulate");return hashH(sponge,publicKey,pkHash),hashG64(sponge,m,pkHash,kr),{cipherText:encryptCore(tHat,null,publicKey.subarray(dkPkeLen),
m,kr.subarray(32,64),sponge),sharedSecret:copyBytes(kr.subarray(0,32))}}finally{cleanSponge(sponge),cleanBytes(kr,pkHash,tHat),ownMsg&&m.fill(0)}},decapsulate:(cipherText,secretKey)=>{
abytesDoc(secretKey,skLen,"secretKey"),cipherText=copyBytes(abytesDoc(cipherText,ctLen,"cipherText"));let ek=secretKey.subarray(dkPkeLen,dkPkeLen+pkLen),storedHash=secretKey.
subarray(dkPkeLen+pkLen,skLen-32),sponge=newSponge(),ekHash=new Uint8Array(32),tHat=new Int32Array(K*N);try{if(hashH(sponge,ek,ekHash),!equalBytes(ekHash,storedHash))
throw new Error("invalid secretKey: hash check failed");for(let i=0;i<K;i++)unpack12(tHat,i*N,ek,i*384);return decapsCore(cipherText,secretKey,tHat,null,ek.subarray(
dkPkeLen),storedHash,sponge)}finally{cleanSponge(sponge),cleanBytes(ekHash,tHat)}},prepare:publicKey=>{abytesDoc(publicKey,pkLen,"publicKey");let ek=copyBytes(publicKey),
tHat=new Int32Array(K*N);for(let i=0;i<K;i++)unpack12Checked(tHat,i*N,ek,i*384,"prepare");let publicKeyHash=new Uint8Array(32),A=new Int32Array(K*K*N),rho=ek.subarray(
dkPkeLen),prepSponge=newSponge();try{hashH(prepSponge,ek,publicKeyHash),initTpl32(prepSponge.tpl,rho,41);for(let i=0;i<K;i++)for(let j=0;j<K;j++)sampleNTTFromTpl(
prepSponge,prepSponge.tpl,A,(i*K+j)*N,i,j)}finally{cleanSponge(prepSponge)}let cleaned=!1;return Object.freeze({publicKey:ek,encapsulate:msg=>{if(cleaned)throw new Error(
"ML-KEM.encapsulate: prepared key used after clean()");let ownMsg=msg===void 0,m=ownMsg?randomBytes3(msgLen):msg,sponge=newSponge(),kr=new Uint8Array(64);try{return abytesDoc(
m,msgLen,"message"),hashG64(sponge,m,publicKeyHash,kr),{cipherText:encryptCore(tHat,A,null,m,kr.subarray(32,64),sponge),sharedSecret:copyBytes(kr.subarray(0,32))}}finally{
cleanSponge(sponge),kr.fill(0),ownMsg&&m.fill(0)}},decapsulate:(cipherText,secretKey)=>{if(cleaned)throw new Error("ML-KEM.decapsulate: prepared key used after \
clean()");abytesDoc(secretKey,skLen,"secretKey"),cipherText=copyBytes(abytesDoc(cipherText,ctLen,"cipherText"));let ekEmbedded=secretKey.subarray(dkPkeLen,dkPkeLen+
pkLen),storedHash=secretKey.subarray(dkPkeLen+pkLen,skLen-32);if(!equalBytes(ekEmbedded,ek)||!equalBytes(storedHash,publicKeyHash))throw new Error("ML-KEM.decap\
sulate: secretKey does not match prepared publicKey");let sponge=newSponge();try{return decapsCore(cipherText,secretKey,tHat,A,null,publicKeyHash,sponge)}finally{
cleanSponge(sponge)}},clean:()=>{cleaned||(cleanBytes(tHat,A),cleaned=!0)}})}})}var ml_kem768=createKyber(PARAMS[768],{cPackU:compressPack10,uDecompU:unpackDecompress10,cPackV:compressPack4,uDecompV:unpackDecompress4,cbd1:sampleCBD2});var WEEK=7*86400,GIFT_WRAP=1059,b64=b=>{let s="";for(let x of b)s+=String.fromCharCode(x);return btoa(s)},unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)),newId=()=>bytesToHex(
randomBytes(16)),newPhrase=()=>generateMnemonic(wordlist),cleanPhrase=p=>p.trim().toLowerCase().split(/\s+/).join(" "),validPhrase=p=>validateMnemonic(cleanPhrase(
p),wordlist),points=new Set;function isPub(p){if(typeof p!="string"||!/^0[23][0-9a-f]{64}$/.test(p))return!1;if(points.has(p))return!0;try{secp256k1.ProjectivePoint.
fromHex(p)}catch{return!1}return points.size>5e3&&points.clear(),points.add(p),!0}function address(pub){return spelled(bytesToHex(keccak_256(secp256k1.ProjectivePoint.
fromHex(pub).toRawBytes(!1).slice(1)).slice(12)))}function spelled(a){let h=bytesToHex(keccak_256(utf8ToBytes(a)));return"0x"+[...a].map((c,i)=>parseInt(h[i],16)>=
8?c.toUpperCase():c).join("")}var toCode=pub=>bech32.encode("sb",bech32.toWords(hexToBytes(pub)),100);function fromCode(s){try{let d=bech32.decode(s.trim().replace(
/^.*#add=/,"").replace(/&.*$/,"").toLowerCase(),100),pub=bytesToHex(bech32.fromWords(d.words));return d.prefix!=="sb"||!isPub(pub)?null:(secp256k1.ProjectivePoint.
fromHex(pub),pub)}catch{return null}}function ethHash(message){let m=utf8ToBytes(message);return keccak_256(concatBytes(utf8ToBytes(`Ethereum Signed Message:
`+m.length),m))}function sign(priv,message){let s=secp256k1.sign(ethHash(message),priv);return"0x"+bytesToHex(s.toCompactRawBytes())+(27+s.recovery).toString(16)}
function signedBy(pub,message,sig){try{let b=hexToBytes(sig.slice(2));return b.length===65&&secp256k1.Signature.fromCompact(b.slice(0,64)).addRecoveryBit(b[64]-
27).recoverPublicKey(ethHash(message)).toHex(!0)===pub}catch{return!1}}function identity(phrase){let seed=mnemonicToSeedSync(cleanPhrase(phrase)),root=HDKey.fromMasterSeed(seed).derive("m/44'/60'/0'/0"),priv=root.deriveChild(0).privateKey,
pairs={},pay;return{pub:bytesToHex(secp256k1.getPublicKey(priv)),priv,kem:ml_kem768.keygen(hkdf(sha256,seed,void 0,"sendbloc/kem/v1",64)),backupKey:hkdf(sha256,
seed,void 0,"sendbloc/backup/v2",32),historyKey:hkdf(sha256,seed,void 0,"sendbloc/local/v2",32),localKey:hkdf(sha256,priv,void 0,"sendbloc/local/v1",32),sign:m=>sign(
priv,m),get pay(){return pay||=(k=>{let shown=address(bytesToHex(secp256k1.getPublicKey(k)));return{priv:k,shown,address:shown.toLowerCase(),sign:m=>sign(k,m)}})(
root.deriveChild(1).privateKey)},pairSecret:peer=>pairs[peer]||=hkdf(sha256,secp256k1.getSharedSecret(priv,peer).slice(1),void 0,"sendbloc/pair/v2",32)}}var recordName=(key,name)=>bytesToHex(hmac(sha256,key,utf8ToBytes("sendbloc/record/v1/"+name))).slice(0,40),weekOf=seconds=>Math.floor(seconds/WEEK),labels=new Map;
function label(secret,info){let k=bytesToHex(secret)+info;return labels.has(k)||labels.set(k,bytesToHex(schnorr.getPublicKey(hkdf(sha256,secret,void 0,info,32)))),
labels.get(k)}var introBox=(pub,week)=>label(hexToBytes(pub),`sendbloc/intro/v2/${week}`),quietBox=(me,from,to,week)=>label(me.pairSecret(from===me.pub?to:from),
`sendbloc/quiet/v1/${from}/${to}/${week}`),pairBox=(me,from,to,week)=>label(me.pairSecret(from===me.pub?to:from),`sendbloc/box/v2/${from}/${to}/${week}`);async function aes(key,usage){
return crypto.subtle.importKey("raw",key,"AES-GCM",!1,[usage])}async function encrypt(key,bytes,aad=new Uint8Array){let iv=randomBytes(12),ct=new Uint8Array(await crypto.
subtle.encrypt({name:"AES-GCM",iv,additionalData:aad},await aes(key,"encrypt"),bytes));return concatBytes(iv,ct)}async function decrypt(key,box,aad=new Uint8Array){
return new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:box.slice(0,12),additionalData:aad},await aes(key,"decrypt"),box.slice(12)))}function pad(b){
let n=2048;for(;n<b.length+4;)n*=2;let out=new Uint8Array(n);return new DataView(out.buffer).setUint32(0,b.length),out.set(b,4),out}var unpad=b=>b.slice(4,4+new DataView(
b.buffer,b.byteOffset).getUint32(0)),digest=(to,epk,m)=>`SendBloc message v2
`+bytesToHex(sha256(utf8ToBytes(JSON.stringify([to,epk,m.id,m.from,m.ts,m.body])))),messageKey=(priv,pub,epk,to)=>hkdf(sha256,secp256k1.getSharedSecret(priv,pub).
slice(1),hexToBytes(epk+to),"sendbloc/message/v2",32),KEM=1088,filler=()=>ml_kem768.encapsulate(ml_kem768.keygen().publicKey).cipherText,hybridKey=(ecdh2,shared,epk,to,kemPub,ct)=>hkdf(
sha256,concatBytes(ecdh2,shared),sha256(concatBytes(hexToBytes(epk+to),kemPub,ct)),"sendbloc/message/v3",32),isKem=k=>{try{return ml_kem768.encapsulate(k),k.length===
1184}catch{return!1}},callOffer=()=>ml_kem768.keygen();function callAnswer(ek){if(!isKem(ek))throw new Error("Bad call key");return ml_kem768.encapsulate(ek)}var callOpen=(ct,eph)=>ml_kem768.
decapsulate(ct,eph.secretKey);var digits=h=>Array.from({length:8},(_,i)=>String(new DataView(h.buffer,h.byteOffset+i*8).getBigUint64(0)%100000n).padStart(5,"0")).join(" "),cardText=kemPub=>`\
SendBloc quantum-safe key v1
`+bytesToHex(kemPub),cardKey=pub=>hkdf(sha256,hexToBytes(pub),void 0,"sendbloc/card/key/v1",32),cardBox=pub=>label(hexToBytes(pub),"sendbloc/card/box/v1");async function sealCard(me){
let k=me.kem.publicKey;return sealed(cardBox(me.pub),cardKey(me.pub),concatBytes(hexToBytes(me.sign(cardText(k)).slice(2)),k))}async function openCard(pub,ev){let b=await unsealed(
cardKey(pub),ev),k=b.slice(65);if(b.length!==1249||!signedBy(pub,cardText(k),"0x"+bytesToHex(b.slice(0,65)))||!isKem(k))throw new Error("Not their key");return k}
async function sealed(box,key,bytes,days){let ePriv=secp256k1.utils.randomPrivateKey(),epk=bytesToHex(schnorr.getPublicKey(ePriv));return envelope(ePriv,epk,box,
concatBytes(filler(),await encrypt(key,pad(bytes),hexToBytes(epk))),days,3)}async function unsealed(key,ev){let raw=unb64(ev.content);return raw[0]===3?unpad(await decrypt(
key,raw.slice(1+KEM),hexToBytes(ev.pubkey))):unpad(await decrypt(key,raw.slice(1),hexToBytes(ev.pubkey)))}async function seal(me,to,box,{id,ts,body},kemPub){let ePriv=secp256k1.
utils.randomPrivateKey(),epk=bytesToHex(schnorr.getPublicKey(ePriv)),inner={id,from:me.pub,ts,body};inner.sig=me.sign(digest(to,epk,inner));let plain2=pad(utf8ToBytes(
JSON.stringify(inner))),aad=hexToBytes(epk);if(!kemPub)return envelope(ePriv,epk,box,await encrypt(messageKey(ePriv,to,epk,to),plain2,aad),30,2);let{cipherText,
sharedSecret}=ml_kem768.encapsulate(kemPub),key=hybridKey(secp256k1.getSharedSecret(ePriv,to).slice(1),sharedSecret,epk,to,kemPub,cipherText);return envelope(ePriv,
epk,box,concatBytes(cipherText,await encrypt(key,plain2,aad)),30,3)}function envelope(ePriv,epk,box,ct,days=30,version,until){let now2=Math.floor(Date.now()/1e3),
blur=new DataView(randomBytes(4).buffer).getUint32(0)%86400,ev={pubkey:epk,created_at:now2-blur,kind:GIFT_WRAP,tags:[["p",box],["expiration",String(until?Math.floor(
until/1e3):now2-blur+days*86400)]],content:b64(concatBytes(new Uint8Array([version]),ct))},h=eventHash(ev);return{id:bytesToHex(h),...ev,sig:bytesToHex(schnorr.
sign(h,ePriv))}}var eventHash=e=>sha256(utf8ToBytes(JSON.stringify([0,e.pubkey,e.created_at,e.kind,e.tags,e.content]))),genuine=new WeakSet;function isEvent(ev){
try{return genuine.has(ev)?!0:typeof ev.content!="string"||ev.content.length>1e5||bytesToHex(eventHash(ev))!==ev.id||!schnorr.verify(ev.sig,ev.id,ev.pubkey)?!1:
(genuine.add(ev),!0)}catch{return!1}}var isHybrid=ev=>typeof ev.content=="string"&&/^A[w-z0-9+/]/.test(ev.content);async function open(me,ev){if(!isEvent(ev))throw new Error(
"Bad event");let raw=unb64(ev.content),plain2;if(raw[0]===3){let ct=raw.slice(1,1+KEM),key=hybridKey(secp256k1.getSharedSecret(me.priv,"02"+ev.pubkey).slice(1),
ml_kem768.decapsulate(ct,me.kem.secretKey),ev.pubkey,me.pub,me.kem.publicKey,ct);plain2=await decrypt(key,raw.slice(1+KEM),hexToBytes(ev.pubkey))}else if(raw[0]===
2)plain2=await decrypt(messageKey(me.priv,"02"+ev.pubkey,ev.pubkey,me.pub),raw.slice(1),hexToBytes(ev.pubkey));else throw new Error("Unknown message version");let m=JSON.
parse(new TextDecoder().decode(unpad(plain2)));if(!isPub(m.from)||!signedBy(m.from,digest(me.pub,ev.pubkey,m),m.sig))throw new Error("Bad sender signature");return m}
var passwordKey=(password,salt)=>stretch(password.normalize("NFKC"),salt,256);async function stretch(text4,salt,bits){let k=await crypto.subtle.importKey("raw",
utf8ToBytes(text4),"PBKDF2",!1,["deriveBits"]);return new Uint8Array(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt,iterations:6e5},k,bits))}var ABC="0123456789abcdefghjkmnpqrstvwxyz",RESERVED=/^(send_?bloc.*|support|admin|administrator|official|security|system|you)$/,validName=u=>typeof u=="string"&&
/^[a-z][a-z0-9_]{2,19}$/.test(u)&&!RESERVED.test(u),cleanName=s=>String(s).replace(new RegExp("(\\p{M}{3})\\p{M}+","gu"),"$1").replace(/[\p{Cc}\u115f\u1160\u3164\uffa0\u2800\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu,
"").slice(0,60);function parseInvite(s){let m=s.trim().replace(/^.*#add=/,"").replace(/&.*$/,"").toLowerCase().match(/^@?([a-z][a-z0-9_]{2,19})\.([0-9a-z]{5})[- ]?([0-9a-z]{5})$/),
tag=m&&(m[2]+m[3]).replace(/o/g,"0").replace(/[il]/g,"1");return m&&[...tag].every(c=>ABC.includes(c))?{u:m[1],tag}:null}var showInvite=({u,tag})=>`${u}.${tag.slice(
0,5)}-${tag.slice(5)}`;async function inviteFor(pub,u){let b=await stretch(pub,utf8ToBytes("sendbloc/tag/v1/"+u),256);return{u,tag:Array.from({length:10},(_,i)=>ABC[(b[i*
5>>3]<<8|b[(i*5>>3)+1])>>11-i*5%8&31]).join("")}}var newSigner=()=>bytesToHex(secp256k1.utils.randomPrivateKey()),signerPub=k=>bytesToHex(schnorr.getPublicKey(k));function eraseEvent(k,ids){let ev={pubkey:signerPub(
k),created_at:Math.floor(Date.now()/1e3),kind:5,tags:[...ids.map(id=>["e",id]),["k",String(GIFT_WRAP)]],content:""},h=eventHash(ev);return{id:bytesToHex(h),...ev,
sig:bytesToHex(schnorr.sign(h,k))}}var wrapPiece=(k,box,ct,until)=>envelope(hexToBytes(k),signerPub(k),box,ct,30,3,until),wrapDrop=async(k,box,lock2,bytes,until)=>wrapPiece(
k,box,await encrypt(lock2,pad(bytes),hexToBytes(signerPub(k))),until),unwrapDrop=async(lock2,ev)=>unpad(await decrypt(lock2,pieceOf(ev),hexToBytes(ev.pubkey))),
pieceOf=ev=>unb64(ev.content).slice(1);function sealQuick({box,copy,k}){let ePriv=k?hexToBytes(k):secp256k1.utils.randomPrivateKey();return envelope(ePriv,bytesToHex(
schnorr.getPublicKey(ePriv)),box,concatBytes(filler(),unb64(copy)),365,3)}async function inviteKeys({u,tag}){let b=await stretch(u+"."+tag,utf8ToBytes("sendbloc/invite/v1"),512);return{box:label(b.slice(0,32),"sendbloc/invite/v1"),key:b.
slice(32)}}var sealInvite=({box,key},pub)=>sealed(box,key,utf8ToBytes(JSON.stringify({pub})));async function openInvite(invite,key,ev){let{pub}=JSON.parse(new TextDecoder().
decode(await unsealed(key,ev)));if(!isPub(pub)||(await inviteFor(pub,invite.u)).tag!==invite.tag)throw new Error("Not the owner of this code");return pub}var MAX_GROUP=20,
pack=hex=>b64(hexToBytes(hex)),hexOf=s=>bytesToHex(unb64(s)),groupId=(creator,salt)=>bytesToHex(sha256(utf8ToBytes("sendbloc/group/v1"+creator+salt))).slice(0,32),
groupText=g=>`SendBloc group v1
`+JSON.stringify([g.id,g.h.length,g.v,g.j,g.name,g.members,g.w]),passText=(id,depth,from,to)=>`SendBloc group handover v1
`+JSON.stringify([id,depth,from,to]),signGroup=(me,g)=>({...g,z:me.sign(groupText(g))}),ROOM="5e4db10c";function roomEnd(g){let s=String(g?.s);if(!s.startsWith(
ROOM))return 0;let t=parseInt(s.slice(8,20),16);return t>17e11&&t<1e13?t:0}function newGroup(me,name,others,ends){let s=ends?ROOM+ends.toString(16).padStart(12,
"0")+newId().slice(0,12):newId(),members=[me.pub,...others];return signGroup(me,{id:groupId(me.pub,s),c:me.pub,s,h:[],v:1,j:1,name,members,w:members.map(()=>1)})}
var handOver=(me,g,to)=>({to,z:me.sign(passText(g.id,g.h.length,me.pub,to))}),adminOf=g=>g.h.length?g.h.at(-1).to:g.c,checked=new Set;function groupOk(g){let n=g.
members.length,count=x=>Number.isSafeInteger(x)&&x>0;if(!/^[0-9a-f]{32}$/.test(g.s)||!isPub(g.c)||groupId(g.c,g.s)!==g.id||!count(g.v)||!count(g.j)||g.v>1e6||g.
j>1e6||g.h.length>40||typeof g.name!="string"||!g.name||g.name.length>60||!n||n>MAX_GROUP||new Set(g.members).size!==n||!g.members.every(isPub)||g.w.length!==n||
!g.w.every(count)||!g.members.includes(adminOf(g)))return!1;let key=g.z+groupText(g)+JSON.stringify(g.h);if(checked.has(key))return!0;let from=g.c;for(let[i,p]of g.
h.entries()){if(!isPub(p.to)||!signedBy(from,passText(g.id,i,from,p.to),p.z))return!1;from=p.to}return signedBy(from,groupText(g),g.z)?(checked.size>500&&checked.
clear(),checked.add(key),!0):!1}var packGroup=g=>({...g,c:pack(g.c),z:pack(g.z.slice(2)),members:void 0,m:g.members.map(pack),h:g.h.map(p=>({to:pack(p.to),z:pack(
p.z.slice(2))}))});function readGroup(x){try{let g={id:x.id,c:hexOf(x.c),s:x.s,v:x.v,j:x.j,name:x.name,w:x.w,members:x.m.map(hexOf),z:"0x"+hexOf(x.z),h:x.h.map(
p=>({to:hexOf(p.to),z:"0x"+hexOf(p.z)}))};return groupOk(g)?g:null}catch{return null}}function newerGroup(old,g){let n=Math.min(old.h.length,g.h.length);for(let i=0;i<
n;i++)if(old.h[i].to!==g.h[i].to)return!1;return g.h.length!==old.h.length?g.h.length>old.h.length:g.v!==old.v?g.v>old.v:g.z>old.z}var joinKey=(me,g)=>[...hkdf(
sha256,me.priv,void 0,`sendbloc/join/v1/${g.id}/${g.j}`,16)].map(b=>ABC[b&31]).join("");var SPREAD=typeof define_RELAYS_default>"u"?[]:define_RELAYS_default,OLD=typeof define_OLD_default>"u"?[]:define_OLD_default,HOMES=3,SPARES=2,FILES=6,LOOK=30*6e4,
IDLE=2*6e4,GAP=SPREAD[0]?.startsWith("ws:")?5:140,STRICT=["wss://relay.damus.io"],EASY=OLD.filter(u=>!STRICT.includes(u)),customRelays=()=>{try{return JSON.parse(
__localStorage.relays||"[]")}catch{return[]}};var uniq=l=>[...new Set(l)],sleep=ms=>new Promise(r=>setTimeout(r,ms)),ranks=new Map;function rank(id,list2=SPREAD){let key=id+(list2===SPREAD?"":"|"+list2),had=ranks.
get(key);if(had)return had;let out=list2.map(u=>[bytesToHex(sha256(utf8ToBytes(id+"|"+u))),u]).sort((a,b)=>a[0]<b[0]?-1:1).map(x=>x[1]);return ranks.size>5e3&&ranks.
clear(),ranks.set(key,out),out}var where=id=>uniq([...rank(id).slice(0,HOMES),...rank(id,EASY).slice(0,2),...customRelays()]),hears=id=>uniq([...where(id),...OLD]),
spares=id=>rank(id).slice(HOMES,HOMES+SPARES),everywhere=id=>uniq([...where(id),...spares(id),...OLD]),turned=(l,i)=>l.map((_,n)=>l[(n+i)%l.length]),piecesTo=(id,many,i)=>({
main:uniq([...turned(rank(id).slice(0,many?FILES:HOMES),i),...rank(id).slice(0,FILES),...customRelays()]),old:turned(EASY,i)});function piecesFrom(id,many,i,seen={}){
let{main,old}=piecesTo(id,many,i);return uniq([...seen.old>(seen.new||0)?[...old,...main]:[...main,...old],...OLD])}var foundAt=(id,url,seen)=>{let a=rank(id).slice(
0,FILES).includes(url),b=OLD.includes(url);a!==b&&(seen[a?"new":"old"]=(seen[a?"new":"old"]||0)+1)},erasedAt=at=>uniq([...at||[],...EASY,...at?[]:customRelays(),
...EASY.length?[]:SPREAD]),Relay=class{constructor(url,pool){this.url=url,this.pool=pool,this.up=!1,this.wait=1e3,this.acks=new Map,this.pages=new Map,this.asks=
new Map,this.used=this.since=Date.now(),this.connect()}connect(){if(this.closed)return;clearTimeout(this.timer);let ws;try{ws=this.ws=new WebSocket(this.url)}catch{
return this.retry()}let slow=setTimeout(()=>ws.close(),1e4);ws.onopen=()=>{clearTimeout(slow),this.up=!0,this.wait=1e3,this.mine&&this.subscribe(),this.status()},
ws.onmessage=e=>{this.heard=Date.now();try{this.handle(JSON.parse(e.data))}catch{}},ws.onclose=()=>{if(clearTimeout(slow),this.ws!==ws)return;let was=this.up;this.
up=!1,was&&(this.since=Date.now());for(let f of this.acks.values())f(!1,"disconnected");was&&this.status(),this.retry()}}status(){this.mine&&this.pool.onStatus()}async check(){
if(!this.up||this.checking)return;let ws=this.ws;this.checking=!0;let ok=await this.ask({kinds:[1059],"#p":["0".repeat(64)],limit:1},()=>{},7e3);if(this.checking=
!1,!(ok||this.ws!==ws||this.closed)){ws.onclose=ws.onmessage=ws.onopen=null,ws.close(),this.up=!1,this.since=Date.now();for(let f of this.acks.values())f(!1,"di\
sconnected");this.status(),this.wait=1e3,this.connect()}}retry(){this.closed||(this.timer=setTimeout(()=>this.connect(),this.wait*(.7+Math.random()*.6)),this.wait=
Math.min(this.wait*2,6e4))}tell(m){this.ws?.readyState===1&&this.ws.send(JSON.stringify(m))}unsubscribe(){for(let id of this.pages.keys())this.tell(["CLOSE",id]);
this.round={},this.pages.clear(),this.pending=0}subscribe(ready){if(!this.up)return;let turn=this.turn={},wait4=!ready&&this.pool.prepare(this.url);if(wait4)return void wait4.
then(()=>{this.turn===turn&&this.mine&&!this.closed&&this.subscribe(!0)});this.unsubscribe(),this.started=Date.now(),this.pool.filters(this.url).forEach(f=>this.
request(f,!0))}request(filter,live,tries=0,again){let id=Math.random().toString(36).slice(2,12);this.pages.set(id,{filter,live,n:0,oldest:1/0,tries}),again||this.
pending++,this.tell(["REQ",id,filter])}async ask(filter,sink,ms=8e3){for(let i=0;i<30&&!this.up&&!this.closed;i++)await new Promise(r=>setTimeout(r,200));return new Promise(
done=>{if(!this.up)return done(!1);let id=Math.random().toString(36).slice(2,12),end=(ok=!0)=>{clearTimeout(t),this.asks.delete(id),this.tell(["CLOSE",id]),done(
ok)},t=setTimeout(end,ms,!1);this.asks.set(id,{sink,end}),this.tell(["REQ",id,filter])})}handle([type,id,a,b]){let q=this.asks.get(id);if(q){type==="EVENT"?q.sink(
a):(type==="EOSE"||type==="CLOSED")&&q.end();return}type==="OK"&&this.acks.get(id)?.(a,b);let p=this.pages.get(id);if(p){if(type==="EVENT")p.done||(p.n++,p.oldest=
Math.min(p.oldest,a.created_at)),this.pool.onEvent(a);else if(type==="EOSE"&&!p.done)p.done=!0,p.n>=50&&p.oldest<=(p.filter.until??1/0)&&this.request({...p.filter,
until:p.oldest-(p.oldest===p.filter.until)},!1),p.live||(this.tell(["CLOSE",id]),this.pages.delete(id)),--this.pending===0&&this.pool.onSynced(this.url,this.started);else if(type===
"CLOSED"){this.pages.delete(id);let round=this.round;(p.live||!p.done)&&setTimeout(()=>{this.up&&this.round===round&&this.request(p.filter,p.live,p.tries+1,!p.done)},
Math.min(4e3*2**p.tries,3e5))}}}publish(ev,ms=8e3){return new Promise(ok=>{if(!this.up)return ok({ok:!1,why:"not connected"});let end=(good,why)=>{clearTimeout(
t),this.acks.delete(ev.id),ok({ok:good,why})},t=setTimeout(()=>{end(!1,"no answer"),this.check()},ms);this.acks.set(ev.id,end),this.tell(["EVENT",ev])})}async send(ev,ms,first=5e3){
for(let i=0;i<first/100&&!this.up&&!this.closed;i++)await sleep(100);return this.publish(ev,ms)}get busy(){return this.acks.size>0||this.asks.size>0}close(){this.
closed=!0,clearTimeout(this.timer),this.ws?.close()}},Pool=class{constructor(hooks={}){Object.assign(this,{filters:()=>[],prepare(){},onStatus(){},onSynced(){},
onEvent(){},relays:[]},hooks)}open(id){this.id=id;for(let r of this.at(hears(id)))this.listen(r)}at(urls){return this.closed?[]:uniq(urls).map(u=>{let r=this.relays.
find(r2=>r2.url===u);return r||this.relays.push(r=new Relay(u,this)),r.used=Date.now(),!r.up&&r.ws?.readyState===3&&r.wait>2e3&&(r.wait=1e3,r.connect()),r})}listen(r,extra){
r.mine||(r.mine=!0,r.extra=extra,r.up&&r.subscribe())}get own(){let l=where(this.id);return this.relays.filter(r=>l.includes(r.url))}get up(){return this.relays.
filter(r=>r.up&&(!this.id||r.mine&&!r.extra)).length}warm(ids){this.at(ids.flatMap(where))}resubscribe(){this.relays.forEach(r=>{r.mine&&r.subscribe()})}tend(){
this.relays=this.relays.filter(r=>r.mine||r.busy||r.used>Date.now()-IDLE?!0:(r.close(),!1)),this.relays.forEach(r=>{r.up&&!(r.heard>Date.now()-9e4)&&r.check()}),
this.id&&this.lookAtSpares()}lookAtSpares(t=Date.now()){if(this.looked>t-LOOK||(this.looked=t),t<this.looked+6e4||this.own.some(r=>!r.up&&r.since<t-2e4))this.at(
spares(this.id)).forEach(r=>this.listen(r,!0));else for(let r of this.relays)r.extra&&(r.mine=r.extra=!1,r.unsubscribe())}wake(){this.relays.forEach(r=>{r.up?r.
check():r.mine&&r.ws?.readyState!==0&&(r.wait=1e3,r.connect())})}async publish(ev,to,again){if(!to?.length)throw new Error("Nowhere to send it.");let list2=Array.
isArray(to),urls=list2?to:where(to),extra=list2?[]:spares(to),rs=this.at(urls),jobs=rs.map(r=>r.send(ev)),early=setTimeout(()=>{rs.some(r=>r.up)||this.at(extra)},
2e3),all=Promise.all(jobs).then(async got=>(clearTimeout(early),extra.length&&got.filter(r=>r.ok).length<2?[...got,...await Promise.all(this.at(extra).map(r=>r.
send(ev,8e3,2e3)))]:got));try{await Promise.any([...jobs.map(async j=>{let r=await j;if(!r.ok)throw r}),all.then(got=>{if(!got.some(r=>r.ok))throw got})])}catch{
let why=(await all).map(r=>r.why);if(!again&&why.some(w=>w==="no answer"||w==="disconnected")){for(let i=0;i<50&&!rs.some(r=>r.up&&!r.checking);i++)await sleep(
200);if(rs.some(r=>r.up))return this.publish(ev,to,!0)}throw new Error(why.every(w=>w==="not connected"||w==="disconnected")?"No connection.":"No relay accepted\
 it.")}}async store(ev,copies,{main,old},at=[]){let taken=new Set,want=Math.min(2,uniq([...main,...old]).length),good=0,put=async r=>{if(r.rest>Date.now()||!r.up&&
r.away>Date.now())return!1;let t=r.slot=Math.max(Date.now(),(r.slot||0)+GAP);if(await sleep(t-Date.now()),r.rest>Date.now())return!1;let a=await r.send(ev,4e4);
return a.ok?!0:(a.why==="not connected"?r.away=Date.now()+6e4:/rate|slow|ban|too many|larger|size|no answer/i.test(a.why||"")&&(r.rest=Date.now()+6e4),!1)};await new Promise(
(ok,no)=>{let copy=async urls=>{for(let u of urls){if(taken.has(u))continue;taken.add(u);let[r]=this.at([u]);if(r&&await put(r)){at.includes(u)||at.push(u),++good>=
want&&ok();return}}},jobs=[...old.length?[copy(old)]:[],...Array.from({length:copies-(old.length?1:0)},()=>copy([...main,...old]))];Promise.all(jobs).then(()=>good?
ok():no(new Error(this.relays.some(r=>r.up)?"The relays are busy.":"No connection.")),no)})}async collect(filter,urls,check,want){let some=()=>this.relays.some(
r=>r.up);this.at(urls.slice(0,2));for(let i=0;i<40&&!some();i++)i===15&&this.at(urls),await sleep(200);if(!some())return null;let late=u=>this.relays.find(r=>r.
url===u)?.late>Date.now(),order=[...urls].sort((a,b)=>late(a)-late(b)),one=async r=>{let got=[],until,last;do{last=until;let n=0,oldest=1/0;await r.ask(until?{...filter,
until}:filter,ev=>{n++,oldest=Math.min(oldest,ev?.created_at||1/0),got.length<5&&(!want||want(ev))&&got.push(ev)},2e4)||(r.late=Date.now()+12e4),until=want&&!got.
length&&n>=50&&oldest<1/0?oldest-(oldest===last):0}while(until&&!(until>=last)&&(r.dug=(r.dug||0)+1)<200);for(let ev of got)if(isEvent(ev))try{return{v:await check(
ev,r.url)}}catch{}};return new Promise(done=>{let at=0,busy=0,next=()=>{let[r]=at<order.length?this.at([order[at++]]):[];if(!r){busy||done(null);return}let moved=!1;
busy++;let go=()=>{moved||(moved=!0,next())},t=setTimeout(()=>{r.late=Date.now()+6e4,go()},3e3);one(r).catch(()=>{}).then(x=>{clearTimeout(t),busy--,x?(moved=!0,
done(x.v)):moved?!busy&&at>=order.length&&done(null):go()})};next()})}async ready(urls){let rs=this.at(urls),up=()=>rs.filter(r=>r.up).length;for(let i=0;i<60&&
up()<rs.length&&!(up()&&i>=15);i++)await sleep(200);return rs}async gather(filter,urls){let got=new Map,sink=ev=>{got.size<1e3&&!got.has(ev?.id)&&isEvent(ev)&&got.
set(ev.id,ev)},rs=await this.ready(urls);return await Promise.race([Promise.all(rs.filter(r=>r.up).map(r=>r.ask(filter,sink,6e3))),sleep(6e3)]),[...got.values()]}async find(filter,check,urls){
let seen=new Set,jobs=[];return new Promise(ok=>{let from=()=>{let n=0;return ev=>{n++<300&&sink(ev)}},sink=ev=>{seen.has(ev?.id)||!isEvent(ev)||(seen.add(ev.id),
jobs.push(check(ev).then(r=>r&&ok(r)).catch(()=>{})))};Promise.all(this.at(urls).map(r=>r.ask(filter,from()))).then(()=>Promise.all(jobs)).then(()=>ok(null))})}close(){
this.closed=!0,this.relays.forEach(r=>r.close())}};var MAX_FILE=20*1024*1024,PIECE=23e3,MAX_VOICE=300,SMALL=1536*1024,canRecord=!!globalThis.MediaRecorder&&!!navigator.mediaDevices?.getUserMedia,LARGE=230,VIDEO=[
"video/mp4","video/quicktime","video/webm"],VOICE=["audio/mp4","audio/webm","audio/ogg"];var piecesOf=size=>Math.ceil(size/PIECE),derive=(key,info)=>hkdf(sha256,key,void 0,"sendbloc/file/v1/"+info,32),label2=(i,of)=>utf8ToBytes(i+"/"+of),boxOf=(key,i)=>bytesToHex(
derive(key,"box/"+i)),wait=ms=>new Promise(r=>setTimeout(r,ms));function fileName(s){let n=String(s||"").replace(/[\p{Cc}\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff/\\:*?"<>|]/gu,
"").replace(/^[.\s]+/,""),dot=n.lastIndexOf("."),end=dot>0&&n.length-dot<=12?n.slice(dot):"";return n.slice(0,n.length-end.length).slice(0,80)+end||"file"}function wire(f){
let{kind,k,s,h,n,t,x,y,d}=f;return JSON.parse(JSON.stringify({kind,k,s,h,n,t,x,y,d}))}function readFile(f){let whole=(n,max)=>Number.isSafeInteger(n)&&n>0&&n<=max;
if(!f||typeof f!="object"||!whole(f.s,MAX_FILE)||typeof f.k!="string"||!/^[A-Za-z0-9+/]{43}=$/.test(f.k)||typeof f.h!="string"||!/^[0-9a-f]{64}$/.test(f.h))return null;
let base={k:f.k,s:f.s,h:f.h};return f.kind==="photo"&&whole(f.x,4096)&&whole(f.y,4096)?{kind:"photo",...base,x:f.x,y:f.y}:f.kind==="voice"&&VOICE.includes(f.t)&&
whole(f.d,MAX_VOICE+5)?{kind:"voice",...base,t:f.t,d:f.d}:f.kind==="video"&&VIDEO.includes(f.t)?{kind:"video",...base,t:f.t,n:fileName(f.n)}:{kind:"file",...base,
n:fileName(f.n)}}var ending=f=>f.kind==="photo"?"photo.jpg":f.kind==="voice"?"voice."+{"audio/mp4":"m4a","audio/webm":"webm","audio/ogg":"ogg"}[f.t]:f.n,oldText=f=>({photo:"Phot\
o",voice:"Voice message",video:"Video",file:"File: "+f.n})[f.kind]+" (update SendBloc to open it)",describe=(kind,bytes,more)=>({kind,k:b64(randomBytes(32)),s:bytes.
length,h:bytesToHex(sha256(bytes)),...more});async function each(n,at,job){let next=0,failed;if(await Promise.all(Array.from({length:Math.min(at,n)},async()=>{for(;next<
n&&!failed;){let i=next++;try{await job(i)}catch(e){failed=e}}})),failed)throw failed}async function upload(pool,f,bytes,sent,moved,stopped){let key=unb64(f.k),
home=boxOf(key,0),lock2=derive(key,"key"),of=piecesOf(f.s),n=0;sent.at||=[];let done=new Set(sent.done);n=done.size,await each(of,of>LARGE?8:4,async i=>{if(stopped()||
done.has(i))return;let piece=new Uint8Array(PIECE);piece.set(bytes.subarray(i*PIECE,(i+1)*PIECE));let ev=wrapPiece(sent.k,boxOf(key,i),await encrypt(lock2,piece,
label2(i,of)),sent.until);sent.ids.push(ev.id);for(let tries=0;;tries++)try{await pool.store(ev,of>LARGE?2:3,piecesTo(home,of>LARGE,i),sent.at);break}catch(e){if(tries>=
(e.message==="No connection."?1:3)||stopped())throw e;await wait(4e3*2**tries)}(sent.done||=[]).push(i),moved(++n/of)})}async function download(pool,f,moved,ids){let key=unb64(f.k),home=boxOf(key,0),seen={},lock2=derive(key,"key"),of=piecesOf(f.s),out=new Uint8Array(of*PIECE),n=0;
await each(of,of>LARGE?8:4,async i=>{let got=await pool.collect({kinds:[1059],"#p":[boxOf(key,i)]},piecesFrom(home,of>LARGE,i,seen),async(ev,url)=>{let b=await decrypt(
lock2,pieceOf(ev),label2(i,of));if(b.length!==PIECE)throw new Error("Bad piece");return ids?.push(ev.id),foundAt(home,url,seen),b});if(!got)throw new Error(pool.
up?"It\u2019s no longer available.":"No connection.");out.set(got,i*PIECE),moved(++n/of)});let bytes=out.slice(0,f.s);if(bytesToHex(sha256(bytes))!==f.h)throw new Error(
"It arrived damaged.");return bytes}var SITE="https://www.sendbloc.com";var nodes=list2=>list2.split(",").filter(Boolean),TEST={key:"test",wire:"",flag:"testPay",chain:5042002n,nodes:nodes(typeof __ARC__>"u"?"wss://rpc.testnet.arc.i\
o,wss://rpc.quicknode.testnet.arc.io,wss://rpc.blockdaemon.testnet.arc.io/websocket":__ARC__),site:"https://explorer.testnet.arc.io/tx/",slot:"paying",words:"Se\
ndBloc test payment",most:1e8,day:1/0},ARC={key:"real",wire:"arc:",flag:"realPay",chain:5042n,nodes:nodes(typeof __REAL__>"u"||!__REAL__?"":typeof __ARC_REAL__>
"u"?"wss://rpc.mainnet.arc.io,wss://rpc.quicknode.mainnet.arc.io,wss://rpc.blockdaemon.mainnet.arc.io/websocket":__ARC_REAL__),site:"https://explorer.arc.io/tx/",
slot:"paying-real",words:"SendBloc payment",most:2e7,day:5e7,real:!0};var READ=1e9;var GWEI=10n**9n,TINY=10n**12n;var isAddress=a=>typeof a=="string"&&/^0x[0-9a-f]{40}$/.test(a)&&!/^0x0{40}$/.test(a),isTx=t=>typeof t=="string"&&/^0x[0-9a-f]{64}$/.test(t),isSum=a=>Number.isSafeInteger(
a)&&a>0,isId=s=>typeof s=="string"&&/^[0-9a-f]{16,64}$/.test(s);function readPay(p){if(!p||typeof p!="object"||typeof p.k!="string")return null;let real=p.k.startsWith("arc:"),k=real?p.k.slice(4):p.k,out=x=>({k,...x,...real&&
{real:1}}),sum=isSum(p.a)&&p.a<=READ;return k==="want"?out({}):k==="addr"&&isAddress(p.to)?out({to:p.to}):k==="ask"&&isAddress(p.to)&&sum&&isId(p.id)?out({to:p.
to,a:p.a,id:p.id}):k==="sent"&&sum&&isTx(p.tx)&&typeof p.sig=="string"&&/^0x[0-9a-f]{130}$/.test(p.sig)&&(p.id===void 0||isId(p.id))?out({a:p.a,tx:p.tx,sig:p.sig,
...p.id&&{id:p.id}}):null}function packPay(p){let{real,ok,...x}=p,w=real?{...x,k:"arc:"+x.k}:x;return readPay(w)?w:void 0}var EMOJI=Object.entries({Smileys:"\u{1F600} grin happy smile|\u{1F603} happy smile|\u{1F604} happy laugh smile|\u{1F601} beaming grin|\u{1F606} laugh|\u{1F605} sweat relief laugh|\u{1F602} tears joy laugh lol\
|\u{1F923} rolling laugh lol|\u{1F60A} blush smile|\u{1F642} slight smile|\u{1F643} upside down silly|\u{1F609} wink|\u{1F607} angel innocent|\u{1F970} love hearts adore|\u{1F60D} love heart eyes|\u{1F929} star eyes wow exc\
ited|\u{1F618} kiss|\u{1F60B} yum tasty|\u{1F61C} wink tongue silly|\u{1F92A} crazy silly|\u{1F917} hug|\u{1F92D} giggle oops|\u{1F92B} quiet secret shh|\u{1F914} think hmm|\u{1F928} doubt really|\u{1F610} neutral|\u{1F611} blank|\u{1F60F} smir\
k|\u{1F644} eye roll|\u{1F62C} awkward grimace|\u{1F60C} relieved calm|\u{1F634} sleep tired|\u{1F971} yawn bored|\u{1F60E} cool sunglasses|\u{1F913} nerd smart|\u{1F9D0} inspect monocle|\u{1F973} party celebrate birthday|\u{1F62E}\
 wow surprised|\u{1F632} astonished shocked|\u{1F633} flushed embarrassed|\u{1F97A} please begging|\u{1F622} cry sad|\u{1F62D} sob cry sad|\u{1F61E} disappointed sad|\u{1F614} sad pensive|\u{1F61F} worried|\u{1F615} confus\
ed|\u{1F631} scream scared|\u{1F628} afraid|\u{1F630} anxious sweat|\u{1F624} huff proud|\u{1F620} angry|\u{1F621} rage angry|\u{1F92C} swear angry|\u{1F92F} mind blown|\u{1F635} dizzy|\u{1F922} sick gross|\u{1F92E} vomit sick gross|\u{1F912} i\
ll fever sick|\u{1F915} hurt|\u{1F975} hot|\u{1F976} cold freezing|\u{1FAE0} melting hot|\u{1F910} zipped secret|\u{1F921} clown|\u{1F480} skull dead|\u{1F47B} ghost|\u{1F47D} alien|\u{1F916} robot|\u{1F4A9} poop|\u{1F608} devil naughty|\u{1F648} monk\
ey see no evil|\u{1F649} monkey hear no evil|\u{1F64A} monkey speak no evil",Love:"\u2764\uFE0F red heart love|\u{1F9E1} orange heart love|\u{1F49B} yellow heart love|\u{1F49A} green heart lo\
ve|\u{1F499} blue heart love|\u{1F49C} purple heart love|\u{1F5A4} black heart|\u{1F90D} white heart|\u{1F90E} brown heart|\u{1F494} broken heart|\u{1F495} two hearts love|\u{1F496} sparkling heart love|\u{1F497} growing he\
art love|\u{1F498} heart arrow cupid love|\u{1F49D} heart gift love|\u{1F48B} kiss lips|\u{1F48C} love letter|\u{1F339} rose flower|\u{1F490} flowers bouquet","\
Hands and people":"\u{1F44D} thumbs up like yes good|\u{1F44E} thumbs down dislike no bad|\u{1F44C} ok perfect|\u{1F64C} hooray praise|\u{1F44F} clap applause bravo|\u{1F64F} thanks please pray|\u{1F91D} hands\
hake deal agree|\u{1F4AA} strong muscle|\u270C\uFE0F peace victory|\u{1F91E} fingers crossed luck|\u{1F91F} love you|\u{1F918} rock|\u{1F919} call me|\u{1F44B} wave hello bye|\u270B stop high five hand|\u{1F44A} fist bump|\u270A \
fist|\u{1F446} up point this|\u{1F447} down point|\u{1F449} right point|\u{1F448} left point|\u{1F90F} small pinch|\u270D\uFE0F write|\u{1F933} selfie|\u{1F440} eyes look|\u{1F9E0} brain smart|\u{1F937} shrug dunno|\u{1F926} facepalm|\u{1F64B} rai\
se hand me|\u{1F645} no stop|\u{1F646} ok yes|\u{1F647} bow sorry|\u{1F483} dance|\u{1F57A} dance|\u{1F3C3} run hurry|\u{1F6B6} walk","Celebration and symbols":"\
\u{1F389} party celebrate tada congratulations|\u{1F38A} confetti party|\u{1F382} birthday cake|\u{1F381} gift present|\u{1F388} balloon birthday|\u{1F3C6} trophy win|\u{1F947} gold medal first win|\u{1F451} crown ki\
ng queen|\u{1F525} fire hot lit|\u2728 sparkles|\u2B50 star|\u{1F31F} glowing star|\u{1F4AB} dizzy star|\u26A1 lightning fast|\u{1F4A5} boom|\u{1F4AF} hundred perfect|\u2705 done check yes|\u274C no wrong cross|\u2753 questio\
n|\u2757 important exclamation|\u26A0\uFE0F warning|\u{1F6AB} forbidden no|\u{1F4A1} idea|\u{1F4CC} pin|\u{1F514} bell reminder|\u23F0 alarm late time|\u23F3 waiting time|\u{1F512} lock private|\u{1F511} key|\u{1F4B0} money|\u{1F4B8} money s\
pent|\u{1F4B5} cash dollar money|\u{1F9FE} receipt bill|\u{1F4C8} up growth|\u{1F4C9} down loss|\u{1F680} rocket launch|\u{1F48E} diamond gem|\u{1F3AF} target exactly|\u{1F340} luck clover|\u262E\uFE0F peace",
"Food and drink":"\u2615 coffee|\u{1F375} tea|\u{1F37A} beer|\u{1F37B} cheers beer|\u{1F942} cheers toast champagne|\u{1F377} wine|\u{1F37E} champagne celebrate|\u{1F379} cocktail drink|\u{1F355} pizza|\u{1F354} burger|\u{1F35F} fries|\
\u{1F32E} taco|\u{1F363} sushi|\u{1F35D} pasta spaghetti|\u{1F35C} noodles soup|\u{1F957} salad|\u{1F373} breakfast egg|\u{1F950} croissant|\u{1F369} doughnut|\u{1F36A} cookie|\u{1F370} cake|\u{1F36B} chocolate|\u{1F366} ice cream|\u{1F37F} popcorn mo\
vie|\u{1F34E} apple|\u{1F34C} banana|\u{1F353} strawberry|\u{1F351} peach|\u{1F349} watermelon|\u{1F951} avocado|\u{1F336}\uFE0F hot pepper spicy","Animals, tra\
vel and fun":"\u{1F436} dog|\u{1F431} cat|\u{1F42D} mouse|\u{1F430} rabbit bunny|\u{1F98A} fox|\u{1F43B} bear|\u{1F43C} panda|\u{1F42F} tiger|\u{1F981} lion|\u{1F438} frog|\u{1F435} monkey|\u{1F414} chicken|\u{1F427} penguin|\u{1F984} unicorn|\u{1F41D} bee|\u{1F98B} butte\
rfly|\u{1F422} turtle|\u{1F40D} snake|\u{1F410} goat best|\u{1F308} rainbow|\u2600\uFE0F sun|\u{1F319} moon night|\u2601\uFE0F cloud|\u{1F327}\uFE0F rain|\u2744\uFE0F snow cold|\u{1F30A} wave sea|\u{1F30D} earth world|\u{1F338} blossom flower|\u{1F33B} sunflower|\u{1F334}\
 palm holiday|\u{1F697} car|\u{1F695} taxi|\u{1F6B2} bicycle|\u2708\uFE0F plane travel|\u{1F686} train|\u{1F3E0} home house|\u{1F3D6}\uFE0F beach holiday|\u26FA tent camping|\u26BD football soccer|\u{1F3C0} basketball|\u{1F3BE} tennis|\u{1F3C8} ame\
rican football|\u{1F3AE} game|\u{1F3B2} dice game|\u{1F3B5} music note|\u{1F3B8} guitar music|\u{1F3A4} sing microphone|\u{1F3A7} headphones music|\u{1F3AC} film movie|\u{1F4F7} photo camera|\u{1F4DA} books study|\u{1F4BB} compute\
r work|\u{1F4F1} phone"}).map(([group,list2])=>[group,list2.split("|").map(x=>{let i=x.indexOf(" ");return[x.slice(0,i),x.slice(i+1)]})]),ONE=new RegExp("^(?:\\p\
{Regional_Indicator}{2}|[#*\\d]\\uFE0F?\\u20E3|\\p{Extended_Pictographic}[\\uFE0F\\p{Emoji_Modifier}]?(?:\\u200D\\p{Extended_Pictographic}[\\uFE0F\\p{Emoji_Modifier}]?){0\
,4})$","u"),isEmoji=e=>typeof e=="string"&&e.length<=24&&ONE.test(e);import fs from"node:fs/promises";import path from"node:path";var text=v=>new TextEncoder().encode(JSON.stringify(v)),parse=b=>JSON.parse(new TextDecoder().decode(b)),folders=new Map,held=new Set,BEAT=2e3,wait2=ms=>new Promise(
r=>setTimeout(r,ms)),exists=f=>fs.access(f).then(()=>!0,()=>!1),list=d=>fs.readdir(d).then(l=>l.filter(x=>!x.endsWith(".tmp")),()=>[]);async function take(lock2,me){
for(let i=0;;i++){try{await fs.writeFile(lock2,String(process.pid),{flag:"wx"});break}catch(e){if(e.code!=="EEXIST")throw e}let pid=+await fs.readFile(lock2,"ut\
f8").catch(()=>0),alive=!1;if(pid)try{process.kill(pid,0),alive=!0}catch(e){alive=e.code==="EPERM"}if(pid===process.pid&&!held.has(lock2)){let at=()=>fs.stat(lock2).
then(s=>s.mtimeMs,()=>0),was=await at();await wait2(BEAT*4);let is=await at();alive=!!is&&is!==was}if(alive||i>3)throw new Error(`Another program (${pid}) is us\
ing this wallet in ${folders.get(me.pub)}. Close it, or use another folder.`);await fs.rm(lock2,{force:!0})}held.add(lock2)}async function move(me,from,dir){let lock2=path.
join(from,"lock");await take(lock2,me);try{let names=[],carry=async(sub,name,open2)=>{let id=recordName(me.historyKey,name),to=path.join(dir,sub,id);if(await exists(
to))return;let f=await fs.open(to+".0.tmp","w",384);try{await f.writeFile(await encrypt(me.historyKey,await open2(),text(id))),await f.sync()}finally{await f.close()}
await fs.rename(to+".0.tmp",to)},all=await list(path.join(from,"records")),old=async(sub,id)=>decrypt(me.localKey,new Uint8Array(await fs.readFile(path.join(from,
sub,id))),text(id));for(let id of all){let plain2;try{plain2=await old("records",id)}catch(e){if(e.code)throw e;continue}let[k,v]=parse(plain2);names.push(...k.
startsWith("m:")&&v.file?[k.slice(2),"ids:"+v.id]:[]),await carry("records",k,async()=>plain2)}if(all.length&&!(await list(path.join(dir,"records"))).length)throw new Error(
"The saved history couldn\u2019t be read.");for(let n of names){let id=recordName(me.localKey,"file:"+n);if(await exists(path.join(from,"files",id)))try{await carry(
"files","file:"+n,()=>old("files",id))}catch(e){if(e.code)throw e}}}catch(e){throw await fs.rm(lock2,{force:!0}),held.delete(lock2),e}await fs.rm(from,{recursive:!0,
force:!0}),held.delete(lock2)}async function openDb(me){let key=me.historyKey,recordName2=name=>recordName(key,name),home=folders.get(me.pub),dir=path.join(home,
recordName2("database").slice(0,24)),rec=path.join(dir,"records"),files=path.join(dir,"files"),lock2=path.join(dir,"lock");for(let d of[rec,files])await fs.mkdir(
d,{recursive:!0,mode:448});await take(lock2,me);let from=path.join(home,recordName(me.localKey,"database").slice(0,24));if(await exists(from))try{await move(me,
from,dir)}catch(e){throw await fs.rm(lock2,{force:!0}),held.delete(lock2),e}let beat=setInterval(()=>{let t=new Date;fs.utimes(lock2,t,t).catch(()=>{})},BEAT);beat.
unref();let turn=new Map,n=0,inTurn=(id,job)=>{let p=(turn.get(id)||Promise.resolve()).catch(()=>{}).then(job);return turn.set(id,p),p.catch(()=>{}).then(()=>{turn.
get(id)===p&&turn.delete(id)}),p},write=(d,id,box)=>inTurn(d+id,async()=>{let tmp=path.join(d,`${id}.${++n}.tmp`);await fs.writeFile(tmp,box,{mode:384}),await fs.
rename(tmp,path.join(d,id))}),read2=async(d,id)=>{try{return new Uint8Array(await fs.readFile(path.join(d,id)))}catch(e){if(e.code==="ENOENT")return null;throw e}},
gone=(d,id)=>inTurn(d+id,()=>fs.rm(path.join(d,id),{force:!0})),fileId=name=>recordName2("file:"+name);return{async putFile(name,bytes){let id=fileId(name);await write(
files,id,await encrypt(key,bytes,text(id)))},async getFile(name){let id=fileId(name),box=await read2(files,id);return box?decrypt(key,box,text(id)):null},delFile:name=>gone(
files,fileId(name)),async put(name,value){let id=recordName2(name),plain2=text([name,value]);await write(rec,id,await encrypt(key,plain2,text(id)))},async get(name){
let id=recordName2(name),box=await read2(rec,id);return box?parse(await decrypt(key,box,text(id)))[1]:null},del:name=>gone(rec,recordName2(name)),async all(){let out=new Map;
for(let id of await fs.readdir(rec)){if(id.endsWith(".tmp")){await fs.rm(path.join(rec,id),{force:!0});continue}try{let[k,v]=parse(await decrypt(key,await read2(
rec,id),text(id)));out.set(k,v)}catch{}}return out},async close(){await Promise.allSettled([...turn.values()]),clearInterval(beat),await fs.rm(lock2,{force:!0}),
held.delete(lock2)},async destroy(){await Promise.allSettled([...turn.values()]),clearInterval(beat),await fs.rm(dir,{recursive:!0,force:!0}),held.delete(lock2)}}}var DAY=864e5,MOST=50,LINK_ENDS=[["Never",0],["1 day",DAY],["1 week",7*DAY],["1 month",30*DAY]],isKey=k=>typeof k=="string"&&/^[0-9a-f]{16}$/.test(k),linkKey=text4=>String(
text4).match(/&k=([0-9a-f]{16})(?![\w])/)?.[1],validName2=n=>typeof n=="string"&&!!n.trim()&&n.length<=40,when=t=>Number.isSafeInteger(t)&&t>=0,read=l=>l&&typeof l==
"object"&&isKey(l.k)&&when(l.at)&&l.at<Date.now()+DAY&&(l.gone?{k:l.k,at:l.at,name:validName2(l.name)?l.name:"Old link",gone:1}:validName2(l.name)&&when(l.x||0)?
{k:l.k,at:l.at,name:l.name,one:l.one?1:0,in:l.in?1:0,x:l.x||0,...l.one&&{who:(Array.isArray(l.who)?l.who:[]).filter(isPub).slice(0,5)}}:null),Links=class{constructor(chat){
this.chat=chat}get list(){return this.chat.linkList}get live(){return this.list.filter(l=>!l.gone).sort((a,b)=>b.at-a.at)}find(k){return this.list.find(l=>l.k===
k)}people(k){return Object.values(this.chat.convs).filter(c=>c.came===k).length}ended(l){return!!(l.gone||l.x&&l.x<=Date.now()||l.one&&l.who.length)}arrive(from,k,ts){
let l=this.find(k);return l?l.gone||l.x&&ts>l.x||l.one&&l.who.length&&!l.who.includes(from)?"shut":l.x&&Date.now()>l.x?"ask":(l.one&&!l.who.length&&(l.who.push(
from),this.tell([l])),l.in?"in":"ask"):"ask"}async add({name,one,in:open2,x}){if(!validName2(name))throw new Error("Give it a name of up to 40 characters.");if(this.
live.length>=MOST)throw new Error(`You can have up to ${MOST} at a time. Turn one off first.`);let l=read({k:newId().slice(0,16),at:Date.now(),name:name.trim(),
one,in:open2,x,who:[]});return this.list.push(l),await this.changed(l),l}async change(k,patch){let l=this.find(k);if(patch.name!==void 0&&!validName2(patch.name))
throw new Error("Give it a name of up to 40 characters.");Object.assign(l,patch,{at:Math.max(Date.now(),l.at+1)}),await this.changed(l)}async end(k){let i=this.
list.findIndex(l=>l.k===k),{name,at}=this.list[i];await this.changed(this.list[i]={k,name,at:Math.max(Date.now(),at+1),gone:1})}async changed(l){this.tell([l]),
await this.chat.save(),this.chat.onChange()}tell(list2){for(let i=0;i<list2.length;i+=50)this.chat.post([this.chat.me.pub],{links:list2.slice(i,i+50).map(l=>({...l}))})}check(){
this.list.length&&!(this.chat.linksAt>Date.now()-7*DAY)&&(this.chat.linksAt=Date.now(),this.tell(this.list),this.chat.saveSoon())}async take(v){if(Array.isArray(
v)){for(let l of v.slice(0,1e3).map(read).filter(Boolean)){let i=this.list.findIndex(x=>x.k===l.k),was=this.list[i];if(!was)this.list.push(l);else if(!was.gone){
let who=[...new Set([...was.who||[],...l.who||[]])].slice(0,5);(l.gone||l.at>was.at)&&(this.list[i]=l),this.list[i].one&&(this.list[i].who=who)}if(l.in&&!l.gone)
for(let[id,c]of Object.entries(this.chat.convs))c.came===l.k&&c.state==="request"&&this.arrive(id,l.k,c.cameAt)==="in"&&await this.chat.update(id,{state:"ok"})}
await this.chat.save(),this.chat.onChange()}}};var HUES=[["Blue","#3b82fb","#154fd6","#0b2a7a","#ffd166"],["Teal","#14d79a","#00866a","#05463a","#ffe27a"],["Pink","#ff8df0","#c22fd0","#5b0f66","#ffe27a"],["V\
iolet","#9b7bff","#5a35d6","#29136f","#7df3d0"],["Sunset","#ffa14f","#e8455f","#6d1430","#fff1a8"],["Night","#3f4670","#1a1d38","#12142a","#5ad1ff"]],eyes=(x1,x2,y,w=9,h=14)=>[
["d",x1,y,w,h,1,4],["d",x2,y,w,h,1,4]],BLOCS={Bloc:[["b",32,20,16,86,.96],["b",32,20,48,16,.96],["b",32,48,54,16,.96],["b",32,90,50,16,.96],["b",72,20,15,24,.7],
["b",78,54,16,44,.7],["K",53,69,8,14],["K",67,69,8,14],["p","94,24 110,35 94,46 98,35",.65]],Cat:[["p","30,58 30,24 58,46",.75],["p","98,58 98,24 70,46",.75],["\
b",30,42,68,50,.96,8],["b",40,84,48,16,.7,6],...eyes(44,75,58),["k","59,74 69,74 64,80"],["d",18,70,16,3,.35,1],["d",94,70,16,3,.35,1],["d",18,78,16,3,.35,1],["\
d",94,78,16,3,.35,1]],Fox:[["p","26,64 30,18 60,46",.75],["p","102,64 98,18 68,46",.75],["p","26,48 102,48 96,76 64,106 32,76",.96],["k","26,52 50,78 64,106 34,\
78"],["k","102,52 78,78 64,106 94,78"],...eyes(45,74,58,9,12),["e","57,94 71,94 64,104"]],Owl:[["p","28,50 28,22 54,38",.75],["p","100,50 100,22 74,38",.75],["b",
28,36,72,66,.8,10],["b",26,40,38,38,.96,10],["b",64,40,38,38,.96,10],["d",37,50,18,18,1,6],["d",73,50,18,18,1,6],["w",47,53,5,5],["w",83,53,5,5],["k","55,72 73,\
72 64,87"],["b",46,92,14,14,.96,4],["b",68,92,14,14,.96,4]],Robot:[["b",60,16,8,20,.7,3],["b",55,12,18,12,.96,4],["b",16,54,20,26,.6,5],["b",92,54,20,26,.6,5],[
"b",28,32,72,64,.96,8],["d",37,44,54,24,1,6],["K",46,50,10,12],["K",72,50,10,12],["d",44,78,8,8,.8,2],["d",56,78,8,8,.8,2],["d",68,78,8,8,.8,2]],Bunny:[["b",36,
10,18,50,.75,7],["b",74,10,18,50,.75,7],["K",42,18,6,30],["K",80,18,6,30],["b",30,46,68,52,.96,10],...eyes(44,75,60),["e","59,76 69,76 64,82"],["b",57,92,14,13,
.96,3],["d",63,90,2,13,.35,0]],Bear:[["b",24,24,28,28,.7,9],["b",76,24,28,28,.7,9],["b",28,34,72,66,.96,12],...eyes(43,76,52,9,12),["K",47,68,34,24],["d",57,71,
14,9,1,4],["d",62,79,4,8,1,1]],Ghost:[["b",32,24,64,62,.96,20],["b",32,56,64,30,.96,0],["b",32,80,18,24,.85,4],["b",55,80,18,18,.85,4],["b",78,80,18,24,.85,4],...eyes(
46,71,46,11,17),["d",57,70,14,7,.8,3]],Octopus:[["b",32,22,64,54,.96,20],["b",20,66,16,26,.7,6],["b",92,66,16,26,.7,6],["b",34,68,14,36,.85,6],["b",57,68,14,40,
.85,6],["b",80,68,14,36,.85,6],["b",28,60,72,18,.7,6],...eyes(46,73,42),["K",42,60,8,5],["K",78,60,8,5]],Penguin:[["d",20,52,20,34,.6,7],["d",88,52,20,34,.6,7],
["d",34,18,60,84,.9,20],["b",42,32,44,66,.96,14],...eyes(48,71,42,9,12),["k","54,56 74,56 64,68"],["K",42,98,18,9],["K",68,98,18,9]],Astronaut:[["b",34,84,60,26,
.7,8],["b",18,46,18,28,.6,6],["b",92,46,18,28,.6,6],["b",26,20,76,74,.96,22],["d",36,34,56,44,1,14],["K",48,48,8,13],["K",72,48,8,13],["w",78,39,8,4],["K",56,98,
16,6]],Alien:[["b",38,16,6,26,.6,3],["b",84,16,6,26,.6,3],["K",34,12,14,12],["K",80,12,14,12],["b",24,34,80,48,.96,20],["b",42,64,44,40,.96,14],["d",36,46,20,27,
1,10],["d",72,46,20,27,1,10],["w",47,51,5,6],["w",83,51,5,6],["d",57,86,14,5,.8,2]],Whale:[["b",18,52,74,46,.96,16],["b",78,66,22,22,.75,5],["p","92,70 90,36 10\
4,48 118,38 110,74",.75],["d",32,66,9,12,1,4],["K",20,86,46,6],["b",46,34,8,14,.7,3],["b",34,24,14,10,.7,4],["b",52,24,14,10,.7,4]],Rocket:[["p","64,8 86,42 42,\
42",.75],["b",42,38,44,54,.96,6],["p","42,64 24,88 24,100 42,90",.65],["p","86,64 104,88 104,100 86,90",.65],["d",49,48,30,26,1,8],["K",55,55,6,10],["K",67,55,6,
10],["b",50,88,28,10,.7,3],["k","52,98 76,98 64,118"]],Courier:[["p","14,62 114,20 82,104 58,78",.96],["e2","58,78 114,20 48,72 50,100"],["p","50,100 58,78 68,8\
8",.7],["d",66,54,7,11,1,3],["d",80,60,7,11,1,3]],Keeper:[["ring"],["b",28,50,72,54,.96,10],...eyes(44,75,62,9,13),["K",59,78,10,9],["K",62,84,4,11]]};function namedBloc(b){
let[,name,hue]=/^([A-Z][a-z]{2,9})\/([0-5])$/.exec(b)||[];return Object.hasOwn(BLOCS,name||"")?blocUrl(name,+hue):""}function blocSvg(name,hue=0){let[,a,b,dark,
pop]=HUES[hue],rect=(x,y,w,h,fill,o,r)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" opacity="${o}"/>`,poly=(pts,fill,o=1)=>`<po\
lygon points="${pts}" fill="${fill}" stroke="${fill}" stroke-width="4" stroke-linejoin="round" opacity="${o}"/>`,draw={b:([x,y,w,h,o,r=4])=>rect(x,y,w,h,"#fff",
o,r),p:([pts,o])=>poly(pts,"#fff",o),d:([x,y,w,h,o,r])=>rect(x,y,w,h,dark,o,r),e:([pts])=>poly(pts,dark),e2:([pts])=>poly(pts,dark,.28),k:([pts])=>poly(pts,pop),
K:([x,y,w,h])=>rect(x,y,w,h,pop,1,3),w:([x,y,w,h])=>rect(x,y,w,h,"#fff",1,2),ring:()=>'<path d="M44 56V38a20 20 0 0 1 40 0v18" fill="none" stroke="#fff" stroke-\
width="12" opacity=".7"/>'};return`<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><defs><linearGradient id="g" x1="0" y1\
="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="128" height="128" fill="url(#g)"/><path d="\
M27 0V128M64 0V128M101 0V128M0 27H128M0 64H128M0 101H128" stroke="#fff" opacity=".1"/>${BLOCS[name].map(([t,...v])=>draw[t](v)).join("")}</svg>`}var blocUrl=(name,hue)=>"\
data:image/svg+xml,"+encodeURIComponent(blocSvg(name,hue));var AVATAR=/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/,MAX_AVATAR=7e3,validAvatar=d=>typeof d=="string"&&(d===""||d.length<=MAX_AVATAR&&AVATAR.test(d)&&smallJpeg(
bytesOf(d))),bytesOf=d=>{try{return Uint8Array.from(atob(d.slice(23)),c=>c.charCodeAt(0))}catch{return[]}};function smallJpeg(b,max=256){if(b[0]!==255||b[1]!==216)return!1;let sizes=0;for(let i=2;i+9<b.length;){if(b[i]!==255)return!1;let t=b[i+1];if(t===255){i++;continue}
if(t>=192&&t<=207&&t!==196&&t!==200&&t!==204){let h=b[i+5]*256+b[i+6],w=b[i+7]*256+b[i+8];if(!h||!w||h>max||w>max)return!1;sizes++}if(t===218)return sizes===1;i+=
2+b[i+2]*256+b[i+3]}return!1}var DAY2=864e5,MARK=12,CHECK=5*6e4,DROP_ENDS=[["1 hour",DAY2/24],["1 day",DAY2],["1 week",7*DAY2],["1 month",30*DAY2]],MOST_DROPS=20,MAX_NOTE=500,derive2=(s,info)=>hkdf(
sha256,s,void 0,"sendbloc/drop/v1/"+info,32),boxOf2=(s,name)=>bytesToHex(derive2(s,name)),url64=b=>b64(b).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""),
from64=t=>unb64(t.replace(/-/g,"+").replace(/_/g,"/")),markOf=pub=>sha256(hexToBytes(pub)).slice(0,MARK),lockOf=async(s,password)=>password?derive2(concatBytes(
s,await passwordKey(password,s)),"card/password"):derive2(s,"card"),text2=v=>utf8ToBytes(JSON.stringify(v)),parse2=b=>JSON.parse(new TextDecoder().decode(b)),linkOf=d=>`\
#drop=${d.s}${d.p?"&p":""}`;function parseDrop(t){let m=String(t).match(/#drop=([A-Za-z0-9_-]{59})(&p)?$/);if(!m)return null;let b;try{b=from64(m[1])}catch{return null}
return b.length===32+MARK?{s:b.slice(0,32),mark:b.slice(32),p:!!m[2]}:null}async function sealCard2(s,k,card,password){return wrapDrop(k,boxOf2(s,"card"),await lockOf(
s,password),text2(card),card.x)}var sealNote=async(s,k,kind,x)=>wrapDrop(k,boxOf2(s,"notes"),derive2(s,"note"),text2({kind,t:Date.now(),id:newId()}),x),homeOf=s=>boxOf2(s,"card");async function notes(pool,s,by){
let all=await pool.gather({kinds:[1059],"#p":[boxOf2(s,"notes")],...by&&{authors:[by]}},everywhere(homeOf(s))),out=[];out.many=all.length>=50;for(let ev of all)
try{let v=parse2(await unwrapDrop(derive2(s,"note"),ev));["got","over"].includes(v.kind)&&Number.isSafeInteger(v.t)&&out.push({...v,id:ev.id,by:ev.pubkey})}catch{}
return out}var Drops=class{constructor(chat){this.chat=chat,this.list=[],this.waiting={},this.moving={}}load(v){v.state==="sending"&&(v.state="failed",v.error="SendBloc wa\
s closed before it was ready.",v.erase=1),this.list.push(v)}get live(){return[...this.list].sort((a,b)=>b.at-a.at)}find(id){return this.list.find(d=>d.id===id)}keep(d){
return this.list.includes(d)?this.chat.db.put("drop:"+d.id,d):null}changed(d){return this.onChange?.(d),this.keep(d)}async add({bytes,name,note="",x,one,password}){
if(!bytes.length)throw new Error("That file is empty.");if(bytes.length>MAX_FILE)throw new Error("Files can be up to 20 MB.");if(note.length>MAX_NOTE)throw new Error(
`Messages can be up to ${MAX_NOTE} characters.`);if(this.list.filter(d2=>["sending","ready"].includes(d2.state)).length>=MOST_DROPS)throw new Error(`You can hav\
e up to ${MOST_DROPS} at a time. Delete one first.`);if(!(x>Date.now()))throw new Error("Choose when it ends.");let k=newSigner(),s=randomBytes(32),d={id:newId(),
s:url64(concatBytes(s,markOf(signerPub(k)))),n:fileName(name),size:bytes.length,at:Date.now(),x:Math.floor(x),one:one?1:0,p:password?1:0,k,...one&&{kp:newSigner()},
ids:[],on:[],got:[],state:"sending"};return this.list.push(d),this.waiting[d.id]={bytes,sent:{k:d.kp||k,ids:d.ids,at:d.on,until:d.x},f:describe("file",bytes,{n:d.
n}),note:note.trim(),password},await this.changed(d),this.send(d),d}async send(d){let w=this.waiting[d.id];if(!w)return;d.state="sending",delete d.error,this.moving[d.
id]=0,this.changed(d);let kept2=Date.now();try{if(await upload(this.chat.pool,w.f,w.bytes,w.sent,n=>{this.moving[d.id]=n,this.onMoved?.(d,n),Date.now()-kept2>3e3&&
(kept2=Date.now(),this.keep(d))},()=>d.state!=="sending"||this.chat.stopped),this.chat.stopped)return;if(d.state!=="sending"){await this.erase(d);return}let card=await sealCard2(
parseDrop(linkOf(d)).s,d.k,{f:wire(w.f),x:d.x,w:w.note,...d.one&&{one:d.kp}},w.password);if(d.kp?d.card=card.id:d.ids.push(card.id),await this.chat.pool.publish(
card,homeOf(parseDrop(linkOf(d)).s)),d.state!=="sending"){await this.erase(d);return}d.state="ready",delete this.waiting[d.id]}catch(e){d.state==="sending"&&(d.
state="failed",d.error=e.message)}finally{delete this.moving[d.id],this.chat.stopped||await this.changed(d)}}async end(d,why){let was=d.state;d.state="over",d.why=
why,d.erase=1,delete this.waiting[d.id],await this.changed(d),(was!=="failed"||d.ids.length)&&await this.erase(d)}async erase(d){try{d.x>Date.now()&&await this.
chat.pool.publish(await sealNote(parseDrop(linkOf(d)).s,d.k,"over",d.x),homeOf(parseDrop(linkOf(d)).s));let jobs=d.card?[[d.k,[d.card]]]:[];for(let i=0;i<d.ids.
length;i+=100)jobs.push([d.kp||d.k,d.ids.slice(i,i+100)]);for(let[k,ids]of jobs)await this.chat.pool.publish(eraseEvent(k,ids),[...new Set([...where(homeOf(parseDrop(
linkOf(d)).s)),...erasedAt(d.on)])]),await new Promise(r=>setTimeout(r,200));delete d.erase,delete d.card,d.ids.length=0,await this.keep(d)}catch{}}async remove(d){
if(!(d.state==="ready"||d.state==="sending")){if((d.erase||d.ids.length)&&await this.erase(d),d.ids.length&&d.x>Date.now())throw new Error("The relays haven\u2019t b\
een asked to delete it yet. Try again when you\u2019re connected.");this.list.splice(this.list.indexOf(d),1),await this.chat.db.del("drop:"+d.id),this.onChange?.(
d)}}tick(now2){return this.busy||=this.look(now2).catch(()=>{}).finally(()=>{this.busy=null})}async look(now2){if(!(!this.list.length||!this.chat.pool?.up)){for(let d of this.
live)d.x<=Date.now()&&["ready","sending","failed"].includes(d.state)?await this.end(d,"time"):d.erase&&await this.erase(d),d.state==="over"&&d.x<Date.now()-7*DAY2&&
await this.remove(d);!now2&&this.checked>Date.now()-CHECK||(this.checked=Date.now(),await Promise.all(this.live.filter(d=>d.state==="ready").map(async d=>{let got=(await notes(
this.chat.pool,parseDrop(linkOf(d)).s)).filter(n=>n.kind==="got").map(n=>({id:n.id,t:n.t})),fresh=got.filter(n=>!d.got.some(g=>g.id===n.id));!fresh.length||d.state!==
"ready"||(d.got=[...d.got,...fresh].sort((a,b)=>a.t-b.t).slice(0,1e3),this.onGot?.(d),d.one?await this.end(d,"got"):await this.changed(d))})))}}async endAll(){let live=this.
list.filter(d=>d.state!=="over"||d.erase);live.length&&this.chat.pool?.up&&await Promise.race([Promise.all(live.map(d=>this.end(d,"gone"))),new Promise(r=>setTimeout(
r,6e3))])}};var canPush=!!1&&"PushManager"in globalThis&&"serviceWorker"in navigator&&"Notification"in globalThis,HOSTS=/^(fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/,
url642=b=>btoa(String.fromCharCode(...b)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,""),un64=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,
"/")),c=>c.charCodeAt(0)),EC={name:"ECDSA",namedCurve:"P-256"},DH={name:"ECDH",namedCurve:"P-256"};function readToken(w){let ok=(s,n)=>typeof s=="string"&&s.length<=
n&&/^[\w-]+$/.test(s);try{let u=new URL(w.e);if(w.e.length>1200||u.protocol!=="https:"||u.port||!HOSTS.test(u.hostname))return null}catch{return null}return![w.
id,w.p,w.a,w.v,w.k].every(s=>ok(s,100))||un64(w.p).length!==65||un64(w.a).length!==16||un64(w.v).length!==32||un64(w.k).length!==65?null:{id:w.id,e:w.e,p:w.p,a:w.
a,v:w.v,k:w.k}}async function sealPush(token,plain2,eph,salt=randomBytes(16)){eph||=await crypto.subtle.generateKey(DH,!0,["deriveBits"]);let them=un64(token.p),mine=new Uint8Array(
await crypto.subtle.exportKey("raw",eph.publicKey)),shared=new Uint8Array(await crypto.subtle.deriveBits({name:"ECDH",public:await crypto.subtle.importKey("raw",
them,DH,!1,[])},eph.privateKey,256)),ikm=hkdf(sha256,shared,un64(token.a),concatBytes(utf8ToBytes("WebPush: info\0"),them,mine),32),part=(what,n)=>hkdf(sha256,ikm,
salt,utf8ToBytes(`Content-Encoding: ${what}\0`),n),key=await crypto.subtle.importKey("raw",part("aes128gcm",16),"AES-GCM",!1,["encrypt"]),ct=new Uint8Array(await crypto.
subtle.encrypt({name:"AES-GCM",iv:part("nonce",12)},key,concatBytes(plain2,new Uint8Array([2]))));return concatBytes(salt,new Uint8Array([0,0,16,0,65]),mine,ct)}
async function pass(token){let k=un64(token.k),key=await crypto.subtle.importKey("jwk",{kty:"EC",crv:"P-256",d:token.v,x:url642(k.slice(1,33)),y:url642(k.slice(
33))},EC,!1,["sign"]),part=o=>url642(utf8ToBytes(JSON.stringify(o))),head=part({typ:"JWT",alg:"ES256"})+"."+part({aud:new URL(token.e).origin,exp:Math.floor(Date.
now()/1e3)+43200,sub:"https://www.sendbloc.com"});return`vapid t=${head}.${url642(new Uint8Array(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,utf8ToBytes(
head))))}, k=${token.k}`}async function wake(token,kind,id){let body=url642(await sealPush(token,utf8ToBytes(JSON.stringify({k:kind,...id&&{i:id}})))),r=await fetch(
SITE+"/api/wake",{method:"POST",credentials:"omit",headers:{"Content-Type":"application/json"},body:JSON.stringify({e:token.e,auth:await pass(token),body,call:kind===
"c",...kind==="r"&&{remind:!0}})}),got=r.ok?await r.json():{};return got.gone?"gone":got.ok?"ok":"failed"}var ASK=1217,YES=1121,PART=1300,MAX_SKIP=2e3,KEEP=33*864e5,MAX_TEXT=8e3,TIMERS=[[0,"Off"],[3600,"1 hour"],[86400,"1 day"],[604800,"1 week"]],derive3=(key,info,n=32,salt)=>hkdf(
sha256,key,salt,"sendbloc/secret/v1/"+info,n),isId2=id=>typeof id=="string"&&/^[0-9a-f]{32}$/.test(id);function makeAsk(){let dh=secp256k1.utils.randomPrivateKey(),
kem=callOffer(),pay=concatBytes(secp256k1.getPublicKey(dh,!0),kem.publicKey);return{keep:{dh:bytesToHex(dh),kem:b64(kem.secretKey),ask:b64(pay)},pay:b64(pay)}}function session(dh,shared,{
id,asker,answerer,ask,yes},first){let root=derive3(concatBytes(dh,shared),"root",32,sha256(concatBytes(hexToBytes(id+asker+answerer),ask,yes))),a={k:b64(derive3(
root,"from-asker")),n:0},b={k:b64(derive3(root,"from-answerer")),n:0};return{out:first?a:b,into:first?b:a,skipped:{},code:digits(derive3(root,"code",64)),tag:tagOf(
yes)}}var tagOf=yes=>bytesToHex(sha256(yes)).slice(0,16);function answerAsk(who,ask){if(ask=unb64(ask),ask.length!==ASK)throw new Error("Bad setup");let theirs=bytesToHex(
ask.slice(0,33));if(!isPub(theirs))throw new Error("Bad setup");let dh=secp256k1.utils.randomPrivateKey(),{cipherText,sharedSecret}=callAnswer(ask.slice(33)),yes=concatBytes(
secp256k1.getPublicKey(dh,!0),cipherText);return{pay:b64(yes),keys:session(secp256k1.getSharedSecret(dh,theirs).slice(1),sharedSecret,{...who,ask,yes},!1)}}function finishAsk(who,keep,yes){
if(yes=unb64(yes),yes.length!==YES)throw new Error("Bad setup");let theirs=bytesToHex(yes.slice(0,33));if(!isPub(theirs))throw new Error("Bad setup");return session(
secp256k1.getSharedSecret(keep.dh,theirs).slice(1),callOpen(yes.slice(33),{secretKey:unb64(keep.kem)}),{...who,ask:unb64(keep.ask),yes},!0)}var step=chain2=>{let k=unb64(
chain2.k);return{key:derive3(k,"message"),next:{k:b64(derive3(k,"next")),n:chain2.n+1}}},label3=(id,n)=>utf8ToBytes(id+"/"+n),room=b=>{let out=new Uint8Array(Math.
ceil((b.length+4)/128)*128);return new DataView(out.buffer).setUint32(0,b.length),out.set(b,4),out};async function lock(keys,id,body){let n=keys.out.n,{key,next}=step(
keys.out);return keys.out=next,{n,c:b64(await encrypt(key,room(utf8ToBytes(JSON.stringify(body))),label3(id,n)))}}async function unlock(keys,id,{n,c}){if(!Number.
isSafeInteger(n)||n<0||typeof c!="string"||c.length>6e4||n>keys.into.n+MAX_SKIP)throw new Error("Bad message");let chain2=keys.into,key,passed={};if(n<chain2.n){
if(!keys.skipped[n])throw new Error("Already read");key=unb64(keys.skipped[n].k)}else for(;;){let s=step(chain2),at=chain2.n;if(chain2=s.next,at===n){key=s.key;
break}passed[at]={k:b64(s.key),at:Date.now()}}let b=await decrypt(key,unb64(c),label3(id,n));delete keys.skipped[n],keys.into=chain2,Object.assign(keys.skipped,
passed);let old=Object.keys(keys.skipped);for(let x of old)keys.skipped[x].at<Date.now()-KEEP&&delete keys.skipped[x];if(old.length>MAX_SKIP)for(let x of old.slice(
0,old.length-MAX_SKIP))delete keys.skipped[x];return JSON.parse(new TextDecoder().decode(b.slice(4,4+new DataView(b.buffer,b.byteOffset).getUint32(0))))}var isSecret=conv=>conv.
startsWith("s:"),Secrets=class{constructor(chat){this.chat=chat,this.all={},this.saving=Promise.resolve()}load(id,v){this.chat.convs["s:"+id]&&(this.all[id]=v)}save(id){
return this.saving=this.saving.catch(()=>{}).then(()=>this.all[id]?this.chat.db.put("sec:"+id,this.all[id]):this.chat.db.del("sec:"+id))}tell(to,id,k,more){return this.
chat.post([to],{sec:{id,k,...more}})}tellParts(to,id,k,d,t){let of=Math.ceil(d.length/PART);for(let i=0;i<of;i++)this.tell(to,id,k,{i,of,d:d.slice(i*PART,(i+1)*
PART),...t&&{t}})}with(peer){return Object.entries(this.chat.convs).filter(([id,c])=>isSecret(id)&&c.peer===peer)}who(id){let c=this.chat.convs["s:"+id],me=this.
chat.me.pub;return{id,asker:c.mine?me:c.peer,answerer:c.mine?c.peer:me}}async start(peer){let chat=this.chat,id=newId(),conv="s:"+id,{keep,pay}=makeAsk();if(chat.
convs[peer]?.state!=="ok")throw new Error("Add them as a contact first.");return chat.convs[conv]={name:"",peer,mine:1,unread:0,state:"asking",at:Date.now()},this.
all[id]={...keep,early:[]},await this.save(id),this.tellParts(peer,id,"ask",pay),chat.wakeUp([peer]),await chat.save(),chat.onChange(),conv}async accept(conv){let id=conv.
slice(2),c=this.chat.convs[conv],s=this.all[id];if(c?.state!=="request"||!s?.ask)return;let answer;try{answer=answerAsk(this.who(id),s.ask)}catch{throw await this.
drop(conv),new Error("That request was damaged, so it\u2019s gone. Ask them to start again.")}let{pay,keys}=answer;this.all[id]=keys,c.state="ok",c.unread=0,await this.
save(id),this.tellParts(c.peer,id,"yes",pay,keys.tag),this.tell(this.chat.me.pub,id,"taken",{t:keys.tag}),await this.chat.save(),this.chat.onChange()}async remove(conv){
let id=conv.slice(2),c=this.chat.convs[conv];c&&(c.state!=="ended"&&this.tell(c.peer,id,c.state==="request"?"no":"end"),c.state==="request"&&this.tell(this.chat.
me.pub,id,"taken"),await this.drop(conv))}async drop(conv){let id=conv.slice(2),chat=this.chat;chat.wiped["sec"+id]=Math.floor(Date.now()/1e3),await chat.clear(
conv),delete chat.convs[conv],delete this.all[id],delete chat.reads[conv],delete chat.told[conv],chat.active===conv&&(chat.active=null),await this.save(id),await chat.
save(),chat.onChange()}async close(conv,why){let id=conv.slice(2),c=this.chat.convs[conv];c.state="ended",c.why=why,delete this.all[id],await this.save(id),await this.
chat.save(),this.chat.onChange()}async box(m){if(m.box)return m.box;let id=m.conv.slice(2),keys=this.all[id];if(!keys?.out)throw new Error("This secret chat has\
 ended.");return m.box=await lock(keys,id,{text:m.text,...m.x&&{x:m.x},...m.file&&{file:wire(m.file)},...m.re&&{re:m.re}}),await this.save(id),m.box}async change(conv,body){
let id=conv.slice(2),keys=this.all[id];if(!keys?.out)return;let box=await lock(keys,id,body);await this.save(id),await this.tell(this.chat.convs[conv].peer,id,"\
msg",box)}join(s,k,{i,of,d}){if(!(Number.isInteger(i)&&Number.isInteger(of)&&i>=0&&i<of&&of<=3)||typeof d!="string"||d.length>PART)return null;let p=(s.parts||=
{})[k]||={};return p[i]=d,Object.keys(p).length===of?Array.from({length:of},(_,n)=>p[n]).join(""):null}async take(m,mine){let chat=this.chat,b=m.body.sec,{id,k}=b,
conv="s:"+id;if(!isId2(id))return;if(mine){if(k!=="taken")return;chat.convs[conv]?chat.convs[conv].state==="request"&&await this.drop(conv):chat.wiped["sec"+id]=
Math.floor(Date.now()/1e3);return}if(chat.convs[m.from]?.state!=="ok")return;let c=chat.convs[conv],s=this.all[id];if(k==="ask"){if(chat.wiped["sec"+id]||c&&!(c.
state==="opening"&&c.peer===m.from))return;if(!c){if(this.with(m.from).filter(([,x])=>["request","opening"].includes(x.state)).length>=5)return;c=chat.convs[conv]=
{name:"",peer:m.from,unread:0,state:"opening",at:Math.min(m.ts,Date.now())},s=this.all[id]={}}let ask=this.join(s,"ask",b);return ask&&(this.all[id]={ask},c.state=
"request",chat.active!==conv&&(c.unread=1,m.ts>chat.opened-3e5&&chat.onNew?.(conv))),await this.save(id),chat.onChange()}if(!c&&k==="end"&&(chat.wiped["sec"+id]=
Math.floor(Date.now()/1e3)),!(!c||c.peer!==m.from)){if(k==="yes"&&c.state==="asking"&&s){if(typeof b.t!="string"||b.t.length!==16||Object.keys(s.parts||{}).length>
10)return;let yes=this.join(s,"yes"+b.t,b);if(!yes)return this.save(id);let keys;try{keys=finishAsk(this.who(id),s,yes)}catch{return delete s.parts,this.save(id)}
let early=s.early||[];this.all[id]=keys,c.state="ok",this.tell(c.peer,id,"go",{t:keys.tag}),await this.save(id),await chat.save(),chat.onChange();for(let e of early)
await this.read(conv,e).catch(()=>{})}else if(k==="go"&&!c.mine&&s?.tag&&b.t!==s.tag)await this.close(conv,"device");else if(k==="no"&&c.state==="asking")await this.
close(conv,"no");else if(k==="end")["request","opening"].includes(c.state)?await this.drop(conv):c.state!=="ended"&&await this.close(conv,"them");else if(k==="m\
sg"){let e={id:m.id,from:m.from,ts:m.ts,n:b.n,c:b.c};if(c.state==="asking"&&s)return(s.early||=[]).length<200&&String(b.c).length<3e4&&s.early.push(e),this.save(
id);c.state==="ok"&&await this.read(conv,e)}}}async read(conv,e){let chat=this.chat,id=conv.slice(2),keys=this.all[id];if(!keys?.into||chat.seen.has(e.from+e.id))
return;let b=await unlock(keys,id,e);if(b.react||b.edit)await chat.takeChange(e.from,e.ts,b,conv);else if(typeof b.text=="string"&&b.text.length<=MAX_TEXT&&!chat.
wiped[e.from+e.id]){let msg={id:e.id,conv,from:e.from,text:b.text,ts:Math.min(e.ts,Date.now()),status:"sent"},file=readFile(b.file);file&&(msg.file=file);let re=chat.
readReply(b.re);re&&(msg.re=re),e.ts>msg.ts&&(msg.at=e.ts),TIMERS.some(t=>t[0]&&t[0]===b.x)&&(msg.x=b.x),msg.x&&msg.ts+msg.x*1e3<Date.now()||await chat.keep(msg,
e.ts)}await this.save(id)}async expire(){for(let[conv,list2]of Object.entries(this.chat.msgs))if(isSecret(conv))for(let m of[...list2])m.x&&m.ts+m.x*1e3<Date.now()&&
(this.chat.eraseFile(m),await this.chat.wipe(m.from,m.id,!1))}};var DAY3=864e5,MAX_ENTRIES=3e3,AGAIN=20*DAY3,KEY=/^([0-9a-f]{66})([ltpebs])([0-9a-f]{12})([0-9a-f]{8})$/,OPTION=/^[0-9a-f]{4}$/,readKey=k=>{let m=typeof k=="str\
ing"&&KEY.exec(k);return m&&isPub(m[1])?{by:m[1],kind:m[2],at:parseInt(m[3],16)}:null};var text3=(s,n)=>typeof s=="string"&&!!s.trim()&&s.length<=n,plain=o=>!!o&&typeof o=="object"&&!Array.isArray(o),isDate=s=>{if(typeof s!="string"||!/^\d{4}-\d\d-\d\d$/.
test(s))return!1;let d=new Date(s+"T00:00:00Z");return!isNaN(d)&&d.toISOString().slice(0,10)===s},isTime=s=>typeof s=="string"&&(s===""||/^([01]\d|2[0-3]):[0-5]\d$/.
test(s)),isMoney=a=>Number.isSafeInteger(a)&&a>0&&a<=1e11,isCurrency=c=>typeof c=="string"&&/^[A-Z]{3}$/.test(c),people=s=>Array.isArray(s)&&s.length>0&&s.length<=
MAX_GROUP&&s.every(isPub)&&new Set(s).size===s.length,split2=i=>Array.isArray(i.s)?people(i.s):plain(i.s)&&people(Object.keys(i.s))&&Object.values(i.s).every(isMoney)&&
Object.values(i.s).reduce((a,b)=>a+b,0)===i.a,REMIND=[0,10,60,1440,10080],reminds=i=>i.r===void 0||REMIND.includes(i.r)&&Number.isSafeInteger(i.u);var INFO={e:i=>text3(i.t,100)&&isDate(i.d)&&isTime(i.h)&&(i.w===""||text3(i.w,200))&&reminds(i),p:i=>text3(i.t,200)&&["text","date"].includes(i.w)&&[0,1].includes(
i.m)&&Array.isArray(i.o)&&i.o.length>1&&i.o.length<=10&&new Set(i.o.map(o=>o?.i)).size===i.o.length&&i.o.every(o=>plain(o)&&OPTION.test(o.i)&&(i.w==="date"?isDate(
o.d)&&isTime(o.h)&&(i.r===void 0||Number.isSafeInteger(o.u)):text3(o.t,100)))&&(i.r===void 0||i.w==="date"&&REMIND.includes(i.r)),b:i=>text3(i.t,100)&&isMoney(i.
a)&&isCurrency(i.c)&&isPub(i.p)&&split2(i),s:(i,by)=>isMoney(i.a)&&isCurrency(i.c)&&isPub(i.f)&&isPub(i.o)&&i.f!==i.o&&[i.f,i.o].includes(by)};function allowed({
by,kind},field,v,from){let own=from===by;return field==="x"?v===1&&(own||"lte".includes(kind)):kind==="l"?field==="t"&&text3(v,80):kind==="t"?field==="t"?text3(
v,200):field==="d"?v===0||v===1:field==="l"&&own&&readKey(v)?.kind==="l":kind==="p"&&field==="v."+from?Array.isArray(v)&&v.length<=10&&v.every(o=>typeof o=="str\
ing"&&OPTION.test(o))&&new Set(v).size===v.length:kind==="p"&&field==="c"?own&&(v===""||typeof v=="string"&&OPTION.test(v)):field==="i"&&!!INFO[kind]&&(own||kind===
"e")&&plain(v)&&INFO[kind](v,by)}var Boards=class{constructor(chat){this.chat=chat,this.all={},this.late=[],this.rev=0}board(conv){return this.all[conv]||={e:{},
given:{}}}load(k,v){k==="late"?this.late=v.filter(l=>l.at>Date.now()-30*DAY3):this.all[k]=v}keep(conv){return this.chat.db.put("board:"+conv,this.all[conv])}keepLate(){
return this.chat.db.put("board:late",this.late)}usable(conv){return conv===this.chat.me.pub||!isSecret(conv)&&this.chat.convs[conv]?.state==="ok"}merge(conv,from,ops){
let b=this.board(conv),changed=!1;for(let op of ops){if(!Array.isArray(op))continue;let[key,field,v,ts]=op,k=readKey(key);if(!k||typeof field!="string"||!Number.
isSafeInteger(ts)||ts>Date.now()+26*36e5||!allowed(k,field,v,from)||!b.e[key]&&Object.keys(b.e).length>=MAX_ENTRIES)continue;let e=b.e[key]||={},was=e[field];was&&
(was[1]>ts||was[1]===ts&&was[2]>=from)||(e[field]=[field==="i"?tidy(k.kind,v):v,ts,from],changed=!0)}return changed&&this.rev++,changed}async set(conv,changes){
if(!this.usable(conv))throw new Error("You can\u2019t change plans in this conversation.");let me=this.chat.me.pub,b=this.board(conv),ops=changes.map(([k,f,v])=>[
k,f,v,Math.max(Date.now(),(b.e[k]?.[f]?.[1]||0)+1)]);if(!ops.every(([k,f,v])=>readKey(k)&&allowed(readKey(k),f,v,me)))throw new Error("That can\u2019t be saved. Chec\
k what you entered.");if(!Object.keys(b.given).length)for(let p of[...this.chat.audience(conv),me])b.given[p]=Date.now();let added=new Set(ops.map(o=>o[0]).filter(
k=>!b.e[k])).size;if(added&&Object.keys(b.e).length+added>MAX_ENTRIES)throw new Error("There\u2019s no more room for plans in this conversation.");this.merge(conv,
me,ops);let sent=this.share(conv,[...this.chat.audience(conv),me],ops);this.chat.onChange(),await Promise.all([sent,this.keep(conv)])}share(conv,to,ops){let where2=conv.
startsWith("g:")?{g:conv.slice(2)}:{peer:conv},stored;for(let part=[],size=0,i=0;i<=ops.length;i++){let n=i<ops.length?JSON.stringify(ops[i]).length:0;part.length&&
(i===ops.length||size+n>8e3)&&(stored=this.chat.post(to,{board:{...where2,o:part}}),part=[],size=0),i<ops.length&&(part.push(ops[i]),size+=n)}return stored}async take(m,mine){
let b=m.body.board;if(!plain(b)||!Array.isArray(b.o)||b.o.length>500)return;let conv=b.g!==void 0?"g:"+b.g:mine?b.peer:m.from;if(typeof conv!="string"||!(b.g!==
void 0?/^[0-9a-f]{32}$/.test(b.g):isPub(conv))||!mine&&this.chat.convs[m.from]?.state==="blocked")return;if(this.fits(conv,m.from)){this.merge(conv,m.from,b.o)&&
(await this.keep(conv),this.chat.onChange());return}if(["blocked","left"].includes(this.chat.convs[conv]?.state))return;let known=new Set([...this.chat.mates(),
this.chat.me.pub]),ours=known.has(m.from),strange=l=>!known.has(l.from);this.late.filter(l=>l.from===m.from).length>=(ours?150:40)||JSON.stringify(b.o).length>2e4||
(this.late.push({conv,from:m.from,o:b.o,at:Date.now()}),(this.late.length>600||!ours&&this.late.filter(strange).length>200)&&this.late.splice(Math.max(this.late.
findIndex(strange),0),1),await this.keepLate())}fits(conv,from){return this.usable(conv)&&this.chat.convs[from]?.state!=="blocked"&&(from===this.chat.me.pub||this.
chat.audience(conv).includes(from))}async check(){let chat=this.chat,me=chat.me.pub,ready=this.late.filter(l=>this.fits(l.conv,l.from)),convs=new Set;if(ready.length){
this.late=this.late.filter(l=>!ready.includes(l));for(let l of ready)this.merge(l.conv,l.from,l.o)&&convs.add(l.conv)}for(let[conv,b]of Object.entries(this.all)){
if(!this.usable(conv))continue;let members=[...chat.audience(conv),me],to=members.filter(p=>!(b.given[p]>Date.now()-AGAIN)),gone=Object.keys(b.given).filter(p=>!members.
includes(p));if(!to.length&&!gone.length)continue;for(let p of gone)delete b.given[p];for(let p of to)b.given[p]=Date.now();let ours=Object.entries(b.e).flatMap(
([k,e])=>Object.entries(e).filter(([f,v])=>v[2]===me&&(f==="x"||!e.x)).map(([f,v])=>[k,f,v[0],v[1]]));to.length&&ours.length&&this.share(conv,to,ours),convs.add(
conv)}for(let c of convs)await this.keep(c);ready.length&&await this.keepLate(),convs.size&&chat.onChange()}async forget(from){this.late.some(l=>l.from===from)&&
(this.late=this.late.filter(l=>l.from!==from),await this.keepLate())}async drop(conv){this.all[conv]&&(delete this.all[conv],this.rev++,await this.chat.db.del("\
board:"+conv))}async restore(boards){for(let[conv,b]of Object.entries(boards||{}))if(!(conv!==this.chat.me.pub&&!this.chat.convs[conv]||isSecret(conv)||!plain(b?.
e))){for(let[k,e]of Object.entries(b.e))for(let[f,v]of Object.entries(e))this.merge(conv,v[2],[[k,f,v[0],v[1]]]);await this.keep(conv)}}async remind(){let chat=this.
chat,t=Date.now();if(!this.reminding){this.reminding=!0;try{for(let conv of Object.keys(this.all)){if(!this.usable(conv))continue;let lately=(chat.msgs?.[conv]||
[]).filter(m=>m.notice?.kind==="remind"&&m.ts>t-36e5).length;for(let x of this.view(conv).days){if(lately>=10)break;let due=x.u-x.r*6e4,id=`${x.key.slice(-20)}-${Math.
floor(x.u/6e4).toString(36)}-${x.r}`;x.kind==="leading"||x.r===void 0||!(t>=due)||t>x.u+18e5||x.set>due+6e4||chat.seen.has("notice"+id)||chat.wiped["notice"+id]||
(t<due+3e5&&chat.wakeUp([...chat.audience(conv),chat.me.pub],"r",id),lately++,await chat.addReminder(conv,id,x))}}}finally{this.reminding=!1}}}has(key,conv){let e=this.
all[conv]?.e[key];return!!e&&!e.x}view(conv){return this.seen?.rev!==this.rev&&(this.seen={rev:this.rev,convs:{}}),this.seen.convs[conv]||=readBoard(this.all[conv]?.
e||{})}};function tidy(kind,i){return kind==="e"?{t:i.t.trim(),d:i.d,h:i.h,w:i.w.trim(),...i.r!==void 0&&{r:i.r,u:i.u}}:kind==="p"?{t:i.t.trim(),w:i.w,m:i.m,...i.
r!==void 0&&{r:i.r},o:i.o.map(o=>i.w==="date"?{i:o.i,d:o.d,h:o.h,...i.r!==void 0&&{u:o.u}}:{i:o.i,t:o.t.trim()})}:kind==="b"?{t:i.t.trim(),a:i.a,c:i.c,p:i.p,s:Array.
isArray(i.s)?[...i.s].sort():Object.fromEntries(Object.entries(i.s).sort())}:{a:i.a,c:i.c,f:i.f,o:i.o}}function readBoard(entries){let out={lists:[],polls:[],events:[],
bills:[],pays:[]},items={},all=Object.entries(entries).filter(([,e])=>!e.x).map(([key,e])=>({key,e,...readKey(key)})).sort((a,b)=>a.at-b.at||(a.key<b.key?-1:1));
for(let{key,e,by,kind,at}of all){let base={key,by,at};kind==="t"&&e.t&&e.l?(items[e.l[0]]||=[]).push({...base,text:e.t[0],done:e.d?.[0]===1,who:e.d?.[2]}):kind===
"l"&&e.t?out.lists.push({...base,title:e.t[0]}):kind==="p"&&e.i?out.polls.push(readPoll(base,e)):kind==="e"&&e.i?out.events.push({...base,...e.i[0],last:e.i[2],
set:e.i[1]}):kind==="b"&&e.i?out.bills.push({...base,...e.i[0]}):kind==="s"&&e.i&&out.pays.push({...base,...e.i[0]})}for(let l of out.lists)l.items=items[l.key]||
[],l.done=l.items.filter(i=>i.done).length;return out.days=[...out.events.map(e=>({key:e.key,kind:"event",t:e.t,d:e.d,h:e.h,w:e.w,r:e.r,u:e.u,set:e.set})),...out.
polls.filter(p=>p.w==="date"&&p.best).map(p=>({key:p.key,kind:p.closed?"chosen":"leading",t:p.t,d:p.best.d,h:p.best.h,w:"",r:p.r,u:p.best.u,set:p.set}))].sort(byDay),
out}var byDay=(a,b)=>(a.d+(a.h||"")).localeCompare(b.d+(b.h||""));function readPoll(base,e){let i=e.i[0],votes={};for(let[f,v]of Object.entries(e))if(f.startsWith(
"v.")){let mine=v[0].filter(o2=>i.o.some(x=>x.i===o2));mine.length&&(votes[f.slice(2)]=i.m?mine:mine.slice(0,1))}let o=i.o.map(x=>({...x,who:Object.keys(votes).
filter(p=>votes[p].includes(x.i)).sort()})),closed=o.find(x=>x.i===e.c?.[0]),top=o.reduce((a,b)=>b.who.length>a.who.length?b:a);return{...base,t:i.t,w:i.w,m:i.m,
r:i.r,set:e.c?.[1],o,votes,voters:Object.keys(votes).length,closed:!!closed,best:closed||(top.who.length?top:null)}}var MAX_GROUP2=MAX_GROUP,EDIT_FOR=864e5,MAX_TEXT2=8e3,DAY4=86400,KEEP2=30*DAY4,MAX_REQUESTS=200,EACH=3,AHEAD=10*6e4,MORE=1e3,inOrder=(x,y)=>x.ts-y.ts||(x.at||x.
ts)-(y.at||y.ts)||(x.id<y.id?-1:1),now=()=>Math.floor(Date.now()/1e3);var Chat=class{constructor(phrase,onChange,side){this.me=identity(phrase),this.onChange=onChange,this.side=!!side,this.convs={},this.msgs={},this.seen=new Set,this.
events={},this.heard={},this.listening={},this.avatars={},this.reads={},this.told={},this.wiped={},this.kems={},this.kemAsked={},this.bare={},this.bareSent={},this.
card=0,this.rooms={},this.watching=new Set,this.outbox=[],this.early=[],this.invite={},this.avSent={},this.synced={},this.parted={},this.secrets=new Secrets(this),
this.links=new Links(this),this.linkList=[],this.drops=new Drops(this),this.boards=new Boards(this),this.later={},this.wakes={},this.waker=null,this.wakeSent={},
this.woke={},this.doing=new Set,this.moving={},this.missed={},this.queue=Promise.resolve(),this.lastActivity=this.opened=Date.now()}async start(){this.db=await openDb(
this.me,this.side);let all=await this.db.all(),meta=all.get("meta");meta&&Object.assign(this,meta),this.drafts=all.get("drafts")||{};for(let[id,c]of Object.entries(
this.convs))(c.members||[c.peer||id]).every(isPub)||delete this.convs[id];for(let who of Object.values(this.told))for(let p in who)who[p]=Math.min(who[p],Date.now()+
AHEAD);this.outbox=this.outbox.filter(o=>isPub(o.to)),this.early=this.early.filter(e=>e.at>now()-7*DAY4);for(let id in this.events)this.events[id]<now()-KEEP2-3*
DAY4&&delete this.events[id];for(let p in this.parted)this.parted[p]<now()-15*DAY4&&delete this.parted[p];for(let k in this.rooms)Object.values(this.rooms[k].who).
some(p=>p.t>Date.now()-DAY4*1e3)||delete this.rooms[k];for(let k in this.wiped)this.wiped[k]<now()-KEEP2-3*DAY4&&delete this.wiped[k];for(let[k,v]of all)k.startsWith(
"board:")&&this.boards.load(k.slice(6),v);for(let[k,v]of all)k.startsWith("drop:")&&this.drops.load(v);for(let[k,v]of all)k.startsWith("sec:")&&this.secrets.load(
k.slice(4),v);for(let[k,v]of all)k.startsWith("kem:")&&(this.kems[k.slice(4)]=unb64(v));for(let[k,v]of all)k.startsWith("av:")&&(!v.d||validAvatar(v.d))&&(this.
avatars[k.slice(3)]=v);for(let[k,m]of all)k.startsWith("m:")&&(m.status==="sending"&&(m.status="failed"),this.convs[m.conv]&&this.index(m));for(let list2 of Object.
values(this.msgs))list2.sort(inOrder);this.watchPeople(),await this.secrets.expire(),await this.endRooms(),this.pool=new Pool({filters:url=>this.filters(url),prepare:url=>this.
prepare(url),onStatus:()=>{this.onChange(),this.keepCard(),this.keepWake(),this.checkBoards(),this.keepInvite(),this.keepQuick(),this.flush()},onSynced:(url,started)=>{
this.queue=this.queue.then(()=>{if(!this.full)return this.synced[url]=Math.floor(started/1e3),this.save()}).catch(()=>{});for(let k in this.missed)this.missed[k]===
"No connection."&&delete this.missed[k];this.collectFiles()},onEvent:ev=>{let id=String(ev?.id).slice(0,20),seen=isHybrid(ev)?"q"+id:id;this.events[seen]||this.
doing.has(seen)||!(ev.created_at>now()-KEEP2-2*DAY4&&ev.created_at<now()+DAY4)||!this.watching.has(ev.tags?.find(t=>t[0]==="p")?.[1])||!isEvent(ev)||(this.doing.
add(seen),this.queue=this.queue.then(async()=>{if(this.stopped)return;let r;try{r=await this.receive(ev)}catch(e){if(this.isFull(e)){this.synced={};return}}r!==
"later"&&(this.events[seen]=now(),this.doing.delete(seen),this.saveSoon())}).catch(()=>{}))}}),this.pool.open(this.me.pub),this.week=weekOf(now()),this.timer=setInterval(
()=>{this.pool.tend(),this.boards.remind().catch(()=>{}),this.links.check(),this.drops.tick(),this.week!==weekOf(now())&&(this.week=weekOf(now()),this.pool.resubscribe()),
this.flush(),this.queue=this.queue.then(()=>this.secrets.expire()).catch(()=>{}),this.checkRooms()},3e4)}checkRooms(){return this.queue=this.queue.then(()=>this.
endRooms()).catch(()=>{})}stop(){this.stopped=!0,clearInterval(this.timer),clearTimeout(this.saveTimer),clearTimeout(this.readTimer),this.pool?.close()}get online(){
return this.pool?.up>0}wake(){this.pool?.wake()}isFull(e){let yes=/quota|space|disk/i.test(`${e?.name} ${e?.message}`);return yes&&!this.full&&(this.full=!0,this.
onFull?.()),yes}saveNow(){return this.savingNow||=Promise.resolve().then(()=>(this.savingNow=null,this.save())).catch(()=>{})}async save(){if(!this.stopped)try{
await this.store(),this.full=!1}catch(e){throw this.isFull(e),e}}async store(){if(await this.db.put("meta",{convs:this.convs,events:this.events,heard:this.heard,
listening:this.listening,synced:this.synced,avSent:this.avSent,invite:this.invite,parted:this.parted,outbox:this.outbox,early:this.early,reads:this.reads,told:this.
told,wiped:this.wiped,rooms:this.rooms,card:this.card,bare:this.bare,later:this.later,wakes:this.wakes,waker:this.waker,wakeSent:this.wakeSent,linkList:this.linkList,
linksAt:this.linksAt}),this.side||!!1)return;let w=weekOf(now()),boxes=[];for(let i=w-1;i<w+4;i++){boxes.push(introBox(this.me.pub,i));for(let p of this.watched())
boxes.push(pairBox(this.me,p,this.me.pub,i))}await(hears(this.me.pub),Object.keys(this.events).filter(e=>this.events[e]>now()-3*DAY4).map(e=>e.replace("q","")),
now()-DAY4,__localStorage.alerts,void 0)}index(m){this.seen.add(m.from+m.id),(this.msgs[m.conv]||=[]).push(m)}people(){let s=new Set(this.mates()),last=id=>this.
msgs[id]?.at(-1)?.ts||0;for(let[id,c]of Object.entries(this.convs).filter(([id2,c2])=>c2.state==="request"&&!isSecret(id2)).sort((a,b)=>last(b[0])-last(a[0])).slice(
0,30))isPub(c.by||id)&&s.add(c.by||id);return[...s]}mates(){let s=new Set;for(let[id,c]of Object.entries(this.convs))if(!isSecret(id)&&c.state!=="blocked"&&c.state!==
"request")for(let p of c.members||[id])p!==this.me.pub&&this.convs[p]?.state!=="blocked"&&s.add(p);return[...s]}watched(){let late=Object.keys(this.parted).filter(
p=>this.parted[p]>now()-15*DAY4&&this.convs[p]?.state!=="blocked").sort((a,b)=>this.parted[b]-this.parted[a]).slice(0,100);return[...new Set([...this.people(),...late])]}watchPeople(){
queueMicrotask(()=>{this.keepWake(),this.checkBoards()});let near=this.mates();for(let p of this.near||[])near.includes(p)||(this.parted[p]=now());this.near=near;
let added=!1;for(let p of[this.me.pub,...this.people()])this.listening[p]||(this.listening[p]=now(),added=!0);added&&this.pool&&this.pool.resubscribe()}*boxes(url){
let t=now(),last=this.synced[url]||0,{oldest,resume}=this.since(url),weeks=function*(fresh,box){for(let w=weekOf(fresh?oldest:resume);w<=weekOf(t)+1;w++)yield[box(
w),fresh]};yield*weeks(!1,w=>introBox(this.me.pub,w));for(let p of[this.me.pub,...this.watched()]){let isNew=(this.listening[p]||t)>=last;yield*weeks(isNew,w=>pairBox(
this.me,p,this.me.pub,w)),yield*weeks(isNew,w=>quietBox(this.me,p,this.me.pub,w))}}since(url){let oldest=now()-KEEP2-DAY4;return{oldest,resume:Math.max(oldest,(this.
synced[url]||0)-2*DAY4)}}prepare(url){let it=this.boxes(url),some=()=>{for(let end=performance.now()+8;performance.now()<end;)if(it.next().done)return!0;return!1};
if(!some())return(async()=>{do await new Promise(r=>setTimeout(r));while(!this.stopped&&!some())})()}filters(url){let{oldest,resume}=this.since(url),old=[],fresh=[],
out=[];for(let[b,isNew]of this.boxes(url))(isNew?fresh:old).push(b),this.watching.add(b);for(let[list2,since]of[[old,resume],[fresh,oldest]])for(let i=0;i<list2.
length;i+=100)out.push({kinds:[1059],"#p":list2.slice(i,i+100),since});return out}async receive(ev){let m=await open(this.me,ev),b=m.body,mine=m.from===this.me.
pub;if(typeof m.id!="string"||m.id.length>64||!Number.isFinite(m.ts)||!b)return;if(b.shut){let c2=this.convs[m.from];!mine&&c2?.via&&c2.via===b.shut&&(c2.closed=
1,delete c2.via,this.onChange());return}if(!mine&&this.convs[m.from]?.via&&delete this.convs[m.from].via,(mine||this.convs[m.from]?.state!=="blocked")&&await this.
takeAvatar(m.from,b.av),mine||await this.takeKem(m,isHybrid(ev)),!mine&&this.listening[m.from]&&this.people().includes(m.from)){let first=!this.heard[m.from];this.
heard[m.from]=Math.max(this.heard[m.from]||0,Math.min(m.ts,Date.now())),first&&this.onChange()}if(b.sec)return this.secrets.take(m,mine);if(b.read)return this.takeRead(
m,mine);if(b.del)return this.takeDelete(m,mine);if(b.react||b.edit)return this.takeChange(m.from,m.ts,b);if(b.wake)return this.takeWake(m,mine);if(b.links)return mine?
this.links.take(b.links):void 0;if(b.ids)return mine&&!this.side?this.onIds?.(b.ids):void 0;if(b.board)return this.boards.take(m,mine);if(b.call)return this.onCall?.(
m,mine);if(b.party)return this.onParty?.(m,mine);if(b.join||b.nojoin)return this.takeJoin(m,mine);let g=b.g&&!b.g.members&&readGroup(b.g);if(g&&b.end)return this.
takeEnd(g,m);if(g&&!await this.takeGroup(g,m,mine)||typeof b.text!="string"||b.text.length>MAX_TEXT2||this.seen.has(m.from+m.id)||this.wiped[m.from+m.id])return;
let via=!mine&&!b.g&&isKey(b.via)&&!["ok","blocked"].includes(this.convs[m.from]?.state)?b.via:null,how=via&&this.links.arrive(m.from,via,m.ts);if(how==="shut"&&
!this.convs[m.from])return this.post([m.from],{shut:via});mine||(this.heard[m.from]=Math.max(this.heard[m.from]||0,Math.min(m.ts,Date.now())));let conv;if(g)conv=
"g:"+g.id;else if(b.g){if(!validGroup(b.g)||!b.g.members.includes(this.me.pub))return;conv="g:"+b.g.id;let known=this.convs[conv];if(known?known.g||["left","joi\
ning"].includes(known.state)||!known.members.includes(m.from):!mine)return;known||(this.convs[conv]={name:cleanName(b.g.name)||"Group",members:b.g.members,unread:0,
by:m.from,state:"ok"})}else{if(conv=mine?b.peer:m.from,!isPub(conv)||!this.convs[conv]&&!mine&&how!=="in"&&await this.crowded(m.from))return;let c2=this.convs[conv]||=
{name:"",unread:0,state:"request"};via&&!c2.came&&(c2.came=via,c2.cameAt=m.ts),how==="in"&&(c2.state="ok",c2.accepted=1)}let c=this.convs[conv];if(c.state==="bl\
ocked"||!mine&&this.convs[m.from]?.state==="blocked")return;if(mine&&(c.state="ok"),c.state==="request"&&this.msgs[conv]?.length>=100)return c.more=(c.more||0)+
1,c.more>MORE?void 0:"later";let msg={id:m.id,conv,from:m.from,text:b.text,ts:Math.min(m.ts,Date.now()),status:"sent"},file=readFile(b.file),re=this.readReply(b.
re);if(file)msg.file=file;else if(readKey(b.card)?.by===m.from)msg.card=b.card;else if(!b.g){let pay=readPay(b.pay);pay&&(msg.pay=pay)}re&&(msg.re=re),m.ts>msg.
ts&&(msg.at=m.ts),await this.keep(msg,m.ts),this.watchPeople()}async keep(msg,sent){let{conv,from}=msg,c=this.convs[conv];if(msg.at)for(let m of this.msgs[conv]||
[])m.from===from&&m.at>msg.at&&m.ts<msg.ts&&(msg.ts=m.ts);this.index(msg),this.msgs[conv].sort(inOrder);let looking=this.active===conv&&this.visible;from!==this.
me.pub&&!looking&&!(this.told[conv]?.[from]>=sent)&&(c.unread++,sent>this.opened-5*6e4&&this.onNew?.(conv)),looking&&this.readSoon();let waiting=this.later[from+
msg.id];if(waiting){delete this.later[from+msg.id];for(let w of waiting)this.applyChange(msg,w.from,w.ts,w.b);this.saveSoon()}await this.db.put("m:"+from+msg.id,
msg),this.onChange(),msg.file&&this.collectFiles()}collectFiles(){return this.collecting||=(async()=>{let next=()=>Object.entries(this.msgs).filter(([id])=>this.
convs[id]?.state==="ok").flatMap(x=>x[1]).filter(m=>m.file&&!m.file.have&&m.file.kind!=="file"&&m.file.s<=SMALL&&!this.missed[m.from+m.id]&&m.ts>Date.now()-KEEP2*
1e3).sort((a,b)=>b.ts-a.ts)[0];for(let m;!this.stopped&&(m=next());)await this.getFile(m).catch(()=>{})})().finally(()=>{this.collecting=null})}getFile(m){let key=m.
from+m.id;return(this.getting||={})[key]||=(async()=>{let kept2=await this.db.getFile(key).catch(()=>null);if(kept2)return m.file.have=1,kept2;try{delete this.missed[key],
this.moved(m,0);let bytes=await download(this.pool,m.file,n=>this.moved(m,n));if(m.deleted)throw new Error("It was deleted.");if(await this.db.putFile(key,bytes),
m.deleted)throw await this.db.delFile(key),new Error("It was deleted.");return m.file.have=1,await this.db.put("m:"+key,m),bytes}catch(e){throw this.missed[key]=
e.message,e}finally{delete this.moving[key],this.stopped||this.onChange()}})().finally(()=>{delete this.getting[key]})}moved(m,n){this.moving[m.from+m.id]=n,this.
onMoved?.(m,n)}async eraseFile(m){let s=m.sent;if(s){if(delete m.sent,!s.ids.length&&m.id){let kept2=await this.db.getFile("ids:"+m.id).catch(()=>null);kept2&&(s.
ids=JSON.parse(new TextDecoder().decode(kept2)),await this.db.delFile("ids:"+m.id))}for(let i=0;i<s.ids.length;i+=100)await this.pool?.publish(eraseEvent(s.k,s.
ids.slice(i,i+100)),erasedAt(s.at)).catch(()=>{}),await new Promise(r=>setTimeout(r,200))}}async crowded(from){if(this.convs[from]?.state==="ok")return!1;let all=Object.
entries(this.convs).filter(([,c])=>c.state==="request"),last=id=>this.msgs[id]?.at(-1)?.ts||0;if(all.filter(([id,c])=>(c.by||c.peer||id)===from).length>=EACH)return!0;
if(all.length<MAX_REQUESTS)return!1;let old=all.map(([id])=>id).filter(id=>!isSecret(id)&&id!==this.active&&last(id)<Date.now()-DAY4*1e3).sort((a,b)=>last(a)-last(
b))[0];return old?(await this.clear(old),delete this.convs[old],!1):!0}saveSoon(){this.saveTimer||=setTimeout(()=>{this.saveTimer=0,this.save().catch(()=>{})},300)}get receipts(){
return __localStorage.receipts!=="off"}get visible(){return!__document.hidden&&!this.covered}readSoon(){clearTimeout(this.readTimer),this.readTimer=setTimeout(()=>this.
markRead(this.active).catch(()=>{}),800)}async markRead(conv){let c=this.convs[conv];if(!c||c.state!=="ok"||!this.visible)return;let told=this.told[conv]||={},news={};
for(let m of this.msgs[conv]||[])if(isPub(m.from)&&m.from!==this.me.pub){let t=m.at||m.ts,far=t>Date.now()+AHEAD;if(far?m.rd:!(t>(told[m.from]||0)))continue;news[m.
from]=Math.max(news[m.from]||0,t),far?(m.rd=1,await this.db.put("m:"+m.from+m.id,m)):told[m.from]=t}if(!Object.keys(news).length)return;let group=conv.startsWith(
"g:");if(this.receipts)for(let[p,t]of Object.entries(news))this.convs[p]?.state!=="blocked"&&this.post([p],{read:{c:group||isSecret(conv)?conv:"",t}});isSecret(
conv)||this.post([this.me.pub],{read:{c:conv,all:news}}),await this.save()}async takeRead(m,mine){let r=m.body.read;if(typeof r.c!="string"||r.c&&!isPub(r.c)&&!/^[gs]:[0-9a-f]{32}$/.
test(r.c))return;let group=r.c.startsWith("g:");if(mine){if(typeof r.c!="string"||r.c.length>70||!r.all)return;let told=this.told[r.c]||={};for(let[p,t]of Object.
entries(r.all))if(isPub(p)&&Number.isFinite(t))if(t>Date.now()+AHEAD)for(let m2 of this.msgs[r.c]||[])m2.from===p&&m2.at<=t&&(m2.rd=1);else told[p]=Math.max(told[p]||
0,t);this.recount(r.c)}else{let conv=group||isSecret(r.c)?r.c:m.from;if(isSecret(conv)&&this.convs[conv]?.peer!==m.from||!Number.isFinite(r.t)||!this.people().includes(
m.from)||conv.length>70)return;let known=this.convs[conv];if(group&&known&&!known.members.includes(m.from))return;if(!this.reads[conv]){let all=Object.keys(this.
reads);if(all.length>2e3){let old=all.find(k=>!this.convs[k]);if(!old)return;delete this.reads[old]}}let reads=this.reads[conv]||={};reads[m.from]=Math.max(reads[m.
from]||0,r.t)}this.onChange()}readReply(re){return re&&typeof re.id=="string"&&re.id.length<=64&&isPub(re.of)?{id:re.id,of:re.of}:null}find(from,id){for(let l of Object.
values(this.msgs)){let m=l.find(x=>x.id===id&&x.from===from);if(m)return m}return null}audience(conv){if(conv===this.me.pub)return[];let c=this.convs[conv];return conv.
startsWith("g:")?c.members.filter(p=>p!==this.me.pub&&!c.gone?.includes(p)):[c.peer||conv]}canChange(m){return!m.deleted&&!m.notice&&m.status==="sent"&&this.convs[m.
conv]?.state==="ok"}canEdit(m){return this.canChange(m)&&m.from===this.me.pub&&!m.file&&!m.card&&!m.pay&&m.ts>Date.now()-EDIT_FOR}async change(m,b){this.applyChange(
m,this.me.pub,Date.now(),b),await Promise.all([isSecret(m.conv)?this.secrets.change(m.conv,b):this.post([...this.audience(m.conv),this.me.pub],b),this.db.put("m\
:"+m.from+m.id,m)]),this.onChange()}async react(m,e){this.canChange(m)&&await this.change(m,{react:{id:m.id,of:m.from,e:m.rx?.[this.me.pub]?.e===e?"":e}})}async edit(m,text4){
if(!(!text4||text4===m.text)){if(!this.canEdit(m))throw new Error("This message can no longer be edited.");if(text4.length>MAX_TEXT2)throw new Error(`Messages c\
an be up to ${MAX_TEXT2} characters.`);await this.change(m,{edit:{id:m.id,text:text4}})}}applyChange(m,from,ts,b){return m.deleted||m.notice?!1:b.react?b.react.
e!==""&&!isEmoji(b.react.e)||m.rx?.[from]?.t>=ts?!1:((m.rx||={})[from]={e:b.react.e,t:ts},!0):from!==m.from||m.file||m.pay||typeof b.edit.text!="string"||!b.edit.
text||b.edit.text.length>MAX_TEXT2||m.ed>=ts||ts-(m.at||m.ts)>EDIT_FOR+36e5?!1:(m.text=b.edit.text,m.ed=ts,!0)}async takeChange(from,ts,b,secret){let r=b.react||
b.edit,of=b.react?r.of:from,mine=from===this.me.pub,state=this.convs[from]?.state;if(typeof r.id!="string"||r.id.length>64||!isPub(of)||state==="blocked"||this.
wiped[of+r.id])return;let m=this.find(of,r.id);if(!m){if(secret||!mine&&!this.people().includes(from))return;let e=b.react?{react:{id:r.id,of,e:r.e}}:{edit:{id:r.
id,text:r.text}};if((b.react?r.e!==""&&!isEmoji(r.e):typeof r.text!="string"||r.text.length>MAX_TEXT2)||!mine&&!this.mates().includes(from)&&Object.values(this.
later).flat().filter(w=>w.from===from).length>=20)return;let list2=this.later[of+r.id]||=[],i=list2.findIndex(w=>w.from===from&&!w.b.react==!b.react);(i<0?list2.
length<40:list2[i].ts<ts)&&list2.splice(i<0?list2.length:i,1,{from,ts,b:e});let all=Object.keys(this.later);return all.length>500&&delete this.later[all[0]],this.
saveSoon()}(secret?m.conv!==secret:isSecret(m.conv)||!mine&&!this.audience(m.conv).includes(from))||this.applyChange(m,from,ts,b)&&(await this.db.put("m:"+m.from+
m.id,m),this.onChange())}wakers(){let s=new Set([this.me.pub]);for(let[id,c]of Object.entries(this.convs))if(!isSecret(id)&&c.state==="ok")for(let p of this.audience(
id))this.convs[p]?.state!=="blocked"&&s.add(p);return[...s]}async setWake(token){let old=this.waker,had=Object.keys(this.wakeSent);this.waker=token,this.wakeSent=
{},old&&this.post(had.filter(p=>this.convs[p]?.state!=="blocked"),{wake:{id:old.id,off:1}}),await this.save(),this.keepWake()}keepWake(){if(!this.waker||!this.online)
return;let to=this.wakers().filter(p=>this.wakeSent[p]?.id!==this.waker.id||this.wakeSent[p].at<now()-20*DAY4);if(to.length){for(let p of to)this.wakeSent[p]={id:this.
waker.id,at:now()};this.post(to,{wake:this.waker}),this.saveSoon()}}takeWake(m,mine){if(this.convs[m.from]?.state==="blocked")return;let known=this.people(),others=Object.
keys(this.wakes).filter(p=>!known.includes(p)&&p!==this.me.pub);!mine&&!known.includes(m.from)&&!this.wakes[m.from]&&others.length>=50&&delete this.wakes[others[0]];
let w=m.body.wake,all=this.wakes[m.from]||={},id=String(w.id);if(id.length>100||all[id]?.t>=m.ts)return;if(w.off)all[id]={t:m.ts};else{let token=readToken(w);token&&
(all[id]={...token,t:m.ts})}let ids=Object.keys(all).sort((a,b)=>all[b].t-all[a].t);for(let x of ids.slice(8))delete all[x];this.saveSoon()}wakeUp(people2,kind="\
m",id){if(__localStorage.wakeOthers!=="off")for(let p of people2){let all=this.wakes[p];if(all){if(kind==="m"){let gap=(this.woke[p]||0)+4e3-Date.now();if(gap>4e3)
continue;if(this.woke[p]=Date.now()+Math.max(gap,0),gap>0){setTimeout(()=>{this.stopped||(this.woke[p]=0,this.wakeUp([p]))},gap);continue}}for(let w of Object.values(
all).filter(w2=>w2.e&&w2.id!==this.waker?.id).slice(-5))wake(w,kind,id).then(r=>{r==="gone"&&(all[w.id]={t:w.t},this.saveSoon())}).catch(()=>{})}}}canDeleteForAll(m){
let c=this.convs[m.conv];return m.from===this.me.pub&&!m.deleted&&!m.notice&&c?.state==="ok"}async deleteForAll(m){if(!this.canDeleteForAll(m))return;let others=this.
audience(m.conv);this.post(isSecret(m.conv)?others:[...others,this.me.pub],{del:{id:m.id}}),this.eraseFile(m),m.card&&this.boards.has(m.card,m.conv)&&await this.
boards.set(m.conv,[[m.card,"x",1]]),await this.wipe(m.from,m.id,!0)}async deleteForMe(m){isSecret(m.conv)||this.post([this.me.pub],{del:{id:m.id,of:m.from}}),await this.
wipe(m.from,m.id,!1)}async takeDelete(m,mine){let{id,of}=m.body.del;if(!(typeof id!="string"||id.length>64)){if(!mine){let known=this.convs[m.from]?.state==="ok",
all=Object.keys(this.wiped);if(all.filter(k=>k.startsWith(m.from)).length>=(known?5e3:200)||!known&&all.filter(k=>this.convs[k.slice(0,66)]?.state!=="ok").length>=
5e3)return}of===void 0?await this.wipe(m.from,id,!0):mine&&(isPub(of)||of==="notice")&&await this.wipe(of,id,!1)}}async wipe(from,id,mark){this.wiped[from+id]=now();
let key="m:"+from+id,list2=Object.values(this.msgs).find(l=>l.some(x=>x.from===from&&x.id===id)),m=list2?.find(x=>x.from===from&&x.id===id);m&&(m.file&&(delete m.
file,delete m.sent,await this.db.delFile(from+id)),delete m.rx,delete m.re,delete m.ed,m.text="",m.deleted=!0,delete m.error,m.status==="failed"&&(m.status="sen\
t"),mark?await this.db.put(key,m):(list2.splice(list2.indexOf(m),1),m.dropped=!0,await this.db.del(key)),this.recount(m.conv)),await this.save(),this.onChange()}recount(conv){
let c=this.convs[conv],told=this.told[conv]||{};c?.unread&&(c.unread=Math.min(c.unread,(this.msgs[conv]||[]).filter(x=>!x.deleted&&isPub(x.from)&&x.from!==this.
me.pub&&!x.rd&&!(told[x.from]>=(x.at||x.ts))).length))}readBy(m){let c=this.convs[m.conv],who=m.conv.startsWith("g:")?c.members.filter(p=>p!==this.me.pub&&!c.gone?.
includes(p)):[c.peer||m.conv];return{n:who.filter(p=>this.reads[m.conv]?.[p]>=(m.at||m.ts)).length,of:who.length}}async takeAvatar(from,av){if(!av||!Number.isFinite(
av.t)||!validAvatar(av.d)||av.u&&!validName(av.u)||this.avatars[from]?.t>=av.t||!this.avatars[from]&&this.convs[from]?.state!=="ok"&&Object.keys(this.avatars).length>
1e3)return;let was=this.avatars[from]?.u;this.avatars[from]={t:av.t,d:av.d,u:av.u||"",g:!!av.g,b:namedBloc(av.b)?av.b:"",...Number.isSafeInteger(av.x)&&av.x>0&&
{x:av.x}},await this.db.put("av:"+from,this.avatars[from]),was&&av.u!==was&&this.convs[from]?.state==="ok"&&await this.notice(from,"handle",[from],was),this.onChange(),
from===this.me.pub&&this.keepInvite()}async setProfile(patch){let me=this.me.pub,av=this.avatars[me]={d:"",u:"",...this.avatars[me],...patch,t:Date.now()};await this.
db.put("av:"+me,av),this.onChange(),this.keepInvite(),this.seal(me,this.boxFor(me),{id:newId(),ts:Date.now(),body:{av}}).then(ev=>this.pool.publish(ev,me)).catch(
()=>{})}get username(){return this.avatars[this.me.pub]?.u||""}async keepInvite(){let u=this.username;if(!(!u||this.inviting)){this.inviting=!0;try{if(this.invite.
u!==u&&(this.invite={...await inviteFor(this.me.pub,u),at:0},await this.save(),this.onChange()),this.online&&this.invite.at<now()-5*DAY4){let code=this.invite,keys=await inviteKeys(
code);await this.pool.publish(await sealInvite(keys,this.me.pub),keys.box),code.at=now(),await this.save(),this.onChange()}}catch{}this.inviting=!1,this.username!==
u&&this.keepInvite()}}async dropQuick(q){if(!q?.k)return;let ids=new Set;await this.pool.find({kinds:[1059],"#p":[q.box],authors:[signerPub(q.k)]},async ev=>{ids.
add(ev.id)},everywhere(q.box)).catch(()=>{}),ids.size&&await this.pool.publish(eraseEvent(q.k,[...ids].slice(0,100)),everywhere(q.box)).catch(()=>{})}async keepCard(){
if(!(this.carding||!this.online||this.card>now()-5*DAY4)){this.carding=!0;try{await this.pool.publish(await sealCard(this.me),this.me.pub),this.card=now(),await this.
save()}catch{}this.carding=!1}}async kemFor(p){if(p===this.me.pub)return this.me.kem.publicKey;if(this.kems[p])return this.kems[p];let ask=this.kemAsked[p];return(!ask||
ask.at<now()-60)&&(ask=this.kemAsked[p]={at:now()},ask.search=this.pool.find({kinds:[1059],"#p":[cardBox(p)]},ev=>openCard(p,ev),everywhere(p)).then(async k=>{k?
(this.kems[p]=k,await this.db.put("kem:"+p,b64(k)),this.onChange()):this.online||delete this.kemAsked[p]}).catch(()=>{})),await Promise.race([ask.search,new Promise(
r=>setTimeout(r,5e3))]),this.kems[p]}async takeKem({from,ts,body},hybrid){let known=this.people().includes(from);if(known&&!this.kems[from]){let k;try{k=unb64(body.
kem)}catch{}k&&isKem(k)?(this.kems[from]=k,await this.db.put("kem:"+from,body.kem).catch(()=>{}),this.onChange()):hybrid&&this.kemAsked[from]?.at<now()-20&&delete this.
kemAsked[from]}hybrid?delete this.bare[from]:(known||Object.keys(this.bare).length<500)&&(this.bare[from]=ts)}async seal(to,box,m){let kem=await this.kemFor(to);
return this.bare[to]&&!(this.bareSent[to]>now()-600)&&JSON.stringify(m.body).length<6e3&&(this.bareSent[to]=now(),m={...m,body:{...m.body,kem:b64(this.me.kem.publicKey)}}),
seal(this.me,to,box,m,kem)}async keepQuick(){let q=this.side?null:JSON.parse(__localStorage.quick||"null");if(!q||!this.online)return!1;if(q.at>now()-5*DAY4)return!0;
try{await this.pool.publish(sealQuick(q),q.box)}catch{return!1}return __localStorage.quick&&(__localStorage.quick=JSON.stringify({...q,at:now()})),!0}async resolve(text4){
let pub=await this.lookUp(text4);return this.vias={[pub]:linkKey(text4)},pub}async lookUp(text4){if(+text4.match(/&x=(\d{1,15})/)?.[1]<=Date.now())throw new Error(
"This link has ended. Ask them for a new one.");let direct=fromCode(text4);if(direct){let u=text4.match(/&u=([a-z0-9_]+)/)?.[1];return u&&await this.learnName(direct,
u),direct}let invite=parseInvite(text4);if(!invite)throw new Error("That code isn\u2019t valid. It looks like maya.7k3f9-q2xma, or a long code that starts with sb1.");
let{box,key}=await inviteKeys(invite),pub=await this.pool.find({kinds:[1059],"#p":[box]},ev=>openInvite(invite,key,ev),everywhere(box));if(!pub&&!this.online)throw new Error(
"No connection. Try again in a moment.");if(!pub)throw new Error("Nobody was found for that code. Check each character, or ask them to open SendBloc and send yo\
u a new link.");return await this.learnName(pub,invite.u),pub}async learnName(pub,u){this.avatars[pub]||!validName(u)||pub===this.me.pub||await this.db.put("av:"+
pub,this.avatars[pub]={t:0,d:"",u})}avatarFor(to){let av=this.avatars[this.me.pub],sent=this.avSent[to];return av&&(sent?.t!==av.t||sent.at<now()-20*DAY4)?av:null}async addContact(pub,name){
if(pub===this.me.pub)throw new Error("That's your own code.");let old=this.convs[pub],via=(!old||old.closed)&&this.vias?.[pub];this.convs[pub]={unread:0,...old,
name:name||old?.name||"",state:"ok",...via&&{via}},delete this.convs[pub].closed,this.watchPeople(),await this.save()}async addGroup(name,others,ends){let g=newGroup(
this.me,name,others,ends),conv="g:"+g.id;return this.convs[conv]={name,members:g.members,g,gone:[],unread:0,state:"ok",accepted:1},this.watchPeople(),await this.
save(),this.send(conv,`${ends?"Started the room":"Created the group"} "${name}"`),conv}roomEnd(conv){let c=this.convs[conv];return conv?.startsWith("g:")&&c&&(roomEnd(
c.g)||c.state==="joining"&&c.x)||0}async endRooms(){for(let conv of Object.keys(this.convs)){let t=this.roomEnd(conv);t&&t<=Date.now()&&await this.eraseRoom(conv)}}async endRoom(conv){
let c=this.convs[conv];!this.isAdmin(conv)||!this.roomEnd(conv)||(this.post([this.me.pub,...this.audience(conv)],{g:packGroup(c.g),end:1}),await this.eraseRoom(
conv))}async takeEnd(g,m){let conv="g:"+g.id,c=this.convs[conv];!roomEnd(g)||adminOf(c?.g&&!newerGroup(c.g,g)?c.g:g)!==m.from||(c?await this.eraseRoom(conv):(this.
wiped["room"+g.id]=now(),this.saveSoon()))}async eraseRoom(conv){let c=this.convs[conv];if(c){this.wiped["room"+conv.slice(2)]=now();for(let m of this.msgs[conv]||
[])m.sent&&this.eraseFile({id:m.id,sent:m.sent}).catch(()=>{}),m.dropped=m.deleted=!0;delete this.convs[conv],this.active===conv&&(this.active=null),this.watchPeople(),
await this.clear(conv),await this.boards.drop(conv),delete this.reads[conv],delete this.told[conv],this.early=this.early.filter(e=>e.body.join.id!==conv.slice(2)),
await this.save(),c.state!=="left"&&c.state!=="blocked"&&this.onRoomEnd?.(c.name,conv),this.onChange()}}isAdmin(conv){let g=this.convs[conv]?.g;return!!g&&adminOf(
g)===this.me.pub}async takeGroup(g,m,mine){let conv="g:"+g.id,inside=g.members.includes(this.me.pub),c=this.convs[conv];if(c?.state==="blocked"||this.wiped["roo\
m"+g.id]||roomEnd(g)&&roomEnd(g)<=Date.now())return!1;if(c)!c.g||newerGroup(c.g,g)?await this.applyGroup(conv,g):c.state==="joining"&&c.g.z===g.z&&await this.applyGroup(
conv,g);else{if(!inside||this.convs[m.from]?.state==="blocked"||!mine&&await this.crowded(m.from))return!1;c=this.convs[conv]={name:cleanName(g.name)||"Group",members:g.
members,g,gone:[],unread:0,by:m.from,state:mine||this.convs[m.from]?.state==="ok"?"ok":"request"},this.watchPeople(),!m.body.text&&!mine&&!m.body.leave&&(await this.
notice(conv,"add",[this.me.pub]),this.active!==conv&&c.unread++)}this.onChange();let waiting=this.early.filter(e=>e.body.join.id===g.id);if(waiting.length){this.
early=this.early.filter(e=>!waiting.includes(e));for(let e of waiting)await this.takeJoin(e,!1)}let joined=c.g.w[c.members.indexOf(m.from)];return m.body.leave&&
(mine?!(joined>g.v):g.v>=joined)?(await this.someoneLeft(conv,m,mine),this.onChange(),!1):c.gone.includes(m.from)&&m.ts>(c.goneAt?.[m.from]||1/0)?!1:!!joined&&c.
state!=="left"&&c.state!=="joining"}async applyGroup(conv,g){let c=this.convs[conv],old=c.g,before=c.members,went=c.gone||[],me=this.me.pub,was=c.state,out0=was===
"left"||was==="joining",since=(x,p)=>x?.w[x.members.indexOf(p)]||0;if(Object.assign(c,{g,name:cleanName(g.name)||"Group",members:g.members,gone:went.filter(p=>since(
g,p)&&since(g,p)===since(old,p))}),!since(g,me)){out0||(c.state="left",await this.notice(conv,"remove",[me]));return}if(out0){if(since(g,me)<=(c.leftAt||0))return;
c.state=was==="left"?"request":"ok",await this.notice(conv,"add",[me]),was==="left"&&c.unread++}else if(old){let out=before.filter(p=>!g.members.includes(p)&&!went.
includes(p)),added=g.members.filter(p=>!before.includes(p));added.length&&await this.notice(conv,"add",added),out.length&&await this.notice(conv,"remove",out),old.
name!==g.name&&await this.notice(conv,"name",[],cleanName(g.name)),adminOf(old)!==adminOf(g)&&await this.notice(conv,"admin",[adminOf(g)])}this.watchPeople()}async notice(conv,kind,who,name){
let last=this.msgs[conv]?.at(-1)?.ts||0,n={id:newId(),conv,from:"notice",text:"",notice:{kind,who,name},ts:Math.max(Date.now(),last+1),status:"sent"};this.index(
n),await this.db.put("m:"+n.from+n.id,n)}canCall(p){return this.convs[p]?.state==="ok"&&!!(this.heard[p]||this.reads[p]?.[p])}async addReminder(conv,id,{t,d,h,key}){
let n={id,conv,from:"notice",text:"",notice:{kind:"remind",who:[],name:t,d,h,key},ts:Date.now(),status:"sent"};if(conv===this.me.pub)return this.wiped["notice"+
id]=now(),await this.save(),this.onRemind?.(conv,n);this.index(n),(this.active!==conv||!this.visible)&&this.convs[conv].unread++,await this.db.put("m:notice"+id,
n),await this.save(),this.onRemind?.(conv,n),this.onChange()}async logCall(conv,id,r,ts,sec=0,video=!1){let c=this.convs[conv];if(c?.state!=="ok"||this.wiped["n\
otice"+id]||this.seen.has("notice"+id))return!1;let n={id,conv,from:"notice",text:"",notice:{kind:"call",who:[],r,sec,v:!!video},ts:Math.min(ts,Date.now()),status:"\
sent"};return this.index(n),this.msgs[conv].sort(inOrder),r==="missed"&&ts/1e3>(this.listening[conv]||0)&&(this.active!==conv||!this.visible)&&c.unread++,await this.
db.put("m:notice"+id,n),await this.save(),this.onChange(),!0}async changeGroup(conv,{name,members,h,reset,renew}){let c=this.convs[conv],old=c.g,list2=members||
old.members,v=old.v+1,everyone=new Set([...old.members,...list2]),fewer=old.members.some(p=>!list2.includes(p)),g=signGroup(this.me,{...old,h:h||old.h,name:name||
old.name,members:list2,w:list2.map(p=>p!==renew&&old.members.includes(p)?old.w[old.members.indexOf(p)]:v),v,j:old.j+(fewer||reset?1:0)});try{if(!readGroup(packGroup(
g)))return}catch{return}await this.applyGroup(conv,g),this.post([...everyone],{g:packGroup(g)}),await this.save(),this.onChange()}async someoneLeft(conv,m,mine){
let c=this.convs[conv],who=m.from;if(mine&&c.state==="joining"&&c.asked>=m.body.g.v){c.leftAt=Math.max(c.leftAt||0,m.body.g.v);return}if(mine){c.leftAt=Math.max(
c.leftAt||0,m.body.g.v),c.state="left",c.unread=0,await this.clear(conv),await this.boards.drop(conv);return}if(c.state==="left"||c.state==="joining")return;c.gone.
includes(who)||(c.gone.push(who),(c.goneAt||={})[who]=m.ts,await this.notice(conv,"leave",[who]));let pass2=m.body.hand,was=adminOf(c.g),stay=c.members.filter(p=>!c.
gone.includes(p));if(c.state!=="ok"){who===was&&pass2?.to===this.me.pub&&(c.pass={to:pass2.to,z:String(pass2.z)});return}this.isAdmin(conv)?await this.changeGroup(
conv,{members:stay}):who===was&&pass2?.to===this.me.pub&&await this.changeGroup(conv,{members:stay,h:[...c.g.h,{to:pass2.to,z:String(pass2.z)}]})}async leaveGroup(conv,quiet){
let c=this.convs[conv],me=this.me.pub,others=quiet?[]:c.members.filter(p=>p!==me&&!c.gone?.includes(p));if(c.g&&c.state!=="left"&&c.state!=="joining"){let body={
g:packGroup(c.g),leave:1};this.isAdmin(conv)&&others.length&&(body.hand=handOver(this.me,c.g,others[0])),this.post([me,...others],body),c.leftAt=c.g.v}c.state="\
left",c.unread=0,await this.clear(conv),await this.boards.drop(conv),await this.save(),this.onChange()}async joinGroup({admin,id,k,name,x}){let conv="g:"+id,c=this.
convs[conv];if(x<=Date.now()||this.wiped["room"+id])throw new Error("This room has ended.");return c&&!c.g&&!["left","joining","blocked"].includes(c.state)&&(await this.
clear(conv),await this.boards.drop(conv),c=void 0),c&&!["left","joining","blocked"].includes(c.state)||(this.convs[conv]={gone:[],unread:0,...c,name:c?.name||name||
"Group",members:c?.members||[this.me.pub,admin],state:"joining",accepted:1,refused:"",asked:c?.leftAt||0,...x&&{x}},this.convs[conv].members.includes(admin)||(this.
convs[conv].members=[...this.convs[conv].members,admin]),this.watchPeople(),this.post([admin,this.me.pub],{join:{id,k,n:name,left:c?.leftAt||0,...x&&{x}}}),await this.
save(),this.onChange()),conv}async takeJoin(m,mine){let{join:join2,nojoin}=m.body,id=String((join2||nojoin).id),conv="g:"+id,c=this.convs[conv];if(!/^[0-9a-f]{32}$/.
test(id))return;if(nojoin){c?.state==="joining"&&c.members.includes(m.from)&&(c.refused=["full","over"].includes(nojoin.why)?nojoin.why:"old",this.onChange());return}
if(mine){c?.state==="left"&&c.leftAt&&join2.left>=c.leftAt?(c.state="joining",c.asked=join2.left,this.onChange()):!c&&!(join2.x<=Date.now())&&!this.wiped["room"+
id]&&(this.convs[conv]={asked:+join2.left||0,name:String(join2.n||"Group").slice(0,60),members:[this.me.pub],gone:[],unread:0,state:"joining",...Number.isSafeInteger(
join2.x)&&{x:join2.x}},this.onChange());return}if(this.convs[m.from]?.state==="blocked")return;if(this.wiped["room"+id]){(this.refusals||=new Set).has(m.from+id)||
(this.refusals.add(m.from+id),this.post([m.from],{nojoin:{id,why:"over"}}));return}if(!c?.g){this.early=this.early.filter(e=>e.at>now()-7*DAY4),this.early.filter(
e=>e.from===m.from).length<5&&this.early.push({at:now(),from:m.from,body:{join:{id,k:String(join2.k).slice(0,16),left:+join2.left||0}}}),this.early.length>300&&
this.early.shift();return}if(c.g.c!==this.me.pub&&!c.g.h.some(p=>p.to===this.me.pub))return;let first=Math.max(0,c.g.j-50),j=c.g.j;for(;j>first&&join2.k!==joinKey(
this.me,{...c.g,j});)j--;if(j===first)return;let no=why=>{(this.refusals||=new Set).has(m.from+id)||(this.refusals.add(m.from+id),this.post([m.from],{nojoin:{id,
why}}))};if(!this.isAdmin(conv)||c.state!=="ok"||j!==c.g.j)return no("old");let at=c.g.w[c.members.indexOf(m.from)];if(at>join2.left)return this.post([m.from],{
g:packGroup(c.g)});if(at)return this.changeGroup(conv,{renew:m.from});if(c.members.length>=MAX_GROUP2)return no("full");await this.changeGroup(conv,{members:[...c.
members,m.from]})}post(people2,body){let id=newId(),ts=Date.now();for(let to of people2)this.outbox.push({to,id,ts,body});return this.flush(),this.saveNow()}async signal(people2,body){
let id=newId(),ts=Date.now();await Promise.all(people2.map(async to=>{try{await this.pool.publish(await this.seal(to,this.boxFor(to,!0),{id,ts,body}),to)}catch{}}))}async flush(){
if(this.flushing||!this.online)return;this.flushing=!0;let failed=new Set;for(let o;o=this.outbox.find(o2=>!failed.has(o2.to));){let{to,id,ts,body}=o,av=body.join&&
to!==this.me.pub?this.avatarFor(to):null,done=()=>{let i=this.outbox.indexOf(o);i>=0&&this.outbox.splice(i,1)};try{await this.pool.publish(await this.seal(to,this.
boxFor(to,!body.join,!!body.read),{id,ts,body:av?{...body,av}:body}),to),av&&(this.avSent[to]={t:av.t,at:now()}),done(),this.saveSoon()}catch(e){if(e.message!==
"No connection."&&(o.tries=(o.tries||0)+1)>20&&done(),!this.online)break;failed.add(to)}}this.flushing=!1}async sendFile(conv,kind,bytes,more,re){if(!bytes.length)
throw new Error("That file is empty.");if(bytes.length>MAX_FILE)throw new Error("Files can be up to 20 MB.");let file=describe(kind,bytes,more),id=newId();try{await this.
db.putFile(this.me.pub+id,bytes)}catch{throw new Error("There isn\u2019t enough space on this device.")}file.have=1,await this.send(conv,oldText(file),{id,file,
sent:{k:newSigner(),ids:[]},...re&&{re}})}async send(conv,text4,more){if(text4.length>MAX_TEXT2)throw new Error(`Messages can be up to ${MAX_TEXT2} characters.`);
let m={id:newId(),conv,from:this.me.pub,text:text4,ts:this.lastSent=Math.max(Date.now(),(this.lastSent||0)+1),status:"sending",done:[],...more};if(isSecret(conv)){
if(this.convs[conv].state!=="ok")return;this.convs[conv].x&&(m.x=this.convs[conv].x)}this.convs[conv]&&(this.convs[conv].accepted=1,this.index(m),this.msgs[conv].
sort(inOrder),await this.deliver(m))}boxFor(to,quiet=!1,always=!1){let w=weekOf(now()),box=quiet?quietBox:pairBox;return always||to===this.me.pub||this.heard[to]>
Date.now()-14*DAY4*1e3?box(this.me,this.me.pub,to,w):introBox(to,w)}async deliver(m){m.status="sending",delete m.error,this.onChange();let key="m:"+m.from+m.id;
try{await this.db.put(key,m)}catch(e){return m.status="failed",m.error=this.isFull(e)?"This device is out of space.":e.message,this.onChange()}let c=this.convs[m.
conv],group=m.conv.startsWith("g:"),secret=isSecret(m.conv);if(!c){await this.db.del(key);return}if(m.file&&!m.file.up){let sent=m.sent,kept2=Date.now();try{let bytes=await this.
db.getFile(m.from+m.id);if(!bytes)throw new Error("The file is gone from this device.");this.moved(m,0),await upload(this.pool,m.file,bytes,sent,n=>{this.moved(
m,n),Date.now()-kept2>200&&!m.deleted&&(kept2=Date.now(),this.db.put(key,m).catch(()=>{}))},()=>m.deleted||this.stopped),!m.deleted&&!this.stopped&&(m.file.up=1)}catch(e){
m.deleted||(m.status="failed",m.error=e.message)}if(delete this.moving[m.from+m.id],m.deleted)return this.eraseFile({sent});if(this.stopped)return;if(await this.
db.put(key,m),!m.file.up)return this.onChange();await this.db.putFile("ids:"+m.id,new TextEncoder().encode(JSON.stringify(sent.ids))),m.sent={k:sent.k,ids:[],at:sent.
at},await this.db.put(key,m)}let extra=secret?{}:{...m.file&&{file:wire(m.file)},...m.re&&{re:m.re},...m.card&&{card:m.card},...m.pay&&{pay:packPay(m.pay)}},body;
try{secret&&(body={sec:{id:m.conv.slice(2),k:"msg",...await this.secrets.box(m)}})}catch(e){return m.status="failed",m.error=e.message,this.onChange()}body||=c.
g?{text:m.text,...extra,g:packGroup(c.g)}:group?{text:m.text,...extra,g:{id:m.conv.slice(2),name:c.name,members:c.members}}:{text:m.text,...extra,peer:m.conv,...c.
via&&{via:c.via}};let others=group?c.members.filter(a=>a!==this.me.pub&&!c.gone?.includes(a)):[c.peer||m.conv];try{this.pool.warm(others),await Promise.all(others.
map(p=>this.kemFor(p)));for(let to of[...others.map(p=>[Math.random(),p]).sort((x,y)=>x[0]-y[0]).map(x=>x[1]),...secret?[]:[this.me.pub]]){if(m.deleted)break;if(m.
done.includes(to))continue;let av=this.avatarFor(to);await this.pool.publish(await this.seal(to,this.boxFor(to),{id:m.id,ts:m.ts,body:av?{...body,av}:body}),to),
av&&(this.avSent[to]={t:av.t,at:now()},this.saveSoon()),m.done.push(to),to!==this.me.pub&&this.wakeUp([to])}m.status="sent",delete m.done,delete m.box}catch(e){
m.status="failed",m.error=e.message}m.deleted&&(m.status="sent"),m.dropped||await this.db.put(key,m).catch(e=>this.isFull(e)),this.onChange()}async openConv(conv){
this.active=conv,this.readSoon(),conv&&this.convs[conv].unread&&(this.convs[conv].unread=0,await this.save())}async update(conv,patch){let c=Object.assign(this.
convs[conv],patch),pass2=c.pass;patch.state==="ok"&&c.more&&(delete c.more,this.doing.clear(),this.synced={},this.pool?.resubscribe()),patch.state==="ok"&&(c.accepted=
1,delete c.pass,pass2&&c.g&&await this.changeGroup(conv,{members:c.members.filter(p=>!c.gone.includes(p)),h:[...c.g.h,pass2]})),conv===this.active&&this.readSoon(),
this.watchPeople(),await this.save(),this.onChange(),patch.state==="ok"&&(this.collectFiles(),this.keepWake())}checkBoards(){return this.checking||=Promise.resolve().
then(()=>this.boards.check()).catch(()=>{}).finally(()=>{this.checking=null})}async clear(conv){this.convs[conv]?.state==="left"&&await this.boards.drop(conv);for(let m of this.
msgs[conv]||[])m.dropped=!0;for(let m of this.msgs[conv]||[])await this.db.del("m:"+m.from+m.id),m.file&&(m.deleted=!0,await this.db.delFile(m.from+m.id));delete this.
msgs[conv]}async block(conv){conv.startsWith("g:")?await this.leaveGroup(conv,this.convs[conv].state==="request"):this.convs[conv].state="blocked";for(let[id]of this.
secrets.with(conv))await this.secrets.remove(id);await this.clear(conv),await this.boards.drop(conv),await this.boards.forget(conv),this.early=this.early.filter(
e=>e.from!==conv),await this.update(conv,{state:"blocked",unread:0}),this.wakeSent[conv]&&this.onWakeLeak?.()}async erase(){this.stop(),await this.queue,await this.
db.destroy()}};function validGroup(g){return typeof g.id=="string"&&/^[0-9a-f]{32}$/.test(g.id)&&typeof g.name=="string"&&Array.isArray(g.members)&&g.members.length<=
MAX_GROUP2&&g.members.every(isPub)}var wait3=ms=>new Promise(r=>setTimeout(r,ms)),isGroup=id=>id.startsWith("g:"),SendBloc=class _SendBloc{static newWallet(){return newPhrase()}static async open({
words,folder="./sendbloc-data",username,accept=!1,history=!1}={}){if(typeof words!="string"||!validPhrase(words))throw new Error("Those aren\u2019t 12 valid words. M\
ake some with SendBloc.newWallet().");let u=username?.trim().replace(/^@/,"").toLowerCase();if(u&&!validName(u))throw new Error("A username has 3 to 20 letters,\
 numbers or _, starting with a letter.");let me=new _SendBloc(words,path2.resolve(folder),accept,history);return await me.#start(u),me}#chat;#on={};#accept;#history;#first;#turns=new Map;#sending=Promise.
resolve();#asked=new Set;#closed=!1;#ready=!1;constructor(words,folder,accept,history){let chat=this.#chat=new Chat(words,()=>{});this.#accept=accept,this.#history=
history,folders.set(chat.me.pub,folder),chat.collectFiles=()=>{};let keep=chat.keep.bind(chat);chat.keep=async(m,sent)=>{await keep(m,sent),this.#arrived(m)}}async#start(u){
let chat=this.#chat;try{await chat.start()}catch(e){throw chat.stop(),e}this.#first=await chat.db.get("sdk:first"),this.#first||(this.#first=Date.now(),await chat.
db.put("sdk:first",this.#first)),u&&u!==chat.username&&await chat.setProfile({u});for(let i=0;i<75&&!chat.online;i++)await wait3(200);for(let i=0;i<75&&chat.online&&
chat.username&&!chat.invite.at;i++)await wait3(200)}get online(){return this.#chat.online}get address(){return address(this.#chat.me.pub)}get code(){let{invite,
username}=this.#chat;return username&&invite.at?showInvite(invite):toCode(this.#chat.me.pub)}get link(){return"https://www.sendbloc.com/app/#add="+this.code}on(name,fn){
if(!["message","request","error"].includes(name))throw new Error(`There is no "${name}" event.`);return(this.#on[name]||=[]).push(fn),this.#ready||(this.#ready=
!0,setImmediate(()=>{for(let l of Object.values(this.#chat.msgs))for(let m of[...l])this.#arrived(m)})),()=>{this.#on[name]=this.#on[name].filter(f=>f!==fn)}}async#fire(name,v){
for(let f of this.#on[name]||[])await f(v)}async#failed(e){if(this.#on.error?.length)try{return await this.#fire("error",e)}catch{}console.error("SendBloc: a ha\
ndler failed.",e)}#arrived(m){if(!this.#ready||m.from===this.#chat.me.pub||m.notice||m.got||m.id===void 0)return;let p=(this.#turns.get(m.conv)||Promise.resolve()).
then(()=>this.#handle(m)).catch(e=>this.#failed(e));this.#turns.set(m.conv,p),p.then(()=>{this.#turns.get(m.conv)===p&&this.#turns.delete(m.conv)})}async#handle(m){
let chat=this.#chat,c=chat.convs[m.conv];if(!(this.#closed||m.got||m.deleted||!c)){if(c.state==="request"){if(!this.#accept)return this.#asked.has(m.conv)||!this.#on.
request?.length?void 0:(this.#asked.add(m.conv),this.#fire("request",{...this.#chatOf(m.conv),from:this.#person(m.from),text:m.text,accept:()=>this.accept(m.conv),
block:()=>this.block(m.conv)}));await chat.update(m.conv,{state:"ok"})}if(chat.convs[m.conv]?.state==="ok"&&this.#on.message?.length){if(this.#history||m.ts>this.#first-
12e4)try{await this.#fire("message",this.#message(m))}catch(e){await this.#failed(e)}this.#closed||(m.got=1,chat.msgs[m.conv]?.includes(m)&&await chat.db.put("m\
:"+m.from+m.id,m))}}}#person(pub){return{id:pub,address:address(pub),username:this.#chat.avatars[pub]?.u||""}}#chatOf(id){let c=this.#chat.convs[id];return{chat:id,
group:isGroup(id)?c.name:null,state:c.state==="ok"?"open":c.state}}#message(m){let pub=this.#chat.me.pub,file=m.file&&{name:m.file.n||ending(m.file),kind:m.file.
kind,size:m.file.s,download:async()=>m.from===pub&&await this.#chat.db.getFile(m.from+m.id)||download(this.#chat.pool,m.file,()=>{})};return{id:m.id,chat:m.conv,
group:isGroup(m.conv)?this.#chat.convs[m.conv].name:null,from:this.#person(m.from),mine:m.from===pub,text:m.deleted?"":m.text,time:new Date(m.ts),file:file||null,
replyTo:m.re?.id||null,reply:text4=>this.send(m.conv,text4,{replyTo:m.id}),react:e=>this.#react(m,e)}}async#react(m,e){if(!isEmoji(e))throw new Error("A reactio\
n is a single emoji.");m.rx?.[this.#chat.me.pub]?.e!==e&&await this.#chat.react(m,e)}async#find(to){let chat=this.#chat;if(typeof to!="string"||!to)throw new Error(
"Say who it\u2019s for: a contact code, an invite link or a chat.");let id=to.trim();if(!chat.convs[id]){if(isGroup(id))throw new Error("This wallet isn\u2019t in th\
at group.");id=isPub(id)?id:await chat.resolve(id)}let c=chat.convs[id];if(c&&c.state!=="ok"&&c.state!=="request")throw new Error(c.state==="blocked"?"You\u2019ve bl\
ocked them.":"That chat is over.");return c?c.state==="request"&&await this.accept(id):await chat.addContact(id),id}#inLine(job){if(this.#closed)return Promise.
reject(new Error("It\u2019s closed."));let p=this.#sending.then(job);return this.#sending=p.catch(()=>{}),p}async#out(id,job){let chat=this.#chat;await job();let m=chat.
find(chat.me.pub,id);if(!m)throw new Error("It wasn\u2019t sent.");for(let s of[2,5,10]){if(m.status!=="failed"||this.#closed)break;await wait3(s*1e3),await chat.
deliver(m)}if(m.status==="failed"){let why=m.error;throw await chat.deleteForMe(m).catch(()=>{}),new Error(why||"It wasn\u2019t sent.")}return this.#message(m)}send(to,text4,{
replyTo}={}){return this.#inLine(async()=>{if(typeof text4!="string"||!text4.trim())throw new Error("There\u2019s nothing to send.");let chat=this.#chat,conv=await this.#find(
to),re=replyTo&&chat.msgs[conv]?.find(m=>m.id===replyTo),id=newId();if(replyTo&&!re)throw new Error("The message you\u2019re replying to isn\u2019t in this chat.");
return this.#out(id,()=>chat.send(conv,text4,{id,...re&&{re:{id:re.id,of:re.from}}}))})}sendFile(to,file){return this.#inLine(async()=>{let bytes=file?.bytes?new Uint8Array(
file.bytes):file?.path?new Uint8Array(await fs2.readFile(file.path)):null;if(!bytes)throw new Error("Give it { name, bytes } or { path }.");let chat=this.#chat,
conv=await this.#find(to),had=new Set((chat.msgs[conv]||[]).map(m=>m.id)),id,add2=()=>{id=chat.msgs[conv]?.find(m=>m.from===chat.me.pub&&!had.has(m.id))?.id};return await chat.
sendFile(conv,"file",bytes,{n:fileName(file.name||path2.basename(file.path||"file"))}),add2(),this.#out(id,()=>{})})}async createGroup(name,people2){return this.#inLine(
async()=>{let ids=[];for(let p of people2)ids.push(await this.#find(p));return this.#chat.addGroup(name,ids)})}async accept(id){let c=this.#chat.convs[id];if(!c)
throw new Error("There\u2019s no such chat.");if(c.state==="request"){await this.#chat.update(id,{state:"ok"}),this.#asked.delete(id);for(let m of[...this.#chat.
msgs[id]||[]])this.#arrived(m)}}async block(id){if(!this.#chat.convs[id])throw new Error("There\u2019s no such chat.");await this.#chat.block(id)}chats(){return Object.
entries(this.#chat.convs).filter(([id])=>isPub(id)||isGroup(id)).map(([id])=>({...this.#chatOf(id),...isGroup(id)?{}:{with:this.#person(id)}}))}messages(id){return(this.#chat.
msgs[id]||[]).filter(m=>!m.notice).map(m=>this.#message(m))}async clear(id){await this.#chat.clear(id)}async close(){if(this.#closed)return;await this.#sending,
this.#closed=!0;let chat=this.#chat;await chat.queue,await chat.save().catch(()=>{}),chat.stop(),await chat.db.close()}};export{SendBloc};
/*
This file includes the following software.

@noble/curves
The MIT License (MIT)

Copyright (c) 2022 Paul Miller (https://paulmillr.com)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the “Software”), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

@noble/hashes
The MIT License (MIT)

Copyright (c) 2022 Paul Miller (https://paulmillr.com)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the “Software”), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

@noble/post-quantum
The MIT License (MIT)

Copyright (c) 2024 Paul Miller (https://paulmillr.com)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the “Software”), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

@scure/base
The MIT License (MIT)

Copyright (c) 2022 Paul Miller (https://paulmillr.com)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the “Software”), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

@scure/bip32
The MIT License (MIT)

Copyright (c) 2022 Patricio Palladino, Paul Miller (paulmillr.com)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the “Software”), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

@scure/bip39
The MIT License (MIT)

Copyright (c) 2022 Patricio Palladino, Paul Miller (paulmillr.com)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the “Software”), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
*/
