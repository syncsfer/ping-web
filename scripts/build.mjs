// Builds the web app into app/ and the Chrome extension into dist/ plus downloads/sendbloc-chrome.zip.
// Output in app/ and downloads/ is committed because Vercel serves this repo without a build step.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
const SITE = process.env.SITE || 'https://www.sendbloc.com';
const RELAYS = process.env.RELAYS?.split(',') || ['nos.lol', 'relay.primal.net', 'offchain.pub', 'nostr.mom', 'nostr.bitcoiner.social', 'nostr.data.haus', 'relay.ditto.pub', 'nostr-01.yakihonne.com', 'freelay.sovbit.host', 'no.str.cr', 'nostr.azzamo.net', 'airfry.utxo.one', 'relay.dreamith.to', 'relay.satlantis.io', 'relay.bnos.space'].map(h => 'wss://' + h);
// The ones that versions before spreading use (see relays.js).
const OLD = process.env.RELAYS ? process.env.OLD?.split(',') || [] : ['relay.damus.io', 'nos.lol', 'relay.primal.net', 'offchain.pub', 'nostr.mom'].map(h => 'wss://' + h);
const RELEASE = !process.env.RELAYS; // test builds stay inside dist/
const EXT = RELEASE ? 'dist/extension' : 'dist/test-extension' + (process.env.PORT || ''), WEB = RELEASE ? 'app' : `dist/test-web${process.env.PORT || ''}/app`;
// Payments with real money. Before this is true: the owner's go-ahead, and the Terms and Privacy Policy brought up to date.
const REAL_MONEY = false;
const draft = (await build({ entryPoints: ['src/app/main.js'], bundle: true, minify: true, write: false, format: 'iife', target: ['safari16.4', 'chrome116'], define: { __REAL__: String(REAL_MONEY), __VERSION__: '"@VERSION@"', __SITE__: JSON.stringify(SITE), __RELAYS__: JSON.stringify(RELAYS), __OLD__: JSON.stringify(OLD) } })).outputFiles[0].contents;
const media = fs.readFileSync('src/app/media.js');
const html = fs.readFileSync('src/app/index.html', 'utf8');
const web = `<base href="/app/">
<meta name="theme-color" content="#1a5ff0">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="SendBloc">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon-192.png">
<link rel="apple-touch-icon" href="icon-180.png">`;
const FONT = 'node_modules/@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2';
// The app knows its own version, so that it can tell when there's a newer one (see src/app/update.js).
const version = createHash('sha256').update(draft).update(media).update(fs.readFileSync('src/app/style.css')).update(html).update(web).update(fs.readFileSync(FONT)).update(fs.readFileSync('src/app/icon-192.png')).digest('hex').slice(0, 10);
const js = Buffer.from(draft).toString().replaceAll('@VERSION@', version);
function shared(dir, head) {
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(dir + '/app.js', js);
  fs.writeFileSync(dir + '/index.html', html.replace('<!--WEB-->', head));
  fs.copyFileSync('src/app/style.css', dir + '/style.css');
  fs.copyFileSync('src/app/icon-192.png', dir + '/icon-192.png');
  fs.copyFileSync(FONT, dir + '/outfit.woff2');
}
{
  shared(WEB, web); fs.writeFileSync(WEB + '/media.js', media);
  for (const n of [180, 512]) fs.copyFileSync(`src/app/icon-${n}.png`, `${WEB}/icon-${n}.png`);
  fs.writeFileSync(WEB + '/sw.js', fs.readFileSync('src/app/sw.js', 'utf8').replace('__VERSION__', version));
  fs.writeFileSync(WEB + '/manifest.webmanifest', JSON.stringify({ id: '/app/', name: 'SendBloc', short_name: 'SendBloc', description: 'Connect without giving yourself away.', start_url: '/app/', scope: '/app/', display: 'standalone', background_color: '#f5f6fc', theme_color: '#1a5ff0',
    icons: [192, 512].map(n => ({ src: `icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any maskable' })) }, null, 2));
}
shared(EXT, '');
for (const f of fs.readdirSync('extension')) {
  const b = fs.readFileSync('extension/' + f);
  fs.writeFileSync(`${EXT}/${f}`, /\.js(on)?$/.test(f) ? b.toString().replaceAll('__SITE__', SITE).replace('connect-src wss:', RELEASE ? 'connect-src wss:' : 'connect-src ws:') : b);
}
// The library for developers: the app's own code, with a folder for its history in place of a browser's storage.
{
  const SDK = RELEASE ? 'sdk' : `dist/test-sdk${process.env.PORT || ''}`; fs.mkdirSync(SDK, { recursive: true });
  const swap = { name: 'node', setup(b) { b.onResolve({ filter: /^\.\/(db|platform)\.js$/ }, a => ({ path: path.resolve('src/sdk', a.path === './db.js' ? 'store.js' : 'platform.js') }));
    b.onResolve({ filter: /^jsqr$/ }, () => ({ path: 'jsqr', namespace: 'none' })); b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({ contents: 'export default null' })); } }; // no cameras here
  const uses = ['@noble/curves', '@noble/hashes', '@noble/post-quantum', '@scure/base', '@scure/bip32', '@scure/bip39']; // their licenses ask to be included
  const { metafile } = await build({ metafile: true, entryPoints: ['src/sdk/index.js'], outfile: SDK + '/sendbloc.mjs', bundle: true, minifySyntax: true, minifyWhitespace: true, lineLimit: 160, legalComments: 'none', platform: 'node', format: 'esm', target: 'node22', plugins: [swap], inject: ['src/sdk/shim.js'],
    footer: { js: '/*\nThis file includes the following software.\n\n' + uses.map(n => n + '\n' + fs.readFileSync(`node_modules/${n}/LICENSE`, 'utf8').trim()).join('\n\n') + '\n*/' },
    banner: { js: '// SendBloc for Node 22 or later. How to use it: https://www.sendbloc.com/developers.html\n// Copyright (c) 2026 SendBloc. MIT License: https://www.sendbloc.com/sdk/LICENSE' }, define: { __SITE__: JSON.stringify(SITE), __RELAYS__: JSON.stringify(RELAYS), __OLD__: JSON.stringify(OLD), localStorage: '__localStorage', document: '__document', window: 'globalThis' } });
  for (const f of Object.keys(Object.values(metafile.outputs)[0].inputs)) if (f.startsWith('node_modules/') && !uses.some(n => f.startsWith(`node_modules/${n}/`))) throw new Error('Add the license of ' + f);
  fs.copyFileSync('src/sdk/server.js', SDK + '/sendbloc-server.mjs'); fs.copyFileSync('src/sdk/sendbloc.d.mts', SDK + '/sendbloc.d.mts');
}
if (RELEASE) {
  fs.mkdirSync('downloads', { recursive: true }); fs.rmSync('downloads/sendbloc-chrome.zip', { force: true });
  execFileSync('zip', ['-qrX', '../../downloads/sendbloc-chrome.zip', '.'], { cwd: EXT });
}
console.log('built for', SITE);
