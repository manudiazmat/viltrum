// Turns the web export (dist-github/) into docs/, ready for GitHub Pages and
// for "Añadir a pantalla de inicio" on iPhone: icon, manifest, full screen,
// offline cache (service worker) and deep links that survive a reload (404.html).
//
// Usage: VILTRUM_BASE_URL=/viltrum npx expo export --platform web --output-dir dist-github
//        node scripts/make-github-pages.mjs /viltrum
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = new URL('..', import.meta.url).pathname;
const src = path.join(root, 'dist-github');
const out = path.join(root, 'docs'); // GitHub Pages: rama main, carpeta /docs
const base = (process.argv[2] || process.env.VILTRUM_BASE_URL || '/viltrum').replace(/\/$/, '');

if (!fs.existsSync(src)) throw new Error('Falta dist-github/: ejecuta primero el export web.');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(src, out, { recursive: true });
fs.rmSync(path.join(out, 'metadata.json'), { force: true });
// No folder may start with "_" (GitHub Pages' Jekyll would hide it): _expo → app.
fs.renameSync(path.join(out, '_expo'), path.join(out, 'app'));
// Jekyll also hides node_modules: assets/node_modules → assets/nm.
if (fs.existsSync(path.join(out, 'assets/node_modules'))) fs.renameSync(path.join(out, 'assets/node_modules'), path.join(out, 'assets/nm'));
const fixRefs = (f) => fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replaceAll(`${base}/_expo/`, `${base}/app/`).replaceAll(`${base}/assets/node_modules/`, `${base}/assets/nm/`));
fixRefs(path.join(out, 'index.html'));
for (const f of fs.readdirSync(path.join(out, 'app/static/js/web'))) fixRefs(path.join(out, 'app/static/js/web', f));
for (const d of ['app/static/css']) if (fs.existsSync(path.join(out, d))) for (const f of fs.readdirSync(path.join(out, d))) fixRefs(path.join(out, d, f));

// Icons and manifest.
for (const f of ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'favicon-32.png', 'favicon-32-dark.png']) fs.copyFileSync(path.join(root, 'assets/brand/web', f), path.join(out, f));
fs.writeFileSync(
  path.join(out, 'manifest.webmanifest'),
  JSON.stringify(
    {
      name: 'VILTRUM',
      short_name: 'VILTRUM',
      lang: 'es',
      start_url: `${base}/`,
      scope: `${base}/`,
      display: 'standalone',
      orientation: 'portrait',
      background_color: '#F4F4F5',
      theme_color: '#F4F4F5',
      icons: [
        { src: `${base}/icon-192.png`, sizes: '192x192', type: 'image/png' },
        { src: `${base}/icon-512.png`, sizes: '512x512', type: 'image/png' },
      ],
    },
    null,
    2,
  ),
);
fs.writeFileSync(path.join(out, '.nojekyll'), ''); // GitHub Pages must serve the _expo folder

// index.html: Spanish, full screen on the home screen, icon, manifest, offline cache.
let html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
html = html.replace('<html lang="en">', '<html lang="es">');
html = html.replace('content="width=device-width, initial-scale=1, shrink-to-fit=no"', 'content="width=device-width, initial-scale=1, viewport-fit=cover"');
html = html.replace(/<link rel="icon"[^>]*\/?>/, '');
html = html.replace(
  '</head>',
  `  <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="VILTRUM" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />
    <meta name="theme-color" content="#F4F4F5" />
    <meta name="format-detection" content="telephone=no" />
    <link rel="manifest" href="${base}/manifest.webmanifest" />
    <link rel="apple-touch-icon" href="${base}/apple-touch-icon.png" />
    <link rel="icon" type="image/png" href="${base}/favicon-32.png" />
    <link rel="icon" type="image/png" media="(prefers-color-scheme: dark)" href="${base}/favicon-32-dark.png" />
    <style>*{scrollbar-width:none;-webkit-tap-highlight-color:transparent}*::-webkit-scrollbar{width:0;height:0}html,body{background:#F4F4F5;overscroll-behavior:none}</style>
    <script>if ('serviceWorker' in navigator) addEventListener('load', function () { navigator.serviceWorker.register('${base}/sw.js', { scope: '${base}/' }); });</script>
  </head>`,
);
fs.writeFileSync(path.join(out, 'index.html'), html);
fs.writeFileSync(path.join(out, '404.html'), html); // a reload on /viltrum/train/... still opens the app

// Service worker: precache every file of this build; the app then opens without connection.
const files = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (!['404.html', '.nojekyll', 'sw.js'].includes(e.name)) files.push(p);
  }
};
walk(out);
const hash = crypto.createHash('sha256');
for (const f of files.sort()) hash.update(fs.readFileSync(f));
const version = hash.digest('hex').slice(0, 12);
const urls = files.map((f) => `${base}/${path.relative(out, f).split(path.sep).join('/')}`).map((u) => (u.endsWith('/index.html') ? u.replace(/index\.html$/, '') : u));
fs.writeFileSync(
  path.join(out, 'sw.js'),
  `// VILTRUM offline cache, build ${version}
const CACHE = 'viltrum-${version}';
const FILES = ${JSON.stringify(urls)};
const INDEX = '${base}/';
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('viltrum-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // map tiles go straight to the network
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match(INDEX)));
    return;
  }
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
});
`,
);
console.log(`docs/ listo · base ${base}/ · ${files.length} archivos · caché ${version}`);
