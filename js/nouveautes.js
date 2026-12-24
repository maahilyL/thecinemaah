// Ce que l'administratrice a écrit de nouveau sur les séries mises en favori :
// c'est ce qui allume le point sur « Profil » dans la barre du bas, et sur la série.

import { mesNouveautes, marquerVu } from './donnees.js';
import { t } from './textes.js';

let nouveautes = [];
// Déjà signalées pendant cette visite : on les laisse sur la fiche de la série,
// pour pouvoir toutes les ouvrir l'une après l'autre.
const dejaMontrees = new Map();

const aDuNouveau = () => nouveautes.length > 0;
export const seriesAvecNouveau = () => new Set(nouveautes.map((n) => n.oeuvre_id));

export function oublierNouveautes() {
  nouveautes = [];
  dejaMontrees.clear();
}

export function dessinerPoint() {
  const lien = document.querySelector('#barre [data-onglet="profil"]');
  if (!lien) return;
  lien.classList.toggle('avec-point', aDuNouveau());
  lien.setAttribute('aria-label', aDuNouveau() ? `${t('profil')} (${t('duNouveau')})` : t('profil'));
}

export async function chargerNouveautes() {
  try {
    nouveautes = await mesNouveautes();
  } catch (erreur) {
    console.warn('nouveautés', erreur && erreur.message); // on réessaiera plus tard
  }
  dessinerPoint();
}

async function vu(oeuvreId) {
  const lues = nouveautes.filter((n) => n.oeuvre_id === oeuvreId);
  // La plus récente est la première de la liste.
  await marquerVu(oeuvreId, lues[0].quand);
  nouveautes = nouveautes.filter((n) => n.oeuvre_id !== oeuvreId);
  dessinerPoint();
}

// Ouvrir la fiche d'une série : donne les nouveautés à y montrer, et éteint le point.
export async function nouveautesDeLaFiche(oeuvreId) {
  await chargerNouveautes();
  const neuves = nouveautes.filter((n) => n.oeuvre_id === oeuvreId);
  if (neuves.length) {
    const avant = (dejaMontrees.get(oeuvreId) || [])
      .filter((a) => !neuves.some((n) => n.publication_id === a.publication_id));
    dejaMontrees.set(oeuvreId, [...neuves, ...avant]);
    try { await vu(oeuvreId); } catch (erreur) { console.warn('vu', erreur && erreur.message); }
  }
  return dejaMontrees.get(oeuvreId) || [];
}

// Ouvrir directement une publication (depuis une notification, par exemple) :
// le point s'éteint si c'était la seule nouveauté de cette série.
export async function publicationOuverte(publicationId) {
  await chargerNouveautes();
  const elle = nouveautes.find((n) => n.publication_id === publicationId);
  if (!elle) return;
  if (nouveautes.some((n) => n.oeuvre_id === elle.oeuvre_id && n.publication_id !== publicationId)) return;
  try { await vu(elle.oeuvre_id); } catch (erreur) { console.warn('vu', erreur && erreur.message); }
}
