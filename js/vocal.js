// Les vocaux : enregistrer sa voix en écrivant, et écouter celles des autres.
//
// Un seul lecteur de son pour toute l'appli, en dehors de la page : une liste redessinée pendant
// l'écoute ne la coupe pas, et lancer un vocal arrête celui d'avant. Rien ne se charge avant qu'on le touche.

import { adressesImages, adresseGardee } from './memoire.js';
import { t } from './textes.js';
import { sur, dessin } from './commun.js';

const LE_PLUS = 120; // secondes (décidé par M)

// La durée est dans le nom du fichier : « …-83s.m4a ».
const dureeDe = (chemin) => Number(chemin.match(/-(\d+)s\.\w+$/)?.[1] || 0);
const enMinutes = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// « Vocal · 1:23 », là où on ne peut pas l'écouter (une carte à la une, le dernier commentaire du fil).
export const nomDuVocal = (medias) => (medias?.length ? `${t('vocal')} · ${enMinutes(dureeDe(medias[0]))}` : '');

// --- Écouter ---

const son = new Audio();
son.preload = 'none';
let courant = ''; // le vocal qui est dans le lecteur
const locaux = new Map(); // ceux qu'on vient d'enregistrer : chemin → adresse dans le téléphone

const lecteur = (chemin) => `<div class="vocal" data-vocal="${sur(chemin)}">
  <button type="button" class="vocal-jouer" aria-label="${t('ecouterVocal')}">${dessin('lire')}</button>
  <input type="range" min="0" max="${dureeDe(chemin)}" step="0.1" value="0" aria-label="${t('avancerVocal')}">
  <span class="discret vocal-temps">${enMinutes(dureeDe(chemin))}</span></div>`;

export function lesVocaux(medias) {
  if (!medias?.length) return '';
  if (courant) requestAnimationFrame(montrerEtat); // une liste redessinée pendant l'écoute
  return medias.map(lecteur).join('');
}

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

// Un vocal retiré ou parti : on arrête de l'écouter, et le téléphone peut l'oublier.
function oublierLocal(chemin) {
  if (courant === chemin) { son.pause(); courant = ''; }
  if (locaux.has(chemin)) URL.revokeObjectURL(locaux.get(chemin));
  locaux.delete(chemin);
}

// --- Enregistrer ---

const attendre = (promesse, secondes) => Promise.race([promesse,
  new Promise((_, non) => { setTimeout(() => non(new Error('trop long')), secondes * 1000); })]);

const format = () => ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm'].find((f) => MediaRecorder.isTypeSupported(f));

// Enregistre jusqu'à ce qu'on arrête. Donne le fichier, avec sa durée dans son nom, ou null si la personne
// est partie. « commence » reçoit de quoi arrêter ; « avance », les secondes passées.
async function enregistrer(place, commence, avance) {
  let flux = null;
  let compte = null;
  let ecran = null;
  let auLoin = null;
  son.pause();
  try {
    // La demande d'accès peut attendre une réponse : pas de limite de temps ici.
    flux = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (!place.isConnected) return null;
    const type = format();
    const machine = new MediaRecorder(flux, { ...(type && { mimeType: type }), audioBitsPerSecond: 64000 });
    const morceaux = [];
    machine.ondataavailable = (e) => { if (e.data.size) morceaux.push(e.data); };
    const partie = new Promise((oui, non) => { machine.onstart = oui; machine.onerror = (e) => non(e.error || new Error('erreur')); });
    const finie = new Promise((oui) => { machine.onstop = oui; });
    machine.start();
    await attendre(partie, 5);
    // Sans ça, le téléphone se verrouille au bout d'un moment et coupe le micro.
    navigator.wakeLock?.request('screen').then((v) => { if (compte) ecran = v; else v.release(); }).catch(() => {});
    const debut = Date.now();
    const passees = () => (Date.now() - debut) / 1000;
    await new Promise((arreter) => {
      commence(arreter);
      avance(0);
      compte = setInterval(() => {
        avance(Math.min(LE_PLUS, passees()));
        if (passees() >= LE_PLUS || !place.isConnected) arreter();
      }, 200);
      // Un appel, ou l'appli mise de côté : on garde ce qui est déjà enregistré.
      auLoin = () => { if (document.hidden) arreter(); };
      document.addEventListener('visibilitychange', auLoin);
      flux.getAudioTracks()[0]?.addEventListener('ended', arreter);
    });
    const duree = Math.min(LE_PLUS, Math.max(1, Math.round(passees())));
    if (machine.state !== 'inactive') machine.stop();
    await attendre(finie, 5);
    if (!place.isConnected) return null;
    // Le rangement n'accepte que le nom simple du format.
    const simple = (machine.mimeType || type || 'audio/mp4').split(';')[0];
    const fichier = new Blob(morceaux, { type: simple });
    if (fichier.size < 1000) throw new Error('vide');
    fichier.nom = `${crypto.randomUUID()}-${duree}s.${simple.endsWith('webm') ? 'webm' : 'm4a'}`;
    return fichier;
  } finally {
    clearInterval(compte);
    compte = null;
    ecran?.release().catch(() => {});
    if (auLoin) document.removeEventListener('visibilitychange', auLoin);
    flux?.getTracks().forEach((piste) => piste.stop());
  }
}

// Le vocal dans un formulaire. « bouton » : celui qui commence, s'il est rangé ailleurs que dans « place ».
//   lire()          le chemin du vocal choisi, ou rien
//   garder(fichier) le range ; retirer() l'enlève
//   change()        à chaque changement ; « enregistre » dit si le micro est ouvert
export function brancherEnregistreur(place, bouton, { lire, garder, retirer, change = () => {} }) {
  let arreter = null;
  let occupe = false;
  let souci = '';

  function dessiner() {
    const chemin = lire();
    bouton.hidden = occupe || Boolean(chemin);
    if (!occupe) {
      place.innerHTML = (chemin ? `${lesVocaux([chemin])}
        <p class="actions"><button type="button" class="lien" data-recommencer>${t('recommencer')}</button>
          <button type="button" class="lien" data-enlever>${t('supprimer')}</button></p>` : '')
        + (souci ? `<p class="discret" role="status">${souci}</p>` : '');
    }
    change();
  }

  async function commencer() {
    if (occupe) return;
    occupe = true;
    souci = '';
    place.innerHTML = `<p class="discret" role="status">${t('accepterMicro')}</p>`;
    dessiner();
    try {
      const fichier = await enregistrer(place, (fin) => {
        arreter = fin;
        place.innerHTML = `<div class="enregistrement"><span class="point-rouge"></span>
          <span class="enregistrement-temps"></span><span class="discret">/ ${enMinutes(LE_PLUS)}</span>
          <button type="button" data-arreter>${dessin('carre')}<span>${t('arreter')}</span></button></div>`;
      }, (s) => {
        const temps = place.querySelector('.enregistrement-temps');
        if (temps) temps.textContent = enMinutes(s);
      });
      if (fichier) {
        place.innerHTML = `<p class="discret" role="status">${t('chargement')}</p>`;
        await garder(fichier);
      }
    } catch (erreur) {
      console.warn('micro', erreur && erreur.name, erreur && erreur.message);
      souci = t(erreur?.name === 'NotAllowedError' ? 'microRefuse' : 'vocalRate');
    }
    arreter = null;
    occupe = false;
    if (place.isConnected) dessiner();
  }

  bouton.addEventListener('click', commencer);
  place.addEventListener('click', (e) => {
    if (e.target.closest('[data-arreter]')) arreter?.();
    if (e.target.closest('[data-recommencer]')) commencer();
    if (e.target.closest('[data-enlever]')) { retirer(); souci = ''; dessiner(); }
  });
  queueMicrotask(dessiner); // une fois la réponse connue de l'appelant
  return { get enregistre() { return occupe; } };
}

// Le vocal enregistré et pas encore envoyé, gardé tant que l'appli reste ouverte (comme les images).
const enCours = new Map();
export function vocauxEnCours(cle) {
  if (!enCours.has(cle)) enCours.set(cle, []);
  return enCours.get(cle);
}
export function oublierVocaux(cle) {
  for (const c of cle ? [cle] : [...enCours.keys()]) {
    enCours.get(c)?.forEach((v) => oublierLocal(v.nom));
    enCours.delete(c);
  }
}

// Le texte passe d'un brouillon à l'autre (tout le monde, ou Maah seule) : son vocal le suit.
export function deplacerVocaux(de, vers) {
  if (enCours.get(de)?.length) enCours.set(vers, enCours.get(de));
  enCours.delete(de);
}

export const garderLocal = (chemin, fichier) => locaux.set(chemin, URL.createObjectURL(fichier));

// Fait marcher le bouton « Vocal » d'un formulaire (voir champMedias, images.js). « vocaux » : la liste où le ranger.
export const brancherVocal = (form, vocaux, change) => brancherEnregistreur(
  form.querySelector('.vocal-prepare'), form.querySelector('[data-enregistrer]'), {
    lire: () => vocaux[0]?.nom,
    garder: (fichier) => {
      vocaux.forEach((v) => oublierLocal(v.nom));
      vocaux.splice(0, vocaux.length, fichier);
      garderLocal(fichier.nom, fichier);
    },
    retirer: () => vocaux.splice(0).forEach((v) => oublierLocal(v.nom)),
    change
  });
