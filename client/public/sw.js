/* Woods Clinic service worker: installable app (PWA), offline pages and push notifications. */
const VERSION = 'wc-v1';
const STATIC = `${VERSION}-static`;
const PAGES = `${VERSION}-pages`;
const PRECACHE = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/images/logo.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(PAGES).then((c) => c.addAll(PRECACHE)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// Only these are cached. API calls, the admin's live data and Vite's dev files always go to the network.
const isStatic = (url) => /^\/(assets|images|icons)\//.test(url.pathname) || url.pathname === '/manifest.webmanifest' || url.pathname === '/favicon.svg';

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  // Pages: network first (always fresh), saved copy when offline.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(request);
        if (res.ok && !url.pathname.startsWith('/admin') && !url.pathname.startsWith('/staff')) {
          const copy = res.clone();
          caches.open(PAGES).then((c) => c.put(request, copy));
        }
        return res;
      } catch {
        return (await caches.match(request)) || (await caches.match('/')) || new Response('You are offline.', { status: 503, headers: { 'Content-Type': 'text/plain' } });
      }
    })());
    return;
  }

  // Built files and images: cache first (file names change when the content changes).
  if (isStatic(url)) {
    event.respondWith((async () => {
      const hit = await caches.match(request);
      if (hit) return hit;
      const res = await fetch(request);
      if (res.ok) { const copy = res.clone(); caches.open(STATIC).then((c) => c.put(request, copy)); }
      return res;
    })());
  }
});

// ---- Push notifications (new bookings etc.), shown even when the site is closed
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: 'Woods Clinic', body: event.data && event.data.text() }; }
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // An admin tab is open and in front: it already showed the alert with sound.
    const focusedAdmin = wins.some((w) => w.focused && new URL(w.url).pathname.startsWith('/admin'));
    if (focusedAdmin && data.type !== 'test') return;
    await self.registration.showNotification(data.title || 'Woods Clinic', {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      tag: data.tag || 'wc',
      renotify: true,
      requireInteraction: data.type === 'booking',
      vibrate: [120, 60, 120],
      data: { url: data.url || '/admin' }
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/admin', self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const admin = wins.find((w) => new URL(w.url).pathname.startsWith('/admin'));
    if (admin) { await admin.focus(); return admin.navigate(target).catch(() => {}); }
    return self.clients.openWindow(target);
  })());
});
