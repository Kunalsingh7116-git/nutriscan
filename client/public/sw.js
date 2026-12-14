/* Keep the existing root push subscription when upgrading from meal-push.js. */
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
/* No fetch interception or caching of account data. */
self.addEventListener('push', event => {
  const { message, tag } = event.data.json();
  event.waitUntil((async () => {
    await self.registration.showNotification('NutriScan.', {
      body: message, tag, icon: '/leaf.svg', badge: '/leaf.svg',
    });
    const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    pages.forEach(page => page.postMessage({ type: 'meal-reminder', message }));
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const url = new URL('/log-food?scan=1', self.location.origin).href;
    const page = pages.find(client => client.url === url);
    if (page) return page.focus();
    return self.clients.openWindow(url);
  })());
});
