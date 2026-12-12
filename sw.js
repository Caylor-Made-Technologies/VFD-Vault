// VFD Vault service worker. The app opens with no signal: every file it needs is cached on install.
// Online, it fetches fresh copies (so updates arrive) but gives up after a few seconds on a weak
// signal and uses the cached copy. The 3D view (3d/drive-scene.js) is cached the first time it loads.
// Keep VERSION in step with src/version.js (a test checks), and FILES in step with the app's files.
const VERSION = '1.4.0';
const CACHE = 'vfd-vault-' + VERSION;
const FILES = [
  './', 'app.css', 'ui/caylor-ui.css', 'manifest.webmanifest', 'favicon.ico',
  'src/app.js', 'src/version.js', 'src/store.js', 'src/config.js', 'src/license.js',
  'src/core/backup.js', 'src/core/csv.js', 'src/core/license.js', 'src/core/model.js', 'src/core/state.js', 'src/core/templates.js',
  'src/ui/art.js', 'src/ui/dom.js', 'src/ui/drive.js', 'src/ui/editor.js', 'src/ui/form.js', 'src/ui/hero.js',
  'src/ui/history.js', 'src/ui/list.js', 'src/ui/more.js', 'src/ui/records.js', 'src/ui/check.js', 'src/ui/backupfile.js', 'src/ui/reminders.js', 'src/ui/pages.js', 'src/ui/print.js', 'src/ui/samples.js', 'src/ui/fx.js', 'src/ui/unlock.js',
  'caylor-ui/vanilla/ui.js', 'caylor-ui/three/support.js', 'vendor/qrcode.mjs',
  'assets/mark.svg', 'assets/mark-print.svg',
  'icons/favicon-32.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
  'fonts/inter-latin-wght-normal.woff2', 'fonts/montserrat-latin-wght-normal.woff2', 'fonts/Inter-OFL.txt', 'fonts/Montserrat-OFL.txt',
];
const WAIT_MS = 4000;

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('vfd-vault-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // The owner's key page is never kept offline: it always loads fresh from the site.
  if (req.method !== 'GET' || url.origin !== self.location.origin || /\/admin(\.html)?(\/|$)/.test(url.pathname)) return;
  e.respondWith(respond(req));
});

async function respond(req) {
  const cache = await caches.open(CACHE);
  const network = fetch(req).then((res) => {
    // A host that redirects (Cloudflare sends index.html on to /) must not leave a redirect in the cache:
    // a browser refuses to open a page from one.
    if (res.ok && res.type === 'basic' && !res.redirected && !new URL(req.url).search) cache.put(req, res.clone());
    return res;
  });
  const cached = await cache.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await cache.match('./') : undefined);
  if (!cached) return network.catch(() => Response.error());
  // Prefer the network, but never make someone in a basement wait more than a few seconds.
  const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), WAIT_MS));
  // An error page from the host (site down, 404, 500) never replaces the saved copy.
  return Promise.race([network.then((res) => (res.ok ? res : cached)).catch(() => cached), timeout]);
}
