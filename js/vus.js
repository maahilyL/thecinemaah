// Ce que la personne a vu : les épisodes, les films, les entrées libres. Et la question posée
// avant de montrer ce qui parle d'un épisode pas encore vu.

import { mesVus, marquerEpisodes, marquerOeuvre } from './memoire.js';
import { t } from './textes.js';

let moi = null; // son numéro
let episodes = new Set();
let oeuvres = new Set();
let enRoute = 0; // ce qui n'est pas encore enregistré
let version = 0;
let file = Promise.resolve();

export function reglerVus(membre) { moi = membre; }
export function oublierVus() { moi = null; episodes = new Set(); oeuvres = new Set(); version++; }

export const aujourdhui = () => new Date().toLocaleDateString('sv'); // 2026-12-23
export const diffuse = (episode) => !episode.date_diffusion || episode.date_diffusion <= aujourdhui();

export const episodeVu = (id) => episodes.has(id);
export const oeuvreVue = (id) => oeuvres.has(id);

// À appeler avant de dessiner.
export async function chargerVus() {
  const avant = version;
  const reponse = await mesVus();
  if (enRoute || avant !== version) return; // on vient de toucher une case : elle a raison
  episodes = new Set(reponse.episodes);
  oeuvres = new Set(reponse.oeuvres);
}

// Change tout de suite, enregistre ensuite, une demande après l'autre. En cas de panne,
// remet comme avant et le dit. Répond true si c'est enregistré.
async function changer(ensemble, ids, oui, envoyer) {
  const touches = ids.filter((id) => ensemble().has(id) !== oui);
  if (!touches.length) return true;
  const mettre = (vu) => touches.forEach((id) => ensemble()[vu ? 'add' : 'delete'](id));
  mettre(oui);
  version++;
  enRoute++;
  const monTour = file.then(() => envoyer(touches, oui));
  file = monTour.catch(() => {});
  try { await monTour; return true; } catch (erreur) {
    console.warn('vu', erreur && erreur.message);
    mettre(!oui);
    alert(t('petitProbleme'));
    return false;
  } finally { enRoute--; }
}

// Tout ce qu'on a touché est enregistré.
export const vusEnregistres = () => file;

export const changerEpisodes = (ids, oui) => changer(() => episodes, ids, oui, marquerEpisodes);
export const changerOeuvre = (id, oui) => changer(() => oeuvres, [id], oui, ([celle]) => marquerOeuvre(celle, oui));

// Cette publication parle-t-elle d'un épisode que la personne n'a pas vu ?
export const aCacher = (p) => Boolean(p.episodes) && p.auteur !== moi && diffuse(p.episodes) && !episodes.has(p.episodes.id);

// « Tu as vu cet épisode ? » Après « Pas encore », il reste un bouton pour le jour où ce sera fait.
export function poserQuestion(zone, episodeId, montrer) {
  zone.innerHTML = `<section class="question">
    <p>${t('asTuVu')}</p>
    <div class="reponses"><button type="button" data-reponse="oui">${t('oui')}</button>
      <button type="button" class="secondaire" data-reponse="non">${t('pasEncore')}</button></div>
  </section>`;
  zone.querySelector('.question').addEventListener('click', async (e) => {
    const bouton = e.target.closest('[data-reponse]');
    if (!bouton) return;
    if (bouton.dataset.reponse === 'non') {
      e.currentTarget.innerHTML = `<button type="button" class="secondaire" data-reponse="oui">${t('jeLaiVu')}</button>`;
      return;
    }
    const enregistre = changerEpisodes([episodeId], true);
    montrer();
    if (!(await enregistre) && zone.isConnected) montrer();
  });
}
