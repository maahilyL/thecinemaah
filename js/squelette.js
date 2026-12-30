// Ce qu'on montre au moment où l'on touche, le temps que le contenu arrive : la forme de
// l'écran suivant, avec ce qu'on en connaît déjà (l'affiche et le titre qu'on vient de toucher).

import { t } from './textes.js';
import { sur } from './commun.js';
import { miseEnPageDe } from './mise-en-page.js';

const barre = (largeur) => `<span class="os" style="width:${largeur}%"></span>`;
const attente = () => `<p class="invisible" role="status">${t('chargement')}</p>`;

export const cartesVides = (n = 3) => attente() + `<div class="publication os-bloc" aria-hidden="true">
  ${barre(45)}${barre(30)}${barre(95)}${barre(80)}</div>`.repeat(n);
const lignesVides = (n = 6) => attente() + `<div class="os-ligne" aria-hidden="true">${barre(55)}</div>`.repeat(n);
export const grilleVide = (n = 9) => `${attente()}<ul class="grille" aria-hidden="true">${`<li>
  <span class="affiche os-affiche"></span>${barre(80)}</li>`.repeat(n)}</ul>`;
export const fondFlou = (adresse) => (adresse ? `<span class="fond-flou" style="background-image: url('${sur(adresse)}')"></span>` : '');
const titre = (texte) => `<h1 class="titre-page">${texte || barre(50)}</h1>`;

const TITRES = {
  watchlist: 'watchlist', messages: 'messagerie', reglages: 'reglages', invites: 'invites', 'a-valider': 'aValider',
  enregistres: 'enregistres', favoris: 'favorisDesAutres', notifications: 'notifications', 'a-propos': 'aPropos'
};

const episodeVide = (style = '') => `<div class="photo" ${style}></div>
  <div class="episode-tete">${barre(35)}${barre(22)}${barre(55)}</div><div class="episode-infos">${barre(95)}${barre(80)}</div>`;

// Une fiche, selon sa mise en page.
const ficheVide = (nom, mise, image = '') => (mise === 'affiche'
  ? `<div class="fiche-image">${fondFlou(image)}</div><div class="fiche-haut fiche-dessus"><div><h1>${nom}</h1><p>${barre(45)}</p></div></div>
    <div class="fiche-panneau">${barre(95)}${barre(90)}${barre(60)}</div>`
  : `<div class="fiche-haut fiche-cote"><div><h1>${nom}</h1><p>${barre(60)}</p></div><span class="fiche-vignette">${fondFlou(image)}</span></div>
    ${barre(95)}${barre(90)}${barre(60)}`);

// --- Ce qu'on vient de toucher ---

let apercu = { adresse: '', html: '' };

// À appeler quand un lien est touché.
export function retenirApercu(lien) {
  const adresse = lien.getAttribute('href').replace('#/', '');
  let html = '';
  if (/^oeuvre\/[^/]+$/.test(adresse)) {
    const image = lien.querySelector('img');
    const nom = lien.querySelector('.grille-titre, .une-titre')?.textContent.trim();
    if (nom) {
      html = ficheVide(sur(nom), lien.dataset.mise || miseEnPageDe(), image?.classList.contains('affiche') ? image.src : '');
    }
  } else if (/\/episode-\d+$/.test(adresse)) {
    const image = lien.querySelector('img.photo');
    if (image) html = episodeVide(`style="background-image: url(${sur(image.src)})"`);
  } else if (/^publication\/\d+$/.test(adresse)) {
    const carte = lien.closest('article.publication')?.cloneNode(true);
    if (carte) {
      carte.querySelectorAll('.actions, .dernier-commentaire').forEach((e) => e.remove());
      carte.classList.add('publication-seule');
      html = carte.outerHTML + barre(40);
    }
  }
  apercu = { adresse, html };
}

export function squelette(ecran) {
  const connu = apercu.adresse === ecran && apercu.html;
  if (connu) return attente() + connu;
  const [debut, suite] = ecran.split('/');
  if (debut === 'fil') return `<p class="bienvenue">${barre(60)}</p>${cartesVides()}`;
  if (/^(affiche|series|films|autre)$/.test(ecran)) return titre(t('aLAffiche')) + `<div class="os-champ"></div>${grilleVide()}`;
  if (debut === 'rechercher') return titre(t('rechercher'));
  if (debut === 'publication') return cartesVides(1);
  if (ecran.endsWith('/discussion')) return `<p>${barre(45)}</p>${titre('')}${cartesVides()}`;
  if (debut === 'oeuvre') {
    return /episode/.test(ecran) ? attente() + episodeVide()
      : attente() + ficheVide(barre(60), miseEnPageDe());
  }
  if (debut === 'profil') return titre('') + lignesVides(4) + grilleVide(3);
  const nom = !suite && TITRES[debut] ? t(TITRES[debut]) : '';
  if (debut === 'favoris' && suite) return titre('') + grilleVide();
  return titre(nom) + (debut === 'watchlist' || debut === 'enregistres' ? cartesVides() : lignesVides());
}
