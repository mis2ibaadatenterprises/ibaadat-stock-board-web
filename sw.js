/* Offline shell. Bumping CACHE drops the old copy on the next visit. */
const CACHE = 'stockboard-v3';
const SHELL = [
  './', './index.html', './web-bridge.js', './gate.css', './fonts.css', './data.enc',
  './manifest.webmanifest',
  './fonts/archivo-500.woff2', './fonts/archivo-600.woff2', './fonts/archivo-700.woff2',
  './fonts/plex-400.woff2', './fonts/plex-500.woff2', './fonts/plex-600.woff2',
  './vendor/xlsx.full.min.js', './vendor/jspdf.umd.min.js', './vendor/jspdf.plugin.autotable.min.js',
  './icon-192.png', './icon-512.png', './apple-touch-icon.png'
];

/* The stock data is republished daily, so it must never be served from cache
   while the network is reachable — otherwise a device keeps the snapshot it
   first installed. Everything else is immutable per release and stays
   cache-first. */
const LIVE = /\/data\.enc(\?.*)?$/;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;

  /* Only ever touch our own files. A cross-origin request — the login and
     data API on script.google.com — must go straight to the network: the
     offline fallback below would otherwise answer an API call with this
     page's HTML, which is exactly what happened the first time it was
     tried. */
  if (new URL(e.request.url).origin !== self.location.origin) return;

  if (LIVE.test(new URL(e.request.url, self.location.href).pathname)) {
    // Network first, falling back to the last good copy when offline.
    e.respondWith(
      fetch(e.request, { cache: 'no-store' }).then(res => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return res;
      }).catch(() => caches.match(e.request).then(hit => hit || Promise.reject(new Error('offline, no cached data'))))
    );
    return;
  }

  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      if (res && res.status === 200 && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    }).catch(() => (e.request.mode === 'navigate'
      ? caches.match('./index.html')
      : Promise.reject(new Error('offline')))))
  );
});
