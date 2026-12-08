/* Offline shell. Bumping CACHE drops the old copy on the next visit. */
const CACHE = 'stockboard-v1';
const SHELL = [
  './', './index.html', './web-bridge.js', './gate.css', './fonts.css', './data.enc',
  './manifest.webmanifest',
  './fonts/archivo-500.woff2', './fonts/archivo-600.woff2', './fonts/archivo-700.woff2',
  './fonts/plex-400.woff2', './fonts/plex-500.woff2', './fonts/plex-600.woff2',
  './vendor/xlsx.full.min.js', './vendor/jspdf.umd.min.js', './vendor/jspdf.plugin.autotable.min.js',
  './icon-192.png', './icon-512.png', './apple-touch-icon.png'
];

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
  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      if (res && res.status === 200 && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match('./index.html')))
  );
});
