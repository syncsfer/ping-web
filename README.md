# SendBloc

| Path | What it is |
| --- | --- |
| `index.html`, `blog*.html` | Marketing site |
| `src/app/` | Messaging app source |
| `app/` | Built web app, served at `/app/` (installable on iPhone and iPad) |
| `extension/` | Chrome extension manifest and background worker |
| `downloads/sendbloc-chrome.zip` | Built extension, ready for the Chrome Web Store |
| `src/app/relays.js` | Connections to public Nostr relays. SendBloc runs no message server |

## Develop
`npm install`, then `npm run dev` (starts three local relays) and open http://localhost:3000/app/.
After changing `src/app` or `extension`, run `npm run build:app` and commit `app/` and `downloads/`.
`npm test` runs an end-to-end test across an emulated iPhone and iPad and the real extension and fails if any identity, name or text reaches a relay (needs Playwright). `node test/live.cjs` sends two messages over the real relays.

## Security model
- Identity: secp256k1 wallet from a 12 word phrase. A contact code (`sb1...`) is the public key with a checksum, so there is no user directory.
- Messages are Nostr kind 1059 events signed by a one-time key. Content is ECDH, HKDF-SHA256 and AES-256-GCM, padded to at least 2 KB. The sender and their wallet signature are inside.
- A guest is an ordinary wallet whose 12 words haven't been shown yet. It is marked as a guest inside encrypted messages; that mark is self-reported.
- Groups have one admin, at first the creator. Each copy of a group carries the admin's signature over its version, name and members, plus the chain of handovers, so members can check every change without a server. Join links hold a secret derived from the admin's key; the admin's app must be open to let people in. Removing someone or a departure cancels old links.
- Read receipts and group changes use a second set of weekly mailboxes, so the extension's worker, which can't decrypt, only counts messages. A receipt says how far one author's messages have been read and goes only to that author. Turning receipts off is mutual.
- Alerts are created on the device while the app or the extension's worker is running. There is no push service, so a closed web app can't alert.
- Quick login (web only): a synced passkey's WebAuthn PRF secret derives a mailbox label and an AES key. The 12 words are stored there encrypted, renewed every 5 days. Access to the passkey is access to the account.
- Deleting for everyone is a request sent through the quiet mailboxes. An app removes only messages signed by the same sender, and remembers the deletion in case the message arrives later. Encrypted copies stay on relays until they expire.
- Voice and video calls (web only) are direct WebRTC. Every call negotiates a video track, so cameras can be toggled without new setup messages; a data channel says when they are on. Codecs are trimmed so setup messages fit the standard size. Setup messages are ordinary signed messages in the quiet mailboxes. A ring has no network details; the person answering makes the offer, so IP addresses are exchanged only after answering. Cloudflare's public STUN server is used and there is no TURN server, so some strict networks can't connect. There is no push service, so only an open app rings.
- Group calls are a full mesh of up to 6 people with no host. Members announce joining and leaving to the group; of each pair, the lower public key makes the offer.
- Usernames aren't unique or searchable. A short code (`maya.7k3f9-q2xma`) is the username plus 50 bits of PBKDF2(public key, username), so a code can't be redirected to another key. It leads to an encrypted note on the relays, renewed every 5 days, under a label derived from the full code. Someone who has the code can flood that label and block lookups; the long code still works.
- Mailboxes change weekly. The first-contact mailbox can be computed by anyone with the contact code. After a reply, a mailbox only the two people can compute is used.
- Relays can see IP addresses, connection and arrival times, and which mailboxes one connection asks for. VPN or Tor hides the IP address.
- Pictures are small JPEGs sent inside encrypted messages. They make that one message larger, which relays can notice. QR scanning runs on the device.
- The phrase is encrypted on the device with a non-exportable browser key (stay signed in), a WebAuthn PRF secret (fingerprint or face), or PBKDF2 (password). Staying signed in relies on the device's own lock.
- No forward secrecy: someone who obtains a recovery phrase can read messages still held by relays. Relays may ignore the 30 day expiry. Not independently audited.
