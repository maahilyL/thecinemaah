// La fenêtre Publier : on écrit, et on touche les choix (quoi, sur quel titre, quel épisode),
// dans l'ordre qu'on veut. Chaque choix s'ouvre dans un volet.

import {
  uneFiche, unEpisode, lesEpisodes, dernieresFiches, publier, prevenir, creerFicheLibre, proposerFicheLibre
} from './donnees.js';
import { t } from './textes.js';
import { sur, selonLangue, introuvable, dessin } from './commun.js';
import { reduireImage } from './images.js';
import { remplacer } from './navigation.js';
import { ouvrirBrouillon, noterBrouillon, finirBrouillon, oublierCopies } from './brouillons.js';
import { formulairePseudo, adresseNiveau } from './publications.js';
import { grille, parSaison, champRecherche, brancherRecherche } from './fiches.js';
import { ouvrirVolet, choisirDans } from './fenetre.js';

const IMAGES_MAX = 4;

// Le texte en cours est gardé par brouillons.js ; les images, seulement
// tant que l'appli reste ouverte.
const imagesEnCours = new Map();

export function oublierBrouillons() {
  imagesEnCours.clear();
  oublierCopies();
}

// --- Ce qu'on publie : un post, une recommandation ou, pour M, une publication de la Waatchlist ---

const SORTES = [
  { cle: 'post', nom: 'post', icone: 'crayon' },
  { cle: 'watchlist', nom: 'watchlist', icone: 'pile' },
  { cle: 'recommandation', nom: 'recommander', icone: 'etoile' }
];
const nomSorte = (cle) => t(SORTES.find((s) => s.cle === cle).nom);

const pilule = (nom, texte, choisi = true) =>
  `<button type="button" class="pilule ${choisi ? '' : 'pilule-vide'}" data-pilule="${nom}"><span>${sur(texte)}</span>${dessin('bas')}</button>`;

export const piluleSorte = (sorte) => pilule('sorte', nomSorte(sorte));

export function choisirSorte(page, actuelle, choisie) {
  choisirDans(t('publier'), SORTES.filter((s) => s.cle !== 'watchlist' || page.admin)
    .map((s) => ({ ...s, nom: t(s.nom) })), actuelle, (cle) => { if (cle !== actuelle) choisie(cle); });
}

// Venir de la Waatchlist vers « Post » ou « Recommander » : la fenêtre s'ouvre sur ce choix.
let sorteDemandee = '';
export function demanderSorte(sorte) {
  sorteDemandee = sorte;
  remplacer('#/publier');
}

// --- Le brouillon : le texte et les choix déjà faits ---

function lireEtat(brouillon) {
  try {
    const lu = JSON.parse(brouillon);
    if (lu && typeof lu.texte === 'string') return lu;
  } catch { /* un brouillon d'avant : seulement du texte */ }
  return { texte: brouillon || '' };
}

// « depart » : { adresse, saison, numero } quand on publie depuis une fiche ou un épisode.
export async function ecranPublier(page, depart) {
  let oeuvre = null;
  let episode = null;

  async function chargerNiveau({ adresse, saison, numero }) {
    oeuvre = adresse ? await uneFiche(adresse) : null;
    episode = oeuvre && numero ? await unEpisode(oeuvre.id, saison, numero) : null;
    return Boolean(oeuvre && (!numero || episode));
  }

  if (depart && !await chargerNiveau(depart)) return introuvable(page);
  const cle = depart ? adresseNiveau(oeuvre, episode) : 'publier';
  const etat = lireEtat(await ouvrirBrouillon(cle));
  if (etat.adresse) {
    // La fiche choisie a pu être retirée entre-temps : on garde le texte et le départ.
    const [avantOeuvre, avantEpisode] = [oeuvre, episode];
    if (!await chargerNiveau(etat)) [oeuvre, episode] = [avantOeuvre, avantEpisode];
  }
  let sorte = sorteDemandee || (etat.sorte === 'recommandation' ? 'recommandation' : 'post');
  sorteDemandee = '';
  if (sorte === 'recommandation') episode = null;

  if (!page.montrer('<div id="zone-publier"></div>')) return;
  const zone = document.getElementById('zone-publier');
  if (page.moi.pseudo) formulairePublier();
  else formulairePseudo(zone, page, formulairePublier);

  function formulairePublier() {
    if (!imagesEnCours.has(cle)) imagesEnCours.set(cle, []);
    const images = imagesEnCours.get(cle);
    page.montrer(`
      <form class="publier" id="form-publier" novalidate>
        <div class="pilules"></div>
        <textarea id="texte" rows="6" maxlength="5000"></textarea>
        <div class="apercus" id="apercus"></div>
        <label class="ajout-image">${dessin('image')}<span>${t('ajouterImages')}</span>
          <input type="file" id="choix-images" accept="image/*" multiple>
        </label>
        <p class="message" role="status"></p>
        <button type="submit" form="form-publier" data-action-fenetre>${t('envoyer')}</button>
      </form>`);
    const form = document.getElementById('form-publier');
    if (!form) return; // déjà partie ailleurs
    const pilules = form.querySelector('.pilules');
    const texte = form.querySelector('textarea');
    const choix = document.getElementById('choix-images');
    const apercus = document.getElementById('apercus');
    const message = form.querySelector('.message');
    const envoyer = document.querySelector('[data-action-fenetre]');
    let reductions = 0;
    let envoiEnCours = false;

    const recommande = () => sorte === 'recommandation';

    function noter() {
      const vide = !texte.value.trim();
      noterBrouillon(cle, vide ? '' : JSON.stringify({
        texte: texte.value, sorte,
        ...(oeuvre && { adresse: oeuvre.adresse }), ...(episode && { saison: episode.saison, numero: episode.numero })
      }));
    }

    // Pour recommander, il faut avoir écrit pourquoi. Sans titre choisi, le bouton ouvre le choix du titre.
    function regler() {
      const rien = !texte.value.trim() && (recommande() || !images.length);
      envoyer.disabled = envoiEnCours || reductions > 0 || rien;
    }

    function dessinerChoix() {
      pilules.innerHTML = piluleSorte(sorte)
        + pilule('titre', oeuvre ? selonLangue(oeuvre, 'titre') : t('choisirTitre'), Boolean(oeuvre))
        + (oeuvre && oeuvre.categorie === 'series' && !recommande()
          ? pilule('episode', episode ? `${t('saison')} ${episode.saison}, ${t('episode').toLowerCase()} ${episode.numero}` : t('touteLaSerie')) : '');
      const invite = t(recommande() ? 'pourquoi' : 'tonTexte');
      texte.placeholder = invite;
      texte.setAttribute('aria-label', invite);
      regler();
    }

    // Le champ s'agrandit avec le texte.
    function ajuster() {
      texte.style.height = 'auto';
      texte.style.height = `${texte.scrollHeight}px`;
    }

    texte.value = etat.texte;
    texte.addEventListener('input', () => { noter(); regler(); ajuster(); });
    dessinerChoix();
    ajuster();

    function changerTitre(suite) {
      choisirTitre(page, recommande(), (fiche) => {
        if (!oeuvre || oeuvre.id !== fiche.id) episode = null;
        oeuvre = fiche;
        message.textContent = '';
        dessinerChoix();
        noter();
        suite?.();
      });
    }

    pilules.addEventListener('click', (e) => {
      const nom = e.target.closest('[data-pilule]')?.dataset.pilule;
      if (nom === 'sorte') choisirSorte(page, sorte, (nouvelle) => {
        if (nouvelle === 'watchlist') { remplacer('#/watchlist/publier'); return; }
        sorte = nouvelle;
        if (recommande()) episode = null; // on recommande toute la série
        dessinerChoix();
        noter();
      });
      if (nom === 'titre') changerTitre();
      if (nom === 'episode') choisirEpisode(oeuvre, episode, (choisi) => {
        episode = choisi;
        dessinerChoix();
        noter();
      });
    });

    function dessinerApercus() {
      apercus.innerHTML = '';
      images.forEach((image, i) => {
        const cadre = document.createElement('div');
        const vue = document.createElement('img');
        vue.src = URL.createObjectURL(image);
        vue.alt = '';
        vue.onload = () => URL.revokeObjectURL(vue.src);
        const retirer = document.createElement('button');
        retirer.type = 'button';
        retirer.textContent = '×';
        retirer.setAttribute('aria-label', `${t('retirerImage')} ${i + 1}`);
        retirer.addEventListener('click', () => { images.splice(images.indexOf(image), 1); dessinerApercus(); });
        cadre.append(vue, retirer);
        apercus.append(cadre);
      });
      regler();
    }
    dessinerApercus();

    choix.addEventListener('change', async () => {
      const fichiers = [...choix.files];
      choix.value = '';
      message.textContent = t('preparationImages');
      reductions += 1;
      regler();
      let souci = '';
      for (const fichier of fichiers) {
        if (images.length >= IMAGES_MAX) { souci = t('quatreImages'); break; }
        try { images.push(await reduireImage(fichier)); } catch (erreur) {
          console.warn('image', erreur && erreur.message);
          souci = t('imageIllisible');
        }
      }
      reductions -= 1;
      message.textContent = souci;
      dessinerApercus();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (envoyer.disabled) return;
      if (!oeuvre) { changerTitre(); return; }
      envoiEnCours = true;
      regler();
      message.textContent = t('publicationEnCours');
      try {
        const nouvelle = await publier({
          oeuvreId: oeuvre.id, episodeId: episode ? episode.id : null,
          texte: texte.value.trim(), images, dossier: page.moi.id, recommandation: recommande()
        });
        finirBrouillon(cle);
        imagesEnCours.delete(cle);
        prevenir('publication', nouvelle);
        if (form.isConnected) remplacer('#/' + adresseNiveau(oeuvre, episode));
      } catch (erreur) {
        console.warn('publier', erreur && erreur.message);
        message.textContent = t('petitProbleme');
        envoiEnCours = false;
        regler();
      }
    });
  }
}

// --- Les volets ---

// Les affiches des fiches, et une recherche. Un titre sans fiche se prend dans TMDB,
// ou s'écrit à la main (livre, expo, podcast…).
function choisirTitre(page, recommander, choisi) {
  const volet = ouvrirVolet(t(recommander ? 'queRecommander' : 'surQuoi'), `
    ${champRecherche()}
    <div class="sans-recherche"><p class="explication">${t('chargement')}</p></div>`, { grand: true });
  const { zone } = volet;

  // Donne la fiche au formulaire. En cas de panne, le volet reste ouvert.
  async function prendre(adresse) {
    const fiche = await uneFiche(adresse);
    if (!fiche) throw new Error('fiche introuvable');
    if (!zone.isConnected) return;
    volet.fermer();
    choisi(fiche);
  }

  zone.addEventListener('click', async (e) => {
    const lien = e.target.closest('.grille a');
    if (!lien) return;
    e.preventDefault();
    lien.classList.add('en-cours');
    try { await prendre(lien.dataset.adresse); } catch (erreur) {
      console.warn('titre', erreur && erreur.message);
      lien.classList.remove('en-cours');
      lien.querySelector('.discret').textContent = t('petitProbleme');
    }
  });

  const recherche = brancherRecherche(zone, page, { choisir: prendre, autreTitre: () => ecrireTitre(recherche.texte()) });

  dernieresFiches(30).then((fiches) => {
    zone.querySelector('.sans-recherche').innerHTML = fiches.length
      ? grille(fiches) : `<p class="explication">${t('rubriqueVide')}</p>`;
  }).catch((erreur) => {
    console.warn('fiches', erreur && erreur.message);
    zone.querySelector('.sans-recherche').innerHTML = `<p class="explication">${t('petitProbleme')}</p>`;
  });

  // Un titre que TMDB ne connaît pas : son nom, et ce que c'est.
  function ecrireTitre(debut) {
    zone.innerHTML = `
      <form class="formulaire" novalidate>
        <label for="nouveau-titre">${t('titre')}</label>
        <input id="nouveau-titre" type="text" maxlength="200" autocomplete="off">
        <label for="nouveau-genre">${t('genreLibre')}</label>
        <input id="nouveau-genre" type="text" maxlength="40" autocomplete="off" placeholder="${t('genreExemples')}">
        <button type="submit">${t('continuer')}</button>
        <p class="message" role="status"></p>
      </form>`;
    const form = zone.querySelector('form');
    const [titre, genre] = form.querySelectorAll('input');
    const message = form.querySelector('.message');
    const bouton = form.querySelector('button');
    let creee = ''; // si la suite échoue, on ne crée pas la fiche deux fois
    titre.value = debut;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!titre.value.trim()) { message.textContent = t('titreVide'); return; }
      bouton.disabled = true;
      try {
        const contenu = { titre: titre.value.trim(), genre: genre.value.trim() || null };
        creee ||= await (page.admin
          ? creerFicheLibre({ ...contenu, description: null, image: null }) : proposerFicheLibre(contenu));
        titre.readOnly = genre.readOnly = true;
        await prendre(creee);
      } catch (erreur) {
        console.warn('nouveau titre', erreur && erreur.message);
        message.textContent = t('petitProbleme');
        bouton.disabled = false;
      }
    });
  }
}

// Toute la série, ou un épisode précis.
async function choisirEpisode(oeuvre, actuel, choisi) {
  const volet = ouvrirVolet(selonLangue(oeuvre, 'titre'), `
    <button type="button" class="choix" data-episode="">${t('touteLaSerie')}</button>
    <div class="saisons"><p class="explication">${t('chargement')}</p></div>`);
  let episodes = [];
  volet.zone.addEventListener('click', (e) => {
    const bouton = e.target.closest('[data-episode]');
    if (!bouton) return;
    volet.fermer();
    choisi(episodes.find((x) => x.id === Number(bouton.dataset.episode)) || null);
  });
  const saisons = volet.zone.querySelector('.saisons');
  try {
    episodes = await lesEpisodes(oeuvre.id);
    saisons.innerHTML = [...parSaison(episodes)].map(([numero, liste]) => `
      <details class="saison" ${actuel && actuel.saison === numero ? 'open' : ''}>
        <summary>${t('saison')} ${numero}</summary>
        <ul class="liste">${liste.map((e) => `
          <li><button type="button" class="ligne-choix" data-episode="${e.id}"
            ${actuel && actuel.id === e.id ? 'aria-current="true"' : ''}>${e.numero}. ${sur(selonLangue(e, 'titre'))}</button></li>`).join('')}</ul>
      </details>`).join('');
  } catch (erreur) {
    console.warn('épisodes', erreur && erreur.message);
    saisons.innerHTML = `<p class="explication">${t('petitProbleme')}</p>`;
  }
}
