// Service worker : l'appli fonctionne hors connexion.
const CACHE = 'insmv-v103';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/app.js', 'js/rules.js', 'js/store.js', 'js/table.js', 'js/scenario.js', 'js/cloud.js', 'js/config.js', 'js/mjlock.js', 'js/manuel.js', 'js/slot.js', 'js/journal.js', 'js/docstore.js', 'js/adm.js', 'js/messages.js', 'js/notif.js', 'js/recompenses.js', 'js/data/superieurs.js', 'js/data/descriptions.js', 'js/data/maj2026.js', 'js/data/pouvoirs.js', 'js/data/bestiaire.js', 'js/data/pnjrapides.js', 'js/data/scenarios-livres.js', 'js/data/hierarchie.js', 'js/data/tables-mj.js', 'js/data/caracs.js', 'js/data/talents.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon-64.png',
  'img/accueil.webp', 'img/ange.webp', 'img/demon.webp',
];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const cacheable = url.origin === location.origin || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'
    || (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/'));
  if (!cacheable) return;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const same = url.origin === location.origin;
    const cached = await cache.match(e.request, { ignoreSearch: same });
    const fallback = cached || (e.request.mode === 'navigate' ? await cache.match('index.html') : undefined);
    const req = same && e.request.mode !== 'navigate' ? new Request(e.request, { cache: 'no-cache' }) : e.request;
    const network = fetch(req).then((res) => { if (res.ok || res.type === 'opaque') cache.put(e.request, res.clone()); return res; });
    if (!same && cached) return cached;
    if (!fallback) return network;
    const timeout = new Promise((resolve) => setTimeout(() => resolve(fallback), 3000));
    return Promise.race([network.catch(() => fallback), timeout]);
  }));
});
// Notification du système touchée (notif.js) : l'appli revient devant et ouvre le bon échange
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async (l) => {
    const c = l[0]; if (!c) return self.clients.openWindow('./');
    await c.focus(); c.postMessage({ notif: e.notification.data });
  }));
});
