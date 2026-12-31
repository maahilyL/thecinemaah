// Les petits outils partagés par tous les écrans.

import { t, langueActuelle } from './textes.js';

// Rend un texte venu de l'extérieur (TMDB, membres) sans danger pour la page.
export function sur(texte) {
  return String(texte ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
}

// Prend la version de la langue en cours, sinon l'autre.
export function selonLangue(objet, champ) {
  const autre = langueActuelle() === 'fr' ? 'en' : 'fr';
  return objet[`${champ}_${langueActuelle()}`] || objet[`${champ}_${autre}`] || '';
}

// L'affiche d'un titre, donnée par TMDB. Sans affiche : un cadre avec le titre.
export function affiche(chemin, titre) {
  if (!chemin) return `<span class="affiche affiche-vide">${sur(titre)}</span>`;
  return `<img class="affiche" src="https://image.tmdb.org/t/p/w342${sur(chemin)}" alt="" loading="lazy">`;
}

export const afficheAdresse = (fiche) => fiche.image_url
  || (selonLangue(fiche, 'affiche') && `https://image.tmdb.org/t/p/w342${selonLangue(fiche, 'affiche')}`);

// L'affiche d'une fiche : celle de TMDB, ou l'image d'une entrée libre.
export function afficheDe(fiche) {
  if (fiche.image_url) return `<img class="affiche" src="${sur(fiche.image_url)}" alt="" loading="lazy">`;
  return affiche(selonLangue(fiche, 'affiche'), selonLangue(fiche, 'titre'));
}

// Les fiches déjà croisées à l'écran : en connaissant leur numéro, on peut poser toutes les questions
// de leur page en même temps, au lieu d'attendre d'abord la fiche.
export const connues = new Map(); // adresse → { id, categorie }
export const connaitre = (fiches) => fiches.forEach((f) => { if (f?.id) connues.set(f.adresse, { id: f.id, categorie: f.categorie }); });

// Les dessins au trait. Provisoires, comme le reste de l'apparence.
const TRAITS = {
  sofa: '<path d="M5 11V8.500A3.500 3.500 0 018.500 5h7A3.500 3.500 0 0119 8.500V11"/><path d="M3 13a2 2 0 014 0v2h10v-2a2 2 0 014 0v5H3z"/><path d="M6 18v2M18 18v2"/>',
  clap: '<path d="M4 9h16v11H4zM4 9l1-4 15-1v5M9 4.700l-1 4.300M14 4.400l-1 4.600"/>',
  ajouter: '<path d="M12 5v14M5 12h14"/>',
  plus: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  pile: '<path d="M8.500 3.500h7M6 6.500h12"/><rect x="3.500" y="9.500" width="17" height="11" rx="2"/><path d="M10.500 12.500v5l4-2.500z"/>',
  profil: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4-5 8-5s7 1 8 5"/>',
  loupe: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/>',
  cloche: '<path d="M6 17v-6a6 6 0 0112 0v6l1.500 2h-15zM12 3v2M10 21.500h4"/>',
  megaphone: '<path d="M4 10v4h3l9 4.500v-13L7 10zM8 14l1.500 5.500h2.500L10.500 15.500M19 9.500a3.500 3.500 0 010 5"/>',
  bulles: '<path d="M3.500 4.500h12v8.500h-7l-3 3v-3h-2zM18.500 9h2v8.500h-2v3l-3-3h-5"/>',
  crayon: '<path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4"/>',
  etoile: '<path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900-4.300-4.100 5.900-.8z"/>',
  cadenas: '<rect x="5" y="10.500" width="14" height="10" rx="2"/><path d="M8 10.500V8a4 4 0 018 0v2.500"/>',
  monde: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 19c.8-3.500 3.200-5 6.500-5s5.700 1.500 6.500 5M15.500 5a3.500 3.500 0 010 6.500M18 14.500c2 .7 3.200 2.200 3.700 4.500"/>',
  corbeille: '<path d="M4 6.500h16M9 6.500V4h6v2.500M6 6.500l1 14h10l1-14M10 10.500v6M14 10.500v6"/>',
  micro: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0013 0M12 18v3"/>',
  camera: '<rect x="3" y="6.500" width="12.500" height="11" rx="2"/><path d="M15.500 10.500l5.500-3v9l-5.500-3"/>',
  tourner: '<path d="M4.500 11a7.600 7.600 0 0113.500-3.500L20 10M20 5v5h-5M19.500 13a7.600 7.600 0 01-13.500 3.500L4 14M4 19v-5h5"/>',
  pause: '<path d="M8.500 5.500v13M15.500 5.500v13"/>',
  carre: '<rect x="6.500" y="6.500" width="11" height="11" rx="1.500"/>',
  image: '<rect x="3.500" y="4.500" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.500"/><path d="M4 17l5-4 3 2.500 4-4 4.500 4"/>',
  lien: '<path d="M10 14a4 4 0 006 .5l3-3a4 4 0 00-5.700-5.700L12 7M14 10a4 4 0 00-6-.5l-3 3a4 4 0 005.700 5.700L12 17"/>',
  lire: '<path d="M8 5.500v13l10.500-6.500z"/>',
  sondage: '<path d="M5 20v-8M12 20V4M19 20v-5"/>',
  filtre: '<path d="M4 7h16M7 12h10M10 17h4"/>',
  bas: '<path d="M7 10l5 5 5-5"/>',
  croix: '<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>',
  coche: '<path d="M6 12.500l4 4 8-9"/>',
  retour: '<path d="M20 12H4M11 5l-7 7 7 7"/>'
};
export const dessin = (nom) => `<svg class="dessin" viewBox="0 0 24 24" aria-hidden="true">${TRAITS[nom]}</svg>`;

// « S01 EP 1 » : où l'on en est.
export const repere = (saison, numero) => `S${String(saison).padStart(2, '0')} EP ${numero}`;

// L'interrupteur du post important, pour l'administratrice.
export const interrupteurImportant = (oui) => `<label class="reglage"><input type="checkbox" role="switch" id="important" ${oui ? 'checked' : ''}>
  <span>${t('postImportant')}</span></label>`;

export function introuvable(page, phrase = 'ficheIntrouvable') {
  page.montrer(`<p class="explication">${t(phrase)}</p>`);
}

// Revient voir s'il y a du nouveau tant que l'écran est ouvert : toutes les
// 20 secondes, et tout de suite quand la personne revient dans l'appli.
let arreter = null;
let passerMaintenant = null;
export const regarderMaintenant = () => passerMaintenant?.();

export function surveiller(element, verifier, attente = 20000) {
  arreter?.();
  let enCours = false;
  const passer = async () => {
    if (!element.isConnected) { fin(); return; }
    if (document.hidden || enCours) return;
    enCours = true;
    try { await verifier(); } catch (erreur) {
      console.warn('rafraîchir', erreur && erreur.message); // on réessaiera au tour suivant
    }
    enCours = false;
  };
  const minuterie = setInterval(passer, attente);
  document.addEventListener('visibilitychange', passer);
  passerMaintenant = passer;
  const fin = () => {
    clearInterval(minuterie);
    document.removeEventListener('visibilitychange', passer);
    if (arreter === fin) arreter = passerMaintenant = null;
  };
  arreter = fin;
}
