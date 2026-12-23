// « Mes favoris » (séries et films), « Enregistrés » (publications),
// et le bouton pour recevoir les notifications.

import {
  favorisDe, membresAvecFavoris, membresAvecEnregistrements, lesPseudos,
  reglerFavorisVisibles, essayerNotification
} from './donnees.js';
import { t } from './textes.js';
import { sur, lienRetour } from './commun.js';
import { grille } from './fiches.js';
import { remplirEnregistrees } from './publications.js';
import { seriesAvecNouveau, chargerNouveautes } from './nouveautes.js';
import { etatNotifications, activerNotifications, desactiverNotifications } from './notifications.js';

async function nomDuMembre(id) {
  return (await lesPseudos()).find((p) => p.id === id)?.pseudo || t('sansPseudo');
}

// La liste des autres membres, chacun avec un lien vers sa page.
async function autresMembres(ids, ecran, titre) {
  if (!ids.length) return '';
  const pseudos = new Map((await lesPseudos()).map((p) => [p.id, p.pseudo]));
  return `<h2 class="sous-titre">${titre}</h2>
    <ul class="liste">${ids.map((id) => `
      <li><a class="ligne-membre" href="#/${ecran}/${sur(id)}">${sur(pseudos.get(id) || t('sansPseudo'))}</a></li>`).join('')}
    </ul>`;
}

export async function ecranFavoris(page, qui) {
  if (qui && qui !== page.moi.id) {
    const [fiches, nom] = await Promise.all([favorisDe(qui), nomDuMembre(qui)]);
    page.montrer(`
      ${lienRetour('#/favoris', t('mesFavoris'))}
      <h1 class="titre-page">${sur(t('favorisDe').replace('{nom}', () => nom))}</h1>
      ${fiches.length ? grille(fiches) : `<p class="explication">${t('aucunFavoriVisible')}</p>`}`);
    return;
  }

  const [fiches, ids] = await Promise.all([favorisDe(page.moi.id), membresAvecFavoris(), chargerNouveautes()]);
  const autres = await autresMembres(ids, 'favoris', t('favorisDesAutres'));
  if (!page.montrer(`
    <h1 class="titre-page">${t('mesFavoris')}</h1>
    ${fiches.length ? grille(fiches, seriesAvecNouveau()) : `<p class="explication">${t('aucunFavori')}</p>`}
    <h2 class="sous-titre">${t('notifications')}</h2>
    <div id="notifications"></div>
    <h2 class="sous-titre">${t('quiVoitMesFavoris')}</h2>
    <label class="reglage"><input type="checkbox" id="visibles" ${page.moi.favoris_visibles ? 'checked' : ''}>
      <span>${t('favorisVisibles')}</span></label>
    <p class="message" id="message" role="status"></p>
    ${autres}`)) return;

  const visibles = document.getElementById('visibles');
  visibles.addEventListener('change', async () => {
    const message = document.getElementById('message');
    visibles.disabled = true;
    message.textContent = '';
    try {
      await reglerFavorisVisibles(visibles.checked);
      page.moi.favoris_visibles = visibles.checked;
    } catch (erreur) {
      console.warn('favoris visibles', erreur && erreur.message);
      visibles.checked = !visibles.checked;
      message.textContent = t('petitProbleme');
    }
    visibles.disabled = false;
  });
  await dessinerNotifications(document.getElementById('notifications'), page);
}

async function dessinerNotifications(zone, page, phrase = '') {
  let etat;
  try { etat = await etatNotifications(); } catch (erreur) {
    console.warn('notifications', erreur && erreur.message);
    etat = 'inactif';
  }
  const phrases = {
    'a-installer': t('notifAInstaller'), impossible: t('notifImpossible'), bloque: t('notifBloquees'),
    actif: t('notifActives'), inactif: t(page.admin ? 'notifExplicationAdmin' : 'notifExplication')
  };
  zone.innerHTML = `
    <p class="explication">${phrases[etat]}</p>
    ${etat === 'inactif' ? `<p><button type="button" id="bouton-notif">${t('activerNotif')}</button></p>` : ''}
    ${etat === 'actif' ? `<p><button type="button" class="lien" id="bouton-notif">${t('desactiverNotif')}</button></p>` : ''}
    <p class="message" role="status">${phrase}</p>`;
  const bouton = document.getElementById('bouton-notif');
  bouton?.addEventListener('click', async () => {
    bouton.disabled = true;
    let suite = '';
    try {
      if (etat === 'actif') await desactiverNotifications();
      else {
        const telephone = await activerNotifications();
        // Une première notification, pour voir tout de suite que ça marche.
        if (telephone) suite = t(await essayerNotification(telephone) ? 'notifEnvoyee' : 'petitProbleme');
      }
    } catch (erreur) {
      console.warn('notifications', erreur && erreur.message);
      suite = t('petitProbleme');
    }
    if (zone.isConnected) dessinerNotifications(zone, page, suite);
  });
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
  const autres = page.admin
    ? await autresMembres(await membresAvecEnregistrements(), 'enregistres', t('enregistresDesMembres')) : '';
  if (page.montrer(`
    <h1 class="titre-page">${t('enregistres')}</h1>
    <div id="publications"></div>
    ${autres}`)) remplirEnregistrees(page.moi.id, t('rienDEnregistre'));
}
