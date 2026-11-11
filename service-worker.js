const CACHE_NAME = 'rds-v10-4-shell';
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/modules/dashboard-ao-vivo/index.html',
  '/modules/dashboard-ao-vivo/bridge.js',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png'
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Jamais interceptar requisições ao Supabase ou à API privada.
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  // HTML e JavaScript: rede primeiro para evitar executar uma versão antiga
  // do aplicativo depois de publicar uma correção. Cache apenas como fallback.
  const freshCode = request.mode === 'navigate' ||
    request.destination === 'script' ||
    /\.(?:html|js|css)$/.test(url.pathname);

  if (freshCode) {
    event.respondWith(
      fetch(request).then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      }).catch(async () => {
        const cached = await caches.match(request);
        return cached || (request.mode === 'navigate' ? caches.match('/index.html') : Response.error());
      })
    );
    return;
  }

  // Ícones e demais itens estáticos continuam funcionando offline.
  event.respondWith(
    caches.match(request).then(cached => cached || fetch(request).then(response => {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
      }
      return response;
    }))
  );
});
