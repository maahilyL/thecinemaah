// Les écrans des œuvres : rubriques, recherche, fiches, épisodes, à propos.
// Chaque écran reçoit « page », préparée par app.js :
//   page.montrer(html)  affiche l'écran ; répond false si la personne est déjà partie ailleurs
//   page.admin          vrai pour l'administratrice
//   page.categories     les rubriques

import {
  fichesDeCategorie, chercherFiches, uneFiche, lesEpisodes, unEpisode, retirerFiche,
  chercherSurTmdb, ajouterFiche, rafraichirFiche, publicationsParEpisode, compterPublications,
  estFavori, ajouterFavori, retirerFavori
} from './donnees.js';
import { t, combien, langueActuelle, dateLisible, momentLisible } from './textes.js';
import { sur, selonLangue, lienRetour, introuvable } from './commun.js';
import { blocPublications, remplirPublications } from './publications.js';
import { nouveautesDeLaFiche } from './nouveautes.js';

export const nomCategorie = (categorie) => selonLangue(categorie, 'nom');

function affiche(chemin, titre) {
  if (!chemin) return `<span class="affiche affiche-vide">${sur(titre)}</span>`;
  return `<img class="affiche" src="https://image.tmdb.org/t/p/w342${sur(chemin)}" alt="" loading="lazy">`;
}

// Une photo de TMDB, en largeur. Tailles possibles : w300, w780.
function photo(chemin, taille) {
  if (!chemin) return '';
  return `<img class="photo" src="https://image.tmdb.org/t/p/${taille}${sur(chemin)}" alt="" loading="lazy">`;
}

const annee = (date) => (date || '').slice(0, 4);
const aujourdhui = () => new Date().toLocaleDateString('sv'); // 2026-12-23
const PAS_SORTI = ['Rumored', 'Planned', 'In Production', 'Post Production', 'Pilot'];

// « signalees » : les numéros des séries où il y a du nouveau (un point est affiché).
export function grille(fiches, signalees = new Set()) {
  return `<ul class="grille">${fiches.map((f) => {
    const titre = selonLangue(f, 'titre');
    return `<li><a href="#/oeuvre/${sur(f.adresse)}">
      ${affiche(selonLangue(f, 'affiche'), titre)}
      <span class="grille-titre">${signalees.has(f.id) ? `<span class="point" role="img" aria-label="${t('duNouveau')}"></span> ` : ''}${sur(titre)}</span>
      <span class="discret">${annee(f.date_sortie)}</span>
    </a></li>`;
  }).join('')}</ul>`;
}

export async function ecranCategorie(page, categorie) {
  const fiches = await fichesDeCategorie(categorie.cle);
  page.montrer(`
    <h1 class="titre-page">${sur(nomCategorie(categorie))}</h1>
    ${page.admin ? `<p><a class="bouton" href="#/rechercher">${t('ajouterTitre')}</a></p>` : ''}
    ${fiches.length ? grille(fiches) : `<p class="explication">${t('rubriqueVide')}</p>`}`);
}

// Ce qui a été cherché en dernier, pour le retrouver en revenant d'une fiche.
let derniereRecherche = '';

export function ecranRecherche(page) {
  page.montrer(`
    <h1 class="titre-page">${t('rechercher')}</h1>
    <form class="formulaire" id="form-recherche" role="search">
      <label for="recherche">${t('titreCherche')}</label>
      <input id="recherche" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off">
      <button type="submit">${t('rechercher')}</button>
    </form>
    <div id="resultats" aria-live="polite"></div>`);
  const form = document.getElementById('form-recherche');
  const champ = document.getElementById('recherche');
  const resultats = document.getElementById('resultats');
  let tour = 0;

  async function lancer() {
    const texte = champ.value.trim();
    derniereRecherche = texte;
    const monTour = ++tour;
    if (!texte) { resultats.innerHTML = ''; return; }
    resultats.innerHTML = `<p class="explication">${t('rechercheEnCours')}</p>`;
    try {
      const [fiches, trouves] = await Promise.all([
        chercherFiches(texte),
        page.admin ? chercherSurTmdb(texte, langueActuelle()) : null
      ]);
      if (monTour !== tour) return;
      resultats.innerHTML = `
        ${page.admin ? `<h2 class="sous-titre">${t('dansLeSalon')}</h2>` : ''}
        ${fiches.length ? grille(fiches) : `<p class="explication">${t('rienDansLeSalon')}</p>`}
        ${trouves ? listeTmdb(trouves) : ''}`;
    } catch (erreur) {
      console.warn('recherche', erreur && erreur.message);
      if (monTour === tour) resultats.innerHTML = `<p class="explication">${t('petitProbleme')}</p>`;
    }
  }

  function listeTmdb(trouves) {
    return `<h2 class="sous-titre">${t('surTmdb')}</h2>
      ${trouves.length ? '' : `<p class="explication">${t('rienSurTmdb')}</p>`}
      <ul class="liste">${trouves.map((r) => {
        const categorie = page.categories.find((c) => c.cle === r.categorie);
        return `<li class="ligne-tmdb">
          ${affiche(r.affiche, '')}
          <span class="ligne-texte">${sur(r.titre)}
            <span class="discret">${[categorie && sur(nomCategorie(categorie)), annee(r.annee)].filter(Boolean).join(' · ')}</span>
          </span>
          <button type="button" data-categorie="${sur(r.categorie)}" data-id="${Number(r.tmdb_id)}"
                  aria-label="${t('ajouter')} : ${sur(r.titre)}">${t('ajouter')}</button>
        </li>`;
      }).join('')}</ul>`;
  }

  resultats.addEventListener('click', async (e) => {
    const bouton = e.target.closest('button[data-id]');
    if (!bouton) return;
    const ici = location.hash;
    bouton.disabled = true;
    bouton.textContent = t('ajoutEnCours');
    try {
      const adresse = await ajouterFiche(bouton.dataset.categorie, Number(bouton.dataset.id));
      if (location.hash === ici) location.hash = '#/oeuvre/' + adresse;
    } catch (erreur) {
      console.warn('ajout', erreur && erreur.message);
      bouton.disabled = false;
      bouton.textContent = t('ajouter');
      bouton.closest('li').querySelector('.discret').textContent = t('petitProbleme');
    }
  });

  form.addEventListener('submit', (e) => { e.preventDefault(); champ.blur(); lancer(); });
  if (derniereRecherche) { champ.value = derniereRecherche; lancer(); }
}

function datePrevue(date, passe) {
  if (!date) return '';
  return `${t(date > aujourdhui() ? 'prevuLe' : passe)} ${dateLisible(date)}`;
}

export async function ecranFiche(page, adresse, saisonOuverte) {
  const fiche = await uneFiche(adresse);
  if (!fiche) return introuvable(page);
  const estSerie = fiche.categorie === 'series';
  const [favori, episodes, nombres, nouvelles] = await Promise.all([
    estFavori(fiche.id),
    estSerie ? lesEpisodes(fiche.id) : [],
    estSerie ? publicationsParEpisode(fiche.id) : new Map(),
    estSerie ? nouveautesDeLaFiche(fiche.id) : []
  ]);
  const autour = { favori, nombres, nouvelles, saisonOuverte };
  if (!dessinerFiche(page, fiche, episodes, autour)) return;

  // Une fiche de plus d'un jour est remise à jour en silence (nouveaux épisodes, dates).
  if (Date.now() - new Date(fiche.mise_a_jour_le) < 24 * 60 * 60 * 1000) return;
  try {
    if (!await rafraichirFiche(fiche.id)) return;
    const neuve = await uneFiche(adresse);
    if (!neuve) return;
    const neufs = estSerie ? await lesEpisodes(neuve.id) : [];
    // Redessiner seulement si quelque chose a changé, pour ne pas bousculer la lecture.
    const avant = JSON.stringify([{ ...fiche, mise_a_jour_le: '' }, episodes]);
    if (avant !== JSON.stringify([{ ...neuve, mise_a_jour_le: '' }, neufs])) {
      dessinerFiche(page, neuve, neufs, autour);
    }
  } catch (erreur) {
    console.warn('mise à jour de la fiche', erreur && erreur.message);
  }
}

// Où l'administratrice a écrit du nouveau, sans montrer quoi (contre les spoilers).
function blocNouvelles(nouvelles) {
  if (!nouvelles.length) return '';
  return `<section class="nouvelles">
    <h2 class="sous-titre"><span class="point"></span> ${t('duNouveau')}</h2>
    <ul class="liste">${nouvelles.map((n) => `
      <li><a class="ligne-membre" href="#/publication/${n.publication_id}">
        ${n.saison ? `${t('saison')} ${n.saison}, ${t('episode').toLowerCase()} ${n.numero}` : t('surLaSerie')}
        <span class="discret">${momentLisible(n.quand)}</span></a></li>`).join('')}
    </ul>
  </section>`;
}

function dessinerFiche(page, fiche, episodes, autour) {
  const { nombres, nouvelles, saisonOuverte } = autour;
  const titre = selonLangue(fiche, 'titre');
  const categorie = page.categories.find((c) => c.cle === fiche.categorie);
  const estSerie = fiche.categorie === 'series';
  const pasSorti = fiche.date_sortie ? fiche.date_sortie > aujourdhui() : PAS_SORTI.includes(fiche.statut);
  const infos = [
    pasSorti && t('pasEncoreSorti'),
    estSerie && !pasSorti ? annee(fiche.date_sortie) : datePrevue(fiche.date_sortie, 'sortieLe')
  ].filter(Boolean);

  const saisons = new Map();
  for (const e of episodes) {
    if (!saisons.has(e.saison)) saisons.set(e.saison, []);
    saisons.get(e.saison).push(e);
  }
  const ouverte = saisonOuverte || saisons.keys().next().value;

  const affichee = page.montrer(`
    ${lienRetour('#/' + fiche.categorie, categorie ? nomCategorie(categorie) : '')}
    ${photo(fiche.photo, 'w780')}
    <div class="fiche-haut">
      ${affiche(selonLangue(fiche, 'affiche'), titre)}
      <div>
        <h1 class="titre-page">${sur(titre)}</h1>
        ${fiche.titre_original && fiche.titre_original !== titre ? `<p class="discret">${sur(fiche.titre_original)}</p>` : ''}
        ${infos.map((i) => `<p class="discret">${sur(i)}</p>`).join('')}
        <button type="button" class="bouton-favori" id="favori"></button>
      </div>
    </div>
    ${blocNouvelles(nouvelles)}
    <p class="description">${sur(selonLangue(fiche, 'description'))}</p>
    ${[...saisons].map(([numero, liste]) => `
      <details class="saison" id="saison-${numero}" ${numero === ouverte ? 'open' : ''}>
        <summary>${t('saison')} ${numero}</summary>
        <ul class="liste">${liste.map((e) => `
          <li><a class="ligne-episode" href="#/oeuvre/${sur(fiche.adresse)}/saison-${e.saison}/episode-${e.numero}">
            ${photo(e.photo, 'w300')}
            <span class="ligne-texte">${e.numero}. ${sur(selonLangue(e, 'titre'))}
              ${e.date_diffusion && e.date_diffusion > aujourdhui() ? `<span class="discret">${t('prevuLe')} ${dateLisible(e.date_diffusion)}</span>` : ''}
              ${nombres.has(e.id) ? `<span class="discret">${combien(nombres.get(e.id), 'publication')}</span>` : ''}
            </span>
          </a></li>`).join('')}</ul>
      </details>`).join('')}
    ${estSerie && !episodes.length ? `<p class="explication">${t('episodesAucun')}</p>` : ''}
    ${blocPublications(fiche)}
    ${page.admin ? `<p><button type="button" class="lien" id="retirer">${t('retirerFiche')}</button></p>
      <p class="message" id="message" role="status"></p>` : ''}`);
  if (!affichee) return false;
  remplirPublications(fiche);
  brancherFavori(fiche, autour);

  if (saisonOuverte) document.getElementById('saison-' + saisonOuverte)?.scrollIntoView();
  document.getElementById('retirer')?.addEventListener('click', async () => {
    try {
      const n = await compterPublications(fiche.id);
      if (!confirm(n ? t('confirmerRetraitPlein').replace('{n}', combien(n, 'publication')) : t('confirmerRetrait'))) return;
      await retirerFiche(fiche.id);
      location.hash = '#/' + fiche.categorie;
    } catch (erreur) {
      console.warn('retrait', erreur && erreur.message);
      document.getElementById('message').textContent = t('petitProbleme');
    }
  });
  return true;
}

function brancherFavori(fiche, autour) {
  const bouton = document.getElementById('favori');
  const dessiner = () => {
    bouton.textContent = t(autour.favori ? 'dansMesFavoris' : 'ajouterFavoris');
    bouton.setAttribute('aria-pressed', autour.favori);
  };
  dessiner();
  bouton.addEventListener('click', async () => {
    bouton.disabled = true;
    try {
      await (autour.favori ? retirerFavori : ajouterFavori)(fiche.id);
      autour.favori = !autour.favori;
      dessiner();
    } catch (erreur) {
      console.warn('favori', erreur && erreur.message);
      alert(t('petitProbleme'));
    }
    bouton.disabled = false;
  });
}

export async function ecranEpisode(page, adresse, saison, numero) {
  const fiche = await uneFiche(adresse);
  if (!fiche) return introuvable(page);
  const episode = await unEpisode(fiche.id, saison, numero);
  if (!episode) return introuvable(page);
  if (page.montrer(`
    ${lienRetour(`#/oeuvre/${fiche.adresse}/saison-${saison}`, selonLangue(fiche, 'titre'))}
    ${photo(episode.photo, 'w780')}
    <p class="discret">${t('saison')} ${saison} · ${t('episode')} ${numero}</p>
    <h1 class="titre-page">${sur(selonLangue(episode, 'titre'))}</h1>
    <p class="discret">${datePrevue(episode.date_diffusion, 'diffuseLe')}</p>
    <p class="description">${sur(selonLangue(episode, 'resume'))}</p>
    ${blocPublications(fiche, episode)}`)) remplirPublications(fiche, episode);
}

// TMDB demande son logo et cette phrase, en anglais, dans une page « À propos ».
export function ecranAPropos(page) {
  page.montrer(`
    <h1 class="titre-page">${t('aPropos')}</h1>
    <p class="explication">${t('creditTmdb')}</p>
    <p><img class="logo-tmdb" alt="TMDB" src="https://www.themoviedb.org/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg"></p>
    <p class="explication" lang="en">This product uses the TMDB API but is not endorsed or certified by TMDB.</p>`);
}
