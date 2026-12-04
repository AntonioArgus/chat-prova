// Salva la pagina sul telefono, così funziona anche senza internet.
// Quando cambi un file, cambia anche il numero della versione qui sotto.
const VERSIONE = 'words-v13';
const FILE = ['./', 'index.html', 'style.css', 'app.js', 'engine.js', 'words.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSIONE).then(c => c.addAll(FILE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== VERSIONE).map(n => caches.delete(n)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => { e.respondWith(caches.match(e.request).then(r => r || fetch(e.request))); });
