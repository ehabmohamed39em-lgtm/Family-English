/* Family English service worker.
 * - Scoped to its own folder, so it works under a GitHub Pages project path (/<repo>/).
 * - Caches only the app shell (code + starter files). It NEVER touches IndexedDB,
 *   so profiles and progress survive every update.
 * - A new version waits until the learner taps "Update now" in the app.
 *
 * When you change any shell file: bump VERSION here AND APP_VERSION in js/config.js,
 * then run `python3 tools/check.py`.
 */
const VERSION = '0.2.0';
const PREFIX = 'fe-';
const SHELL_CACHE = `${PREFIX}shell-${VERSION}`;

// Paths are relative to this file's folder (the scope).
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/config.js',
  'js/i18n.js',
  'js/db.js',
  'js/prefs.js',
  'js/ui.js',
  'js/profiles.js',
  'js/backup.js',
  'js/pwa.js',
  'js/srs.js',
  'js/rules.js',
  'js/gamify.js',
  'js/review.js',
  'js/content.js',
  'js/views/profiles.js',
  'js/views/home.js',
  'js/views/settings.js',
  'js/views/device.js',
  'js/views/review.js',
  'js/views/fun.js',
  'content/starter/a1-starter-01.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];

const abs = (p) => new URL(p, self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    // cache: 'reload' skips the HTTP cache so we store fresh copies of this version.
    await cache.addAll(SHELL.map((p) => new Request(abs(p), { cache: 'reload' })));
  })());
  // No skipWaiting() here: updates wait for the learner's tap (see message handler).
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    // Only old *shell* caches are removed. Future media/content caches the learner
    // chose to keep offline (fe-media-*, fe-content-*) are left alone.
    await Promise.all(
      names
        .filter((n) => n.startsWith(`${PREFIX}shell-`) && n !== SHELL_CACHE)
        .map((n) => caches.delete(n)),
    );
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const msg = event.data || {};
  if (msg.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (msg.type === 'GET_INFO' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({
      version: VERSION,
      shellCache: SHELL_CACHE,
      shell: SHELL.map(abs),
    });
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // never handle other sites
  if (!url.href.startsWith(self.registration.scope)) return;

  // Page loads: serve the cached app shell first so the app opens in airplane mode.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(SHELL_CACHE);
      const shell = await cache.match(abs('index.html'));
      if (shell) return shell;
      try {
        return await fetch(req);
      } catch {
        return new Response(
          'Offline and not downloaded yet. Open the app once while online.\n' +
          'مفيش إنترنت والبرنامج لسه متنزلش. افتحه مرة وإنت متصل.',
          { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
        );
      }
    })());
    return;
  }

  // Everything else: cache first, then network.
  event.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) return cached;
    return fetch(req);
  })());
});
