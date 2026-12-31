// Le retour à l'écran précédent.
//
// Le téléphone garde la suite des écrans visités, mais ne dit pas où on en est :
// chaque écran reçoit donc un rang (0, 1, 2…), retenu avec lui.

history.scrollRestoration = 'manual'; // c'est l'appli qui s'en occupe

let rang = -1;
let remplacement = false;
let refaire = false;
const hauteurs = []; // où on en était dans la page, à chaque rang
const visites = []; // l'adresse de chaque rang, tant que l'appli reste ouverte

// À appeler à chaque affichage. Répond :
//   arriere  vrai si on revient à un écran déjà visité, et « hauteur », où on en était dans la page
//   depuis   l'écran d'où l'on vient
//   refaire  vrai si l'écran d'avant a changé quelque chose (envoi, retrait) : il faut redessiner
export function noterPassage() {
  const avant = rang;
  if (avant >= 0) hauteurs[avant] = window.scrollY;
  const connu = history.state && history.state.rang;
  if (Number.isInteger(connu)) rang = connu;
  else {
    if (!remplacement) rang += 1;
    history.replaceState({ rang }, '');
  }
  remplacement = false;
  visites[rang] = location.hash;
  const reponse = {
    arriere: rang < avant, hauteur: hauteurs[rang] || 0, refaire, depuis: (visites[avant] || '').replace('#/', '')
  };
  refaire = false;
  return reponse;
}

// En glissant le doigt depuis le bord, l'iPhone fait lui-même le mouvement de retour :
// l'appli ne doit pas en ajouter un deuxième.
let natif = false;
let bord = 0;
document.addEventListener('touchstart', (e) => {
  const x = e.touches[0].clientX;
  bord = x < 30 || x > window.innerWidth - 30 ? Date.now() : 0;
}, { passive: true });
window.addEventListener('popstate', (e) => {
  natif = e.hasUAVisualTransition ?? Date.now() - bord < 1500;
});
export function gesteNatif() {
  const reponse = natif;
  natif = false;
  return reponse;
}

// L'écran d'où on vient ou, s'il n'y en a pas (ouverture par une notification), l'écran « parent ».
export function revenir(parent) {
  if (rang > 0) history.back();
  else remplacer(parent);
}

// Quand un écran a fini de servir (formulaire envoyé, fiche retirée) :
// revenir en arrière ne doit pas y ramener.
export function remplacer(adresse) {
  refaire = true;
  if (rang > 0 && visites[rang - 1] === adresse) { history.back(); return; }
  remplacement = true;
  location.replace(adresse);
}

// La fenêtre a fini de servir : on retrouve l'écran d'où elle s'est ouverte, remis à jour.
export function terminer(parent) {
  if (rang <= 0) { remplacer(parent); return; }
  refaire = true;
  history.back();
}

// Passer à l'épisode d'à côté : le retour ramène à l'écran d'avant, pas à chaque épisode vu en chemin.
export function changerSurPlace(adresse) {
  remplacement = true;
  location.replace(adresse);
}

// L'écran visité juste avant celui-ci, ou null si on ne le connaît pas.
export const visiteAvant = () => (visites[rang - 1] || '').replace('#/', '') || null;

// L'écran « parent » de chaque écran, ou null pour ceux de la barre du bas.
export function parentDe(ecran) {
  if (/^(fil|affiche|series|films|autre|watchlist|profil)$/.test(ecran)) return null;
  if (ecran === 'autre/ajouter') return '#/autre';
  if (ecran === 'watchlist/publier') return '#/watchlist';
  if (/^(publication|oeuvre)\/.+\/(modifier|publier|mise-en-page|annonce)$/.test(ecran)) return '#/' + ecran.replace(/\/[\w-]+$/, '');
  if (ecran.endsWith('/discussion')) return '#/' + ecran.replace('/discussion', '');
  if (/\/episode-\d+$/.test(ecran)) return '#/' + ecran.replace(/\/episode-\d+$/, '');
  if (ecran.startsWith('oeuvre/')) return '#/affiche';
  if (/^(favoris|enregistres|messages)\//.test(ecran)) return '#/' + ecran.split('/')[0];
  if (/^(messages|favoris|enregistres|reglages|invites|a-valider|mises-en-page|essai-video)$/.test(ecran)) return '#/profil';
  if (/^(a-propos|reglages\/notifications)$/.test(ecran)) return '#/reglages';
  return '#/fil';
}

// Les écrans qui s'ouvrent dans la fenêtre, par-dessus l'écran où l'on était.
export const dansLaFenetre = (ecran) => estFeuille(ecran) || /(^|\/)(publier|chit-chat|sondage|recommander|modifier|ajouter|mise-en-page|annonce|composer)$/.test(ecran);
// Un épisode est une feuille : elle monte du bas et laisse voir l'écran de dessous.
export const estFeuille = (ecran) => /\/episode-\d+$/.test(ecran);
