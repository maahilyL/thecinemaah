// Ce petit programme reste sur le téléphone même quand l'appli est fermée.
// Pour l'instant, il ne sert qu'aux notifications : il ne garde aucun fichier.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let message = {};
  try { message = e.data.json(); } catch { /* message vide : on affiche quand même le nom de l'appli */ }
  e.waitUntil(self.registration.showNotification(message.titre || 'The Cinemaah', {
    body: message.texte || '',
    icon: 'icones/icone-192.png',
    tag: message.adresse || 'salon', // deux messages sur la même publication n'en font qu'un
    renotify: true,
    data: { adresse: message.adresse }
  }));
});

// Toucher la notification ouvre l'appli au bon endroit.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const voulue = e.notification.data && e.notification.data.adresse;
  const adresse = typeof voulue === 'string' && voulue.startsWith('#/') ? voulue : '#/fil';
  e.waitUntil((async () => {
    const [ouverte] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (!ouverte) return self.clients.openWindow(new URL(adresse, self.registration.scope).href);
    ouverte.postMessage({ adresse });
    return ouverte.focus();
  })());
});
