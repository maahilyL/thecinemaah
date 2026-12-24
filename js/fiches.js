// Les écrans des œuvres : À l'affiche, choisir sur quoi publier, entrées libres, fiches, épisodes, à propos.
// Chaque écran reçoit « page », préparée par app.js :
//   page.montrer(html)  affiche l'écran ; répond false si la personne est déjà partie ailleurs
//   page.admin          vrai pour l'administratrice
//   page.categories     les rubriques

import {
  fichesDeCategorie, dernieresFiches, chercherFiches, uneFiche, lesEpisodes, unEpisode, retirerFiche,
  chercherSurTmdb, ajouterFiche, rafraichirFiche, publicationsParEpisode, compterPublications,
  estFavori, ajouterFavori, retirerFavori,
  creerFicheLibre, modifierFicheLibre, proposerFicheLibre, envoyerImage, effacerImages
} from './donnees.js';
import { t, combien, langueActuelle, dateLisible, momentLisible } from './textes.js';
import { sur, selonLangue, introuvable, affiche, afficheDe, dessin } from './commun.js';
import { remplacer } from './navigation.js';
import { chargerBoutonsUne, boutonUne } from './une.js';
import { reduireImage } from './images.js';
import { blocPublications, remplirPublications } from './publications.js';
import { nouveautesDeLaFiche } from './nouveautes.js';

export const nomCategorie = (categorie) => selonLangue(categorie, 'nom');

// Une photo de TMDB, en largeur. Tailles possibles : w300, w780.
function photo(chemin, taille) {
  if (!chemin) return '';
  return `<img class="photo" src="https://image.tmdb.org/t/p/${taille}${sur(chemin)}" alt="" loading="lazy">`;
}

const annee = (date) => (date || '').slice(0, 4);
const aujourdhui = () => new Date().toLocaleDateString('sv'); // 2026-12-23
const PAS_SORTI = ['Rumored', 'Planned', 'In Production', 'Post Production', 'Pilot'];

// « signalees » : les numéros des séries où il y a du nouveau (un point est affiché).
// « lien » dit où mène chaque affiche : la fiche, sauf quand on choisit sur quoi publier.
export function grille(fiches, signalees = new Set(), lien = (adresse) => '#/oeuvre/' + adresse) {
  return `<ul class="grille">${fiches.map((f) => {
    const titre = selonLangue(f, 'titre');
    return `<li><a href="${sur(lien(f.adresse))}">
      ${afficheDe(f)}
      <span class="grille-titre">${signalees.has(f.id) ? `<span class="point" role="img" aria-label="${t('duNouveau')}"></span> ` : ''}${sur(titre)}</span>
      <span class="discret">${sur(f.genre || annee(f.date_sortie))}</span>
    </a></li>`;
  }).join('')}</ul>`;
}

// --- À l'affiche : séries, films, autre, avec la recherche en haut ---

// « Séries | Films | Autre ». « choisie » est la rubrique montrée.
export function filtreCategories(page, choisie) {
  return `<nav class="filtre" aria-label="${t('rubriques')}">${page.categories.map((c) =>
    `<a href="#/${sur(c.cle)}" ${c.cle === choisie ? 'aria-current="page"' : ''}>${sur(nomCategorie(c))}</a>`).join('')}</nav>`;
}

// La dernière rubrique ouverte : c'est là que mène « À l'affiche ».
let derniereCategorie = 'series';

export async function ecranCategorie(page, cle) {
  const categorie = page.categories.find((c) => c.cle === (cle || derniereCategorie)) || page.categories[0];
  derniereCategorie = categorie.cle;
  const fiches = await fichesDeCategorie(categorie.cle);
  if (!page.montrer(`
    <h1 class="titre-page">${t('aLAffiche')}</h1>
    ${champRecherche(page)}
    <div id="sans-recherche">
      ${filtreCategories(page, categorie.cle)}
      ${page.admin && categorie.cle === 'autre' ? lienEntreeLibre() : ''}
      ${fiches.length ? grille(fiches) : `<p class="explication">${t('rubriqueVide')}</p>`}
    </div>`)) return;
  brancherRecherche(page, (adresse) => '#/oeuvre/' + adresse, 'affiche');
}

const lienEntreeLibre = () => `<p><a class="bouton" href="#/autre/ajouter">${t('ajouterEntreeLibre')}</a></p>`;

// --- Publier : on choisit d'abord sur quoi ---

// « recommander » : on choisit ce qu'on recommande, au lieu de choisir sur quoi écrire.
// Si le titre n'a pas de fiche, on le prend dans TMDB, ou on écrit son nom.
export async function ecranChoisir(page, recommander) {
  const fiches = await dernieresFiches(30);
  const lien = recommander ? (adresse) => '#/recommander/' + adresse : versPublier;
  if (!page.montrer(`
    <h1 class="titre-page">${t(recommander ? 'queRecommander' : 'surQuoi')}</h1>
    ${page.admin && !recommander ? `<a class="choix" href="#/watchlist/publier">${t('watchlist')}</a>` : ''}
    ${champRecherche(page)}
    <div id="sans-recherche">
      ${recommander ? '' : `<a class="choix" href="#/recommander">${t('recommander')}</a>`}
      ${fiches.length ? grille(fiches, undefined, lien) : `<p class="explication">${t('rubriqueVide')}</p>`}
    </div>`)) return;
  brancherRecherche(page, lien, recommander ? 'recommander' : 'publier', '#/nouvelle/' + (recommander ? 'recommander' : 'publier'));
}

const versPublier = (adresse) => '#/publier/' + adresse;

// Un titre que TMDB ne connaît pas (livre, expo, podcast…) : son nom et ce que c'est, puis on écrit.
export function ecranNouveauTitre(page, suite) {
  if (!page.montrer(`
    <h1 class="titre-page">${t('autreTitre')}</h1>
    <form class="formulaire" id="form-nouveau" novalidate>
      <label for="nouveau-titre">${t('titre')}</label>
      <input id="nouveau-titre" type="text" maxlength="200" autocomplete="off">
      <label for="nouveau-genre">${t('genreLibre')}</label>
      <input id="nouveau-genre" type="text" maxlength="40" autocomplete="off" placeholder="${t('genreExemples')}">
      <button type="submit">${t('continuer')}</button>
      <p class="message" role="status"></p>
    </form>`)) return;
  const form = document.getElementById('form-nouveau');
  const [titre, genre] = form.querySelectorAll('input');
  titre.value = recherches.get(suite) || ''; // ce qui vient d'être cherché
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const message = form.querySelector('.message');
    const bouton = form.querySelector('button');
    if (!titre.value.trim()) { message.textContent = t('titreVide'); return; }
    bouton.disabled = true;
    try {
      const contenu = { titre: titre.value.trim(), genre: genre.value.trim() || null };
      const adresse = await (page.admin
        ? creerFicheLibre({ ...contenu, description: null, image: null }) : proposerFicheLibre(contenu));
      if (form.isConnected) remplacer(`#/${suite}/${adresse}`);
    } catch (erreur) {
      console.warn('nouveau titre', erreur && erreur.message);
      message.textContent = t('petitProbleme');
      bouton.disabled = false;
    }
  });
}

// Pour une série : toute la série, ou un épisode précis. Pour le reste, on écrit tout de suite.
export async function ecranChoisirNiveau(page, adresse) {
  const fiche = await uneFiche(adresse);
  if (!fiche) return introuvable(page);
  const debut = '#/oeuvre/' + sur(fiche.adresse);
  if (fiche.categorie !== 'series') { remplacer(debut + '/publier'); return; }
  const saisons = parSaison(await lesEpisodes(fiche.id));
  page.montrer(`
    <h1 class="titre-page">${sur(selonLangue(fiche, 'titre'))}</h1>
    <a class="choix" href="${debut}/publier">${t('touteLaSerie')}</a>
    ${[...saisons].map(([numero, liste]) => `
      <details class="saison">
        <summary>${t('saison')} ${numero}</summary>
        <ul class="liste">${liste.map((e) => `
          <li><a class="ligne-membre" href="${debut}/saison-${e.saison}/episode-${e.numero}/publier">${e.numero}. ${sur(selonLangue(e, 'titre'))}</a></li>`).join('')}</ul>
      </details>`).join('')}`);
}

function parSaison(episodes) {
  const saisons = new Map();
  for (const e of episodes) {
    if (!saisons.has(e.saison)) saisons.set(e.saison, []);
    saisons.get(e.saison).push(e);
  }
  return saisons;
}

// --- La recherche : la loupe en haut à droite, et en haut d'« À l'affiche » et de « Publier » ---

export function ecranRecherche(page) {
  if (!page.montrer(`
    <h1 class="titre-page">${t('rechercher')}</h1>
    ${champRecherche(page)}
    <div id="sans-recherche"></div>`)) return;
  brancherRecherche(page, (adresse) => '#/oeuvre/' + adresse, 'rechercher');
  if (!recherches.get('rechercher')) document.getElementById('recherche').focus();
}

// Ce qui a été cherché en dernier dans chaque écran, pour le retrouver en revenant d'une fiche.
const recherches = new Map();
export const oublierRecherches = () => recherches.clear();

function champRecherche(page) {
  const invite = t(page.admin ? 'chercherOuAjouter' : 'chercherTitre');
  return `<form id="form-recherche" role="search">
      <input id="recherche" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off"
             placeholder="${invite}" aria-label="${invite}">
      <button type="submit" aria-label="${t('rechercher')}">${dessin('loupe')}</button>
    </form>
    <div id="resultats" aria-live="polite"></div>`;
}

// « lien » dit où mène un titre trouvé. « nouveau » : l'écran pour un titre que TMDB ne connaît pas,
// quand on choisit sur quoi écrire ; tout le monde peut alors prendre un titre sans fiche. Tant qu'il y a une recherche, elle remplace le reste de l'écran.
function brancherRecherche(page, lien, ecran, nouveau) {
  const avecTmdb = page.admin || Boolean(nouveau);
  const form = document.getElementById('form-recherche');
  const champ = document.getElementById('recherche');
  const resultats = document.getElementById('resultats');
  const reste = document.getElementById('sans-recherche');
  const verbe = nouveau ? 'choisir' : 'ajouter';
  let tour = 0;

  async function lancer() {
    const texte = champ.value.trim();
    recherches.set(ecran, texte);
    const monTour = ++tour;
    reste.hidden = Boolean(texte);
    if (!texte) { resultats.innerHTML = ''; return; }
    resultats.innerHTML = `<p class="explication">${t('rechercheEnCours')}</p>`;
    try {
      // Si TMDB ne répond pas, on montre quand même ce qui est déjà dans l'appli.
      const [fiches, trouves] = await Promise.all([
        chercherFiches(texte),
        avecTmdb ? chercherSurTmdb(texte, langueActuelle()).catch((erreur) => {
          console.warn('tmdb', erreur && erreur.message);
          return 'panne';
        }) : null
      ]);
      if (monTour !== tour) return;
      resultats.innerHTML = `
        ${avecTmdb ? `<h2 class="sous-titre">${t('dansLeSalon')}</h2>` : ''}
        ${fiches.length ? grille(fiches, undefined, lien) : `<p class="explication">${t('rienDansLeSalon')}</p>`}
        ${trouves ? listeTmdb(trouves) : ''}
        ${nouveau ? `<p><a class="bouton" href="${nouveau}">${t('autreTitre')}</a></p>` : page.admin ? lienEntreeLibre() : ''}`;
    } catch (erreur) {
      console.warn('recherche', erreur && erreur.message);
      if (monTour === tour) resultats.innerHTML = `<p class="explication">${t('petitProbleme')}</p>`;
    }
  }

  function listeTmdb(trouves) {
    const titre = `<h2 class="sous-titre">${t('surTmdb')}</h2>`;
    if (trouves === 'panne') return `${titre}<p class="explication">${t('petitProbleme')}</p>`;
    return `${titre}
      ${trouves.length ? '' : `<p class="explication">${t('rienSurTmdb')}</p>`}
      <ul class="liste">${trouves.map((r) => {
        const categorie = page.categories.find((c) => c.cle === r.categorie);
        return `<li class="ligne-tmdb">
          ${affiche(r.affiche, '')}
          <span class="ligne-texte">${sur(r.titre)}
            <span class="discret">${[categorie && sur(nomCategorie(categorie)), annee(r.annee)].filter(Boolean).join(' · ')}</span>
          </span>
          <button type="button" data-categorie="${sur(r.categorie)}" data-id="${Number(r.tmdb_id)}"
                  aria-label="${t(verbe)} : ${sur(r.titre)}">${t(verbe)}</button>
        </li>`;
      }).join('')}</ul>`;
  }

  resultats.addEventListener('click', async (e) => {
    const bouton = e.target.closest('button[data-id]');
    if (!bouton) return;
    const ici = location.hash;
    bouton.disabled = true;
    bouton.textContent = t(nouveau ? 'chargement' : 'ajoutEnCours');
    try {
      const adresse = await ajouterFiche(bouton.dataset.categorie, Number(bouton.dataset.id));
      if (location.hash === ici) location.hash = lien(adresse);
    } catch (erreur) {
      console.warn('ajout', erreur && erreur.message);
      bouton.disabled = false;
      bouton.textContent = t(verbe);
      bouton.closest('li').querySelector('.discret').textContent = t('petitProbleme');
    }
  });

  form.addEventListener('submit', (e) => { e.preventDefault(); champ.blur(); lancer(); });
  champ.addEventListener('input', () => { if (!champ.value.trim()) lancer(); }); // vidé : on revient aux affiches
  if (recherches.get(ecran)) { champ.value = recherches.get(ecran); lancer(); }
}

// --- Une entrée libre : un livre, une expo, un podcast… (pour l'administratrice) ---

export async function ecranEntreeLibre(page, adresse) {
  if (!page.admin) return introuvable(page);
  const fiche = adresse ? await uneFiche(adresse) : null;
  if (adresse && (!fiche || fiche.origine !== 'main')) return introuvable(page);
  if (!page.montrer(`
    <h1 class="titre-page">${t(fiche ? 'modifier' : 'ajouterEntreeLibre')}</h1>
    <form class="formulaire" id="form-libre" novalidate>
      <label for="libre-titre">${t('titre')}</label>
      <input id="libre-titre" type="text" maxlength="200" autocomplete="off">
      <label for="libre-genre">${t('genreLibre')}</label>
      <input id="libre-genre" type="text" maxlength="40" autocomplete="off" placeholder="${t('genreExemples')}">
      <label for="libre-description">${t('descriptionFacultative')}</label>
      <textarea id="libre-description" rows="5" maxlength="5000"></textarea>
      <div class="apercus" id="apercu"></div>
      <label class="bouton-image">${t('ajouterUneImage')}
        <input type="file" id="libre-image" accept="image/*"></label>
      <button type="submit">${t(fiche ? 'enregistrer' : 'ajouter')}</button>
      <p class="message" role="status"></p>
    </form>`)) return;

  const form = document.getElementById('form-libre');
  const [titre, genre, description] = ['titre', 'genre', 'description'].map((n) => document.getElementById('libre-' + n));
  const choix = document.getElementById('libre-image');
  const apercu = document.getElementById('apercu');
  const message = form.querySelector('.message');
  const envoyer = form.querySelector('button[type=submit]');
  titre.value = fiche ? fiche.titre_fr : '';
  genre.value = fiche?.genre || '';
  description.value = fiche?.description_fr || '';
  let neuve = null;                      // une image choisie, pas encore envoyée
  let actuelle = fiche?.image || null;   // l'image déjà rangée

  function dessinerApercu() {
    const adresseImage = neuve ? URL.createObjectURL(neuve) : actuelle && fiche.image_url;
    apercu.innerHTML = adresseImage ? `<div><img src="${sur(adresseImage)}" alt="">
      <button type="button" aria-label="${t('retirerImage')}">×</button></div>` : '';
    apercu.querySelector('button')?.addEventListener('click', () => { neuve = null; actuelle = null; dessinerApercu(); });
  }
  dessinerApercu();

  choix.addEventListener('change', async () => {
    const fichier = choix.files[0];
    choix.value = '';
    if (!fichier) return;
    message.textContent = t('preparationImages');
    envoyer.disabled = true;
    try {
      neuve = await reduireImage(fichier);
      message.textContent = '';
    } catch (erreur) {
      console.warn('image', erreur && erreur.message);
      message.textContent = t('imageIllisible');
    }
    envoyer.disabled = false;
    dessinerApercu();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!titre.value.trim()) { message.textContent = t('titreVide'); return; }
    envoyer.disabled = true;
    message.textContent = t('ajoutEnCours');
    let envoyee = null;
    try {
      if (neuve) envoyee = await envoyerImage(neuve, page.moi.id);
      const contenu = {
        titre: titre.value.trim(), genre: genre.value.trim() || null,
        description: description.value.trim() || null, image: envoyee || actuelle
      };
      const arrivee = fiche ? fiche.adresse : await creerFicheLibre(contenu);
      if (fiche) {
        await modifierFicheLibre(fiche.id, contenu);
        if (fiche.image && fiche.image !== contenu.image) effacerImages([fiche.image]);
      }
      if (form.isConnected) remplacer('#/oeuvre/' + arrivee);
    } catch (erreur) {
      console.warn('entrée libre', erreur && erreur.message);
      if (envoyee) effacerImages([envoyee]);
      message.textContent = t('petitProbleme');
      envoyer.disabled = false;
    }
  });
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
    estSerie ? nouveautesDeLaFiche(fiche.id) : [],
    chargerBoutonsUne()
  ]);
  const autour = { favori, nombres, nouvelles, saisonOuverte };
  if (!dessinerFiche(page, fiche, episodes, autour)) return;

  if (fiche.origine === 'main') return; // une entrée libre : rien à demander à TMDB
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
  const estSerie = fiche.categorie === 'series';
  const enAttente = fiche.etat === 'en_attente';
  const pasSorti = fiche.date_sortie ? fiche.date_sortie > aujourdhui() : PAS_SORTI.includes(fiche.statut);
  const infos = [
    fiche.genre,
    pasSorti && t('pasEncoreSorti'),
    estSerie && !pasSorti ? annee(fiche.date_sortie) : datePrevue(fiche.date_sortie, 'sortieLe')
  ].filter(Boolean);

  const saisons = parSaison(episodes);
  const ouverte = saisonOuverte || saisons.keys().next().value;

  const affichee = page.montrer(`
    ${photo(fiche.photo, 'w780')}
    <div class="fiche-haut">
      ${afficheDe(fiche)}
      <div>
        <h1 class="titre-page">${sur(titre)}</h1>
        ${fiche.titre_original && fiche.titre_original !== titre ? `<p class="discret">${sur(fiche.titre_original)}</p>` : ''}
        ${infos.map((i) => `<p class="discret">${sur(i)}</p>`).join('')}
        ${enAttente ? `<p class="discret">${t('enAttente')}</p>` : ''}
        <button type="button" class="bouton-favori" id="favori"></button>
        ${enAttente ? '' : boutonUne('oeuvre/' + fiche.id, 'bouton-favori')}
        ${enAttente && page.admin ? `<a class="bouton" href="#/a-valider">${t('aValider')}</a>` : ''}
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
    ${page.admin && fiche.origine === 'main' ? `<p><a class="retour" href="#/oeuvre/${sur(fiche.adresse)}/modifier">${t('modifier')}</a></p>` : ''}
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
      await retirerFiche(fiche);
      remplacer('#/' + fiche.categorie);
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
    <p><a class="etiquette" href="#/oeuvre/${sur(fiche.adresse)}/saison-${saison}">${sur(selonLangue(fiche, 'titre'))}</a></p>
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
