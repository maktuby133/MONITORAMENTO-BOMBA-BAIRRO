/* Web Push do Água do Bairro. Usa o cache atualizado do painel. */
self.addEventListener('push', event => {
  let data;
  try { data = event.data?.json(); } catch { return; }
  if (typeof data?.title !== 'string' || typeof data?.body !== 'string') return;
  const tag = typeof data.tag === 'string' ? data.tag.slice(0, 60) : 'aviso';
  event.waitUntil(self.registration.showNotification('Água do Bairro — ' + data.title, {
    body: data.body,
    tag: 'agua-bairro-push-' + tag,
    icon: new URL('./nexora-bomba-v2-192.png', self.registration.scope).href,
    badge: new URL('./nexora-bomba-v2-192.png', self.registration.scope).href
  }));
});
self.addEventListener('notificationclick', event => {
  if (!event.notification.tag.startsWith('agua-bairro-push-')) return;
  event.stopImmediatePropagation();
  event.notification.close();
  const scope = self.registration.scope;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const current = windows.find(client => client.url.startsWith(scope));
    if (current) return current.focus();
    return self.clients.openWindow(scope);
  })());
});
importScripts('./service-worker.js');
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
