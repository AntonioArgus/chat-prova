// Salva la pagina sul telefono, così funziona anche senza internet.
// ORA: prima prova la rete (versione sempre fresca), se non c'è rete usa la copia salvata.
// Quando cambi un file, cambia anche il numero della versione qui sotto e in app.js.
const VERSIONE = 'words-v24';
const FILE = ['index.html?v=24', 'style.css?v=24', 'app.js?v=24', 'engine.js?v=24', 'words.js?v=24', 'words.txt?v=24', 'manifest.webmanifest?v=24', 'icon-180.png?v=24', 'icon-512.png?v=24'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSIONE).then(c => Promise.all(FILE.map(f => fetch(f, { cache: 'no-store' }).then(r => c.put(f, r))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(k => Promise.all(k.filter(n => n !== VERSIONE).map(n => caches.delete(n))))
      .then(() => self.clients.claim())
      // le pagine già aperte con la versione vecchia si ricaricano da sole
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then(lista => lista.forEach(c => { try { c.navigate(c.url); } catch (_) {} }))
  );
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSIONE);
    try {
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 2500);   // rete lenta o assente → copia salvata
      const r = await fetch(e.request, { cache: 'no-store', signal: ctrl.signal }); clearTimeout(t);
      if (r && r.ok) cache.put(e.request, r.clone());
      return r;
    } catch (_) {
      return (await cache.match(e.request)) || (await cache.match('index.html?v=24')) || Response.error();
    }
  })());
});
