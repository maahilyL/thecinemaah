// Le nombre affiché sur « Profil », dans la barre du bas : les fiches à valider
// (pour l'administratrice) et les messages privés pas encore lus.

import { t } from './textes.js';

const nombres = { aValider: 0, messages: 0 };

export const combienDe = (quoi) => nombres[quoi];

export function compter(quoi, nombre) {
  nombres[quoi] = nombre;
  dessinerCompteur();
}

export function dessinerCompteur() {
  const onglet = document.querySelector('#barre [data-onglet=profil]');
  if (!onglet) return;
  onglet.querySelector('.compteur')?.remove();
  const total = nombres.aValider + nombres.messages;
  if (total) onglet.insertAdjacentHTML('beforeend', `<b class="compteur" aria-label="${t('duNouveau')} : ${total}">${total}</b>`);
}
