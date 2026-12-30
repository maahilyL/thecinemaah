// Ce que l'administratrice masque aux autres : tous les commentaires d'une fiche ou d'un épisode, ou un
// seul post, un seul commentaire. C'est la base qui trie : chacun ne voit plus que ce qu'il a écrit
// lui-même, et elle voit tout.

import { masquerCommentaires, masquerPublication, masquerCommentaire } from './memoire.js';
import { t } from './textes.js';

let admin = false;
export function reglerMasquer(estAdministratrice) { admin = estAdministratrice; }

// --- Toute une fiche, ou un épisode ---

// L'œuvre entière est masquée, ou cet épisode.
export const sontMasques = (oeuvre, episode) => Boolean(oeuvre.commentaires_masques || episode?.commentaires_masques);

export const phraseMasques = () => t(admin ? 'commentairesMasquesAdmin' : 'commentairesMasques');

const nomLien = (quoi) => t(quoi.commentaires_masques ? 'montrerCommentaires' : 'masquerCommentaires');
export const lienMasques = (quoi) => `<button type="button" class="lien" data-masques>${nomLien(quoi)}</button>`;

// « quoi » : la fiche ou l'épisode. « suite » met le reste de la page d'accord.
export function brancherMasques(zone, quoi, oeuvreId, episodeId, suite = () => {}) {
  const lien = zone?.querySelector('[data-masques]');
  if (!lien) return;
  const mettre = (masques) => {
    quoi.commentaires_masques = masques;
    lien.textContent = nomLien(quoi);
    suite();
  };
  // Il change sous le doigt ; en cas de panne, il revient comme avant.
  let occupe = false;
  lien.addEventListener('click', async () => {
    if (occupe) return;
    occupe = true;
    const avant = Boolean(quoi.commentaires_masques);
    mettre(!avant);
    try { await masquerCommentaires(oeuvreId, episodeId, !avant); } catch (erreur) {
      console.warn('masquer', erreur && erreur.message);
      mettre(avant);
      alert(t('petitProbleme'));
    }
    occupe = false;
  });
}

// --- Un seul post, ou un seul commentaire ---

// « sorte » : publication ou commentaire.
export const boutonMasquer = (sorte, element) => (admin ? bouton(`${sorte}/${element.id}`, element.masque) : '');
const bouton = (cle, masque) => `<button type="button" class="lien" data-masquer="${cle}"
  aria-pressed="${Boolean(masque)}">${t(masque ? 'masqueMontrer' : 'masquer')}</button>`;

const enRoute = new Set();
document.addEventListener('click', async (e) => {
  const touche = e.target.closest('[data-masquer]');
  if (!touche) return;
  const cle = touche.dataset.masquer;
  if (enRoute.has(cle)) return;
  enRoute.add(cle);
  const avant = touche.getAttribute('aria-pressed') === 'true';
  const mettre = (masque) => document.querySelectorAll(`[data-masquer="${cle}"]`).forEach((b) => { b.outerHTML = bouton(cle, masque); });
  mettre(!avant);
  const [sorte, id] = cle.split('/');
  try { await (sorte === 'publication' ? masquerPublication : masquerCommentaire)(Number(id), !avant); } catch (erreur) {
    console.warn('masquer', erreur && erreur.message);
    mettre(avant);
    alert(t('petitProbleme'));
  }
  enRoute.delete(cle);
});
