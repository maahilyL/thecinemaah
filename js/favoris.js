// Les favoris des autres membres, et les publications enregistrées.
// Mes propres favoris sont dans le profil (profil.js).

import { favorisDe, membresAvecFavoris, membresAvecEnregistrements, lesPseudos } from './donnees.js';
import { t } from './textes.js';
import { sur, lienRetour } from './commun.js';
import { grille } from './fiches.js';
import { remplirEnregistrees } from './publications.js';

async function nomDuMembre(id) {
  return (await lesPseudos()).find((p) => p.id === id)?.pseudo || t('sansPseudo');
}

// La liste des autres membres, chacun avec un lien vers sa page.
async function autresMembres(ids, ecran) {
  const pseudos = new Map((await lesPseudos()).map((p) => [p.id, p.pseudo]));
  return `<ul class="liste">${ids.map((id) => `
      <li><a class="ligne-membre" href="#/${ecran}/${sur(id)}">${sur(pseudos.get(id) || t('sansPseudo'))}</a></li>`).join('')}
    </ul>`;
}

export async function ecranFavoris(page, qui) {
  if (qui) {
    const [fiches, nom] = await Promise.all([favorisDe(qui), nomDuMembre(qui)]);
    page.montrer(`
      ${lienRetour('#/favoris', t('favorisDesAutres'))}
      <h1 class="titre-page">${sur(t('favorisDe').replace('{nom}', () => nom))}</h1>
      ${fiches.length ? grille(fiches) : `<p class="explication">${t('aucunFavoriVisible')}</p>`}`);
    return;
  }
  const ids = await membresAvecFavoris();
  const autres = ids.length ? await autresMembres(ids, 'favoris') : `<p class="explication">${t('aucunFavoriVisible')}</p>`;
  page.montrer(`
    ${lienRetour('#/profil', t('profil'))}
    <h1 class="titre-page">${t('favorisDesAutres')}</h1>
    ${autres}`);
}

export async function ecranEnregistres(page, qui) {
  if (qui && qui !== page.moi.id) {
    const nom = await nomDuMembre(qui);
    if (page.montrer(`
      ${lienRetour('#/enregistres', t('enregistres'))}
      <h1 class="titre-page">${sur(t('enregistresDe').replace('{nom}', () => nom))}</h1>
      <div id="publications"></div>`)) remplirEnregistrees(qui, t('rienDEnregistreIci'));
    return;
  }
  // La base ne répond ici qu'à l'administratrice ; les autres ne voient que les leurs.
  const ids = page.admin ? await membresAvecEnregistrements() : [];
  const autres = ids.length
    ? `<h2 class="sous-titre">${t('enregistresDesMembres')}</h2>${await autresMembres(ids, 'enregistres')}` : '';
  if (page.montrer(`
    ${lienRetour('#/profil', t('profil'))}
    <h1 class="titre-page">${t('enregistres')}</h1>
    <div id="publications"></div>
    ${autres}`)) remplirEnregistrees(page.moi.id, t('rienDEnregistre'));
}
