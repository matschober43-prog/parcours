/* Offline-Betrieb: eigene Dateien zuerst aus dem Netz, damit Updates sofort ankommen, sonst aus dem Speicher. */
const V = 'parcours-42', BASE = ['./', 'style.css', 'js/detect.js', 'js/geraete.js', 'js/models.js', 'js/rally.js', 'js/photo.js', 'js/digits.js', 'js/rallyread.js', 'js/rallyfoto.js', 'js/ar.js', 'js/usdz.js', 'js/app.js', 'manifest.webmanifest', 'icon-192.png', 'hero.webp', 'vendor/fonts/tabelle.woff2', 'vendor/fonts/barlow-latin-400-normal.woff2', 'vendor/fonts/barlow-latin-600-normal.woff2', 'vendor/fonts/barlow-condensed-latin-600-normal.woff2', 'vendor/fonts/barlow-condensed-latin-700-normal.woff2', 'vendor/fonts/ziffern-a.woff2', 'vendor/fonts/ziffern-ab.woff2', 'vendor/fonts/ziffern-c.woff2', 'vendor/fonts/ziffern-cb.woff2', 'vendor/three.min.js', 'vendor/xr/xr.js', 'vendor/xr/xr-slam.js', 'vendor/xr/LICENSE', 'vendor/pdf/pdf.min.js', 'vendor/pdf/pdf.worker.min.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(BASE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('parcours-') && n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const net = () => fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(V).then(c => c.put(e.request, k)); } return r; }), old = () => caches.match(e.request, { ignoreSearch: true });
  if (u.pathname.includes('/vendor/')) { e.respondWith(old().then(r => r || net())); return; }
  e.respondWith(Promise.race([net(), new Promise((_, no) => setTimeout(no, 4000))]).catch(() => old().then(r => r || net())));
});
