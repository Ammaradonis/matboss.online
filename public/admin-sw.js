// MatBoss Admin service worker (scope /admin): shows the booking and payment
// alerts the server pushes, and opens the admin app when one is tapped.

const OFFLINE_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>MatBoss Admin</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0a0a0a;color:#e5e5e5;
font:16px system-ui,sans-serif;text-align:center;padding:24px}h1{color:#dc2626;font-size:22px}</style></head>
<body><div><h1>You're offline</h1><p>Alerts still arrive. Reconnect to open the dashboard.</p></div></body></html>`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE_PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }),
    ),
  );
});

self.addEventListener('push', (event) => {
  let alert = {};
  try {
    alert = event.data ? event.data.json() : {};
  } catch {
    alert = { body: event.data ? event.data.text() : '' };
  }

  const shown = self.registration.showNotification(alert.title || 'MatBoss Admin', {
    body: alert.body || '',
    tag: alert.tag,
    icon: '/admin-icon-192.png',
    badge: '/admin-badge-96.png',
    vibrate: [200, 100, 200],
    timestamp: alert.sentAt ? Date.parse(alert.sentAt) : Date.now(),
    data: { url: alert.url || '/admin' },
  });
  // Let an open dashboard refresh its alert log.
  const told = self.clients
    .matchAll({ type: 'window' })
    .then((windows) => windows.forEach((client) => client.postMessage({ type: 'admin-alert', alert })));

  event.waitUntil(Promise.all([shown, told]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/admin', self.location.origin);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => new URL(client.url).pathname.startsWith('/admin'));
      return open ? open.focus() : self.clients.openWindow(target.href);
    }),
  );
});
