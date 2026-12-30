// Une news ou une alerte de l'administratrice sur une fiche, à part de l'avant-propos. Facultative, et une
// à la fois. Elle reste visible quand les commentaires sont masqués.

import { annoncer, uneFiche } from './memoire.js';
import { t } from './textes.js';
import { sur, selonLangue, introuvable, dessin } from './commun.js';
import { terminer } from './navigation.js';
import { ouvrirBrouillon, noterBrouillon, finirBrouillon } from './brouillons.js';

// Rien d'écrit : rien à cet endroit.
export const blocAnnonce = (fiche) => (fiche.annonce ? `<aside class="annonce">${dessin('megaphone')}<p>${sur(fiche.annonce)}</p></aside>` : '');

export const lienAnnonce = (fiche) => `<a class="lien" href="#/oeuvre/${sur(fiche.adresse)}/annonce">${t('newsOuAlerte')}</a>`;

export async function ecranAnnonce(page, adresse) {
  if (!page.admin) return introuvable(page);
  const cle = `annonce/${adresse}`;
  const [fiche, brouillon] = await Promise.all([uneFiche(adresse), ouvrirBrouillon(cle)]);
  if (!fiche) return introuvable(page);
  if (!page.montrer(`
    <form class="composition composition-annonce" id="form-annonce" novalidate>
      <p class="composition-titre">${sur(selonLangue(fiche, 'titre'))}</p>
      <textarea id="annonce" aria-label="${t('newsOuAlerte')}" rows="4" maxlength="1000" placeholder="${t('annonceAide')}"></textarea>
      <p class="message" role="status"></p>
      <button type="submit" form="form-annonce" data-action-fenetre>${t('enregistrer')}</button>
    </form>`)) return;

  const form = document.getElementById('form-annonce');
  const texte = form.querySelector('textarea');
  const message = form.querySelector('.message');
  const envoyer = document.querySelector('[data-action-fenetre]');
  const grandir = () => { texte.style.height = 'auto'; texte.style.height = `${texte.scrollHeight}px`; };
  texte.value = brouillon || fiche.annonce || '';
  grandir();
  texte.addEventListener('input', () => { noterBrouillon(cle, texte.value); grandir(); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    envoyer.disabled = true;
    message.textContent = '';
    try {
      await annoncer(fiche.id, texte.value.trim());
      finirBrouillon(cle);
      if (form.isConnected) terminer('#/oeuvre/' + adresse);
    } catch (erreur) {
      console.warn('annonce', erreur && erreur.message);
      message.textContent = t('petitProbleme');
      envoyer.disabled = false;
    }
  });
}
