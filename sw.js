const CACHE = 'm4l7ki-v13';
const ASSETS = ['./', './index.html', './style.css', './parse.js', './app.js', './manifest.webmanifest', './avatar.jpg', './logo.png',
  './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith('m4l7ki-') && key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

// Network-first for same-origin app files: users receive updates when online,
// while the last cached copy remains available offline.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!sameOrigin && !isFont) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request);
      if (response && (response.ok || response.type === 'opaque')) {
        cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    } catch (error) {
      const cached = await cache.match(request, { ignoreSearch: true });
      if (cached) return cached;
      if (request.mode === 'navigate') {
        return (await cache.match('./index.html')) || Response.error();
      }
      return Response.error();
    }
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
    for (const client of clients) {
      if ('focus' in client) return client.focus();
    }
    return self.clients.openWindow('./');
  }));
});

// Periodic Background Sync is best-effort only. Browser/OS decides whether
// and when it runs; the app never promises exact-time background delivery.
self.addEventListener('periodicsync', event => {
  if (event.tag !== 'm4l7ki-brief') return;
  event.waitUntil((async () => {
    const cache = await caches.open('m4l7ki-data');
    const url = new URL('brief.json', self.registration.scope);
    const response = await cache.match(url);
    if (!response) return;
    const data = await response.json();
    const now = new Date();
    const pad = value => String(value).padStart(2, '0');
    const today = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
    const current = pad(now.getHours()) + ':' + pad(now.getMinutes());
    if (!data.on || current < (data.brief || '08:00') || (data.date === today && data.shown)) return;
    const fa = value => Number(value).toLocaleString('fa-IR');
    const body = data.date === today
      ? `${fa(data.n)} کار برای امروز داری. سقف خرج امروز ${fa(data.left)} تومان.`
      : 'برنامهٔ امروزت رو ببین.';
    await self.registration.showNotification('m4l7ki', {
      body, tag: 'brief', icon: 'icon-192.png', badge: 'icon-192.png', dir: 'rtl', lang: 'fa'
    });
    data.shown = true;
    data.date = today;
    await cache.put(url, new Response(JSON.stringify(data)));
  })());
});
