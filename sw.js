// Rystic Archive: Offline-Modus
// App-Seite: erst Internet (damit Updates sofort ankommen), ohne Internet die gespeicherte Version.
// Kartenbilder, Symbole und Texterkennung: aus dem Speicher, sonst laden und merken.
const APP = 'ra-app-v3', IMG = 'ra-img-v1', LIB = 'ra-lib-v1', MAX_IMG = 3000;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(['./', 'index.html', 'manifest.webmanifest', 'icon-192.png']).catch(() => {})));
  self.skipWaiting();
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function trim(name, max) {
  const c = await caches.open(name), k = await c.keys();
  for (let i = 0; i < k.length - max; i++) await c.delete(k[i]);
}

async function cacheFirst(req, name) {
  const c = await caches.open(name), hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') { c.put(req, r.clone()); if (name === IMG && Math.random() < 0.02) trim(IMG, MAX_IMG); }
  return r;
}

async function networkFirst(req) {
  const c = await caches.open(APP);
  try {
    // höchstens 4 s aufs Netz warten, dann die gespeicherte Version zeigen (kein weißer Bildschirm bei schlechtem Netz)
    const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; });
    const cached = await c.match(req);
    if (!cached) return await net;
    return await Promise.race([net, new Promise(res => setTimeout(() => res(cached), 4000))]);
  } catch (e) {
    return (await c.match(req)) || (await c.match('index.html')) || (await c.match('./')) || Response.error();
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin) return e.respondWith(networkFirst(req));
  if (/(^|\.)cards\.scryfall\.io$|^svgs\.scryfall\.io$/.test(u.hostname)) return e.respondWith(cacheFirst(req, IMG));
  // Texterkennung (jsDelivr) nicht anfassen: die speichert ihre Daten selbst
  if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return e.respondWith(cacheFirst(req, LIB));
});
