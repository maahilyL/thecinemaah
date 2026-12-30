// Une news ou une alerte de l'administratrice sur une fiche, à part de l'avant-propos. Facultative, et une
// à la fois. Elle reste visible quand les commentaires sont masqués.

import { annoncer, prevenir, uneFiche } from './memoire.js';
import { t } from './textes.js';
import { sur, selonLangue, introuvable, dessin } from './commun.js';
import { demanderAuCentre } from './fenetre.js';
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
  // Une première news prévient ceux qui ont la fiche en favori. Pour une news changée, elle choisit :
  // c'est peut-être une nouvelle news, ou juste une faute corrigée.
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const nouveau = texte.value.trim();
    if (!fiche.annonce || !nouveau || nouveau === fiche.annonce) { enregistrer(nouveau, false); return; }
    demanderAuCentre(t('prevenirEncore'), [['oui', 'ouiPrevenir'], ['non', 'nonPrevenir'], ['annuler', 'annuler']]
      .map(([cle, nom]) => ({ cle, nom: t(nom) })), (choix) => { if (choix !== 'annuler') enregistrer(nouveau, choix === 'oui'); });
  });

  async function enregistrer(nouveau, encore) {
    envoyer.disabled = true;
    message.textContent = '';
    try {
      if (await annoncer(fiche.id, nouveau, encore)) prevenir('annonce', fiche.id);
      finirBrouillon(cle);
      if (form.isConnected) terminer('#/oeuvre/' + adresse);
    } catch (erreur) {
      console.warn('annonce', erreur && erreur.message);
      message.textContent = t('petitProbleme');
      envoyer.disabled = false;
    }
  }
}
