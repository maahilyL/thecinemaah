// Choisir des images, et les réduire avant l'envoi.

import { t } from './textes.js';
import { dessin } from './commun.js';

// Réduit une photo avant l'envoi : 1600 points de côté au plus, en JPEG.
// Une photo d'iPhone de 3 à 5 Mo descend en général sous 500 Ko.

const COTE_MAX = 1600;
const POIDS_MAX = 2 * 1024 * 1024; // la limite fixée dans Supabase

export async function reduireImage(fichier) {
  const adresse = URL.createObjectURL(fichier);
  try {
    const image = new Image();
    image.src = adresse;
    await image.decode();
    const echelle = Math.min(1, COTE_MAX / Math.max(image.naturalWidth, image.naturalHeight));
    const toile = document.createElement('canvas');
    toile.width = Math.round(image.naturalWidth * echelle);
    toile.height = Math.round(image.naturalHeight * echelle);
    const dessin = toile.getContext('2d');
    dessin.fillStyle = '#ffffff'; // le JPEG n'a pas de transparence
    dessin.fillRect(0, 0, toile.width, toile.height);
    dessin.drawImage(image, 0, 0, toile.width, toile.height);
    for (const qualite of [0.82, 0.6, 0.4]) {
      const reduite = await new Promise((fin) => toile.toBlob(fin, 'image/jpeg', qualite));
      if (reduite && reduite.size <= POIDS_MAX) {
        reduite.format = `${toile.width}x${toile.height}`;
        return reduite;
      }
    }
    throw new Error('image trop lourde');
  } finally {
    URL.revokeObjectURL(adresse);
  }
}

const IMAGES_MAX = 4;

// Les images choisies et pas encore envoyées, gardées tant que l'appli reste ouverte.
const enCours = new Map();
export function imagesEnCours(cle) {
  if (!enCours.has(cle)) enCours.set(cle, []);
  return enCours.get(cle);
}
export const oublierImages = (cle) => (cle ? enCours.delete(cle) : enCours.clear());

export const champImages = () => `<div class="apercus"></div>
  <label class="ajout-image">${dessin('image')}<span>${t('ajouterImages')}</span>
    <input type="file" accept="image/*" multiple>
  </label>`;

// Fait marcher ce champ dans un formulaire. « change » est appelé à chaque changement ;
// « enPreparation » dit si une photo est encore en train d'être réduite.
export function brancherImages(form, images, change = () => {}) {
  const choix = form.querySelector('.ajout-image input');
  const apercus = form.querySelector('.apercus');
  const message = form.querySelector('.message');
  let reductions = 0;

  function dessinerApercus() {
    apercus.innerHTML = '';
    images.forEach((image, i) => {
      const cadre = document.createElement('div');
      const vue = document.createElement('img');
      vue.src = URL.createObjectURL(image);
      vue.alt = '';
      vue.onload = () => URL.revokeObjectURL(vue.src);
      const retirer = document.createElement('button');
      retirer.type = 'button';
      retirer.textContent = '×';
      retirer.setAttribute('aria-label', `${t('retirerImage')} ${i + 1}`);
      retirer.addEventListener('click', () => { images.splice(images.indexOf(image), 1); dessinerApercus(); });
      cadre.append(vue, retirer);
      apercus.append(cadre);
    });
    change();
  }

  choix.addEventListener('change', async () => {
    const fichiers = [...choix.files];
    choix.value = '';
    message.textContent = t('preparationImages');
    reductions += 1;
    change();
    let souci = '';
    for (const fichier of fichiers) {
      if (images.length >= IMAGES_MAX) { souci = t('quatreImages'); break; }
      try { images.push(await reduireImage(fichier)); } catch (erreur) {
        console.warn('image', erreur && erreur.message);
        souci = t('imageIllisible');
      }
    }
    reductions -= 1;
    message.textContent = souci;
    dessinerApercus();
  });
  const etat = { get enPreparation() { return reductions > 0; } };
  queueMicrotask(dessinerApercus); // une fois « etat » connu de l'appelant
  return etat;
}
