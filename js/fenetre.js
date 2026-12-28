// La fenêtre qui monte du bas par-dessus l'écran (publier, modifier, ajouter),
// et les petits volets où l'on touche un choix.

import { t } from './textes.js';
import { sur, dessin } from './commun.js';
import { immobile } from './passage.js';

let fenetre = null;
const volets = new Set();

// Quelqu'un a déjà écrit ou choisi quelque chose dans la fenêtre.
let touchee = false;
export const fenetreTouchee = () => touchee;

// Ce qui est dessous ne défile plus tant qu'une fenêtre ou un volet est ouvert.
const figer = () => document.documentElement.classList.toggle('fige', Boolean(fenetre) || volets.size > 0);

// Laisse redescendre, puis retire de la page.
function descendre(dialogue) {
  dialogue.classList.add('part');
  const finir = () => { if (dialogue.open) dialogue.close(); dialogue.remove(); };
  if (immobile()) { finir(); return; }
  dialogue.addEventListener('animationend', (e) => { if (e.target === dialogue) finir(); });
  setTimeout(finir, 500); // si le téléphone n'a pas joué l'animation
}

// Ouvre la fenêtre, ou change ce qu'elle montre si elle est déjà ouverte.
export function ouvrirFenetre(titre, revenir) {
  if (!fenetre) {
    fenetre = document.createElement('dialog');
    fenetre.className = 'fenetre';
    fenetre.innerHTML = `
      <header class="fenetre-haut">
        <button type="button" class="fenetre-fermer">${t('fermer')}</button>
        <h1 tabindex="-1" autofocus></h1>
        <span class="fenetre-action"></span>
      </header>
      <div class="fenetre-corps"></div>`;
    const celle = fenetre;
    touchee = false;
    for (const quoi of ['input', 'click']) fenetre.addEventListener(quoi, () => { touchee = true; });
    fenetre.querySelector('.fenetre-fermer').addEventListener('click', () => revenir());
    // La touche Échap, ou le bouton retour d'Android.
    fenetre.addEventListener('cancel', (e) => { if (e.target === celle) { e.preventDefault(); revenir(); } });
    fenetre.addEventListener('close', (e) => { if (e.target === celle && celle === fenetre) revenir(); });
    document.body.append(fenetre);
    fenetre.showModal();
    figer();
  }
  fermerVolets();
  fenetre.querySelector('h1').textContent = titre;
  remplirFenetre(`<p class="invisible" role="status">${t('chargement')}</p>`);
}

// Ce qui porte « data-action » (le bouton d'envoi) se place en haut à droite.
export function remplirFenetre(contenu) {
  if (!fenetre) return;
  const corps = fenetre.querySelector('.fenetre-corps');
  corps.innerHTML = contenu;
  corps.scrollTop = 0;
  const action = corps.querySelector('[data-action-fenetre]');
  fenetre.querySelector('.fenetre-action').replaceChildren(...(action ? [action] : []));
}

// Répond true si elle était ouverte.
export function fermerFenetre() {
  if (!fenetre) return false;
  const celle = fenetre;
  fenetre = null;
  fermerVolets();
  figer();
  descendre(celle);
  return true;
}

export function fermerVolets() { [...volets].forEach((v) => v.fermer()); }

// Un volet qui monte du bas. Toucher à côté le referme.
// Donne { zone, fermer } ; « grand » : presque toute la hauteur, pour chercher un titre.
export function ouvrirVolet(titre, contenu, { grand = false, titreVisible = true } = {}) {
  const dialogue = document.createElement('dialog');
  dialogue.className = grand ? 'volet volet-grand' : 'volet';
  dialogue.innerHTML = `<div class="volet-corps">
    <h2 tabindex="-1" autofocus class="${titreVisible ? '' : 'invisible'}">${sur(titre)}</h2>
    <div class="volet-zone">${contenu}</div></div>`;
  const volet = {
    zone: dialogue.querySelector('.volet-zone'),
    fermer() {
      if (!volets.delete(volet)) return;
      figer();
      descendre(dialogue);
    }
  };
  dialogue.addEventListener('click', (e) => { if (e.target === dialogue) volet.fermer(); });
  dialogue.addEventListener('cancel', (e) => { if (e.target === dialogue) { e.preventDefault(); volet.fermer(); } });
  dialogue.addEventListener('close', () => volet.fermer());
  volets.add(volet);
  document.body.append(dialogue);
  dialogue.showModal();
  figer();
  return volet;
}

// Un volet avec une liste de choix : [{ cle, nom, icone }].
export function choisirDans(titre, choix, actuel, choisi) {
  const volet = ouvrirVolet(titre, `<ul class="volet-choix">${choix.map((c) => `
    <li><button type="button" data-cle="${sur(c.cle)}" ${c.cle === actuel ? 'aria-current="true"' : ''}>
      ${dessin(c.icone)}<span>${sur(c.nom)}</span></button></li>`).join('')}</ul>`, { titreVisible: false });
  volet.zone.addEventListener('click', (e) => {
    const bouton = e.target.closest('[data-cle]');
    if (!bouton) return;
    volet.fermer();
    choisi(bouton.dataset.cle);
  });
}

// Le bouton qui ouvre un volet et montre le choix fait.
export const pilule = (nom, texte, choisi = true) =>
  `<button type="button" class="pilule ${choisi ? '' : 'pilule-vide'}" data-pilule="${nom}"><span>${sur(texte)}</span>${dessin('bas')}</button>`;

// Qui peut lire : tout le monde, ou seulement l'administratrice.
export const piluleAudience = (prive) => pilule('audience', t(prive ? 'seulementMaah' : 'toutLeMonde'));

export function choisirAudience(prive, choisi) {
  choisirDans(t('quiPeutLire'), [
    { cle: 'tous', nom: t('toutLeMonde'), icone: 'monde' },
    { cle: 'prive', nom: t('seulementMaah'), icone: 'cadenas' }
  ], prive ? 'prive' : 'tous', (cle) => choisi(cle === 'prive'));
}
