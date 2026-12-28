// La nature d'une entrée libre : un livre, une expo, un podcast, ou ce qu'on écrit soi-même.
// Elle change les mots du bouton : on lit un livre, on écoute un podcast, on voit une expo.
// La base garde le mot français pour les natures connues ; l'écran le montre dans la langue choisie.

import { t } from './textes.js';
import { sur } from './commun.js';
import { fichesDeCategorie, siConnu } from './memoire.js';

const CONNUES = { Livre: 'livre', Expo: 'expo', Podcast: 'podcast' };
const LU = /\b(livre|roman|bd|bande dessin|manga|essai|recueil|nouvelle|article|magazine|book|novel|comic|essay)s?\b/i;
const ECOUTE = /\b(podcast|album|musique|chanson|playlist|music|song)s?\b/i;

export const nomNature = (genre) => (Object.hasOwn(CONNUES, genre || '') ? t(CONNUES[genre]) : genre || '');

// Ce que dit le bouton : [avant de l'avoir touché, après].
export function motsNature(genre) {
  if (LU.test(genre || '')) return [t('jeLaiLu'), t('lu')];
  if (ECOUTE.test(genre || '')) return [t('jeLaiEcoute'), t('ecoute')];
  return [t('jeLaiVu'), t('vu')];
}

const choix = (valeur, nom, coche) =>
  `<label><input type="radio" name="nature" value="${sur(valeur)}" ${coche ? 'checked' : ''}><span>${sur(nom)}</span></label>`;

// À mettre dans un formulaire, puis à brancher avec brancherNature.
export const champNature = () => '<fieldset class="nature" id="nature"></fieldset>';

// Répond avec une fonction qui donne la nature choisie, ou null.
export function brancherNature(form, actuelle) {
  const zone = form.querySelector('#nature');
  let touchee = false;

  function dessiner(siennes) {
    const noms = [...new Set([...Object.keys(CONNUES), ...siennes, actuelle].filter(Boolean))];
    zone.innerHTML = `<legend>${t('nature')}</legend>
      <div class="nature-choix">${noms.map((n) => choix(n, nomNature(n), n === actuelle)).join('')}${choix('', t('autreChose'), false)}</div>
      <input type="text" id="nature-libre" maxlength="40" autocomplete="off" aria-label="${t('nature')}" placeholder="${t('natureLibre')}" hidden>`;
  }
  dessiner([]);
  // Les natures déjà écrites sur d'autres fiches deviennent des choix.
  siConnu(() => fichesDeCategorie('autre')).then((fiches) => {
    if (!touchee && zone.isConnected) dessiner(fiches.map((f) => f.genre));
  }).catch((erreur) => console.warn('natures', erreur && erreur.message));

  zone.addEventListener('change', (e) => {
    touchee = true;
    if (e.target.name !== 'nature') return;
    const libre = zone.querySelector('#nature-libre');
    libre.hidden = e.target.value !== '';
    if (!libre.hidden) libre.focus();
  });
  return () => {
    const touche = zone.querySelector('[name=nature]:checked');
    if (!touche) return null;
    return touche.value || zone.querySelector('#nature-libre').value.trim() || null;
  };
}
