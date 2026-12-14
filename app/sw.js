// Service worker: guarda la app para que funcione sin internet.
// Las APIs (USDA, Open Food Facts, GitHub) siempre van a la red.
const VERSION = 'nut-v0.3.7'; // subir en cada versión para que los teléfonos tomen los cambios
const SHELL = [
  './',
  'css/app.css',
  'data/alimentos_ar_v0.json',
  'data/met_v0.json',
  'data/plan_comidas_v0.json',
  'data/referencias.json',
  'data/rutina_v1.json',
  'data/suplementos_v0.json',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon.svg',
  'index.html',
  'js/alimentos.js',
  'js/app.js',
  'js/calc.js',
  'js/criticos.js',
  'js/crypto.js',
  'js/ctx.js',
  'js/energia.js',
  'js/forms.js',
  'js/menu-ui.js',
  'js/menu.js',
  'js/nutrientes.js',
  'js/plan-comidas.js',
  'js/referencias.js',
  'js/rutina.js',
  'js/store.js',
  'js/suplementos.js',
  'js/sync.js',
  'js/ui.js',
  'js/util.js',
  'js/views.js',
  'manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Red primero (para recibir actualizaciones), caché si no hay conexión
  e.respondWith(fetch(new Request(e.request, { cache: 'no-cache' })).then((r) => { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request).then((r) => r || caches.match('index.html'))));
});
