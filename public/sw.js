// Yalnız internet yokken gösterilen sayfayı saklar. Ödev, fotoğraf ve hesap bilgisi
// telefonda saklanmaz; site her açılışta en güncel haliyle sunucudan gelir.
const CACHE = 'cevrimdisi-1';
const OFFLINE = '/offline.html';
const FILES = [OFFLINE, '/dersi-logo.png', '/fonts/roboto-400.ttf', '/fonts/rubik-600.ttf'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)));
    // Sayfa isteği, bu dosyanın uyanmasını beklemeden yola çıksın
    await self.registration.navigationPreload?.enable();
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        return (await event.preloadResponse) || (await fetch(request));
      } catch {
        return (await caches.match(OFFLINE)) || Response.error();
      }
    })());
    return;
  }

  const url = new URL(request.url);
  if (url.origin === self.location.origin && FILES.includes(url.pathname)) {
    event.respondWith(fetch(request).catch(async () => (await caches.match(url.pathname)) || Response.error()));
  }
});
