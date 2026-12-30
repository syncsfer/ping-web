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
- Messages are Nostr kind 1059 events signed by a one-time key. Content is AES-256-GCM, padded to at least 2 KB. The key is HKDF-SHA256 over both a secp256k1 ECDH secret and an ML-KEM-768 secret, so an attacker has to break both. The sender and their wallet signature are inside.
- The ML-KEM key pair comes from the seed, not the wallet key, and is the same on all of someone's devices. Its public half is published on the relays every 5 days as a "key card" signed by the wallet, under a label and key derived from the contact code. Once seen it is kept, so it can't later be taken away. If no card is found, a message is sent with the classical lock only; the contact's details say which applies. Relays that all withhold a card from the start can cause that.
- Not post-quantum: wallet signatures, mailbox labels (derived from static ECDH), the call data channel (camera on or off), calls with browsers that lack `RTCRtpScriptTransform` and messages to versions without a key card, including extension 1.7.0. Ordinary messages have no forward secrecy (secret chats do): someone who gets the 12 words can read messages still on relays.
- Rooms are groups whose random salt carries an end time (`roomEnd` in `crypto.js`). The group id is a hash of the creator and the salt, so the time can't be changed by anyone, and older versions see an ordinary group. Each app erases a room when it ends; the admin can end it early with a signed `end`.
- Named links (`src/app/links.js`) are the contact code plus `&k=` (random key) and `&x=` (end time). The newcomer's app returns the key as `via` in its first messages; the owner's app admits, asks or answers `shut`. Enforcement is on the owner's device: the address in the link still allows an ordinary request. `src/app/connect.js` draws the printable codes.
- Aliases and temporary identities (`src/app/identities.js`) each run a separate `Chat`, with their own keys, database and relay connections. An alias's words are HKDF-SHA256 of the main seed and a random tag; the list of tags syncs in messages to yourself. A temporary identity's words are random, stay on the device and are erased at the end time, which contacts see as `x` in its profile. Neither gets a push token: it is per device, so it would link them. They do share an IP address and connect at the same time.
- A guest is an ordinary wallet whose 12 words haven't been shown yet. It is marked as a guest inside encrypted messages; that mark is self-reported.
- Groups have one admin, at first the creator. Each copy of a group carries the admin's signature over its version, name and members, plus the chain of handovers, so members can check every change without a server. Join links hold a secret derived from the admin's key; the admin's app must be open to let people in. Removing someone or a departure cancels old links.
- Read receipts and group changes use a second set of weekly mailboxes, so the extension's worker, which can't decrypt, only counts messages. A receipt says how far one author's messages have been read and goes only to that author. Turning receipts off is mutual.
- Alerts are created on the device while the app or the extension's worker is running. Alerts for a closed web app are opt-in Web Push (`src/app/push.js`): each device makes its own VAPID key and hands it, with its push address, to contacts inside encrypted messages. Senders sign and encrypt the alert; `api/wake.js` only forwards it, because push services refuse browsers. It needs no settings, stores nothing and accepts only known push hosts.
- Shared plans (`src/app/boards.js`, screens in `src/app/plans.js`) are entries whose fields are last-writer-wins registers. Changes go out as quiet messages; a card in the chat is an ordinary message that names its entry, so older versions show its text. Changes from people not yet known to be members wait. Members resend only their own changes to newcomers, because nobody could verify anyone else's. Money is in whole minor units. Event reminders fire in every running app, which also wakes the others with a push (`k: 'r'` and an id for showing it once).
- Backups (`src/app/backup.js`) are lists of AES-GCM parts bound to their position, under a key derived from the wallet. Restoring only adds what's missing.
- Reactions and edits are separate signed messages that name their target. Ones that arrive first wait for it.
- Quick login (web only): a synced passkey's WebAuthn PRF secret derives a mailbox label and an AES key. The 12 words are stored there encrypted, renewed every 5 days. Access to the passkey is access to the account.
- Deleting for everyone is a request sent through the quiet mailboxes. An app removes only messages signed by the same sender, and remembers the deletion in case the message arrives later. Encrypted copies stay on relays until they expire.
- Voice and video calls (web only) are direct WebRTC. Every call negotiates a video track, so cameras can be toggled without new setup messages; a data channel says when they are on. Codecs are trimmed so setup messages fit the standard size. Setup messages are ordinary signed messages in the quiet mailboxes. A ring has no network details; the person answering makes the offer, so IP addresses are exchanged only after answering. Cloudflare's public STUN server is used and there is no TURN server, so some strict networks can't connect. There is no push service, so only an open app rings.
- Call media is encrypted per frame in a worker (`src/app/media.js`) with AES-256-GCM, inside DTLS-SRTP. Keys come from a fresh ML-KEM-768 exchange per connection, carried in the offer and answer messages, and are never stored, so these calls do have forward secrecy. Setup messages announce support with `q`; an offer with a key must get an answer with one. VP8 only, because browsers parse H.264 while packetizing.
- Files (`src/app/files.js`) are locked with a random key, cut into padded 23,000-byte pieces and stored as events on up to three relays, about 7 a second each. Relays that refuse or limit are left alone for a minute. `relay.damus.io` is strict about rate, so files avoid it. Relays can count the pieces. The limit is 20 MB; above about 5 MB each piece goes to two relays instead of three.
- Secret chats (`src/app/secret.js`) are between two devices. A fresh secp256k1 and ML-KEM-768 exchange seeds one hash chain per direction; each message key is deleted after use, and keys for messages still on their way are kept up to 33 days. There is no later re-keying, so stolen device state exposes later messages until the chat ends. Nothing is copied to the owner's other devices. Of several devices that accept a request, the asker picks the first.
- Safety codes are 40 digits derived from both people's wallet and ML-KEM public keys.
- The public description is `protocol.html`.
- Group calls are a full mesh of up to 6 people with no host. Members announce joining and leaving to the group; of each pair, the lower public key makes the offer.
- Usernames aren't unique or searchable. A short code (`maya.7k3f9-q2xma`) is the username plus 50 bits of PBKDF2(public key, username), so a code can't be redirected to another key. It leads to an encrypted note on the relays, renewed every 5 days, under a label derived from the full code. Someone who has the code can flood that label and block lookups; the long code still works.
- Mailboxes change weekly. The first-contact mailbox can be computed by anyone with the contact code. After a reply, a mailbox only the two people can compute is used.
- Relays can see IP addresses, connection and arrival times, and which mailboxes one connection asks for. VPN or Tor hides the IP address.
- Pictures are small JPEGs sent inside encrypted messages. They make that one message larger, which relays can notice. QR scanning runs on the device.
- The phrase is encrypted on the device with a non-exportable browser key (stay signed in), a WebAuthn PRF secret (fingerprint or face), or PBKDF2 (password). Staying signed in relies on the device's own lock. On the web the unlocked phrase is only ever in the page's memory, so a reload asks to unlock again.
- On the device, history records are encrypted and their names are HMACs, so stored files don't show contacts.
- `test/attacks.cjs` replays the attacks found in the last internal review. There has been no independent audit.
- No forward secrecy: someone who obtains a recovery phrase can read messages still held by relays. Relays may ignore the 30 day expiry. Not independently audited.
