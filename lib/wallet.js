// Ethereum personal_sign (EIP-191) verification, same scheme wallets use.
const { secp256k1 } = require('@noble/curves/secp256k1');
const { keccak_256 } = require('@noble/hashes/sha3');
const { bytesToHex, hexToBytes, utf8ToBytes, concatBytes } = require('@noble/hashes/utils');

function recover(message, sig) {
  const m = utf8ToBytes(message);
  const hash = keccak_256(concatBytes(utf8ToBytes('\x19Ethereum Signed Message:\n' + m.length), m));
  const b = hexToBytes(sig.replace(/^0x/, ''));
  if (b.length !== 65) throw new Error('bad signature length');
  const pub = secp256k1.Signature.fromCompact(b.slice(0, 64)).addRecoveryBit(b[64] - 27).recoverPublicKey(hash);
  return '0x' + bytesToHex(keccak_256(pub.toRawBytes(false).slice(1)).slice(12));
}
function signedBy(address, message, sig) {
  try { return typeof sig === 'string' && recover(message, sig) === address; } catch { return false; }
}
module.exports = { signedBy };
