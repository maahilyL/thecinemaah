// La page d'un membre, quand on touche son nom : ses posts et, s'il les montre, ses favoris.
// La même pour tout le monde, lui compris. Chacun n'y voit que ce qu'il a le droit de lire.

import { publicationsDuMembre, favorisDe, lesPseudos } from './memoire.js';
import { t } from './textes.js';
import { sur, introuvable } from './commun.js';
import { grille } from './fiches.js';
import { remplir } from './publications.js';

const ouverts = new Map(); // la partie ouverte sur chaque page, pour la retrouver en revenant

export async function ecranMembre(page, id) {
  // Les deux sont demandés ensemble ; une panne des posts est traitée par « remplir ».
  publicationsDuMembre(id, 20).catch(() => {});
  const [pseudos, favoris] = await Promise.all([lesPseudos(), favorisDe(id)]);
  const nom = pseudos.find((p) => p.id === id)?.pseudo;
  if (!nom) return introuvable(page, 'membreIntrouvable');
  // Sur sa propre page, on voit ce que les autres y voient.
  const fiches = id === page.moi.id && !page.moi.favoris_visibles ? [] : favoris;
  const ouverte = fiches.length ? ouverts.get(id) || 'posts' : 'posts';

  const onglet = (cle, texte) => `<button type="button" role="tab" id="membre-${cle}" aria-controls="de-${cle}"
    data-partie="${cle}" aria-selected="${ouverte === cle}">${texte}</button>`;
  const partie = (cle, contenu) => `<div ${fiches.length ? `role="tabpanel" aria-labelledby="membre-${cle}"` : ''}
    id="de-${cle}" ${ouverte === cle ? '' : 'hidden'}>${contenu}</div>`;
  if (!page.montrer(`
    <h1 class="titre-page">${sur(nom)}</h1>
    ${fiches.length ? `<div class="onglets" role="tablist" data-onglet="${ouverte === 'favoris' ? 'deuxieme' : 'premier'}">
      ${onglet('posts', t('posts'))}${onglet('favoris', t('favoris'))}</div>` : ''}
    ${partie('posts', '<div id="publications"></div>')}
    ${fiches.length ? partie('favoris', grille(fiches)) : ''}`)) return;

  const barre = document.querySelector('#app > .ecran .onglets');
  barre?.addEventListener('click', (e) => {
    const choisie = e.target.closest('[data-partie]')?.dataset.partie;
    if (!choisie) return;
    ouverts.set(id, choisie);
    barre.dataset.onglet = choisie === 'favoris' ? 'deuxieme' : 'premier';
    for (const cle of ['posts', 'favoris']) {
      document.getElementById('membre-' + cle).setAttribute('aria-selected', String(cle === choisie));
      document.getElementById('de-' + cle).hidden = cle !== choisie;
    }
  });
  await remplir(document.getElementById('publications'), (n, avant) => publicationsDuMembre(id, n, avant), true, t('rienIci'));
}
