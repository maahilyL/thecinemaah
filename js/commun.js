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

export function lienRetour(adresse, texte) {
  return `<p><a class="retour" href="${sur(adresse)}">‹ ${sur(texte)}</a></p>`;
}

export function introuvable(page, phrase = 'ficheIntrouvable') {
  page.montrer(`<p class="explication">${t(phrase)}</p>`);
}

// Revient voir s'il y a du nouveau tant que l'écran est ouvert : toutes les
// 20 secondes, et tout de suite quand la personne revient dans l'appli.
let arreter = null;

export function surveiller(element, verifier) {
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
  const minuterie = setInterval(passer, 20000);
  document.addEventListener('visibilitychange', passer);
  const fin = () => {
    clearInterval(minuterie);
    document.removeEventListener('visibilitychange', passer);
    if (arreter === fin) arreter = null;
  };
  arreter = fin;
}
