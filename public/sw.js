const CACHE_NAME = 'terrafield-shell-v1';
const SHELL_ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/logo.svg',
  '/icons/icon-48.png',
  '/icons/icon-96.png',
  '/icons/icon-192.png',
  '/icons/icon-256.png',
  '/icons/icon-384.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

function isPrivatePath(pathname) {
  return pathname.startsWith('/api/') || pathname.startsWith('/_next/data/');
}

function isStaticAsset(pathname, destination) {
  return pathname.startsWith('/_next/static/') || pathname.startsWith('/icons/') ||
    pathname === '/logo.svg' || pathname === '/manifest.webmanifest' ||
    destination === 'font' || destination === 'image';
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Private API and RSC payloads are never cached, including offline fallbacks.
  if (isPrivatePath(url.pathname)) {
    if (request.mode === 'navigate') return;
    event.respondWith(fetch(request).catch(() => new Response(JSON.stringify({
      error: { code: 'OFFLINE', message: 'Live data is unavailable while offline.' },
    }), { status: 503, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })));
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(async (response) => {
      if (response.ok && response.headers.get('content-type')?.includes('text/html')) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put('/', response.clone());
      }
      return response;
    }).catch(async () => (await caches.match('/')) || new Response('Offline shell unavailable', { status: 503 })));
    return;
  }

  if (isStaticAsset(url.pathname, request.destination)) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return response;
    })));
  }
});
