# SendBloc

| Path | What it is |
| --- | --- |
| `index.html`, `blog*.html` | Marketing site |
| `src/app/` | Messaging app source |
| `app/` | Built web app, served at `/app/` (installable on iPhone and iPad) |
| `extension/` | Chrome extension manifest and background worker |
| `downloads/sendbloc-chrome.zip` | Built extension, ready for the Chrome Web Store |
| `api/v1.js` | Message relay (Vercel function) |

## Turn on messaging
In Vercel, open the project, then Storage, create **Upstash for Redis**, connect it to the project and redeploy. No other settings are needed.

## Develop
`npm install`, then `npm run dev` (needs `redis-server`) and open http://localhost:3000/app/.
After changing `src/app` or `extension`, run `npm run build:app` and commit `app/` and `downloads/`.
`npm test` runs an end-to-end test across an emulated iPhone and iPad and the real extension (needs Playwright).

## Security model
- Identity: secp256k1 wallet from a 12 word phrase. The X25519 encryption key is derived from it and published with a wallet signature that clients verify.
- Each message uses a one-time X25519 key, HKDF-SHA256 and AES-256-GCM. The sender's address and signature are inside the ciphertext.
- The relay stores ciphertext for 30 days. It sees recipient addresses, timing, message size (padded) and IP addresses.
- There is no forward secrecy: someone who obtains a recovery phrase can read stored messages. The code has not been independently audited.
