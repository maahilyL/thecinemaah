// « À valider » : les titres sans fiche sur lesquels des membres ont écrit, et leurs Chit chat.
// L'administratrice les ouvre à tout le monde, ou les refuse, et ce qui a été écrit
// est supprimé sans prévenir son auteur (décidé par M).

import {
  fichesAValider, chitChatsAValider, combienAValider, ouvrirFiche, retirerFiche,
  validerChitChat, supprimerPublication, adressesImages, prevenir
} from './memoire.js';
import { t } from './textes.js';
import { sur, selonLangue, introuvable, afficheDe } from './commun.js';
import { lesImages, fichiersDe } from './blocs.js';
import { lesMedias } from './medias.js';
import { texteEtVideos } from './videos.js';
import { nomNature } from './nature.js';
import { compter } from './compteur.js';
import { signature, audience, chargerPseudos } from './publications.js';

let nombre = 0;

export async function chargerAValider() {
  try {
    nombre = await combienAValider();
    compter('aValider', nombre);
  } catch (erreur) {
    console.warn('à valider', erreur && erreur.message); // on réessaiera plus tard
  }
}

export async function ecranAValider(page) {
  if (!page.admin) return introuvable(page);
  const [fiches, chitChats] = await Promise.all([fichesAValider(), chitChatsAValider()]);
  const publications = [...fiches.flatMap((f) => f.publications), ...chitChats];
  const [adresses] = await Promise.all([
    adressesImages(publications.flatMap(fichiersDe)),
    chargerPseudos(publications.map((p) => p.auteur))
  ]);
  nombre = fiches.length + chitChats.length;
  const unPost = (p) => `<div class="publication">
      ${signature(p, p.creee_le)}${audience(p)}
      ${p.episodes ? `<p class="discret">${t('saison')} ${p.episodes.saison}, ${t('episode').toLowerCase()} ${p.episodes.numero}</p>` : ''}
      ${texteEtVideos(p.texte)}
      ${lesImages(p.images, adresses)}${lesMedias(p.medias)}</div>`;
  const choix = (oui) => `<p class="actions">
      <button type="button" data-ouvrir>${t(oui)}</button>
      <button type="button" class="lien" data-refuser>${t('refuser')}</button></p>
    <p class="message" role="status"></p>`;
  const uneFiche = (f) => `<li class="a-valider" data-fiche="${f.id}">
    <div class="ligne-tmdb">
      ${afficheDe(f)}
      <span class="ligne-texte"><strong>${sur(selonLangue(f, 'titre'))}</strong>
        <span class="discret">${sur(nomNature(f.genre) || (f.date_sortie || '').slice(0, 4))}</span></span>
    </div>
    ${f.publications.map(unPost).join('')}
    ${choix('ouvrirLaFiche')}</li>`;
  const unChitChat = (p) => `<li class="a-valider" data-chit-chat="${p.id}">
    <span class="etiquette">${t('chitChat')}</span>
    ${unPost(p)}
    ${choix('validerPost')}</li>`;
  if (!page.montrer(`
    <h1 class="titre-page">${t('aValider')}</h1>
    <ul class="liste" id="a-valider">${chitChats.map(unChitChat).join('')}${fiches.map(uneFiche).join('')}</ul>
    <p class="explication" id="rien-a-valider" ${nombre ? 'hidden' : ''}>${t('rienAValider')}</p>`)) return;
  compter('aValider', nombre);

  document.getElementById('a-valider').addEventListener('click', async (e) => {
    const bouton = e.target.closest('[data-ouvrir], [data-refuser]');
    if (!bouton) return;
    const ligne = bouton.closest('li');
    const chitChat = chitChats.find((p) => p.id === Number(ligne.dataset.chitChat));
    const fiche = fiches.find((f) => f.id === Number(ligne.dataset.fiche));
    const refuser = 'refuser' in bouton.dataset;
    if (refuser && !confirm(chitChat ? t('confirmerRefusChitChat')
      : t('confirmerRefus').replace('{titre}', () => selonLangue(fiche, 'titre')))) return;
    ligne.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try {
      if (refuser) await (chitChat ? supprimerPublication(chitChat.id, fichiersDe(chitChat)) : retirerFiche(fiche));
      else {
        await (chitChat ? validerChitChat(chitChat.id, chitChat.texte) : ouvrirFiche(fiche.id));
        // Ceux que ces posts mentionnent ne pouvaient pas les lire avant.
        (chitChat ? [chitChat] : fiche.publications).forEach((p) => {
          if (p.texte.includes('@')) prevenir('validation', p.id);
        });
      }
      ligne.remove();
      nombre = document.querySelectorAll('.a-valider').length;
      const rien = document.getElementById('rien-a-valider');
      if (rien) rien.hidden = nombre > 0;
      compter('aValider', nombre);
    } catch (erreur) {
      console.warn('valider', erreur && erreur.message);
      // Son auteur l'a modifié ou supprimé entre-temps : on montre ce qu'il y a maintenant.
      if (erreur && erreur.code === 'P0002' && ligne.isConnected) return ecranAValider(page);
      ligne.querySelectorAll('button').forEach((b) => { b.disabled = false; });
      ligne.querySelector('.message').textContent = t('petitProbleme');
    }
  });
}
