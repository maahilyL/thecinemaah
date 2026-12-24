// Le retour à l'écran précédent.
//
// Le téléphone garde la suite des écrans visités, mais ne dit pas où on en est :
// chaque écran reçoit donc un rang (0, 1, 2…), retenu avec lui.

let rang = -1;
let remplacement = false;
const visites = []; // l'adresse de chaque rang, tant que l'appli reste ouverte

// À appeler à chaque affichage.
export function noterPassage() {
  const connu = history.state && history.state.rang;
  if (Number.isInteger(connu)) rang = connu;
  else {
    if (!remplacement) rang += 1;
    history.replaceState({ rang }, '');
  }
  remplacement = false;
  visites[rang] = location.hash;
}

// L'écran d'où on vient ou, s'il n'y en a pas (ouverture par une notification), l'écran « parent ».
export function revenir(parent) {
  if (rang > 0) history.back();
  else remplacer(parent);
}

// Quand un écran a fini de servir (formulaire envoyé, fiche retirée) :
// revenir en arrière ne doit pas y ramener.
export function remplacer(adresse) {
  if (rang > 0 && visites[rang - 1] === adresse) { history.back(); return; }
  remplacement = true;
  location.replace(adresse);
}

// L'écran « parent » de chaque écran, ou null pour ceux de la barre du bas.
export function parentDe(ecran) {
  if (/^(fil|affiche|series|films|autre|publier|watchlist|profil)$/.test(ecran)) return null;
  if (ecran === 'autre/ajouter') return '#/autre';
  if (ecran.startsWith('publier/') || ecran === 'recommander' || ecran === 'nouvelle/publier') return '#/publier';
  if (ecran.startsWith('recommander/') || ecran === 'nouvelle/recommander') return '#/recommander';
  if (ecran === 'watchlist/publier') return '#/watchlist';
  if (/^(publication|oeuvre)\/.+\/(modifier|publier)$/.test(ecran)) return '#/' + ecran.replace(/\/\w+$/, '');
  if (/\/episode-\d+$/.test(ecran)) return '#/' + ecran.replace(/\/episode-\d+$/, '');
  if (ecran.startsWith('oeuvre/')) return '#/affiche';
  if (/^(favoris|enregistres)\//.test(ecran)) return '#/' + ecran.split('/')[0];
  if (/^(favoris|enregistres|reglages|invites|a-valider)$/.test(ecran)) return '#/profil';
  if (ecran === 'a-propos') return '#/reglages';
  return '#/fil';
}
