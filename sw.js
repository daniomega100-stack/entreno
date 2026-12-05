const CACHE = 'omegafit-v6';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'data.js', 'diet.js', 'dieta.js', 'rutinas.js', 'version.json', 'manifest.webmanifest', 'icons/omega-180.png', 'icons/omega-192.png', 'icons/omega-512.png', 'icons/logo-160.png', 'icons/nombre.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// Red primero (para recibir actualizaciones) y caché si no hay cobertura
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-store' }).then(r => { const c = r.clone(); caches.open(CACHE).then(cc => cc.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
