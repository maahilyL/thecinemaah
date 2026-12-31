// Les vocaux et les vidéos filmées, dans un post, un commentaire ou un message : les montrer, et les joindre en écrivant.
// Un vocal et une vidéo au plus par texte.

import { t } from './textes.js';
import { enMinutes, dureeDe, estFilm, garderLocal, oublierLocal } from './capter.js';
import { unVocal, enregistrerVocal } from './vocal.js';
import { unFilm, filmer } from './film.js';

export const lesMedias = (medias, sansImage) => (medias || []).map((m) => (estFilm(m) ? unFilm(m, sansImage) : unVocal(m))).join('');

// « Vocal · 1:23 », là où on ne peut pas l'écouter (une carte à la une, le dernier commentaire du fil).
export const nomDuMedia = (medias) => (medias?.length
  ? `${t(estFilm(medias[0]) ? 'blocVideo' : 'vocal')} · ${enMinutes(dureeDe(medias[0]))}` : '');

// Enregistrer dans « place ». « bouton » : celui qui commence. « film » : la caméra, sinon le micro.
//   lire()          le chemin de ce qui est choisi, ou rien
//   garder(fichier) le range ; retirer() l'enlève
//   change()        à chaque changement ; « enregistre » dit si un enregistrement est en cours
export function brancherCapture(place, bouton, { film = false, lire, garder, retirer, change = () => {} }) {
  let occupe = false;
  let souci = '';

  function dessiner() {
    const chemin = lire();
    bouton.hidden = occupe || Boolean(chemin);
    if (!occupe) {
      place.innerHTML = (chemin ? `${lesMedias([chemin])}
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
    dessiner();
    try {
      const fichier = await (film ? filmer() : enregistrerVocal(place));
      if (fichier) {
        place.innerHTML = `<p class="discret" role="status">${t('chargement')}</p>`;
        await garder(fichier);
      }
    } catch (erreur) {
      console.warn('enregistrer', erreur && erreur.name, erreur && erreur.message);
      souci = t(erreur?.name === 'NotAllowedError' ? (film ? 'cameraRefusee' : 'microRefuse') : 'vocalRate');
    }
    occupe = false;
    if (place.isConnected) dessiner();
  }

  bouton.addEventListener('click', commencer);
  place.addEventListener('click', (e) => {
    if (e.target.closest('[data-recommencer]')) commencer();
    if (e.target.closest('[data-enlever]')) { retirer(); souci = ''; dessiner(); }
  });
  queueMicrotask(dessiner); // une fois la réponse connue de l'appelant
  return { get enregistre() { return occupe; } };
}

// Ce qui est enregistré et pas encore envoyé, gardé tant que l'appli reste ouverte (comme les images).
const enCours = new Map();
export function mediasEnCours(cle) {
  if (!enCours.has(cle)) enCours.set(cle, []);
  return enCours.get(cle);
}
export function oublierMedias(cle) {
  for (const c of cle ? [cle] : [...enCours.keys()]) {
    enCours.get(c)?.forEach((m) => oublierLocal(m.nom));
    enCours.delete(c);
  }
}

// Le texte passe d'un brouillon à l'autre (tout le monde, ou Maah seule) : son vocal et sa vidéo le suivent.
export function deplacerMedias(de, vers) {
  if (enCours.get(de)?.length) enCours.set(vers, enCours.get(de));
  enCours.delete(de);
}

// Fait marcher « Vocal » et « Vidéo » dans un formulaire (voir champMedias, images.js). « medias » : la liste où les ranger.
export function brancherMedias(form, medias, change) {
  const captures = [];
  for (const film of [false, true]) {
    const place = form.querySelector(film ? '.film-prepare' : '.vocal-prepare');
    const sien = () => medias.find((m) => estFilm(m.nom) === film);
    const retirer = () => {
      if (!sien()) return;
      oublierLocal(sien().nom);
      medias.splice(medias.indexOf(sien()), 1);
    };
    captures.push(brancherCapture(place, form.querySelector(film ? '[data-filmer]' : '[data-enregistrer]'), {
      film, retirer, change,
      lire: () => sien()?.nom,
      garder: (fichier) => { retirer(); medias.push(fichier); garderLocal(fichier.nom, fichier); }
    }));
  }
  return { get enregistre() { return captures.some((c) => c.enregistre); } };
}
