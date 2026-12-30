// The secret chat keys on their own: order, repeats, forgery, and that used keys are gone.
import assert from 'node:assert'; import * as C from '../src/app/crypto.js'; import * as S from '../src/app/secret.js';
const [a, b] = [0, 1].map(() => C.identity(C.newPhrase())), who = { id: C.newId(), asker: a.pub, answerer: b.pub }, open = () => { const { keep, pay } = S.makeAsk(), y = S.answerAsk(who, pay); return [S.finishAsk(who, keep, y.pay), y.keys, keep, y.pay]; };
const [x, y, keep, yes] = open(); assert.equal(x.code, y.code); assert.equal(x.tag, y.tag); assert.notEqual(open()[0].code, x.code);
const say = (from, t) => S.lock(from, who.id, { text: t }), hear = async (to, m) => (await S.unlock(to, who.id, m)).text;
const m = []; for (let i = 0; i < 6; i++) m.push(await say(x, 'm' + i));
const early = structuredClone(y); assert.equal(await hear(y, m[0]), 'm0'); assert.equal(await hear(y, m[4]), 'm4'); assert.equal(await hear(y, m[2]), 'm2'); assert.equal(await hear(y, m[1]), 'm1');
await assert.rejects(hear(y, m[0])); await assert.rejects(hear(y, m[2])); // a stored state can't open what was already read
const before = JSON.stringify(y); await assert.rejects(hear(y, { n: 5, c: m[3].c })); await assert.rejects(hear(y, { n: 1e9, c: m[3].c })); await assert.rejects(hear(y, { n: 5, c: m[5].c.slice(0, -6) + 'AAAA==' })); assert.equal(JSON.stringify(y), before); // forgeries change nothing
assert.equal(await hear(y, m[3]), 'm3'); assert.equal(await hear(y, m[5]), 'm5'); assert.deepEqual(y.skipped, {}); assert.equal(await hear(early, m[5]), 'm5');
await assert.rejects(hear(x, m[5])); assert.equal(await hear(x, await say(y, 'back')), 'back');
const other = S.finishAsk({ ...who, answerer: a.pub }, keep, yes); assert.notEqual(other.code, x.code); // bound to both people
assert.throws(() => S.answerAsk(who, C.b64(new Uint8Array(1217)))); assert.throws(() => S.finishAsk(who, keep, C.b64(new Uint8Array(1121))));
assert.equal((await say(x, 'a')).c.length, (await say(x, 'a'.repeat(80))).c.length);
console.log('SECRET KEYS PASSED');
