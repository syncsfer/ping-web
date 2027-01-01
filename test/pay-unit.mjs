// Payments are signed exactly as other wallets sign them. The expected values come from viem, a widely used library.
import assert from 'node:assert';
globalThis.window = globalThis; globalThis.location = { protocol: 'https:', origin: 'https://www.sendbloc.com', search: '' }; globalThis.matchMedia = () => ({ matches: false }); globalThis.sessionStorage = { removeItem() {} }; globalThis.localStorage = {};
const P = await import('../src/app/pay.js'), C = await import('../src/app/crypto.js'), me = C.identity('test test test test test test test test test test test junk');
assert.equal(C.address(me.pub), '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266'); assert.equal(me.pay.shown, '0x70997970C51812dc3A010C7d01b50e0d17dc79C8'); console.log('ok  the payment address is the second account of the same words');
assert.equal(P.signTransfer(me.pay.priv, { nonce: 0n, tip: 10n ** 9n, max: 41n * 10n ** 9n, gas: 80000n, to: '0x' + '11'.repeat(20), a: 1000000 }).tx, '0x824ec01561afe2dae76c8381d3020a6910214422e7765dde2465f02c203b1172'); console.log('ok  a payment is signed as expected');
assert.equal(C.signerOf('hi', me.pay.sign('hi')), me.pay.address); const to = '0x' + '11'.repeat(20), id = 'ab'.repeat(8), tx = '0x' + 'ab'.repeat(32), sig = '0x' + 'ab'.repeat(65);
assert.deepEqual(P.readPay({ k: 'sent', a: 5, tx, sig, ok: 1, x: 2 }), { k: 'sent', a: 5, tx, sig }); for (const bad of [null, 'x', {}, { k: 'ask', to, a: 0, id }, { k: 'ask', to, a: 1.5, id }, { k: 'ask', to, a: P.MOST + 1, id }, { k: 'ask', to: to + '1', a: 5, id }, { k: 'addr', to: '0x' + '0'.repeat(40) }, { k: 'sent', a: 5, tx: '0x1', sig }]) assert.equal(P.readPay(bad), null); console.log('ok  messages about payments are checked, and can’t vouch for themselves');
console.log('PAY UNIT PASSED'); process.exit();
