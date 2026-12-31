// Les photos de profil, à côté des noms. Sans photo, on voit l'initiale.
// Les textes n'attendent jamais les photos : elles se posent dès que leur adresse est connue.

import { adressesImages, adresseGardee } from './memoire.js';
import { sur, dessin } from './commun.js';

const chemins = new Map(); // membre → sa photo dans le rangement

const image = (adresse) => `<img src="${sur(adresse)}" alt="">`;

export function portrait(membre, nom, grand = false) {
  const adresse = chemins.has(membre) && adresseGardee(chemins.get(membre));
  return `<span class="portrait${grand ? ' portrait-grand' : ''}" data-portrait="${sur(membre)}" aria-hidden="true">${
    nom ? sur([...nom][0].toUpperCase()) : dessin('profil')}${adresse ? image(adresse) : ''}</span>`;
}

// « gens » : des { id, photo }, donnés par lesPseudos.
export async function connaitrePhotos(gens) {
  chemins.clear();
  gens.forEach((g) => { if (g.photo) chemins.set(g.id, g.photo); });
  await renouvelerPhotos();
}

// L'adresse d'une photo ne marche qu'une heure : une fois passée, il en faut une nouvelle.
export async function renouvelerPhotos() {
  if (!chemins.size) return;
  try { await adressesImages([...chemins.values()]); } catch (erreur) {
    console.warn('photos', erreur && erreur.message);
    return;
  }
  document.querySelectorAll('[data-portrait]').forEach((p) => {
    const adresse = chemins.has(p.dataset.portrait) && adresseGardee(chemins.get(p.dataset.portrait));
    if (adresse && !p.querySelector('img')) p.insertAdjacentHTML('beforeend', image(adresse));
  });
}

// Une photo changée ou retirée entre-temps : l'initiale revient.
document.addEventListener('error', (e) => {
  if (e.target.matches?.('.portrait img')) e.target.remove();
}, true);
