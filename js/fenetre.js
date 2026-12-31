// La fenêtre qui grandit par-dessus l'écran (publier, modifier, ajouter), et les volets où l'on
// touche un choix : le menu de Publier, qui monte du bas, une liste qui se déroule sous le bouton
// touché, ou tout l'écran pour chercher un titre.

import { t } from './textes.js';
import { sur, dessin } from './commun.js';
import { immobile, installer, poser } from './passage.js';

let fenetre = null;
let vientDOuvrir = false; // son contenu n'est pas encore arrivé
const volets = new Set();

// Quelqu'un a déjà écrit ou choisi quelque chose dans la fenêtre.
let touchee = false;
export const fenetreTouchee = () => touchee;

// Ce qui est dessous ne défile plus tant qu'une fenêtre ou un volet est ouvert.
const figer = () => document.documentElement.classList.toggle('fige', Boolean(fenetre) || volets.size > 0);

// Laisse s'effacer, puis retire de la page.
function effacer(dialogue) {
  dialogue.classList.add('part');
  const finir = () => { if (dialogue.open) dialogue.close(); dialogue.remove(); };
  if (immobile()) { finir(); return; }
  dialogue.addEventListener('animationend', (e) => { if (e.target === dialogue) finir(); });
  setTimeout(finir, 500); // si le téléphone n'a pas joué l'animation
}

// Ouvre la fenêtre, ou change ce qu'elle montre si elle est déjà ouverte. Répond true si elle vient de s'ouvrir.
// « feuille » : celle d'un épisode, qui monte du bas ; elle garde son contenu en attendant le suivant.
export function ouvrirFenetre(titre, revenir, feuille = false) {
  if (fenetre && fenetre.classList.contains('feuille') !== feuille) fermerFenetre();
  const nouvelle = !fenetre;
  if (nouvelle) {
    fenetre = document.createElement('dialog');
    fenetre.className = feuille ? 'fenetre feuille' : 'fenetre';
    fenetre.innerHTML = `
      <header class="fenetre-haut">
        ${feuille ? `<button type="button" class="fenetre-fermer bouton-retour" aria-label="${t('retour')}">${dessin('retour')}</button>`
          : `<button type="button" class="fenetre-fermer">${t('fermer')}</button>`}
        <h1 tabindex="-1" autofocus></h1>
        <span class="fenetre-action"></span>
      </header>
      <div class="fenetre-corps"></div>`;
    const celle = fenetre;
    touchee = false;
    vientDOuvrir = !feuille; // le mouvement de la feuille suffit
    if (feuille) fenetre.addEventListener('click', (e) => { if (e.target === celle) revenirDici(); });
    for (const quoi of ['input', 'click']) fenetre.addEventListener(quoi, () => { touchee = true; });
    fenetre.querySelector('.fenetre-fermer').addEventListener('click', () => revenirDici());
    // La touche Échap, ou le bouton retour d'Android.
    fenetre.addEventListener('cancel', (e) => { if (e.target === celle) { e.preventDefault(); revenirDici(); } });
    fenetre.addEventListener('close', (e) => { if (e.target === celle && celle === fenetre) revenirDici(); });
    document.body.append(fenetre);
    fenetre.showModal();
    figer();
  }
  revenirDici = revenir;
  fermerVolets();
  titreSuivant = titre;
  if (feuille && !nouvelle) return false; // le titre change avec le contenu
  fenetre.querySelector('h1').textContent = titre;
  if (feuille) return true;
  fenetre.querySelector('.fenetre-corps').innerHTML = `<p class="invisible" role="status">${t('chargement')}</p>`;
  fenetre.querySelector('.fenetre-action').replaceChildren();
  return nouvelle;
}
let revenirDici = () => {};
let titreSuivant = '';

// Ce qui porte « data-action » (le bouton d'envoi) se place en haut à droite.
export function remplirFenetre(contenu) {
  if (!fenetre) return;
  fenetre.querySelector('h1').textContent = titreSuivant;
  const corps = fenetre.querySelector('.fenetre-corps');
  if (fenetre.classList.contains('feuille')) poser(corps, contenu, fenetre);
  else corps.innerHTML = contenu;
  corps.scrollTop = 0;
  // On vient de feuilleter : l'épisode d'à côté a pris la place.
  fenetre.querySelector('.voisine')?.remove();
  corps.style.transition = '';
  corps.style.transform = '';
  const action = corps.querySelector('[data-action-fenetre]');
  fenetre.querySelector('.fenetre-action').replaceChildren(...(action ? [action] : []));
  if (vientDOuvrir && corps.childElementCount) {
    vientDOuvrir = false;
    const seul = corps.children.length === 1 ? corps.firstElementChild : null;
    installer(seul && seul.childElementCount > 1 ? seul.children : corps.children);
  }
}

// L'épisode d'à côté, pendant qu'on feuillette (voir js/glisser.js). Il se regarde seulement.
export function poserVoisine(contenu) {
  const page = document.createElement('div');
  page.className = 'fenetre-corps voisine';
  page.inert = true;
  page.innerHTML = contenu;
  fenetre.append(page);
  return page;
}

// Répond true si elle était ouverte.
export function fermerFenetre() {
  if (!fenetre) return false;
  const celle = fenetre;
  fenetre = null;
  fermerVolets();
  figer();
  effacer(celle);
  return true;
}

export function fermerVolets() { [...volets].forEach((v) => v.fermer()); }

// Ajoute un volet à la page. Donne { zone, fermer, quitter }.
function ajouterVolet(dialogue) {
  const volet = {
    zone: dialogue.querySelector('.volet-zone'),
    fermer() {
      if (!volets.delete(volet)) return;
      volet.quitter?.();
      figer();
      effacer(dialogue);
    }
  };
  dialogue.addEventListener('cancel', (e) => { if (e.target === dialogue) { e.preventDefault(); volet.fermer(); } });
  dialogue.addEventListener('close', () => volet.fermer());
  volets.add(volet);
  document.body.append(dialogue);
  dialogue.showModal();
  figer();
  return volet;
}

// Un petit volet se referme quand on touche à côté.
const fermerACote = (dialogue, volet) =>
  dialogue.addEventListener('click', (e) => { if (e.target === dialogue) volet.fermer(); });

const petitVolet = (classe, titre, contenu) => {
  const dialogue = document.createElement('dialog');
  dialogue.className = `volet ${classe}`;
  dialogue.innerHTML = `<div class="volet-corps">
    <h2 tabindex="-1" autofocus class="invisible">${sur(titre)}</h2>
    <div class="volet-zone">${contenu}</div></div>`;
  return dialogue;
};

// Un volet qui prend tout l'écran, avec une flèche pour revenir.
export function ouvrirPlein(titre, contenu) {
  const dialogue = document.createElement('dialog');
  dialogue.className = 'fenetre volet';
  dialogue.innerHTML = `
    <header class="fenetre-haut plein-haut">
      <button type="button" class="bouton-retour" aria-label="${t('retour')}">${dessin('retour')}</button>
      <h1 tabindex="-1" autofocus>${sur(titre)}</h1>
    </header>
    <div class="fenetre-corps volet-zone">${contenu}</div>`;
  const volet = ajouterVolet(dialogue);
  dialogue.querySelector('.bouton-retour').addEventListener('click', () => volet.fermer());
  return volet;
}

// Un volet sur tout l'écran, sans titre ni flèche : celui qui l'ouvre met tout dedans (la caméra).
export function ouvrirSurTout(classe, titre, contenu) {
  const dialogue = document.createElement('dialog');
  dialogue.className = `fenetre volet ${classe}`;
  dialogue.innerHTML = `<h2 tabindex="-1" autofocus class="invisible">${sur(titre)}</h2><div class="volet-zone">${contenu}</div>`;
  return ajouterVolet(dialogue);
}

const MARGE = 12; // entre la liste et le bord de l'écran
const ECART = 6; // entre la liste et le bouton

// Un petit volet qui se déroule sous le bouton touché, ou au-dessus quand il n'y a pas la place dessous.
export function ouvrirPres(bouton, titre, contenu) {
  const dialogue = petitVolet('volet-pres', titre, contenu);
  const volet = ajouterVolet(dialogue);
  fermerACote(dialogue, volet);

  let place = bouton.getBoundingClientRect();
  const hauteur = dialogue.offsetHeight;
  const auDessus = hauteur > innerHeight - place.bottom - MARGE && place.top > innerHeight - place.bottom;
  dialogue.classList.toggle('volet-dessus', auDessus);

  function placer() {
    // Le bouton a pu être redessiné entre-temps : la liste reste où elle est.
    if (bouton.isConnected) place = bouton.getBoundingClientRect();
    const large = document.documentElement.clientWidth;
    const gauche = Math.max(MARGE, Math.min(place.left, large - dialogue.offsetWidth - MARGE));
    Object.assign(dialogue.style, {
      left: `${gauche}px`,
      top: auDessus ? 'auto' : `${place.bottom + ECART}px`,
      bottom: auDessus ? `${innerHeight - place.top + ECART}px` : 'auto',
      maxHeight: `${(auDessus ? place.top : innerHeight - place.bottom) - ECART - MARGE}px`
    });
    dialogue.style.setProperty('--sort-de', `${Math.round(place.left + place.width / 2 - gauche)}px`);
  }
  placer();
  // Le clavier qui se ferme, ou le téléphone qu'on tourne, déplacent le bouton.
  addEventListener('resize', placer);
  addEventListener('scroll', placer);
  volet.quitter = () => { removeEventListener('resize', placer); removeEventListener('scroll', placer); };
  return volet;
}

// Une liste de choix : [{ cle, nom, detail, icone }].
const listeChoix = (choix, actuel) => `<ul class="volet-choix">${choix.map((c) => `
    <li><button type="button" data-cle="${sur(c.cle)}" ${c.cle === actuel ? 'aria-current="true"' : ''}>
      ${c.icone ? dessin(c.icone) : ''}<span>${sur(c.nom)}${c.detail ? `<small class="discret">${sur(c.detail)}</small>` : ''}</span></button></li>`).join('')}</ul>`;

function auChoix(volet, choisi) {
  volet.zone.addEventListener('click', (e) => {
    const touche = e.target.closest('[data-cle]');
    if (!touche) return;
    volet.zone.closest('dialog').classList.add('choisi');
    volet.fermer();
    choisi(touche.dataset.cle);
  });
}

// Sous le bouton touché.
export function choisirDans(bouton, titre, choix, actuel, choisi) {
  auChoix(ouvrirPres(bouton, titre, listeChoix(choix, actuel)), choisi);
}

// Un menu qui monte du bas et prend toute la largeur. « question » : le titre se voit.
export function choisirEnBas(titre, choix, choisi, question = false) {
  const dialogue = petitVolet('volet-bas', titre, listeChoix(choix, ''));
  if (question) dialogue.querySelector('h2').className = 'volet-question';
  const volet = ajouterVolet(dialogue);
  fermerACote(dialogue, volet);
  auChoix(volet, choisi);
}

// Une question au milieu de l'écran, avec ses réponses dessous. Toucher à côté la ferme.
export function demanderAuCentre(question, choix, choisi) {
  const dialogue = petitVolet('volet-centre', question, listeChoix(choix, ''));
  dialogue.querySelector('h2').className = 'volet-question';
  const volet = ajouterVolet(dialogue);
  fermerACote(dialogue, volet);
  auChoix(volet, choisi);
}

// Le bouton qui ouvre un volet et montre le choix fait.
export const pilule = (nom, texte, choisi = true) =>
  `<button type="button" class="pilule ${choisi ? '' : 'pilule-vide'}" data-pilule="${nom}"><span>${sur(texte)}</span>${dessin('bas')}</button>`;

// Qui peut lire : tout le monde, ou seulement l'administratrice.
export const piluleAudience = (prive) => pilule('audience', t(prive ? 'seulementMaah' : 'toutLeMonde'));

// Où un post de l'administratrice s'affiche dans Home. « ailleurs » : où on le trouve quand il n'y est pas ;
// rien pour un Chit chat, que personne ne pourrait plus trouver.
const PLACES = { fil: ['dansLeFil', 'dansLeFilAide'], une: ['aLaUne', 'aLaUneAide'], ailleurs: ['pasDansHome'] };
export const pilulePlace = (place) => pilule('place', t(PLACES[place][0]));

export function choisirPlace(bouton, place, ailleurs, choisi) {
  choisirDans(bouton, t('ouAfficher'), Object.entries(PLACES).filter(([cle]) => cle !== 'ailleurs' || ailleurs)
    .map(([cle, [nom, aide]]) => ({ cle, nom: t(nom), detail: t(aide || ailleurs) })), place, choisi);
}

export function choisirAudience(bouton, prive, choisi) {
  choisirDans(bouton, t('quiPeutLire'), [
    { cle: 'tous', nom: t('toutLeMonde'), icone: 'monde' },
    { cle: 'prive', nom: t('seulementMaah'), icone: 'cadenas' }
  ], prive ? 'prive' : 'tous', (cle) => choisi(cle === 'prive'));
}
