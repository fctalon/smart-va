/* Smart VA service worker: keeps the app itself on the device so it opens with weak or no signal.
   It never stores case data. Cases stay in the app's own storage, as before.
   Calls to other sites (AI, Europe PMC, Google Sheet sync) go straight to the internet, untouched. */
const VERSION = 'smartva-3.1-pwa-2';
const SHELL = ['./', './index.html', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-64.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // leave other sites alone

  if (req.mode === 'navigate') {
    // Try the newest version first, but don't wait more than 4 seconds on a weak signal.
    e.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const cached = await cache.match('./index.html');
      const net = fetch(req).then(res => {
        if (res && res.ok) cache.put('./index.html', res.clone());
        return res;
      });
      if (!cached) return net;
      const timeout = new Promise(r => setTimeout(() => r(null), 4000));
      try { return (await Promise.race([net, timeout])) || cached; }
      catch (_) { return cached; }
    })());
    return;
  }

  // App files: from the device first, refreshed in the background.
  e.respondWith(caches.open(VERSION).then(async cache => {
    const cached = await cache.match(req, { ignoreSearch: true });
    const net = fetch(req).then(res => { if (res && res.ok) cache.put(req, res.clone()); return res; })
      .catch(() => cached);
    return cached || net;
  }));
});
