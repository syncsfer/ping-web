// What a file description may contain, without a browser.
import assert from 'node:assert'; globalThis.navigator ??= {}; const F = await import('../src/app/files.js'), b = new Uint8Array(50000).fill(7);
const ok = F.describe('photo', b, { x: 10, y: 20 }); assert.deepEqual(F.readFile({ ...ok, extra: 1 }), ok); assert.deepEqual(F.wire({ ...ok, have: 1, up: 1 }), ok);
for (const bad of [null, 'x', { ...ok, s: 0 }, { ...ok, s: F.MAX_FILE + 1 }, { ...ok, s: 1.5 }, { ...ok, k: 'AAAA' }, { ...ok, h: 'zz' }]) assert.equal(F.readFile(bad), null);
assert.equal(F.readFile({ ...ok, x: 1e6 }).kind, 'file'); assert.equal(F.readFile({ ...ok, kind: 'voice', t: 'text/html', d: 4 }).kind, 'file');
assert.equal(F.fileName('../../etc/passwd'), 'etcpasswd'); assert.equal(F.fileName('photo\u202egpj.exe'), 'photogpj.exe'); assert.equal(F.fileName('a'.repeat(300) + '.pdf').length, 84); assert.equal(F.fileName(''), 'file');
assert.notEqual(F.boxOf(b.slice(0, 32), 0), F.boxOf(b.slice(0, 32), 1)); console.log('FILES PASSED');
