// Publier : un petit menu demande quoi, puis une fenêtre s'ouvre. On y écrit, et on touche les choix
// (sur quel titre, quel épisode, qui peut lire) dans l'ordre qu'on veut. Le titre se choisit sur tout l'écran,
// les autres dans une liste qui se déroule sous le bouton.

import {
  uneFiche, unEpisode, lesEpisodes, dernieresFiches, siConnu, publier, prevenir, creerFicheLibre, proposerFicheLibre
} from './memoire.js';
import { t } from './textes.js';
import { sur, selonLangue, introuvable, interrupteurImportant } from './commun.js';
import { brancherMentions } from './mentions.js';
import { brancherVideos, avecVraisLiens, decouper } from './videos.js';
import { imagesEnCours, oublierImages, champMedias, brancherImages } from './images.js';
import { mediasEnCours, oublierMedias, brancherMedias } from './medias.js';
import { remplacer } from './navigation.js';
import { ouvrirBrouillon, noterBrouillon, finirBrouillon, oublierCopies } from './brouillons.js';
import { formulairePseudo, adresseNiveau, adresseDiscussion } from './publications.js';
import { grille, montrerPosts, parSaison, champRecherche, brancherRecherche } from './fiches.js';
import { champNature, brancherNature } from './nature.js';
import { poser, apparaitre } from './passage.js';
import { grilleVide } from './squelette.js';
import { brancherReponses, reponsesPretes } from './sondages.js';
import { oublierFiltre } from './filtre.js';
import { ouvrirPlein, ouvrirPres, choisirEnBas, pilule, piluleAudience, choisirAudience, pilulePlace, choisirPlace } from './fenetre.js';

// Le texte en cours est gardé par brouillons.js ; les images, le vocal et la vidéo,
// seulement tant que l'appli reste ouverte (images.js, medias.js).
export function oublierBrouillons() {
  oublierImages();
  oublierMedias();
  oublierCopies();
}

// --- Le petit menu de « Publier », qui monte du bas : ce qu'on veut publier ---

const SORTES = [
  { cle: 'publier', nom: 'post', icone: 'crayon' },
  { cle: 'chit-chat', nom: 'chitChat', icone: 'bulles' },
  { cle: 'watchlist/publier', nom: 'watchlist', icone: 'pile', admin: true },
  { cle: 'sondage', nom: 'sondage', icone: 'sondage', admin: true },
  { cle: 'recommander', nom: 'recommander', icone: 'etoile' }
];

export function choisirSorte(admin) {
  choisirEnBas(t('publier'), SORTES.filter((s) => admin || !s.admin).map((s) => ({ ...s, nom: t(s.nom) })),
    (ecran) => { location.hash = '#/' + ecran; });
}

// --- Le brouillon : le texte et les choix déjà faits ---

function lireEtat(brouillon) {
  try {
    const lu = JSON.parse(brouillon);
    if (lu && typeof lu.texte === 'string') return lu;
  } catch { /* un brouillon d'avant : seulement du texte */ }
  return { texte: brouillon || '' };
}

// « recommande » : sur une œuvre entière, et il faut dire pourquoi.
// « chitChat » : un post qui ne parle d'aucune œuvre, donc sans titre à choisir.
// « sondage » : pareil, avec des réponses à choisir.
// « depart » : { adresse, saison, numero } quand on publie depuis une fiche ou un épisode.
export async function ecranPublier(page, { recommande = false, chitChat = false, sondage = false, depart = null } = {}) {
  let oeuvre = null;
  let episode = null;

  async function chargerNiveau({ adresse, saison, numero }) {
    oeuvre = adresse ? await uneFiche(adresse) : null;
    episode = oeuvre && numero ? await unEpisode(oeuvre.id, saison, numero) : null;
    return Boolean(oeuvre && (!numero || episode));
  }

  if (depart && !await chargerNiveau(depart)) return introuvable(page);
  const cle = depart ? adresseNiveau(oeuvre, episode) : recommande ? 'recommander' : sondage ? 'sondage' : chitChat ? 'chit-chat' : 'publier';
  const etat = lireEtat(await ouvrirBrouillon(cle));
  if (etat.adresse) {
    // La fiche choisie a pu être retirée entre-temps : on garde le texte et le départ.
    const [avantOeuvre, avantEpisode] = [oeuvre, episode];
    if (!await chargerNiveau(etat)) [oeuvre, episode] = [avantOeuvre, avantEpisode];
  }
  if (recommande) episode = null;
  // L'administratrice écrit toujours pour tout le monde.
  let prive = !page.admin && Boolean(etat.prive);
  let important = page.admin && Boolean(etat.important);
  let place = (page.admin && etat.place) || 'fil';
  const reponses = Array.isArray(etat.reponses) ? etat.reponses : [];

  if (!page.montrer('<div id="zone-publier"></div>')) return;
  const zone = document.getElementById('zone-publier');
  if (page.moi.pseudo) formulairePublier();
  else formulairePseudo(zone, page, formulairePublier);

  function formulairePublier() {
    const images = imagesEnCours(cle);
    const medias = mediasEnCours(cle);
    page.montrer(`
      <form class="publier${sondage ? ' publier-sondage' : ''}" id="form-publier" novalidate>
        <div class="pilules"></div>
        <textarea id="texte" rows="${sondage ? 2 : 6}" maxlength="5000"></textarea>
        <div class="videos-du-texte"></div>
        ${sondage ? '<div class="reponses-sondage"></div>' : ''}
        ${champMedias()}
        <p class="explication petite">${t('collerUneVideo')}</p>
        ${page.admin ? interrupteurImportant(important) : ''}
        <p class="message" role="status"></p>
        <button type="submit" form="form-publier" data-action-fenetre>${t('envoyer')}</button>
      </form>`);
    const form = document.getElementById('form-publier');
    if (!form) return; // déjà partie ailleurs
    const pilules = form.querySelector('.pilules');
    const texte = form.querySelector('textarea');
    const message = form.querySelector('.message');
    const envoyer = document.querySelector('[data-action-fenetre]');
    let envoiEnCours = false;
    let preparation = null;
    let capture = null;

    function noter() {
      const vide = !texte.value.trim() && !reponses.some((r) => r.trim());
      noterBrouillon(cle, vide ? '' : JSON.stringify({
        texte: texte.value, prive, important, place, ...(sondage && { reponses }),
        ...(oeuvre && { adresse: oeuvre.adresse }), ...(episode && { saison: episode.saison, numero: episode.numero })
      }));
    }

    // Pour recommander, il faut dire pourquoi, par écrit ou de vive voix. Sans titre choisi, le bouton ouvre le choix du titre.
    function regler() {
      // Un lien vers une vidéo ne dit pas pourquoi on recommande.
      const rien = sondage ? !texte.value.trim() || !reponsesPretes(reponses) : !medias.length && (recommande ? !decouper(texte.value).texte : !texte.value.trim() && !images.length);
      envoyer.disabled = envoiEnCours || Boolean(preparation?.enPreparation) || Boolean(capture?.enregistre) || rien;
    }

    function dessinerChoix() {
      pilules.innerHTML = (chitChat ? '' : pilule('titre', oeuvre ? selonLangue(oeuvre, 'titre') : t('choisirTitre'), Boolean(oeuvre)))
        + (oeuvre && oeuvre.categorie === 'series' && !recommande
          ? pilule('episode', episode ? `${t('saison')} ${episode.saison}, ${t('episode').toLowerCase()} ${episode.numero}` : t('touteLaSerie')) : '')
        + (page.admin ? pilulePlace(place) : piluleAudience(prive));
      pilules.hidden = !pilules.innerHTML;
      const invite = t(sondage ? 'taQuestion' : recommande ? 'pourquoi' : 'tonTexte');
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
    if (sondage) brancherReponses(form.querySelector('.reponses-sondage'), reponses, () => { noter(); regler(); });
    brancherMentions(texte, () => (prive ? null : page.moi.id));
    brancherVideos(texte, form.querySelector('.videos-du-texte'));
    form.querySelector('#important')?.addEventListener('change', (e) => { important = e.target.checked; noter(); });
    dessinerChoix();
    ajuster();

    function changerTitre(suite) {
      choisirTitre(page, recommande ? 'queRecommander' : 'surQuoi', (fiche) => {
        if (!oeuvre || oeuvre.id !== fiche.id) episode = null;
        oeuvre = fiche;
        message.textContent = '';
        dessinerChoix();
        noter();
        suite?.();
      });
    }

    pilules.addEventListener('click', (e) => {
      const bouton = e.target.closest('[data-pilule]');
      const nom = bouton?.dataset.pilule;
      if (nom === 'audience') choisirAudience(bouton, prive, (choix) => {
        prive = choix;
        dessinerChoix();
        noter();
      });
      if (nom === 'place') choisirPlace(bouton, place, chitChat ? '' : 'seulementSurLaFiche', (choix) => {
        place = choix;
        dessinerChoix();
        noter();
      });
      if (nom === 'titre') changerTitre();
      if (nom === 'episode') choisirEpisode(bouton, oeuvre, episode, (choisi) => {
        episode = choisi;
        dessinerChoix();
        noter();
      });
    });

    preparation = brancherImages(form, images, regler);
    capture = brancherMedias(form, medias, regler);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (envoyer.disabled) return;
      if (!oeuvre && !chitChat) { changerTitre(); return; }
      envoiEnCours = true;
      regler();
      message.textContent = t('publicationEnCours');
      try {
        const nouvelle = await publier({
          oeuvreId: oeuvre ? oeuvre.id : null, episodeId: episode ? episode.id : null,
          texte: await avecVraisLiens(texte.value.trim()), images, medias, dossier: page.moi.id, recommandation: recommande, prive, place: page.admin ? place : null,
          choix: sondage ? reponsesPretes(reponses) : null
        });
        finirBrouillon(cle);
        oublierImages(cle);
        oublierMedias(cle);
        prevenir('publication', nouvelle, important);
        if (chitChat) {
          oublierFiltre(); // son Chit chat doit se voir en arrivant dans Home
          if (form.isConnected) remplacer('#/fil');
          return;
        }
        if (!episode) montrerPosts(oeuvre.adresse); // le post qu'on vient d'écrire se voit tout de suite
        if (form.isConnected) remplacer('#/' + adresseDiscussion(oeuvre, episode));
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
export function choisirTitre(page, question, choisi) {
  const volet = ouvrirPlein(t(question), `
    ${champRecherche()}
    <div class="sans-recherche">${grilleVide()}</div>`);
  const { zone } = volet;

  // Donne la fiche au formulaire. En cas de panne, le volet reste ouvert.
  async function prendre(adresse) {
    const fiche = await siConnu(() => uneFiche(adresse));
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

  // Les fiches déjà connues tout de suite, puis la réponse du serveur si elle est différente.
  let montrees = '';
  const montrer = (fiches) => {
    const place = zone.querySelector('.sans-recherche');
    if (!place || JSON.stringify(fiches) === montrees) return;
    montrees = JSON.stringify(fiches);
    const attendait = place.querySelector('.os');
    poser(place, fiches.length ? grille(fiches) : `<p class="explication">${t('rubriqueVide')}</p>`);
    if (attendait) apparaitre(place.children);
  };
  const connues = siConnu(() => dernieresFiches(30));
  Promise.all([connues.then(montrer).catch(() => {}), dernieresFiches(30)]).then(([, fiches]) => montrer(fiches))
    .catch((erreur) => {
      console.warn('fiches', erreur && erreur.message);
      const place = zone.querySelector('.sans-recherche');
      if (place && !montrees) place.innerHTML = `<p class="explication">${t('petitProbleme')}</p>`;
    });

  // Un titre que TMDB ne connaît pas : son nom, et ce que c'est.
  function ecrireTitre(debut) {
    zone.innerHTML = `
      <form class="formulaire" novalidate>
        <label for="nouveau-titre">${t('titre')}</label>
        <input id="nouveau-titre" type="text" maxlength="200" autocomplete="off">
        ${champNature()}
        <button type="submit">${t('continuer')}</button>
        <p class="message" role="status"></p>
      </form>`;
    const form = zone.querySelector('form');
    const titre = form.querySelector('#nouveau-titre');
    const nature = brancherNature(form);
    const message = form.querySelector('.message');
    const bouton = form.querySelector('button');
    let creee = ''; // si la suite échoue, on ne crée pas la fiche deux fois
    titre.value = debut;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!titre.value.trim()) { message.textContent = t('titreVide'); return; }
      bouton.disabled = true;
      try {
        const contenu = { titre: titre.value.trim(), genre: nature() };
        creee ||= await (page.admin
          ? creerFicheLibre({ ...contenu, description: null, image: null }) : proposerFicheLibre(contenu));
        titre.readOnly = form.querySelector('#nature').disabled = true;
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
export async function choisirEpisode(bouton, oeuvre, actuel, choisi) {
  const volet = ouvrirPres(bouton, selonLangue(oeuvre, 'titre'), `
    <button type="button" class="choix" data-episode="">${t('touteLaSerie')}</button>
    <div class="saisons"><p class="explication">${t('chargement')}</p></div>`);
  let episodes = [];
  volet.zone.addEventListener('click', (e) => {
    const touche = e.target.closest('[data-episode]');
    if (!touche) return;
    volet.fermer();
    choisi(episodes.find((x) => x.id === Number(touche.dataset.episode)) || null);
  });
  const saisons = volet.zone.querySelector('.saisons');
  try {
    episodes = await siConnu(() => lesEpisodes(oeuvre.id));
    poser(saisons, [...parSaison(episodes)].map(([numero, liste]) => `
      <details class="saison" ${actuel && actuel.saison === numero ? 'open' : ''}>
        <summary>${t('saison')} ${numero}</summary>
        <ul class="liste">${liste.map((e) => `
          <li><button type="button" class="ligne-choix" data-episode="${e.id}"
            ${actuel && actuel.id === e.id ? 'aria-current="true"' : ''}>${e.numero}. ${sur(selonLangue(e, 'titre'))}</button></li>`).join('')}</ul>
      </details>`).join(''));
    apparaitre(saisons.children);
  } catch (erreur) {
    console.warn('épisodes', erreur && erreur.message);
    saisons.innerHTML = `<p class="explication">${t('petitProbleme')}</p>`;
  }
}
