// Ce petit programme reste sur le téléphone même quand l'appli est fermée.
// Il reçoit les notifications, et donne à l'appli ses fichiers gardés sur le téléphone : elle s'ouvre
// sans les redemander. C'est mise-a-jour.js qui les range et qui les change, tous ensemble.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

const OUTILS = 'https://cdn.jsdelivr.net'; // d'où vient le code de Supabase

self.addEventListener('fetch', (e) => {
  const { request } = e;
  // « no-store » et « reload » : mise-a-jour.js veut la version en ligne.
  if (request.method !== 'GET' || request.cache === 'no-store' || request.cache === 'reload') return;
  const { origin, pathname } = new URL(request.url);
  if (origin === OUTILS) e.respondWith(outil(request));
  else if (origin === self.location.origin && !pathname.endsWith('/version.json')) e.respondWith(fichier(request));
});

async function fichier(request) {
  const garde = await caches.match(request, { ignoreSearch: request.mode === 'navigate', ignoreVary: true });
  return garde || fetch(request);
}

async function outil(request) {
  const garde = await caches.match(request, { ignoreVary: true });
  if (garde) return garde;
  const reponse = await fetch(request);
  if (reponse.ok) {
    const copie = reponse.clone();
    caches.open('outils').then((c) => c.put(request, copie)).catch(() => {});
  }
  return reponse;
}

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
