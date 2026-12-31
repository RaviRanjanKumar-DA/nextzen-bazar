// Shows alerts while the site is closed. It never touches page loads or caching.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  const m = e.data ? e.data.json() : {};
  e.waitUntil(
    Promise.all([
      self.registration.showNotification(m.title || 'NextZen Bazar', {
        icon: '/icon.png',
        tag: m.id,
        vibrate: [200, 100, 200],
        data: { path: m.path },
      }),
      // Open pages refresh their bell at once.
      self.clients
        .matchAll({ type: 'window' })
        .then((pages) => pages.forEach((p) => p.postMessage('alert'))),
    ]),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  // Always a page of this site, whatever the message says.
  const url = new URL(e.notification.data.path || '/alerts', self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((pages) => {
      const same = pages.find((p) => new URL(p.url).pathname === url.pathname);
      return same ? same.focus() : self.clients.openWindow(url.href);
    }),
  );
});
