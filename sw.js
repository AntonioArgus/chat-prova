// Copia offline di tutte le versioni. Una cartella vNN già pubblicata NON si modifica più: si fa la vNN+1.
// Per pubblicare una versione: nuova cartella, aggiungerla qui in VERSIONI e in versioni.json, cambiare nome a CACHE.
const CACHE = 'words-ingresso-9';
const VERSIONI = [24, 25, 26, 27, 28, 29, 30, 31, 33];
const FILE = ['index.html', 'aggiorna.js', 'versioni.json', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png', 'words.txt']
  .concat(...VERSIONI.map(v => ['index.html', 'style.css', 'app.js', 'engine.js', 'words.js'].map(f => 'v' + v + '/' + f)));
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILE.map(f => fetch(f, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error(f); return c.put(f, r); })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {      // niente ricariche a sorpresa delle pagine aperte
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('words-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // il pad Lumen: sempre dalla rete
  const fisso = /\/v\d+\/|\/words\.txt$/.test(u.pathname);                  // le versioni non cambiano: prima la copia
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), copia = () => cache.match(e.request, { ignoreSearch: true });
    if (fisso) { const c = await copia(); if (c) return c; }
    try {
      const ctrl = new AbortController(), t = fisso ? 0 : setTimeout(() => ctrl.abort(), 2500);
      const r = await fetch(e.request, { cache: 'no-store', signal: ctrl.signal }); clearTimeout(t);
      if (r.ok) cache.put(e.request, r.clone());
      return r;
    } catch (_) {
      return (await copia()) || (e.request.mode === 'navigate' && await cache.match('index.html')) || Response.error();
    }
  })());
});
