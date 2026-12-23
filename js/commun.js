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
