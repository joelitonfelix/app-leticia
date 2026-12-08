/* Study Rats: funcionamento como aplicativo (PWA). */
const CACHE = 'study-rats-v16';
const BASE = ['/', '/app.css', '/app.js', '/manifest.webmanifest', '/icones/icone-192.png', '/icones/icone.svg', '/fontes/outfit-300.woff2', '/fontes/outfit-400.woff2', '/fontes/outfit-500.woff2', '/fontes/outfit-600.woff2'];

self.addEventListener('install', (ev) => {
  ev.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// Os arquivos do app vêm sempre da internet (para pegar atualizações); a cópia guardada só entra se a
// internet falhar. Os dados e as fotos (/api) nunca são guardados aqui.
self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname === '/healthz') return;
  ev.respondWith(
    fetch(req).then((res) => {
      if (res.ok && res.type === 'basic') {
        const copia = res.clone();
        caches.open(CACHE).then((c) => c.put(req.mode === 'navigate' ? '/' : req, copia));
      }
      return res;
    }).catch(() => caches.match(req.mode === 'navigate' ? '/' : req).then((r) => r || Response.error())),
  );
});
