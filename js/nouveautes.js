// Ce que l'administratrice a écrit de nouveau sur les fiches mises en favori : c'est ce qui allume le
// point sur la fiche. Et la cloche, en haut à droite, qui garde tout, même ce qui ne sonne pas sur
// le téléphone.

import { mesNouveautes, marquerVu, mesNotifications, voirNotifications } from './memoire.js';
import { t, momentLisible } from './textes.js';
import { sur, selonLangue } from './commun.js';

let nouveautes = [];
let notifications = [];
// Déjà signalées pendant cette visite : on les laisse sur la fiche de la série,
// pour pouvoir toutes les ouvrir l'une après l'autre.
const dejaMontrees = new Map();

export const seriesAvecNouveau = () => new Set(nouveautes.map((n) => n.oeuvre_id));

export function oublierNouveautes() {
  nouveautes = [];
  notifications = [];
  dejaMontrees.clear();
}

// Le point sur la cloche.
export function dessinerPoint() {
  const cloche = document.getElementById('cloche');
  if (!cloche) return;
  const neuf = notifications.some((n) => n.neuf);
  cloche.classList.toggle('avec-point', neuf);
  cloche.setAttribute('aria-label', neuf ? `${t('notifications')} (${t('duNouveau')})` : t('notifications'));
}

export async function chargerNouveautes() {
  try {
    [nouveautes, notifications] = await Promise.all([mesNouveautes(), mesNotifications()]);
  } catch (erreur) {
    console.warn('nouveautés', erreur && erreur.message); // on réessaiera plus tard
  }
  dessinerPoint();
}

// --- L'écran de la cloche ---

function uneNotification(n) {
  const ou = n.quoi === 'message' ? [t('messagerie')] : n.quoi === 'watchlist'
    ? [t('watchlist'), n.titre] : n.quoi === 'chitchat' ? [t('chitChat')] : n.quoi === 'sondage' ? [t('sondage')]
    : [selonLangue(n, 'serie'), n.quoi === 'avant_propos' ? t('avantPropos') : n.quoi === 'annonce' ? n.titre : n.saison ? `${t('saison')} ${n.saison}, ${t('episode').toLowerCase()} ${n.numero}` : n.geste || n.quoi !== 'serie' ? '' : t('surLaSerie')];
  // Qui a fait quoi, au-dessus de l'endroit.
  const geste = n.geste && t({ a_valider: 'attendValidation', prive: 'aEcritEnPrive', reponse: 'aReponduEnPrive', recommandation: 'aRecommande', publication: 'aPublie', commentaire_mien: 'aCommenteTaPublication', commentaire: 'aCommente', mention: 'aMentionne' }[n.geste]);
  return `<li><a class="ligne-membre" href="#/${n.adresse ? `oeuvre/${sur(n.adresse)}` : n.conversation ? `messages/${n.conversation}` : n.geste === 'a_valider' ? 'a-valider' : `publication/${n.publication_id}`}">
    ${neuvesIci.has(cleDe(n)) ? `<span class="point" role="img" aria-label="${t('duNouveau')}"></span> ` : ''}${geste ? `${sur(geste.replace('{nom}', () => n.qui || ''))}<br>` : ''}<strong>${sur(ou[0])}</strong>${ou[1] ? ` · ${sur(ou[1])}` : ''}
    <span class="discret">${momentLisible(n.quand)}</span></a></li>`;
}

let neuvesIci = new Set();
const cleDe = (n) => `${n.quand} ${n.publication_id} ${n.conversation} ${n.adresse}`;

export async function ecranNotifications(page) {
  notifications = await mesNotifications();
  // Ce qui était nouveau en arrivant garde son point tant qu'on reste sur cet écran.
  if (!page.redessine) neuvesIci = new Set();
  notifications.forEach((n) => { if (n.neuf) neuvesIci.add(cleDe(n)); });
  if (!page.montrer(`
    <h1 class="titre-page">${t('notifications')}</h1>
    ${notifications.length ? `<ul class="liste liens-profil">${notifications.map(uneNotification).join('')}</ul>`
      : `<p class="explication">${t('aucuneNotification')}</p>`}
    <p><a class="bouton" href="#/reglages/notifications">${t('reglerNotifications')}</a></p>`)) return;
  await toutVu();
}

// La plus récente est la première de la liste.
async function toutVu() {
  if (!notifications.some((n) => n.neuf)) return;
  try {
    await voirNotifications(notifications[0].quand);
    notifications = notifications.map((n) => ({ ...n, neuf: false }));
  } catch (erreur) { console.warn('cloche', erreur && erreur.message); }
  dessinerPoint();
}

async function vu(oeuvreId) {
  const lues = nouveautes.filter((n) => n.oeuvre_id === oeuvreId);
  nouveautes = nouveautes.filter((n) => n.oeuvre_id !== oeuvreId);
  dessinerPoint();
  // La plus récente est la première de la liste.
  await marquerVu(oeuvreId, lues[0].quand);
}

// Ouvrir une fiche : donne les nouveautés à y montrer, et éteint le point.
export async function nouveautesDeLaFiche({ id: oeuvreId, adresse }) {
  await chargerNouveautes();
  // Son avant-propos ou sa news était la seule nouveauté : la cloche s'éteint aussi.
  const signalees = notifications.filter((n) => n.neuf);
  if (signalees.length && signalees.every((n) => n.adresse === adresse)) toutVu();
  const neuves = nouveautes.filter((n) => n.oeuvre_id === oeuvreId);
  if (neuves.length) {
    const avant = (dejaMontrees.get(oeuvreId) || [])
      .filter((a) => !neuves.some((n) => n.publication_id === a.publication_id));
    dejaMontrees.set(oeuvreId, [...neuves, ...avant]);
    vu(oeuvreId).catch((erreur) => console.warn('vu', erreur && erreur.message));
  }
  return dejaMontrees.get(oeuvreId) || [];
}

// Ouvrir directement une publication (depuis une notification, par exemple) :
// les points s'éteignent si c'était la seule nouveauté.
export async function publicationOuverte(publicationId) {
  await chargerNouveautes();
  const neuves = notifications.filter((n) => n.neuf);
  if (neuves.length && neuves.every((n) => n.publication_id === publicationId)) await toutVu();
  const elle = nouveautes.find((n) => n.publication_id === publicationId);
  if (!elle) return;
  if (nouveautes.some((n) => n.oeuvre_id === elle.oeuvre_id && n.publication_id !== publicationId)) return;
  try { await vu(elle.oeuvre_id); } catch (erreur) { console.warn('vu', erreur && erreur.message); }
}
