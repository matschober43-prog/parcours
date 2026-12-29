/* Offline-Betrieb: eigene Dateien zuerst aus dem Netz, damit Updates sofort ankommen, sonst aus dem Speicher. */
const V = 'parcours-45', BASE = ['./', 'style.css', 'js/detect.js', 'js/geraete.js', 'js/models.js', 'js/rally.js', 'js/photo.js', 'js/digits.js', 'js/rallyread.js', 'js/rallyfoto.js', 'js/helfer.js', 'js/kern.js', 'js/ar.js', 'js/usdz.js', 'js/app.js', 'manifest.webmanifest', 'icon-192.png', 'hero.webp', 'vendor/fonts/tabelle.woff2', 'vendor/fonts/barlow-latin-400-normal.woff2', 'vendor/fonts/barlow-latin-600-normal.woff2', 'vendor/fonts/barlow-condensed-latin-600-normal.woff2', 'vendor/fonts/barlow-condensed-latin-700-normal.woff2', 'vendor/fonts/ziffern-a.woff2', 'vendor/fonts/ziffern-ab.woff2', 'vendor/fonts/ziffern-c.woff2', 'vendor/fonts/ziffern-cb.woff2', 'vendor/three.min.js', 'vendor/xr/xr.js', 'vendor/xr/xr-slam.js', 'vendor/xr/LICENSE', 'vendor/pdf/pdf.min.js', 'vendor/pdf/pdf.worker.min.js'];
// Eigene Dateien tragen die Fassung in der Adresse (?v=): So passen index.html und Skripte immer zusammen, auch bei schlechtem Empfang.
// Fremde Bausteine unter vendor/ ändern sich nicht und bleiben über Fassungen hinweg liegen, damit ein Update nur wenig lädt.
const VEN = 'parcours-vendor-1', Q = '?v=' + V.slice(9), own = BASE.filter(u => !u.startsWith('vendor/')).map(u => /^(js\/|style)/.test(u) ? u + Q : u), fremd = BASE.filter(u => u.startsWith('vendor/'));
async function add(name, u) { const c = await caches.open(name); if (name === VEN) { if (await c.match(u)) return; const o = await caches.match(u); if (o) return c.put(u, o); } const r = await fetch(new Request(u, name === VEN ? {} : { cache: 'reload' })); if (!r.ok) throw new Error(u); return c.put(u, r); }
self.addEventListener('install', e => { e.waitUntil(Promise.all([...own.map(u => add(V, u)), ...fremd.map(u => add(VEN, u))]).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('parcours-') && n !== V && n !== VEN).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const ven = u.pathname.includes('/vendor/'), net = () => fetch(e.request).then(r => { if (r.ok && r.status === 200) { const k = r.clone(); caches.open(ven ? VEN : V).then(c => c.put(e.request, k)); } return r; }), old = () => caches.match(e.request, { ignoreSearch: true });
  if (ven) { e.respondWith(old().then(r => r || net())); return; }
  if (u.searchParams.has('v')) { e.respondWith(caches.match(e.request).then(r => r || net().catch(() => old().then(o => o || Response.error())))); return; }
  e.respondWith(Promise.race([net(), new Promise((_, no) => setTimeout(no, 4000))]).catch(() => old().then(r => r || net())));
});
