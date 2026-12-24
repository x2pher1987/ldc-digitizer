/* Keeps the app usable without internet. Pages come from the network first; the large OCR files are kept once fetched.
   Raise V when anything in /ocr/ or /vendor/ changes. */
const V = 'ldc-2', SHELL = ['/', '/css/base.css', '/css/modes.css', '/js/engine.js', '/js/settle.js', '/js/samples.js', '/js/read.js', '/js/site.js', '/js/store.js', '/js/ui.js', '/js/modes-a.js', '/js/modes-b.js', '/js/modes-c.js', '/js/modes-d.js', '/js/app.js', '/vendor/preact-htm.js', '/icon.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil((async () => {
  const old = (await caches.keys()).filter(k => k !== V && /workbox|^ldc-/.test(k)), first = old.some(k => /workbox/.test(k)); await Promise.all(old.map(k => caches.delete(k))); await self.clients.claim();
  if (first) for (const w of await self.clients.matchAll({ type: 'window' })) w.navigate(w.url).catch(() => {}); // the first version was open: show this one
})()); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.startsWith('/.netlify/')) return;
  const keep = r => { if (r.ok && r.type === 'basic') { const c = r.clone(); e.waitUntil(caches.open(V).then(k => k.put(u.pathname, c)).catch(() => {})); } return r; };
  if (/^\/(ocr|vendor)\//.test(u.pathname)) e.respondWith(caches.match(u.pathname).then(r => r || fetch(e.request).then(keep)));
  else e.respondWith(fetch(e.request).then(keep).catch(() => caches.match(u.pathname).then(r => r || (e.request.mode === 'navigate' ? caches.match('/') : Response.error()))));
});
