// La page d'un membre, quand on touche son nom : ses favoris sur une ligne, s'il les montre,
// puis ses posts. La même pour tout le monde, lui compris. Chacun n'y voit que ce qu'il a le droit de lire.

import { publicationsDuMembre, favorisDe, lesPseudos } from './memoire.js';
import { portrait } from './portraits.js';
import { t } from './textes.js';
import { sur, introuvable, dessin } from './commun.js';
import { grille } from './fiches.js';
import { remplir, chargerPseudos } from './publications.js';
import { immobile } from './passage.js';

const SUR_LA_LIGNE = 4; // la même valeur que dans style.css
const deroules = new Set(); // les pages où l'on a touché « Voir plus », pour les retrouver ainsi en revenant

const boutonPlus = (ouvert) => `<button type="button" class="voir-plus" aria-expanded="${ouvert}" aria-controls="ses-favoris">
  <span>${t(ouvert ? 'voirMoins' : 'voirPlus')}</span>${dessin('bas')}</button>`;

export async function ecranMembre(page, id) {
  // Les deux sont demandés ensemble ; une panne des posts est traitée par « remplir ».
  publicationsDuMembre(id, 20).catch(() => {});
  const [pseudos, favoris] = await Promise.all([lesPseudos(), favorisDe(id), chargerPseudos([id])]);
  const nom = pseudos.find((p) => p.id === id)?.pseudo;
  if (!nom) return introuvable(page, 'membreIntrouvable');
  // Sur sa propre page, on voit ce que les autres y voient.
  const fiches = id === page.moi.id && !page.moi.favoris_visibles ? [] : favoris;
  const aDerouler = fiches.length > SUR_LA_LIGNE;
  const ouvert = aDerouler && deroules.has(id);

  if (!page.montrer(`
    <div class="tete-profil">${portrait(id, nom, true)}<h1 class="titre-page">${sur(nom)}</h1></div>
    ${fiches.length ? `<section class="favoris-membre">
      <div class="titre-et-plus"><h2>${t('favoris')}</h2>${aDerouler ? boutonPlus(ouvert) : ''}</div>
      <div id="ses-favoris" ${ouvert ? 'class="deroule"' : ''}>${grille(fiches)}</div>
    </section>
    <h2 class="sous-titre">${t('posts')}</h2>` : ''}
    <div id="publications"></div>`)) return;

  const zone = document.getElementById('ses-favoris');
  document.querySelector('.favoris-membre')?.addEventListener('click', (e) => {
    const bouton = e.target.closest('.voir-plus');
    if (!bouton) return;
    const avant = zone.offsetHeight;
    const oui = zone.classList.toggle('deroule');
    deroules[oui ? 'add' : 'delete'](id);
    bouton.setAttribute('aria-expanded', String(oui));
    bouton.querySelector('span').textContent = t(oui ? 'voirMoins' : 'voirPlus');
    if (!immobile()) {
      zone.animate({ height: [`${avant}px`, `${zone.offsetHeight}px`], overflow: ['hidden', 'hidden'] },
        { duration: 320, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
    }
  });
  await remplir(document.getElementById('publications'), (n, avant) => publicationsDuMembre(id, n, avant), true, t('rienIci'));
}
