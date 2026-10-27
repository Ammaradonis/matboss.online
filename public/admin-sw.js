// MatBoss Admin service worker (scope /admin): shows the alerts the server
// pushes, opens the alert in the admin app when one is tapped, and offers
// "Acknowledge" (stops a critical alert repeating) and "Open source" buttons.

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

  const actions = [];
  if (alert.id && alert.token) actions.push({ action: 'ack', title: 'Acknowledge' });
  const source = typeof alert.source === 'string' && /^https?:\/\//i.test(alert.source) ? alert.source : null;
  if (source) actions.push({ action: 'source', title: 'Open source' });

  const shown = self.registration.showNotification(alert.title || 'MatBoss Admin', {
    body: alert.body || '',
    tag: alert.tag,
    renotify: Boolean(alert.tag && alert.renotify),
    requireInteraction: Boolean(alert.requireInteraction),
    icon: '/admin-icon-192.png',
    badge: '/admin-badge-96.png',
    vibrate: alert.severity === 'critical' ? [300, 100, 300, 100, 300] : [200, 100, 200],
    timestamp: alert.sentAt ? Date.parse(alert.sentAt) : Date.now(),
    actions,
    data: { url: alert.url || '/admin', source, id: alert.id || null, token: alert.token || null },
  });
  // A dot on the app icon until the app is opened and shows the real count.
  const badged = self.navigator.setAppBadge ? self.navigator.setAppBadge().catch(() => {}) : Promise.resolve();
  // Let an open dashboard refresh its alert log.
  const told = self.clients
    .matchAll({ type: 'window' })
    .then((windows) => windows.forEach((client) => client.postMessage({ type: 'admin-alert', alert })));

  event.waitUntil(Promise.all([shown, badged, told]));
});

self.addEventListener('notificationclick', (event) => {
  const data = event.notification.data || {};
  event.notification.close();

  if (event.action === 'ack' && data.id && data.token) {
    event.waitUntil(fetch('/.netlify/functions/notification-ack', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: data.id, token: data.token }),
    }).catch(() => {}));
    return;
  }
  if (event.action === 'source' && data.source) {
    event.waitUntil(self.clients.openWindow(data.source));
    return;
  }

  const target = new URL(data.url || '/admin', self.location.origin);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => new URL(client.url).pathname.startsWith('/admin'));
      if (!open) return self.clients.openWindow(target.href);
      // The open app moves to the alert itself (see AdminNav).
      open.postMessage({ type: 'admin-open', url: target.pathname + target.search });
      return open.focus();
    }),
  );
});

// Chrome rarely rotates a subscription; when it does, subscribe again and let the
// app register the new one with the server the next time it opens.
self.addEventListener('pushsubscriptionchange', (event) => {
  const options = event.oldSubscription && event.oldSubscription.options;
  if (!options) return;
  event.waitUntil(self.registration.pushManager.subscribe(options).catch(() => {}));
});
