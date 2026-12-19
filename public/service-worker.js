/* eslint-disable no-restricted-globals */
/**
 * Asho PWA Web Push Service Worker
 * Imported automatically by VitePWA Workbox (`sw.js`) and also supports standalone registration.
 * Handles incoming background Web Push notifications and click-to-open order navigation
 * even when all website tabs are closed.
 */

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Asho Delivery Update',
    body: 'You have a new order update on Asho.',
    url: '/account',
    orderId: null,
    tag: 'asho-order-update',
    requireInteraction: false,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        ...payload,
        ...(parsed || {}),
      };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  const notificationOptions = {
    body: payload.body,
    icon: payload.icon || '/icons/icon-192.png',
    badge: payload.badge || '/icons/icon-192.png',
    tag: payload.tag || (payload.orderId ? `asho-order-${payload.orderId}` : 'asho-notification'),
    renotify: true,
    vibrate: [200, 100, 200, 100, 250],
    requireInteraction: Boolean(payload.requireInteraction),
    data: {
      url: payload.url || '/account',
      orderId: payload.orderId || null,
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title, notificationOptions));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const rawUrl = (event.notification.data && event.notification.data.url) || '/account';
  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin)) {
            if ('navigate' in client && client.url !== targetUrl) {
              return client.navigate(targetUrl).then((navigated) =>
                navigated && 'focus' in navigated ? navigated.focus() : client.focus()
              );
            }
            if ('focus' in client) {
              return client.focus();
            }
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
