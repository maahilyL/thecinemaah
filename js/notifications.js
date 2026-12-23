// Les notifications sur ce téléphone : savoir où on en est, activer, désactiver.

import { CLE_NOTIFICATIONS, abonnerTelephone, desabonnerTelephone, telephoneAbonne } from './donnees.js';

const possible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

let programme = null; // le programme qui reçoit les notifications, une fois installé

// Prépare le programme qui reçoit les notifications (sw.js), et ouvre
// la bonne page quand on en touche une alors que l'appli est déjà ouverte.
export function preparerNotifications(ouvrir) {
  if (!('serviceWorker' in navigator)) return;
  programme = navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  programme.catch((erreur) => console.warn('service worker', erreur && erreur.message));
  navigator.serviceWorker.addEventListener('message', (e) => {
    const adresse = e.data && e.data.adresse;
    if (typeof adresse === 'string' && adresse.startsWith('#/')) ouvrir(adresse.slice(2));
  });
}

async function abonnement() {
  const installe = await navigator.serviceWorker.getRegistration();
  return installe ? installe.pushManager.getSubscription() : null;
}

// 'actif', 'inactif', 'bloque', 'a-installer' (iPhone, hors écran d'accueil) ou 'impossible'.
export async function etatNotifications() {
  if (!possible()) {
    const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return iphone && !navigator.standalone ? 'a-installer' : 'impossible';
  }
  if (Notification.permission === 'denied') return 'bloque';
  if (Notification.permission !== 'granted') return 'inactif';
  const actuel = await abonnement();
  return actuel && await telephoneAbonne(actuel.endpoint) ? 'actif' : 'inactif';
}

// À appeler au moment où la personne touche le bouton : l'iPhone l'exige.
// Donne l'adresse du téléphone, ou null si elle a refusé.
export async function activerNotifications() {
  if (await Notification.requestPermission() !== 'granted') return null;
  await programme; // s'il n'a pas pu s'installer, on s'arrête ici avec une erreur
  const pret = await navigator.serviceWorker.ready;
  const nouveau = await pret.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: enOctets(CLE_NOTIFICATIONS)
  });
  const { endpoint, keys } = nouveau.toJSON();
  await abonnerTelephone(endpoint, keys.p256dh, keys.auth);
  return endpoint;
}

export async function desactiverNotifications() {
  if (!possible()) return;
  const actuel = await abonnement();
  if (!actuel) return;
  await desabonnerTelephone(actuel.endpoint);
  await actuel.unsubscribe();
}

function enOctets(base64url) {
  const texte = atob(base64url.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(texte, (c) => c.charCodeAt(0));
}
