// 온라인이면 최신 파일, 오프라인이면 저장해 둔 파일
const CACHE = 'seq-puzzle-v14';
const FILES = ['./', 'index.html', 'style.css', 'sets.js', 'engine.js', 'art.js', 'sound.js', 'app.js', 'jua.woff2', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-mask-512.png', 'privacy.html', 'support.html'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('seq-puzzle-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
