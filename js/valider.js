// « À valider » : les titres sans fiche sur lesquels des membres ont écrit.
// L'administratrice ouvre la fiche, et leurs publications apparaissent pour tout le monde,
// ou la refuse, et elles sont supprimées sans prévenir leur auteur (décidé par M).

import { fichesAValider, combienAValider, ouvrirFiche, retirerFiche, adressesImages } from './donnees.js';
import { t } from './textes.js';
import { sur, selonLangue, introuvable, afficheDe } from './commun.js';
import { lesImages } from './blocs.js';
import { signature, audience, chargerPseudos } from './publications.js';

let nombre = 0;

export const nombreAValider = () => nombre;
export function oublierAValider() { nombre = 0; }

// Le nombre affiché sur « Profil », dans la barre du bas.
export function dessinerCompteur() {
  const onglet = document.querySelector('#barre [data-onglet=profil]');
  if (!onglet) return;
  onglet.querySelector('.compteur')?.remove();
  if (nombre) onglet.insertAdjacentHTML('beforeend', `<b class="compteur" aria-label="${t('aValider')} : ${nombre}">${nombre}</b>`);
}

export async function chargerAValider() {
  try { nombre = await combienAValider(); } catch (erreur) {
    console.warn('à valider', erreur && erreur.message); // on réessaiera plus tard
  }
  dessinerCompteur();
}

export async function ecranAValider(page) {
  if (!page.admin) return introuvable(page);
  const fiches = await fichesAValider();
  const publications = fiches.flatMap((f) => f.publications);
  const [adresses] = await Promise.all([
    adressesImages(publications.flatMap((p) => p.images)),
    chargerPseudos(publications.map((p) => p.auteur))
  ]);
  nombre = fiches.length;
  const uneFiche = (f) => `<li class="a-valider" data-fiche="${f.id}">
    <div class="ligne-tmdb">
      ${afficheDe(f)}
      <span class="ligne-texte"><strong>${sur(selonLangue(f, 'titre'))}</strong>
        <span class="discret">${sur(f.genre || (f.date_sortie || '').slice(0, 4))}</span></span>
    </div>
    ${f.publications.map((p) => `<div class="publication">
      ${signature(p, p.creee_le)}${audience(p)}
      ${p.episodes ? `<p class="discret">${t('saison')} ${p.episodes.saison}, ${t('episode').toLowerCase()} ${p.episodes.numero}</p>` : ''}
      ${p.texte ? `<p class="texte">${sur(p.texte)}</p>` : ''}
      ${lesImages(p.images, adresses)}</div>`).join('')}
    <p class="actions">
      <button type="button" data-ouvrir>${t('ouvrirLaFiche')}</button>
      <button type="button" class="lien" data-refuser>${t('refuser')}</button></p>
    <p class="message" role="status"></p></li>`;
  if (!page.montrer(`
    <h1 class="titre-page">${t('aValider')}</h1>
    <ul class="liste" id="a-valider">${fiches.map(uneFiche).join('')}</ul>
    <p class="explication" id="rien-a-valider" ${fiches.length ? 'hidden' : ''}>${t('rienAValider')}</p>`)) return;
  dessinerCompteur();

  document.getElementById('a-valider').addEventListener('click', async (e) => {
    const bouton = e.target.closest('[data-ouvrir], [data-refuser]');
    if (!bouton) return;
    const ligne = bouton.closest('[data-fiche]');
    const fiche = fiches.find((f) => f.id === Number(ligne.dataset.fiche));
    const refuser = 'refuser' in bouton.dataset;
    if (refuser && !confirm(t('confirmerRefus').replace('{titre}', () => selonLangue(fiche, 'titre')))) return;
    ligne.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try {
      await (refuser ? retirerFiche(fiche) : ouvrirFiche(fiche.id));
      ligne.remove();
      nombre = document.querySelectorAll('[data-fiche]').length;
      const rien = document.getElementById('rien-a-valider');
      if (rien) rien.hidden = nombre > 0;
      dessinerCompteur();
    } catch (erreur) {
      console.warn('valider', erreur && erreur.message);
      ligne.querySelectorAll('button').forEach((b) => { b.disabled = false; });
      ligne.querySelector('.message').textContent = t('petitProbleme');
    }
  });
}
