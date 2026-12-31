// Les vocaux : enregistrer sa voix en écrivant, et écouter celles des autres.
//
// Un seul lecteur de son pour toute l'appli, en dehors de la page : une liste redessinée pendant
// l'écoute ne la coupe pas, et lancer un vocal arrête celui d'avant. Rien ne se charge avant qu'on le touche.

import { adressesImages, adresseGardee } from './memoire.js';
import { t } from './textes.js';
import { sur, dessin } from './commun.js';
import { capter, enMinutes, dureeDe, locaux } from './capter.js';
import { arreterFilms } from './film.js';

const LE_PLUS = 120; // secondes (décidé par M)

// --- Écouter ---

const son = new Audio();
son.preload = 'none';
let courant = ''; // le vocal qui est dans le lecteur

const lecteur = (chemin) => `<div class="vocal" data-vocal="${sur(chemin)}">
  <button type="button" class="vocal-jouer" aria-label="${t('ecouterVocal')}">${dessin('lire')}</button>
  <input type="range" min="0" max="${dureeDe(chemin)}" step="0.1" value="0" aria-label="${t('avancerVocal')}">
  <span class="discret vocal-temps">${enMinutes(dureeDe(chemin))}</span></div>`;

export function unVocal(chemin) {
  if (courant) requestAnimationFrame(montrerEtat); // une liste redessinée pendant l'écoute
  return lecteur(chemin);
}

// Une vidéo qu'on lance arrête le vocal, et l'inverse.
document.addEventListener('play', () => son.pause(), true);
son.addEventListener('play', () => arreterFilms());

function montrerEtat() {
  const lecteurs = [...document.querySelectorAll('[data-vocal]')];
  // On est parti sur un autre écran : le vocal s'arrête.
  if (!son.paused && !lecteurs.some((l) => l.dataset.vocal === courant)) son.pause();
  for (const l of lecteurs) {
    const actif = l.dataset.vocal === courant;
    const joue = String(actif && !son.paused);
    const bouton = l.querySelector('.vocal-jouer');
    if (bouton.dataset.joue !== joue) {
      bouton.dataset.joue = joue;
      bouton.innerHTML = dessin(joue === 'true' ? 'pause' : 'lire');
      bouton.setAttribute('aria-label', t(joue === 'true' ? 'pause' : 'ecouterVocal'));
    }
    const ou = actif ? son.currentTime : 0;
    const barre = l.querySelector('input');
    barre.value = ou;
    barre.style.setProperty('--fait', `${(barre.value / (barre.max || 1)) * 100}%`);
    l.querySelector('.vocal-temps').textContent = enMinutes(ou || dureeDe(l.dataset.vocal));
  }
}
for (const quand of ['play', 'pause', 'timeupdate', 'seeked']) son.addEventListener(quand, montrerEtat);
son.addEventListener('ended', () => { son.currentTime = 0; montrerEtat(); });

const adresseDe = (chemin) => locaux.get(chemin) || adresseGardee(chemin);

// L'iPhone ne lance un son que si on vient de toucher l'écran : l'adresse est donc demandée d'avance,
// avec celles des images. Ici, seulement si elle manque ou si elle est trop vieille.
async function charger(chemin) {
  if (courant === chemin && !son.error) return;
  const adresse = adresseDe(chemin) || (await adressesImages([chemin])).get(chemin);
  if (!adresse) throw new Error('vocal introuvable');
  courant = chemin;
  son.src = adresse;
}

async function ecouter(chemin) {
  if (courant === chemin && !son.paused) { son.pause(); return; }
  try {
    const chargement = charger(chemin);
    if (courant !== chemin || son.error) await chargement;
    await son.play();
  } catch (erreur) {
    if (erreur?.name === 'AbortError') return; // un autre vocal a pris la place
    console.warn('vocal', erreur && erreur.message);
    courant = '';
    montrerEtat();
    alert(t('petitProbleme'));
  }
}

document.addEventListener('click', (e) => {
  const bouton = e.target.closest?.('.vocal-jouer');
  if (bouton) ecouter(bouton.parentElement.dataset.vocal);
});
document.addEventListener('input', async (e) => {
  const chemin = e.target.closest?.('[data-vocal]')?.dataset.vocal;
  if (!chemin) return;
  const ou = Number(e.target.value);
  try {
    await charger(chemin);
    son.currentTime = ou;
    montrerEtat();
  } catch (erreur) { console.warn('vocal', erreur && erreur.message); }
});

// --- Enregistrer ---

// Dans « place », avec le temps qui passe et de quoi arrêter. Donne le fichier, avec sa durée dans son nom,
// ou null si la personne est partie ailleurs.
export async function enregistrerVocal(place) {
  let flux = null;
  son.pause();
  arreterFilms();
  place.innerHTML = `<p class="discret" role="status">${t('accepterMicro')}</p>`;
  try {
    // La demande d'accès peut attendre une réponse : pas de limite de temps ici.
    flux = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (!place.isConnected) return null;
    const pris = await capter(flux, {
      formats: ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm'], debits: { audioBitsPerSecond: 64000 }, max: LE_PLUS,
      present: () => place.isConnected,
      commence(arreter) {
        place.innerHTML = `<div class="enregistrement"><span class="point-rouge"></span>
          <span class="enregistrement-temps"></span><span class="discret">/ ${enMinutes(LE_PLUS)}</span>
          <button type="button" data-arreter>${dessin('carre')}<span>${t('arreter')}</span></button></div>`;
        place.querySelector('[data-arreter]').addEventListener('click', arreter);
      },
      avance(s) { place.querySelector('.enregistrement-temps').textContent = enMinutes(s); }
    });
    if (!pris) return null;
    pris.fichier.nom = `${crypto.randomUUID()}-${pris.duree}s.${pris.fichier.type.endsWith('webm') ? 'webm' : 'm4a'}`;
    return pris.fichier;
  } finally {
    flux?.getTracks().forEach((piste) => piste.stop());
  }
}
