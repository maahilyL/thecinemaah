// Les écrans des œuvres : À l'affiche, recherche, entrées libres, fiches, épisodes, à propos.
// Chaque écran reçoit « page », préparée par app.js :
//   page.montrer(html)  affiche l'écran ; répond false si la personne est déjà partie ailleurs
//   page.admin          vrai pour l'administratrice
//   page.categories     les rubriques

import {
  fichesDeCategorie, chercherFiches, uneFiche, lesEpisodes, unEpisode, retirerFiche,
  publicationsDe, chercherSurTmdb, ajouterFiche, rafraichirFiche, publicationsParEpisode, compterPublications,
  estFavori, ajouterFavori, retirerFavori, cacherResume,
  creerFicheLibre, modifierFicheLibre, envoyerImage, effacerImages
} from './memoire.js';
import { t, combien, langueActuelle, dateLisible, momentLisible } from './textes.js';
import { sur, selonLangue, introuvable, affiche, afficheDe, afficheAdresse, dessin, repere, connues, connaitre } from './commun.js';
import { remplacer, changerSurPlace } from './navigation.js';
import { chargerBoutonsUne, boutonUne } from './une.js';
import { reduireImage } from './images.js';
import { poser, immobile, apparaitre } from './passage.js';
import { chargerMiseEnPage, miseEnPageDe } from './mise-en-page.js';
import { fondFlou } from './squelette.js';
import { blocPublications, boutonPublier, remplirPublications, chargerPseudos, nomDe, nomBrut, nomQuiMene } from './publications.js';
import { nouveautesDeLaFiche } from './nouveautes.js';
import { choisirEnBas, poserVoisine } from './fenetre.js';
import { glisser, feuilleter } from './glisser.js';
import { siConnu, preparerSaison } from './memoire.js';
import { blocAnnonce, lienAnnonce } from './annonce.js';
import { sontMasques, lienMasques, brancherMasques } from './masquer.js';
import { champNature, brancherNature, nomNature, motsNature } from './nature.js';
import {
  chargerVus, episodeVu, oeuvreVue, changerEpisodes, changerOeuvre, avertirSpoiler, poserQuestion, peutLire, diffuse, aujourdhui
} from './vus.js';

export const nomCategorie = (categorie) => selonLangue(categorie, 'nom');

// Une photo de TMDB, en largeur. Tailles possibles : w300, w780.
function photo(chemin, taille) {
  if (!chemin) return '';
  return `<img class="photo" src="https://image.tmdb.org/t/p/${taille}${sur(chemin)}" alt="" loading="lazy">`;
}

const annee = (date) => (date || '').slice(0, 4);
const PAS_SORTI = ['Rumored', 'Planned', 'In Production', 'Post Production', 'Pilot'];

// « signalees » : les numéros des séries où il y a du nouveau (un point est affiché).
export function grille(fiches, signalees = new Set()) {
  connaitre(fiches);
  return `<ul class="grille">${fiches.map((f) => {
    const titre = selonLangue(f, 'titre');
    return `<li><a href="#/oeuvre/${sur(f.adresse)}" data-adresse="${sur(f.adresse)}" data-mise="${miseEnPageDe(f)}">
      ${afficheDe(f)}
      <span class="grille-titre">${signalees.has(f.id) ? `<span class="point" role="img" aria-label="${t('duNouveau')}"></span> ` : ''}${sur(titre)}</span>
      <span class="discret">${sur(nomNature(f.genre) || annee(f.date_sortie))}</span>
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
    ${champRecherche(page.admin)}
    <div class="sans-recherche">
      ${filtreCategories(page, categorie.cle)}
      ${page.admin && categorie.cle === 'autre' ? lienEntreeLibre() : ''}
      ${fiches.length ? grille(fiches) : `<p class="explication">${t('rubriqueVide')}</p>`}
    </div>`)) return;
  await brancherRecherche(document.getElementById('app'), page, { ecran: 'affiche' }).pret;
}

const lienEntreeLibre = () => `<p><a class="bouton" href="#/autre/ajouter">${t('ajouterEntreeLibre')}</a></p>`;

export function parSaison(episodes) {
  const saisons = new Map();
  for (const e of episodes) {
    if (!saisons.has(e.saison)) saisons.set(e.saison, []);
    saisons.get(e.saison).push(e);
  }
  return saisons;
}

// --- La recherche : la loupe en haut à droite, en haut d'« À l'affiche », et dans la fenêtre Publier ---

export async function ecranRecherche(page) {
  if (!page.montrer(`
    <h1 class="titre-page">${t('rechercher')}</h1>
    ${champRecherche(page.admin)}
    <div class="sans-recherche"></div>`)) return;
  const { pret } = brancherRecherche(document.getElementById('app'), page, { ecran: 'rechercher' });
  await pret;
  if (!recherches.get('rechercher')) document.querySelector('.form-recherche input').focus();
}

// Ce qui a été cherché en dernier dans chaque écran, pour le retrouver en revenant d'une fiche.
const recherches = new Map();
export const oublierRecherches = () => recherches.clear();

// « ajouter » : on peut aussi créer une fiche depuis cette recherche.
export function champRecherche(ajouter) {
  const invite = t(ajouter ? 'chercherOuAjouter' : 'chercherTitre');
  return `<form class="form-recherche" role="search">
      <input type="search" enterkeyhint="search" autocomplete="off" autocorrect="off"
             placeholder="${invite}" aria-label="${invite}">
      <button type="submit" aria-label="${t('rechercher')}">${dessin('loupe')}</button>
    </form>
    <div class="resultats" aria-live="polite"></div>`;
}

// La recherche se lance pendant qu'on tape ; tant qu'il y en a une, elle remplace le reste.
// « zone » : là où elle est à l'écran. « ecran » : pour la retrouver en revenant d'une fiche.
// Dans la fenêtre Publier, « choisir(adresse) » reçoit le titre pris dans TMDB, que tout le monde
// peut alors prendre, et « autreTitre » sert à écrire un titre que TMDB ne connaît pas.
export function brancherRecherche(zone, page, { ecran, choisir, autreTitre }) {
  const avecTmdb = page.admin || Boolean(choisir);
  const form = zone.querySelector('.form-recherche');
  const champ = form.querySelector('input');
  const resultats = zone.querySelector('.resultats');
  const reste = zone.querySelector('.sans-recherche');
  const verbe = choisir ? 'choisir' : 'ajouter';
  let tour = 0;
  let minuterie = 0;
  let cherche = '';

  async function lancer() {
    const texte = champ.value.trim();
    clearTimeout(minuterie);
    if (texte && texte === cherche) return; // déjà à l'écran, ou en route
    cherche = texte;
    if (ecran) recherches.set(ecran, texte);
    const monTour = ++tour;
    reste.hidden = Boolean(texte);
    if (!texte) { resultats.innerHTML = ''; return; }
    // Les résultats d'avant restent à l'écran jusqu'aux nouveaux.
    if (!resultats.innerHTML) resultats.innerHTML = `<p class="explication">${t('rechercheEnCours')}</p>`;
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
      poser(resultats, `
        ${avecTmdb ? `<h2 class="sous-titre">${t('dansLeSalon')}</h2>` : ''}
        ${fiches.length ? grille(fiches) : `<p class="explication">${t('rienDansLeSalon')}</p>`}
        ${trouves ? listeTmdb(trouves) : ''}
        ${autreTitre ? `<p><button type="button" class="bouton-suite" data-autre>${t('autreTitre')}</button></p>` : page.admin ? lienEntreeLibre() : ''}`);
    } catch (erreur) {
      console.warn('recherche', erreur && erreur.message);
      if (monTour !== tour) return;
      cherche = ''; // pour pouvoir réessayer
      resultats.innerHTML = `<p class="explication">${t('petitProbleme')}</p>`;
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
    if (e.target.closest('[data-autre]')) { autreTitre(); return; }
    const bouton = e.target.closest('button[data-id]');
    if (!bouton) return;
    const ici = location.hash;
    bouton.disabled = true;
    bouton.textContent = t(choisir ? 'chargement' : 'ajoutEnCours');
    try {
      const adresse = await ajouterFiche(bouton.dataset.categorie, Number(bouton.dataset.id));
      if (choisir) await choisir(adresse);
      else if (location.hash === ici) location.hash = '#/oeuvre/' + adresse;
    } catch (erreur) {
      console.warn('ajout', erreur && erreur.message);
      bouton.disabled = false;
      bouton.textContent = t(verbe);
      bouton.closest('li').querySelector('.discret').textContent = t('petitProbleme');
    }
  });

  form.addEventListener('submit', (e) => { e.preventDefault(); champ.blur(); lancer(); });
  champ.addEventListener('input', () => {
    clearTimeout(minuterie);
    if (champ.value.trim()) minuterie = setTimeout(lancer, 350);
    else lancer(); // vidé : on revient aux affiches
  });
  let pret = null; // la recherche d'avant, quand on revient sur l'écran
  if (recherches.get(ecran)) { champ.value = recherches.get(ecran); pret = lancer(); }
  return { pret, texte: () => champ.value.trim() };
}

// --- Une entrée libre : un livre, une expo, un podcast… (pour l'administratrice) ---

export async function ecranEntreeLibre(page, adresse) {
  if (!page.admin) return introuvable(page);
  const fiche = adresse ? await uneFiche(adresse) : null;
  if (adresse && (!fiche || fiche.origine !== 'main')) return introuvable(page);
  if (!page.montrer(`
    <form class="formulaire" id="form-libre" novalidate>
      <label for="libre-titre">${t('titre')}</label>
      <input id="libre-titre" type="text" maxlength="200" autocomplete="off">
      ${champNature()}
      <label for="libre-description">${t('descriptionFacultative')}</label>
      <textarea id="libre-description" rows="5" maxlength="5000"></textarea>
      <div class="apercus" id="apercu"></div>
      <label class="bouton-image">${t('ajouterUneImage')}
        <input type="file" id="libre-image" accept="image/*"></label>
      <button type="submit">${t(fiche ? 'enregistrer' : 'ajouter')}</button>
      <p class="message" role="status"></p>
    </form>`)) return;

  const form = document.getElementById('form-libre');
  const [titre, description] = ['titre', 'description'].map((n) => document.getElementById('libre-' + n));
  const choix = document.getElementById('libre-image');
  const apercu = document.getElementById('apercu');
  const message = form.querySelector('.message');
  const envoyer = form.querySelector('button[type=submit]');
  titre.value = fiche ? fiche.titre_fr : '';
  const nature = brancherNature(form, fiche?.genre);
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
        titre: titre.value.trim(), genre: nature(),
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
  const connue = connues.get(adresse);
  if (connue) {
    // On connaît déjà son numéro : tout part en même temps que la fiche.
    const serie = connue.categorie === 'series';
    for (const avance of [estFavori(connue.id), publicationsDe(connue.id, null, 20),
      serie && lesEpisodes(connue.id), serie && publicationsParEpisode(connue.id)]) avance && avance.catch(() => {});
  }
  const fiche = await uneFiche(adresse);
  if (!fiche) return introuvable(page);
  connaitre([fiche]);
  const estSerie = fiche.categorie === 'series';
  const [favori, episodes, nombres, nouvelles, ecrits] = await Promise.all([
    estFavori(fiche.id),
    estSerie ? lesEpisodes(fiche.id) : [],
    estSerie ? publicationsParEpisode(fiche.id) : new Map(),
    nouveautesDeLaFiche(fiche),
    // Combien de posts, et de qui : c'est dit en haut de la page.
    publicationsDe(fiche.id, null, 20).catch(() => []),
    chargerBoutonsUne(),
    chargerMiseEnPage(),
    chargerVus()
  ]);
  await chargerPseudos([...auteursDesPosts(ecrits), fiche.avant_propos_de]);
  const publications = dessinerFiche(page, fiche, episodes, { favori, nombres, nouvelles, saisonOuverte, ecrits });
  if (!publications) return;
  await publications;
  // Une fiche de plus d'un jour est remise à jour en silence (nouveaux épisodes, dates). Une entrée
  // libre n'a rien à demander à TMDB.
  if (page.redessine || fiche.origine === 'main') return;
  if (Date.now() - new Date(fiche.mise_a_jour_le) < 24 * 60 * 60 * 1000) return;
  rafraichirFiche(fiche.id).then((change) => { if (change) page.actualiser(); })
    .catch((erreur) => console.warn('mise à jour de la fiche', erreur && erreur.message));
}

// Où l'administratrice a écrit du nouveau, sans montrer quoi (contre les spoilers).
function blocNouvelles(toutes) {
  const nouvelles = toutes.filter((n) => n.publication_id); // l'avant-propos se lit juste dessous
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

// --- Les épisodes ---

// Les saisons laissées ouvertes sur chaque fiche, pour les retrouver en y revenant.
const depliees = new Map();

const nomEpisode = (e) => `${t('episode')} ${e.numero}, ${selonLangue(e, 'titre')}`;

// Un rond vide, qui se coche.
const ROND = `<span class="rond">${dessin('coche')}</span>`;

// Une ligne par épisode : la photo, « S01 EP 1 », le titre, et le rond à toucher quand on l'a vu.
// Glisser la ligne vers la droite la marque aussi, vers la gauche l'annule (voir js/glisser.js).
// Demandé par M : les épisodes vus sous un léger voile, les autres en lumière.
function dessinerSaison(fiche, numero, liste, nombres, estOuverte) {
  return `
    <details class="saison saison-episodes" id="saison-${numero}" ${estOuverte('saison-' + numero) ? 'open' : ''}>
      <summary><span class="saison-nom">${t('saison')} ${numero}<span class="discret" data-compte="${numero}"></span></span>
        ${liste.some(diffuse) ? `<button type="button" class="tout-marquer" data-saison="${numero}"></button>` : ''}
        ${dessin('bas')}</summary>
      <ul class="liste">${liste.map((e) => `
        <li class="episode">
          ${diffuse(e) ? `<span class="episode-fond" aria-hidden="true"><span>${ROND}${t('vu')}</span><span>${t('annulerVu')}</span></span>` : ''}
          <div class="episode-face"><a class="ligne-episode" href="#/oeuvre/${sur(fiche.adresse)}/saison-${e.saison}/episode-${e.numero}">
          ${photo(e.photo, 'w300') || '<span class="photo"></span>'}
          <span class="ligne-texte"><span class="repere">${repere(e.saison, e.numero)}</span>
            <strong>${sur(selonLangue(e, 'titre') || `${t('episode')} ${e.numero}`)}</strong>
            ${diffuse(e) ? '' : `<span class="discret">${t('prevuLe')} ${dateLisible(e.date_diffusion)}</span>`}
            ${nombres.has(e.id) ? `<span class="discret">${combien(nombres.get(e.id), 'publication')}</span>` : ''}
          </span></a>
          ${diffuse(e) ? `<button type="button" class="cocher" data-episode-vu="${e.id}"
            aria-label="${sur(nomEpisode(e))}, ${t('vu').toLowerCase()}">${ROND}</button>` : ''}</div></li>`).join('')}</ul>
    </details>`;
}

// Redessine tant que cet élément est à l'écran, dès qu'un épisode est marqué ou retiré.
function suivreVus(element, dessiner) {
  const suivre = () => {
    if (element?.isConnected) dessiner();
    else document.removeEventListener('vus', suivre);
  };
  document.addEventListener('vus', suivre);
}

// Marque ces épisodes. Si celui d'avant n'est pas vu, demande s'il faut valider aussi les précédents.
// « sortis » : tous les épisodes déjà diffusés de la série.
function marquerEtDemander(sortis, liste, seulement) {
  const marquer = (ceux) => changerEpisodes(ceux.map((e) => e.id), true);
  marquer(liste);
  const [e] = liste;
  const avant = sortis.slice(0, sortis.findIndex((x) => x.id === e.id));
  if (!avant.length || episodeVu(avant.at(-1).id)) return;
  const ici = avant.filter((x) => x.saison === e.saison);
  const [premier, dernier] = [ici[0]?.numero, ici.at(-1)?.numero];
  const choix = [
    ici.length && { cle: 'saison', nom: t(premier === dernier ? 'ouiEpisode' : 'ouiEpisodes').replace('{a}', premier).replace('{b}', dernier) },
    avant.some((x) => x.saison !== e.saison && !episodeVu(x.id)) && { cle: 'tout', nom: t('ouiToutAvant') },
    { cle: 'non', nom: t(seulement) }
  ].filter(Boolean);
  choisirEnBas(t('validerPrecedents'), choix, (cle) => {
    if (cle !== 'non') marquer(cle === 'tout' ? avant : ici);
  }, true);
}

function brancherEpisodes(fiche, saisons) {
  const app = document.getElementById('app');
  const sortis = [...saisons.values()].flat().filter(diffuse);
  const tousVus = (liste) => liste.length > 0 && liste.every((e) => episodeVu(e.id));

  // Les épisodes vus, et ce qu'on a vu de chaque saison.
  const allumer = () => {
    app.querySelectorAll('[data-episode-vu]').forEach((c) => {
      const vu = episodeVu(Number(c.dataset.episodeVu));
      c.setAttribute('aria-pressed', vu);
      c.closest('.episode').classList.toggle('vu', vu);
    });
    app.querySelectorAll('[data-saison]').forEach((c) => {
      c.textContent = t(tousVus(saisons.get(Number(c.dataset.saison)).filter(diffuse)) ? 'toutRetirer' : 'toutMarquer');
    });
    for (const [numero, liste] of saisons) {
      const vus = liste.filter((e) => episodeVu(e.id)).length;
      app.querySelector(`[data-compte="${numero}"]`).textContent = t(vus < 2 ? 'vuSur-un' : 'vuSur-plusieurs')
        .replace('{a}', vus).replace('{b}', liste.length);
    }
  };
  allumer();
  suivreVus(app.querySelector('.saison-episodes'), allumer);

  app.querySelectorAll('.saison-episodes').forEach((saison) => saison.addEventListener('click', (evenement) => {
    const touchee = evenement.target.closest('.cocher, .tout-marquer');
    if (!touchee) return;
    evenement.preventDefault(); // « Tout marquer » ne doit pas replier la saison
    const { episodeVu: numero } = touchee.dataset;
    const liste = numero ? sortis.filter((e) => e.id === Number(numero))
      : saisons.get(Number(touchee.dataset.saison)).filter(diffuse);
    if (tousVus(liste)) changerEpisodes(liste.map((e) => e.id), false);
    else marquerEtDemander(sortis, liste, numero ? 'nonSeulement' : 'nonSeulementSaison');
  }));

  const deLaLigne = (ligne) => {
    const numero = Number(ligne.querySelector('[data-episode-vu]')?.dataset.episodeVu);
    return sortis.find((e) => e.id === numero);
  };
  app.querySelectorAll('.saison-episodes .liste').forEach((liste) => glisser(liste, {
    ligne: '.episode',
    face: '.episode-face',
    peut: (ligne, sens) => { const e = deLaLigne(ligne); return Boolean(e) && episodeVu(e.id) === sens < 0; },
    agir: (ligne, sens) => {
      const e = deLaLigne(ligne);
      if (sens > 0) marquerEtDemander(sortis, [e], 'nonSeulement');
      else changerEpisodes([e.id], false);
    }
  }));

  const retenir = () => depliees.set(fiche.adresse, new Set([...app.querySelectorAll('details[id][open]')].map((d) => d.id)));
  app.querySelectorAll('details[id]').forEach((d) => d.addEventListener('toggle', retenir));

  // Une saison ouverte : ses résumés sont demandés à l'avance.
  app.querySelectorAll('.saison-episodes').forEach((d) => {
    const numero = Number(d.id.replace('saison-', ''));
    const preparer = () => { if (d.open) preparerSaison(fiche.id, numero, saisons.get(numero).map((e) => e.numero)); };
    preparer();
    d.addEventListener('toggle', preparer);
  });
}

// --- Les deux mises en page d'une fiche (voir js/mise-en-page.js) ---

const deTmdb = (chemin, taille) => chemin && `https://image.tmdb.org/t/p/${taille}${chemin}`;

// L'affiche ; sans affiche, la photo.
const grandeAffiche = (fiche, taille) => fiche.image_url || deTmdb(selonLangue(fiche, 'affiche'), taille) || deTmdb(fiche.photo, 'w1280');

// Le plus long mot du titre règle la taille des lettres : il doit tenir sur une ligne.
const plusLongMot = (titre) => Math.max(...titre.split(/[\s-]+/).map((mot) => mot.length));

const titreDeFiche = (m) => `<h1 style="--mot: ${plusLongMot(m.titre)}">${sur(m.titre)}</h1>
  ${m.original ? `<p class="discret">${sur(m.original)}</p>` : ''}`;

// Son avant-propos en avant : le titre à côté de l'affiche, puis ses mots dans le seul bloc clair de la page.
function pageTexte(m) {
  const image = grandeAffiche(m.fiche, 'w500');
  return `
    <div class="fiche-haut fiche-cote">
      <div>
        ${titreDeFiche(m)}
        <p class="discret">${m.infos.map(sur).join('<br>')}</p>
        <div class="fiche-gestes">${m.etoile}${m.vu}</div>
      </div>
      ${image ? `<span class="fiche-vignette">${fondFlou(afficheAdresse(m.fiche))}<img src="${sur(image)}" alt=""></span>` : ''}
    </div>
    ${m.annonce}${m.nouvelles}${m.avantPropos}${m.resume}${m.pourAdmin}
    <div class="fiche-suite">
      ${m.nombre ? `<button type="button" class="vers-posts" id="vers-publications">
        <span class="initiales">${initialesDe(m.auteurs)}</span><strong>${combien(m.nombre, 'publication')}</strong></button>` : ''}
      ${boutonPublier(m.fiche)}
    </div>
    ${m.episodes}
    ${m.posts}
    ${m.fin}`;
}

// L'affiche en grand : elle remplit le haut de l'écran, et le reste monte dessus.
function pageAffiche(m) {
  const image = grandeAffiche(m.fiche, 'w780');
  const estSerie = m.fiche.categorie === 'series';
  const onglet = (cle, nom) => `<button type="button" role="tab" id="onglet-${cle}" aria-controls="partie-${cle}"
    aria-selected="${m.onglet === cle}">${nom}</button>`;
  const partie = (cle, contenu) => `<div role="tabpanel" id="partie-${cle}" aria-labelledby="onglet-${cle}" ${m.onglet === cle ? '' : 'hidden'}>${contenu}</div>`;
  const posts = t('posts') + (m.nombre ? ` · ${m.nombre}` : '');
  return `
    ${image ? `<div class="fiche-image">${fondFlou(afficheAdresse(m.fiche))}<img src="${sur(image)}" alt=""></div>` : ''}
    <div class="fiche-haut fiche-dessus">
      <div>
        ${titreDeFiche(m)}
        <p>${m.infos.map(sur).join(' · ')}</p>
      </div>
      <div class="fiche-gestes">${m.etoile}
        <a class="plus" href="#/oeuvre/${sur(m.fiche.adresse)}/publier" aria-label="${t('publier')}">${dessin('ajouter')}</a></div>
    </div>
    <div class="fiche-panneau">
      ${m.annonce}${m.nouvelles}${m.avantPropos}${m.resume}${m.vu}${m.pourAdmin}
      ${estSerie ? `<div class="onglets" role="tablist" data-onglet="${m.onglet}">${onglet('episodes', t('episodesTitre'))}${onglet('posts', posts)}</div>
        ${partie('episodes', m.episodes)}${partie('posts', m.posts)}`
        : `<h2 class="sous-titre">${posts}</h2>${m.posts}`}
      ${m.fin}
    </div>`;
}

// « Épisodes » ou « Posts », pour chaque série : on retrouve celui qu'on lisait.
const onglets = new Map();
export const montrerPosts = (adresse) => onglets.set(adresse, 'posts');

function brancherOnglets(fiche) {
  const barre = document.querySelector('#app > .ecran .onglets');
  barre?.addEventListener('click', (e) => {
    const touche = e.target.closest('[role=tab]');
    if (!touche) return;
    const choisi = touche.id.replace('onglet-', '');
    if (choisi === barre.dataset.onglet) return;
    onglets.set(fiche.adresse, choisi);
    barre.dataset.onglet = choisi;
    barre.querySelectorAll('[role=tab]').forEach((o) => o.setAttribute('aria-selected', o === touche));
    for (const cle of ['episodes', 'posts']) document.getElementById('partie-' + cle).hidden = cle !== choisi;
    apparaitre([document.getElementById('partie-' + choisi)]);
  });
}

// L'avant-propos de l'administratrice. Rien d'écrit : rien à cet endroit.
const blocAvantPropos = (fiche) => (fiche.avant_propos ? `<section class="avant-propos ${deplies.has('avant-propos/' + fiche.id) ? 'entier' : ''}" aria-label="${t('avantPropos')}">
    <p class="mots">${sur(fiche.avant_propos)}</p>
    <div class="signature"><strong>${nomQuiMene(fiche.avant_propos_de)}</strong><button type="button" class="lien" hidden>${t('lireLaSuite')}</button></div>
  </section>` : '');

// Un résumé caché, pour faire regarder à l'aveugle : les membres n'ont rien à cet endroit.
// Chez l'administratrice il est là, replié, pour revenir d'un geste.
const boutonResume = (quoi) => `<button type="button" class="lien" data-resume>${t(quoi.resume_cache ? 'montrerResume' : 'cacherResume')}</button>`;

function brancherResume(zone, quoi, oeuvreId, episodeId, montrer) {
  const bouton = zone?.querySelector('[data-resume]');
  if (!bouton) return;
  const mettre = (cache) => {
    quoi.resume_cache = cache;
    bouton.textContent = t(cache ? 'montrerResume' : 'cacherResume');
    zone.querySelector('.le-resume').hidden = cache;
    if (!cache) montrer?.();
  };
  // Il change sous le doigt ; en cas de panne, il revient comme avant.
  let enRoute = false;
  bouton.addEventListener('click', async () => {
    if (enRoute) return;
    enRoute = true;
    const avant = quoi.resume_cache;
    mettre(!avant);
    try { await cacherResume(oeuvreId, episodeId, !avant); } catch (erreur) {
      console.warn('résumé', erreur && erreur.message);
      mettre(avant);
      alert(t('petitProbleme'));
    }
    enRoute = false;
  });
}

// Le résumé : une ligne fermée sous l'avant-propos ; sans avant-propos, ses premières lignes, à sa place.
function blocResume(fiche, ouvert, admin) {
  const description = selonLangue(fiche, 'description');
  if (!description || (fiche.resume_cache && !admin)) return '';
  const cache = fiche.resume_cache ? 'hidden' : '';
  if (fiche.avant_propos) {
    return `<details class="resume-ferme le-resume" id="resume" ${ouvert ? 'open' : ''} ${cache}><summary>${t('resume')}${dessin('bas')}</summary>
      <p class="description">${sur(description)}</p></details>`;
  }
  return `<div class="resume le-resume ${deplies.has('resume/' + fiche.id) ? 'entier' : ''}" ${cache}><p class="mots">${sur(description)}</p>
    <button type="button" class="lien" hidden>${t('lireLaSuite')}</button></div>`;
}

// Donne la suite (la discussion qui se charge), ou null si la personne est déjà partie ailleurs.
function dessinerFiche(page, fiche, episodes, autour) {
  const { nombres, nouvelles, saisonOuverte, ecrits } = autour;
  const titre = selonLangue(fiche, 'titre');
  const estSerie = fiche.categorie === 'series';
  const enAttente = fiche.etat === 'en_attente';
  const pasSorti = fiche.date_sortie ? fiche.date_sortie > aujourdhui() : PAS_SORTI.includes(fiche.statut);
  const saisons = parSaison(episodes);
  const infos = [
    nomNature(fiche.genre),
    pasSorti && t('pasEncoreSorti'),
    estSerie && !pasSorti ? annee(fiche.date_sortie) : datePrevue(fiche.date_sortie, 'sortieLe'),
    saisons.size > 0 && combien(saisons.size, 'saisons'),
    episodes.length > 0 && combien(episodes.length, 'episodes'),
    enAttente && t('enAttente')
  ].filter(Boolean);
  // La saison demandée, sinon celle où l'on s'est arrêté, sinon la première.
  const reste = episodes.some((e) => episodeVu(e.id)) && episodes.find((e) => diffuse(e) && !episodeVu(e.id));
  const ouverte = saisonOuverte || (reste ? reste.saison : saisons.keys().next().value);
  const laissees = page.retour && depliees.get(fiche.adresse);
  const estOuverte = (id) => (laissees ? laissees.has(id) : id === 'saison-' + ouverte);
  if (saisonOuverte && !page.redessine && !page.retour) onglets.delete(fiche.adresse);

  const morceaux = {
    fiche, titre, infos, posts: blocPublications(fiche, null, page.admin),
    original: fiche.titre_original !== titre && fiche.titre_original,
    etoile: `<button type="button" class="etoile" id="favori">${dessin('etoile')}</button>`,
    vu: estSerie || pasSorti ? '' : `<button type="button" class="marquer" id="vu">${ROND}<span class="marquer-mot"></span></button>`,
    nouvelles: estSerie ? blocNouvelles(nouvelles) : '', // ailleurs, ses posts sont déjà sur la page
    annonce: blocAnnonce(fiche),
    avantPropos: blocAvantPropos(fiche),
    resume: blocResume(fiche, Boolean(laissees && laissees.has('resume')), page.admin),
    pourAdmin: page.admin ? `<p class="fiche-admin">
      ${enAttente ? `<a class="lien" href="#/a-valider">${t('aValider')}</a>` : boutonUne('oeuvre/' + fiche.id)}
      <a class="lien" href="#/oeuvre/${sur(fiche.adresse)}/mise-en-page">${t('avantProposEtMise')}</a>
      ${lienAnnonce(fiche)}
      ${selonLangue(fiche, 'description') ? boutonResume(fiche) : ''}
      ${lienMasques(fiche)}</p>` : '',
    auteurs: auteursDesPosts(ecrits),
    nombre: ecrits.length < 20 ? ecrits.length : '20+',
    onglet: onglets.get(fiche.adresse) || 'episodes',
    episodes: [...saisons].map(([numero, liste]) => dessinerSaison(fiche, numero, liste, nombres, estOuverte)).join('')
      + (estSerie && !episodes.length ? `<p class="explication">${t('episodesAucun')}</p>` : ''),
    fin: page.admin ? `
      ${fiche.origine === 'main' ? `<p><a class="retour" href="#/oeuvre/${sur(fiche.adresse)}/modifier">${t('modifier')}</a></p>` : ''}
      <p><button type="button" class="lien" id="retirer">${t('retirerFiche')}</button></p>
      <p class="message" id="message" role="status"></p>` : ''
  };
  if (!page.montrer((miseEnPageDe(fiche) === 'affiche' ? pageAffiche : pageTexte)(morceaux))) return null;
  const publications = remplirPublications(fiche);
  brancherFavori(fiche, autour);
  brancherVu(fiche);
  brancherEpisodes(fiche, saisons);
  brancherOnglets(fiche);
  brancherSuite('.avant-propos', 'avant-propos/' + fiche.id);
  const mesurer = brancherSuite('.resume', 'resume/' + fiche.id);
  const ecran = document.querySelector('#app > .ecran');
  brancherResume(ecran, fiche, fiche.id, null, mesurer);
  brancherMasques(ecran, fiche, fiche.id, null, () => { ecran.querySelector('.les-masques').hidden = !sontMasques(fiche); });
  document.getElementById('vers-publications')?.addEventListener('click', () =>
    document.getElementById('publications').scrollIntoView({ behavior: immobile() ? 'auto' : 'smooth' }));

  if (saisonOuverte && !page.redessine && !page.retour) document.getElementById('saison-' + saisonOuverte)?.scrollIntoView();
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
  return publications;
}

// Un long texte s'arrête à quelques lignes ; « Lire la suite » le montre en entier.
const deplies = new Set();
function brancherSuite(classe, cle) {
  const zone = document.querySelector('#app > .ecran ' + classe);
  if (!zone) return null;
  const [texte, bouton] = [zone.querySelector('.mots'), zone.querySelector('.lien')];
  const mesurer = () => { bouton.hidden = zone.classList.contains('entier') || texte.scrollHeight < texte.clientHeight + 4; };
  mesurer();
  bouton.addEventListener('click', () => {
    deplies.add(cle);
    zone.classList.add('entier');
    bouton.hidden = true;
  });
  return mesurer; // à refaire quand un texte caché revient
}

function brancherFavori(fiche, autour) {
  const bouton = document.getElementById('favori');
  const dessiner = () => {
    bouton.setAttribute('aria-label', t(autour.favori ? 'dansMesFavoris' : 'ajouterFavoris'));
    bouton.setAttribute('aria-pressed', autour.favori);
  };
  dessiner();
  // Le bouton change sous le doigt ; en cas de panne, il revient comme avant.
  let enRoute = false;
  bouton.addEventListener('click', async () => {
    if (enRoute) return;
    enRoute = true;
    const avant = autour.favori;
    autour.favori = !avant;
    dessiner();
    try { await (avant ? retirerFavori : ajouterFavori)(fiche.id); } catch (erreur) {
      console.warn('favori', erreur && erreur.message);
      autour.favori = avant;
      dessiner();
      alert(t('petitProbleme'));
    }
    enRoute = false;
  });
}

// Pour un film ou une entrée libre : « Je l'ai vu », « Je l'ai lu »…
function brancherVu(fiche) {
  const bouton = document.getElementById('vu');
  if (!bouton) return;
  const [avant, apres] = motsNature(fiche.genre);
  const dessiner = () => {
    bouton.querySelector('.marquer-mot').textContent = oeuvreVue(fiche.id) ? apres : avant;
    bouton.setAttribute('aria-pressed', oeuvreVue(fiche.id));
  };
  dessiner();
  bouton.addEventListener('click', async () => {
    const enregistre = changerOeuvre(fiche.id, !oeuvreVue(fiche.id));
    dessiner();
    if (!(await enregistre)) dessiner();
  });
}

let autour = null; // les épisodes d'à côté de celui qu'on regarde
const motVu = (episode) => t(episodeVu(episode.id) ? 'vu' : 'jeLaiVu');

const adresseEpisode = (fiche, e) => `#/oeuvre/${sur(fiche.adresse)}/saison-${e.saison}/episode-${e.numero}`;

// La page d'un épisode : la photo d'un bord à l'autre, puis tout s'organise autour du titre.
function pageEpisode(fiche, episodes, episode, nombre, admin) {
  const rang = episodes.findIndex((e) => e.id === episode.id);
  const voisin = (e, classe, nom) => `<button type="button" class="voisin ${classe}" aria-label="${t(nom)}"
    ${e ? `data-voisin="${adresseEpisode(fiche, e)}"` : 'disabled'}>${dessin('bas')}</button>`;
  const image = episode.photo || fiche.photo; // pas encore de photo : celle de la série
  const vignette = selonLangue(fiche, 'affiche');
  const resume = selonLangue(episode, 'resume');
  return `
    <div class="photo" ${image ? `style="background-image: url(https://image.tmdb.org/t/p/w300${sur(image)})"` : ''}>${photo(image, 'w780')}</div>
    <div class="episode-tete">
      <a class="episode-serie" href="#/oeuvre/${sur(fiche.adresse)}">${
        vignette ? `<img src="https://image.tmdb.org/t/p/w154${sur(vignette)}" alt="">` : ''}${sur(selonLangue(fiche, 'titre'))}</a>
      <div class="episode-titre">
        ${voisin(episodes[rang - 1], 'voisin-avant', 'episodePrecedent')}
        <div><span class="repere">${repere(episode.saison, episode.numero)}</span>
          <h2>${sur(selonLangue(episode, 'titre'))}</h2></div>
        ${voisin(episodes[rang + 1], 'voisin-apres', 'episodeSuivant')}
      </div>
    </div>
    ${diffuse(episode) ? `<button type="button" class="marquer" aria-pressed="${episodeVu(episode.id)}">${ROND}<span class="marquer-mot">${motVu(episode)}</span></button>` : ''}
    <div class="episode-infos">
      ${resume && (admin || !episode.resume_cache) ? `<p class="le-resume" ${episode.resume_cache ? 'hidden' : ''}>${sur(resume)}</p>` : ''}
      <p class="discret">${datePrevue(episode.date_diffusion, 'diffuseLe')}</p>
      ${admin ? `<p class="fiche-admin">${resume ? boutonResume(episode) : ''}
        ${sontMasques(fiche) ? '' : lienMasques(episode)}</p>` : ''}
    </div>
    <button type="button" class="vers-discussion">${ceuxQuiOntEcrit(auteursDe.get(episode.id), nombre)}</button>`;
}

// Un épisode : la feuille qui monte du bas (voir navigation.js). On le marque comme vu, puis on
// ouvre ses publications, après la question si on ne l'a pas vu.
export async function ecranEpisode(page, adresse, saison, numero) {
  const connue = connues.get(adresse);
  if (connue) {
    for (const avance of [unEpisode(connue.id, saison, numero), lesEpisodes(connue.id), publicationsParEpisode(connue.id), chargerVus()]) {
      avance.catch(() => {});
    }
  }
  const fiche = await uneFiche(adresse);
  if (!fiche) return introuvable(page);
  const [episode, episodes, nombres] = await Promise.all([
    unEpisode(fiche.id, saison, numero), lesEpisodes(fiche.id), publicationsParEpisode(fiche.id), chargerVus()
  ]);
  if (!episode) return introuvable(page);
  const rang = episodes.findIndex((e) => e.id === episode.id);
  const niveau = (e) => adresseEpisode(fiche, e);
  const nombre = nombres.get(episode.id) || 0;
  if (!page.montrer(pageEpisode(fiche, episodes, episode, nombre, page.admin))) return;

  const feuille = document.querySelector('.feuille:not(.part)');
  const bouton = feuille.querySelector('.marquer');
  const dessiner = () => {
    if (!bouton) return;
    bouton.querySelector('.marquer-mot').textContent = motVu(episode);
    bouton.setAttribute('aria-pressed', episodeVu(episode.id));
  };
  dessiner();
  suivreVus(bouton, dessiner);
  bouton?.addEventListener('click', () => {
    if (episodeVu(episode.id)) changerEpisodes([episode.id], false);
    else marquerEtDemander(episodes.filter(diffuse), [episode], 'nonSeulement');
  });

  const corps = feuille.querySelector('.fenetre-corps:not(.voisine)');
  brancherResume(corps, episode, fiche.id, episode.id);
  brancherMasques(corps, episode, fiche.id, episode.id);

  // Le doigt vers la gauche : l'épisode suivant. Vers la droite : celui d'avant.
  autour = {
    voisine(sens) {
      const e = episodes[rang - sens];
      return e ? poserVoisine(pageEpisode(fiche, episodes, connus.get(e.id) || e, nombres.get(e.id) || 0, page.admin)) : null;
    },
    aller: (sens) => changerSurPlace(niveau(episodes[rang - sens]))
  };
  if (!feuille.dataset.feuillete) {
    feuille.dataset.feuillete = 'oui';
    feuilleter(feuille, {
      page: () => feuille.querySelector('.fenetre-corps:not(.voisine)'),
      voisine: (sens) => autour.voisine(sens),
      aller: (sens) => autour.aller(sens)
    });
  }
  // Ses voisins sont demandés à l'avance, pour qu'ils arrivent complets.
  const connus = new Map();
  for (const e of [episodes[rang - 1], episodes[rang + 1]].filter(Boolean)) {
    Promise.all([
      siConnu(() => unEpisode(fiche.id, e.saison, e.numero)).then((entier) => { if (entier) connus.set(e.id, entier); }),
      nombres.get(e.id) && siConnu(() => trouverAuteurs(fiche, e))
    ]).catch((erreur) => console.warn('voisin', erreur && erreur.message));
  }

  feuille.querySelectorAll('[data-voisin]').forEach((b) => b.addEventListener('click', () => changerSurPlace(b.dataset.voisin)));
  feuille.querySelector('.vers-discussion').addEventListener('click', () => {
    const ouvrir = () => { location.hash = niveau(episode) + '/discussion'; };
    if (rienADevoiler(page, fiche, episode)) ouvrir();
    else avertirSpoiler(episode, ouvrir);
  });

  // Qui a écrit : leurs noms seulement, jamais leurs mots.
  if (!nombre) return;
  await trouverAuteurs(fiche, episode);
  const vers = feuille.querySelector('.fenetre-corps:not(.voisine) .vers-discussion');
  if (vers && location.hash.endsWith(niveau(episode))) vers.innerHTML = ceuxQuiOntEcrit(auteursDe.get(episode.id), nombre);
}

const auteursDe = new Map(); // ceux qui ont écrit sur chaque épisode regardé, ou juste à côté
export const oublierAuteurs = () => auteursDe.clear();
async function trouverAuteurs(fiche, episode) {
  const auteurs = auteursDesPosts(await publicationsDe(fiche.id, episode.id, 20));
  await chargerPseudos(auteurs);
  auteursDe.set(episode.id, auteurs);
}
const initialesDe = (auteurs) => auteurs.slice(0, 3)
  .map((a) => `<span aria-hidden="true">${sur([...nomBrut(a)][0].toUpperCase())}</span>`).join('');
const auteursDesPosts = (posts) => [...new Set(posts.map((p) => p.auteur))];

// Leurs initiales, leurs noms, et combien ; jamais leurs mots. « auteurs » : pas encore connus, peut-être.
function ceuxQuiOntEcrit(auteurs = [], nombre) {
  return `${nombre ? `<span class="initiales">${initialesDe(auteurs) || '<span></span>'}</span>` : ''}
    <span class="ligne-texte"><strong>${(nombre && auteurs.map(nomDe).join(', ')) || t('publications')}</strong>
      ${nombre ? `<span class="discret">${combien(nombre, 'publication')}</span>` : ''}</span>${dessin('bas')}`;
}

// Les commentaires masqués ne peuvent rien spoiler : un membre n'y trouve que les siens.
const rienADevoiler = (page, fiche, episode) => !page.admin && sontMasques(fiche, episode);

// Les publications d'un épisode, sur leur propre page.
export async function ecranDiscussion(page, adresse, saison, numero) {
  const connue = connues.get(adresse);
  if (connue) for (const avance of [unEpisode(connue.id, saison, numero), chargerVus()]) avance.catch(() => {});
  const fiche = await uneFiche(adresse);
  if (!fiche) return introuvable(page);
  const [episode] = await Promise.all([unEpisode(fiche.id, saison, numero), chargerVus()]);
  if (!episode) return introuvable(page);
  if (!page.montrer(`
    <p><a class="etiquette" href="#/oeuvre/${sur(fiche.adresse)}/saison-${saison}/episode-${numero}">${sur(selonLangue(fiche, 'titre'))} · ${repere(saison, numero)}</a></p>
    <h1 class="titre-page">${sur(selonLangue(episode, 'titre'))}</h1>
    <div id="discussion"></div>`)) return;
  const zone = document.getElementById('discussion');
  function montrerDiscussion() {
    if (!peutLire(episode) && !rienADevoiler(page, fiche, episode)) { poserQuestion(zone, episode.id, montrerDiscussion); return null; }
    zone.innerHTML = boutonPublier(fiche, episode) + blocPublications(fiche, episode, page.admin);
    return remplirPublications(fiche, episode);
  }
  await montrerDiscussion();
}

// TMDB demande son logo et cette phrase, en anglais, dans une page « À propos ».
export function ecranAPropos(page) {
  page.montrer(`
    <h1 class="titre-page">${t('aPropos')}</h1>
    <p class="explication">${t('creditTmdb')}</p>
    <p><img class="logo-tmdb" alt="TMDB" src="https://www.themoviedb.org/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg"></p>
    <p class="explication" lang="en">This product uses the TMDB API but is not endorsed or certified by TMDB.</p>`);
}
