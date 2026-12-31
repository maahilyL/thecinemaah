// Les écrans de l'appli. Ce fichier ne parle jamais directement à Supabase :
// il passe par memoire.js, qui se souvient de ce que donnees.js a déjà lu.
//
// Chaque écran a sa propre adresse (règle 4 de CLAUDE.md) :
//   #/connexion  taper son adresse
//   #/code       taper le code reçu par mail
//   #/invitation/…  le lien envoyé à une personne invitée (voir invitation.js)
//   #/fil        « Home », le fil : les dernières publications
//   #/affiche    « À l'affiche », sur la dernière rubrique ouverte, avec la recherche en haut
//   #/series, #/films, #/autre     une rubrique d'« À l'affiche »
//   #/autre/ajouter                une nouvelle entrée libre (pour M)
//   #/publier, #/chit-chat, #/sondage, #/recommander       les fenêtres pour écrire
//   #/a-valider                    les titres sans fiche et les Chit chat qui attendent (pour M)
//   #/profil, #/reglages           le profil et ses réglages
//   #/reglages/notifications       ce qui prévient, et la pause
//   #/messages, #/messages/…       la messagerie : une conversation par membre
//   #/invites                      les invités et leurs pseudos (pour M)
//   #/fil/composer                composer Home (pour M)
//   #/mises-en-page                la mise en page des fiches (pour M)
//   #/publication/12               une publication et ses commentaires
//   #/publication/12/modifier      modifier une publication de la Watchlist (pour M)
//   #/watchlist, #/watchlist/publier   la Watchlist / Reco, et l'écran pour composer (pour M)
//   #/oeuvre/…/publier             publier sur une œuvre ou un épisode
//   #/oeuvre/the-bear              une fiche
//   #/oeuvre/l-etranger/modifier   modifier une entrée libre (pour M)
//   #/oeuvre/the-bear/annonce      une news ou une alerte sur cette fiche (pour M)
//   #/oeuvre/the-bear/mise-en-page son avant-propos et sa mise en page (pour M)
//   #/oeuvre/the-bear/saison-1     la fiche, ouverte à cette saison
//   #/oeuvre/the-bear/saison-1/episode-3             un épisode, dans une feuille qui monte du bas
//   #/oeuvre/the-bear/saison-1/episode-3/discussion  ses publications
//   #/membre/…                    la page d'un membre : ses posts, et ses favoris s'il les montre
//   #/favoris, #/favoris/…         les membres dont on voit les favoris, ceux de l'un d'eux
//   #/enregistres, #/enregistres/… mes publications enregistrées, celles d'un membre (pour M)
//   #/a-propos
//   #/rechercher, #/notifications  la loupe et la cloche, en haut à droite
//
// Les adresses qui finissent par publier, recommander, modifier ou ajouter s'ouvrent dans une fenêtre,
// par-dessus l'écran où l'on était.
//
// Aucun texte n'est écrit ici : ils sont tous dans textes.js, en deux langues.

import {
  demanderCode, verifierCode, connexionActuelle, maFiche, seDeconnecter,
  enregistrerLangue, lesCategories, lesReglages, laUne, publicationsDuFil, supposerRole,
  fichesDeCategorie, publicationsWatchlist, favorisDe, membresAvecFavoris, mesVus, mesRangements, lireBrouillon, dernieresFiches,
  balayerMedias, ouvrirCarnet, fermerCarnet, verifier, preparer, oublierTout, reprendre, noterMoi, lesPseudos
} from './memoire.js';
import { t, langueActuelle, changerLangue } from './textes.js';
import {
  ecranCategorie, ecranEntreeLibre,
  ecranFiche, ecranEpisode, oublierAuteurs, ecranDiscussion, ecranAPropos, ecranRecherche, oublierRecherches
} from './fiches.js';
import { ecranPublication, oublierPseudos, oublierSuite } from './publications.js';
import { ecranFil } from './accueil.js';
import { oublierFiltre } from './filtre.js';
import { ecranMembre } from './membre.js';
import { ecranComposerHome } from './composer-home.js';
import { reglerSondages, oublierSondages } from './sondages.js';
import { ecranPublier, choisirSorte, oublierBrouillons } from './publier.js';
import { ouvrirFenetre, remplirFenetre, fermerFenetre, fermerVolets, fenetreTouchee } from './fenetre.js';
import { ecranWatchlist, ecranComposer } from './watchlist.js';
import { ecranFavoris, ecranEnregistres } from './favoris.js';
import { ecranProfil, ecranReglages, ecranInvites } from './profil.js';
import { chargerNouveautes, dessinerPoint, oublierNouveautes, ecranNotifications } from './nouveautes.js';
import { ecranReglagesNotifications } from './reglages-notifications.js';
import { preparerNotifications, desactiverNotifications } from './notifications.js';
import { envoyerBrouillons } from './brouillons.js';
import { introuvable, dessin, repere, afficheAdresse, regarderMaintenant } from './commun.js';
import { changerEcran, poser, apparaitre, adoucirImages } from './passage.js';
import { squelette, retenirApercu } from './squelette.js';
import { noterPassage, revenir, parentDe, dansLaFenetre, estFeuille, visiteAvant, gesteNatif } from './navigation.js';
import { reglerUne } from './une.js';
import { reglerMasquer } from './masquer.js';
import { reglerVus, oublierVus } from './vus.js';
import { chargerMiseEnPage, ecranMises, ecranComposition } from './mise-en-page.js';
import { ecranAnnonce } from './annonce.js';
import { ecranInvitation } from './invitation.js';
import { ecranAValider, chargerAValider } from './valider.js';
import { ecranMessagerie, chargerMessages } from './messagerie.js';
import { montrerBarres } from './barres.js';
import { compter, dessinerCompteur } from './compteur.js';

const zone = document.getElementById('app');

// L'adresse tapée à l'écran précédent, gardée le temps de taper le code.
let adresseEnCours = '';

// La personne connectée et les rubriques, gardées le temps de la visite.
let moi = null;
let categories = [];

function aller(ecran) {
  if (location.hash !== '#/' + ecran) location.hash = '#/' + ecran;
  else afficher();
}

function messageErreur(erreur) {
  const texte = ((erreur && erreur.message) || '').toLowerCase();
  const nom = (erreur && erreur.code) || '';
  const statut = erreur && erreur.status;
  // Le mauvais code d'abord : Supabase le signale avec le même numéro (403)
  // qu'une adresse pas invitée.
  if (nom === 'otp_expired' || texte.includes('expired')) return t('mauvaisCode');
  if (nom === 'email_address_invalid' || nom === 'validation_failed') return t('tapeAdresse');
  if (statut === 429) return t('tropDeDemandes');
  if (statut === 403) return t('pasInvitee');
  return t('petitProbleme');
}

// --- La langue ---

// Vrai quand la personne vient de toucher le lien de langue et que ce choix
// n'est pas encore enregistré dans Supabase (elle n'était pas connectée).
const CHOIX_EN_ATTENTE = 'langue-a-enregistrer';

// Une fois connecté : un choix tout juste fait est enregistré dans Supabase ;
// sinon, on reprend la langue déjà enregistrée pour ce membre.
async function accorderLangue() {
  if (localStorage.getItem(CHOIX_EN_ATTENTE)) {
    try {
      await enregistrerLangue(langueActuelle());
      if (moi) moi.langue = langueActuelle();
      localStorage.removeItem(CHOIX_EN_ATTENTE);
    } catch (erreur) {
      // Pas grave : la langue change quand même à l'écran, on réessaiera.
      console.warn('langue pas enregistrée', erreur && erreur.message);
    }
  } else if (moi.langue) {
    changerLangue(moi.langue);
  }
  dessinerLienLangue();
}

const lienLangue = document.getElementById('lien-langue');

function dessinerLienLangue() {
  const autre = langueActuelle() === 'fr' ? 'en' : 'fr';
  lienLangue.textContent = autre === 'en' ? 'English' : 'Français';
  lienLangue.lang = autre;
}

async function changerDeLangue() {
  // Garder ce qui est déjà tapé dans l'écran en cours.
  const tapes = [...zone.querySelectorAll('input:not([type=file]), textarea')].map((champ) => [champ.id, champ.value]);
  changerLangue(langueActuelle() === 'fr' ? 'en' : 'fr');
  localStorage.setItem(CHOIX_EN_ATTENTE, 'oui');
  dessinerLienLangue();
  if (moi) await accorderLangue();
  if (derriere) await redessiner();
  else await afficher();
  for (const [id, valeur] of tapes) {
    const champ = document.getElementById(id);
    if (champ) champ.value = valeur;
  }
}
lienLangue.addEventListener('click', changerDeLangue);

function ecranConnexion() {
  zone.innerHTML = `
    <section class="ecran ecran-entree">
      <h1 class="titre">The Cinemaah</h1>
      <p class="accroche">${t('accroche')}</p>
      <form class="formulaire" id="form-adresse" novalidate>
        <label for="adresse">${t('tonAdresse')}</label>
        <input id="adresse" name="adresse" type="email" inputmode="email"
               autocomplete="email" autocapitalize="off" autocorrect="off"
               spellcheck="false" required>
        <button type="submit">${t('recevoirCode')}</button>
        <p class="message" id="message" role="status"></p>
      </form>
    </section>`;
  const form = document.getElementById('form-adresse');
  const champ = document.getElementById('adresse');
  const message = document.getElementById('message');
  if (adresseEnCours) champ.value = adresseEnCours;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const adresse = champ.value.trim().toLowerCase();
    if (!adresse || !adresse.includes('@')) {
      message.textContent = t('tapeAdresse');
      return;
    }
    const bouton = form.querySelector('button');
    bouton.disabled = true;
    message.textContent = t('envoiCode');
    try {
      await demanderCode(adresse);
      adresseEnCours = adresse;
      aller('code');
    } catch (erreur) {
      console.warn('demande de code refusée', erreur && erreur.status, erreur && erreur.message);
      message.textContent = messageErreur(erreur);
      bouton.disabled = false;
    }
  });
}

function ecranCode() {
  if (!adresseEnCours) return aller('connexion');
  zone.innerHTML = `
    <section class="ecran ecran-entree">
      <h1 class="titre">The Cinemaah</h1>
      <form class="formulaire" id="form-code" novalidate>
        <p class="explication">${t('codeEnvoye')} <strong></strong></p>
        <label for="code">${t('tonCode')}</label>
        <input id="code" name="code" type="text" inputmode="numeric"
               autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" required>
        <button type="submit">${t('entrer')}</button>
        <p class="message" id="message" role="status"></p>
        <button type="button" class="lien" id="autre-adresse">${t('autreAdresse')}</button>
      </form>
    </section>`;
  zone.querySelector('.explication strong').textContent = adresseEnCours;
  const form = document.getElementById('form-code');
  const champ = document.getElementById('code');
  const message = document.getElementById('message');
  champ.focus();

  document.getElementById('autre-adresse').addEventListener('click', () => aller('connexion'));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = champ.value.replace(/\D/g, '');
    if (code.length !== 6) {
      message.textContent = t('sixChiffres');
      return;
    }
    const bouton = form.querySelector('button[type=submit]');
    bouton.disabled = true;
    message.textContent = t('verification');
    try {
      await verifierCode(adresseEnCours, code);
      adresseEnCours = '';
      aller('fil');
    } catch (erreur) {
      console.warn('code refusé', erreur && erreur.status, erreur && erreur.message);
      message.textContent = messageErreur(erreur);
      bouton.disabled = false;
    }
  });
}

// --- La barre du bas ---

const barre = document.getElementById('barre');
const pied = document.getElementById('pied'); // le lien de langue, avant la connexion

const ONGLETS = [
  ['home', 'fil', 'home', 'sofa'],
  ['affiche', 'affiche', 'aLAffiche', 'clap'],
  ['publier', 'publier', 'publier', 'plus'],
  ['watchlist', 'watchlist', 'watchlist', 'pile'],
  ['profil', 'profil', 'profil', 'profil']
];

// L'onglet allumé pour chaque écran.
function ongletDe(ecran) {
  if (/^(affiche|oeuvre)(\/|$)/.test(ecran) || categories.some((c) => ecran.split('/')[0] === c.cle)) return 'affiche';
  if (ecran.startsWith('watchlist')) return 'watchlist';
  if (/^(rechercher|notifications)$/.test(ecran)) return '';
  if (/^(profil|messages|reglages|invites|a-valider|mises-en-page|favoris|enregistres|a-propos)(\/|$)/.test(ecran)) return 'profil';
  return 'home';
}

function dessinerBarre(ecran) {
  // Refaite seulement quand la langue change : le reste du temps, elle ne bouge pas.
  if (barre.dataset.langue !== langueActuelle()) {
    barre.dataset.langue = langueActuelle();
    barre.setAttribute('aria-label', t('menu'));
    barre.innerHTML = ONGLETS.map(([onglet, adresse, nom, icone]) => `
      <a href="#/${adresse}" data-onglet="${onglet}">${dessin(icone)}<span>${t(nom)}</span></a>`).join('');
  }
  barre.hidden = false;
  pied.hidden = true;
  document.body.classList.add('avec-barre');
  allumer(barre.querySelector(`[data-onglet="${ongletDe(ecran)}"]`));
  dessinerCompteur();
}

function allumer(onglet) {
  const avant = barre.querySelector('[aria-current]');
  if (avant === onglet) return;
  avant?.removeAttribute('aria-current');
  onglet?.setAttribute('aria-current', 'page');
}

function cacherBarre() {
  barre.hidden = true;
  pied.hidden = false;
  document.body.classList.remove('avec-barre');
}

// Toucher un onglet repart du début : la dernière recherche est oubliée,
// et l'écran se recharge si on y était déjà.
barre.addEventListener('click', (e) => {
  const lien = e.target.closest('a');
  if (!lien) return;
  // Publier demande d'abord quoi, par-dessus l'écran où l'on est.
  if (lien.dataset.onglet === 'publier') {
    e.preventDefault();
    if (moi) choisirSorte(moi.role === 'administratrice');
    return;
  }
  oublierRecherches();
  // L'onglet s'allume tout de suite, sans attendre l'écran.
  allumer(lien);
  if (location.hash === lien.getAttribute('href')) {
    e.preventDefault();
    revenirEnHaut();
  }
});

async function deconnecter() {
  // Ce téléphone ne doit plus recevoir les notifications de cette personne.
  try { await desactiverNotifications(); } catch (erreur) {
    console.warn('notifications', erreur && erreur.message);
  }
  await envoyerBrouillons();
  await seDeconnecter();
  oublierTout();
  localStorage.removeItem(ROLE);
  oublierBrouillons();
  oublierPseudos();
  oublierSondages();
  oublierNouveautes();
  oublierVus();
  oublierAuteurs();
  compter('aValider', 0);
  compter('messages', 0);
  oublierRecherches();
  oublierFiltre();
  moi = null;
  aller('connexion');
}

// --- Les écrans une fois connecté ---

// L'en-tête reste en place d'un écran à l'autre : seule la flèche de retour va et vient.
function dessinerEntete(ecran) {
  let entete = zone.querySelector(':scope > .entete');
  if (!entete) {
    entete = document.createElement('header');
    entete.className = 'entete';
    entete.innerHTML = `
      <button type="button" class="bouton-retour" id="retour" hidden>${dessin('retour')}</button>
      <span class="entete-titre">The Cinemaah</span>
      <a class="bouton-haut" id="loupe" href="#/rechercher">${dessin('loupe')}</a>
      <a class="bouton-haut" id="cloche" href="#/notifications">${dessin('cloche')}</a>
      <button type="button" class="bouton-rafraichir" id="rafraichir"><span>↻</span></button>`;
    zone.prepend(entete);
  }
  entete.querySelector('#retour').hidden = !parentDe(ecran);
  // Demandé par M : dans les posts, il ne reste que la flèche et « Posts ».
  const posts = ecran.endsWith('/discussion') ? 'posts' : /^publication\/\d+$/.test(ecran) ? 'post' : '';
  entete.classList.toggle('entete-posts', Boolean(posts));
  entete.querySelector('.entete-titre').textContent = posts ? t(posts) : 'The Cinemaah';
  for (const [id, nom] of [['retour', 'retour'], ['loupe', 'rechercher'], ['rafraichir', 'rafraichir']]) {
    entete.querySelector('#' + id).setAttribute('aria-label', t(nom));
  }
  dessinerPoint();
  reglerEntete();
}

// Tout en haut d'une fiche, l'en-tête laisse voir la grande image. Plus bas, il redevient plein.
function reglerEntete() {
  const entete = zone.querySelector(':scope > .entete');
  const image = zone.querySelector(':scope > .ecran-fil .fiche-image');
  entete?.classList.toggle('sur-image', Boolean(image) && image.getBoundingClientRect().bottom > entete.offsetHeight + 90);
}
window.addEventListener('scroll', reglerEntete, { passive: true });

zone.addEventListener('click', (e) => {
  if (e.target.closest('#rafraichir')) rafraichir();
  if (e.target.closest('#retour')) revenir(parentDe(location.hash.replace('#/', '')));
  if (e.target.closest('#loupe')) {
    oublierRecherches();
    if (location.hash === '#/rechercher') document.querySelector('.form-recherche input')?.focus();
  }
  const lien = e.target.closest('a[href^="#/"]');
  if (lien) retenirApercu(lien);
});

function ecranConnecte(page, ecran) {
  if (ecran === 'fil') return ecranFil(page);
  if (ecran === 'fil/composer') return ecranComposerHome(page);
  if (ecran === 'rechercher') return ecranRecherche(page);
  if (ecran === 'notifications') return ecranNotifications(page);
  if (ecran === 'affiche') return ecranCategorie(page);
  if (ecran === 'autre/ajouter') return ecranEntreeLibre(page);
  if (ecran === 'publier') return ecranPublier(page);
  if (ecran === 'chit-chat') return ecranPublier(page, { chitChat: true });
  if (ecran === 'sondage') return moi.role === 'administratrice' ? ecranPublier(page, { chitChat: true, sondage: true }) : introuvable(page);
  if (ecran === 'recommander') return ecranPublier(page, { recommande: true });
  if (ecran === 'a-valider') return ecranAValider(page);
  if (ecran === 'profil') return ecranProfil(page);
  if (ecran === 'reglages/notifications') return ecranReglagesNotifications(page);
  if (ecran === 'reglages') return ecranReglages(page, { changerDeLangue, deconnecter });
  if (ecran === 'invites') return ecranInvites(page);
  if (ecran === 'mises-en-page') return ecranMises(page);
  if (ecran === 'watchlist') return ecranWatchlist(page);
  if (ecran === 'watchlist/publier') return ecranComposer(page);
  if (ecran === 'a-propos') return ecranAPropos(page);
  const liste = ecran.match(/^(favoris|enregistres)(?:\/([0-9a-f-]{36}))?$/);
  if (liste) return (liste[1] === 'favoris' ? ecranFavoris : ecranEnregistres)(page, liste[2]);
  const membre = ecran.match(/^membre\/([\w-]+)$/);
  if (membre) return ecranMembre(page, membre[1]);
  const messages = ecran.match(/^messages(?:\/([0-9a-f-]{36}))?$/);
  if (messages) return ecranMessagerie(page, messages[1]);
  const publication = ecran.match(/^publication\/(\d+)(\/modifier)?$/);
  if (publication) return (publication[2] ? ecranComposer : ecranPublication)(page, Number(publication[1]));
  if (categories.some((c) => c.cle === ecran)) return ecranCategorie(page, ecran);
  const libre = ecran.match(/^oeuvre\/([a-z0-9-]+)\/modifier$/);
  if (libre) return ecranEntreeLibre(page, libre[1]);
  const composee = ecran.match(/^oeuvre\/([a-z0-9-]+)\/mise-en-page$/);
  if (composee) return ecranComposition(page, composee[1]);
  const annoncee = ecran.match(/^oeuvre\/([a-z0-9-]+)\/annonce$/);
  if (annoncee) return ecranAnnonce(page, annoncee[1]);
  const morceaux = ecran.match(/^oeuvre\/([a-z0-9-]+)(?:\/saison-(\d+)(?:\/episode-(\d+)(\/discussion)?)?)?(\/publier)?$/);
  if (!morceaux) return introuvable(page);
  const [, adresse, saison, episode, discussion, publier] = morceaux;
  if (discussion && publier) return introuvable(page);
  if (publier) {
    if (saison && !episode) return introuvable(page); // on ne publie pas sur une saison entière
    return ecranPublier(page, { depart: { adresse, saison: Number(saison), numero: Number(episode) } });
  }
  if (discussion) return ecranDiscussion(page, adresse, Number(saison), Number(episode));
  if (episode) return ecranEpisode(page, adresse, Number(saison), Number(episode));
  return ecranFiche(page, adresse, saison && Number(saison));
}

const ROLE = 'role'; // celui de la dernière visite, pour demander le fil sans attendre

// À l'ouverture : vérifie que la personne est membre, et charge ce qui sert partout.
// Répond false si elle n'a plus accès.
// « gardee » : sa fiche, si la dernière visite est encore sur le téléphone. L'appli s'ouvre alors
// avec ce qu'elle connaît, et vérifie juste après.
async function commencer(ecran, gardee) {
  if (gardee) {
    installer(gardee);
    if (moi.langue && !localStorage.getItem(CHOIX_EN_ATTENTE)) changerLangue(moi.langue);
    dessinerLienLangue();
    ouvrirCarnet();
    [categories] = await Promise.all([lesCategories(), chargerMiseEnPage()]);
    verifierAcces().then(() => { if (moi) accorderLangue(); });
    preparer(lesCategories, lesReglages);
    return true;
  }
  const role = localStorage.getItem(ROLE);
  supposerRole(role);
  // Tout part en même temps, au lieu de se suivre.
  preparer(lesCategories, lesReglages, lesPseudos);
  if (role && ecran === 'fil') preparer(laUne, () => publicationsDuFil(20), mesVus);
  const fiche = await maFiche();
  if (!fiche) return false;
  if (fiche.role !== role) {
    if (role) { oublierTout(); await reprendre(); }
    localStorage.setItem(ROLE, fiche.role);
  }
  installer(fiche);
  await accorderLangue();
  if (!categories.length) {
    ouvrirCarnet(); // pour attendre la question déjà partie
    [categories] = await Promise.all([lesCategories(), chargerMiseEnPage()]);
  }
  return true;
}

function installer(fiche) {
  moi = fiche;
  noterMoi(moi);
  reglerUne(moi.role === 'administratrice');
  reglerMasquer(moi.role === 'administratrice');
  reglerVus(moi.id);
  reglerSondages(moi);
}

// Ensuite, à chaque passage par Home, sans faire attendre.
async function verifierAcces() {
  try {
    const fiche = await maFiche();
    if (!moi) return;
    if (fiche) {
      const role = moi.role;
      Object.assign(moi, fiche);
      noterMoi(moi);
      localStorage.setItem(ROLE, moi.role);
      if (role !== moi.role) { oublierTout(); location.reload(); }
      return;
    }
    if (await connexionActuelle()) await accesRetire();
    else { moi = null; aller('connexion'); }
  } catch (erreur) { console.warn('accès', erreur && erreur.message); }
}

// Connecté, mais plus dans la liste des membres.
async function accesRetire() {
  await seDeconnecter();
  oublierTout();
  localStorage.removeItem(ROLE);
  moi = null;
  derriere = null;
  passage += 1;
  fermerVolets();
  fermerFenetre();
  cacherBarre();
  zone.innerHTML = `
    <section class="ecran ecran-entree">
      <h1 class="titre">The Cinemaah</h1>
      <p class="explication">${t('plusAcces')}</p>
    </section>`;
}

// Les autres onglets, préparés pendant qu'on lit Home : ils s'ouvrent ensuite sans attendre.
function preparerOnglets() {
  if (!moi) return;
  preparer(
    ...categories.map((c) => () => fichesDeCategorie(c.cle).then((fiches) => fiches.slice(0, 9).forEach((f) => {
      const adresse = afficheAdresse(f);
      if (adresse) new Image().src = adresse;
    }))),
    () => publicationsWatchlist(20), () => favorisDe(moi.id), membresAvecFavoris, mesRangements,
    () => lireBrouillon('publier'), () => lireBrouillon('chit-chat'), () => lireBrouillon('recommander'), () => dernieresFiches(30)
  );
}

// Chaque affichage a un numéro : si la personne change d'écran pendant un
// chargement, l'ancien écran n'a plus le droit de s'afficher.
let passage = 0;

// L'écran dessiné dans la page, sous la fenêtre s'il y en a une : son adresse, les questions
// qu'il a posées, et s'il n'est encore qu'une forme en attente.
let derriere = null;
let carnetDerriere = null;
let enForme = false;

function titreFenetre(ecran) {
  if (estFeuille(ecran)) {
    const [, saison, numero] = ecran.match(/saison-(\d+)\/episode-(\d+)$/);
    return repere(saison, numero);
  }
  if (ecran === 'autre/ajouter') return t('ajouterEntreeLibre');
  if (ecran === 'watchlist/publier') return t('watchlist');
  if (ecran === 'fil/composer') return t('composerHome');
  if (ecran === 'chit-chat') return t('chitChat');
  if (ecran === 'sondage') return t('sondage');
  if (ecran === 'recommander') return t('recommander');
  if (ecran.endsWith('/mise-en-page')) return t('miseEnPage');
  if (ecran.endsWith('/annonce')) return t('newsOuAlerte');
  return t(ecran.endsWith('/modifier') ? 'modifier' : 'publier');
}

// Met un écran dans la page. « sens » : le mouvement, si c'est un autre écran.
function dessinerEcran(ecran, contenu, sens, forme = false) {
  const section = zone.querySelector(':scope > .ecran-fil');
  if (ecran !== derriere || !section) {
    const nouvelle = document.createElement('section');
    nouvelle.className = 'ecran ecran-fil';
    nouvelle.innerHTML = contenu;
    derriere = ecran;
    carnetDerriere = null;
    montrerBarres();
    changerEcran(zone, zone.querySelector(':scope > .ecran'), nouvelle, sens);
  } else {
    const hauteur = window.scrollY;
    const avant = section.querySelector('#publications');
    poser(section, contenu);
    if (enForme) apparaitre(section.children, '.fiche-image, .fiche-haut, .fiche-panneau, .titre-page, .form-recherche, .publication-seule');
    else {
      // La liste d'avant reste en attendant la nouvelle.
      const apres = section.querySelector('#publications');
      if (avant && apres && !apres.children.length) apres.append(...avant.childNodes);
      if (window.scrollY !== hauteur) window.scrollTo(0, hauteur);
    }
  }
  enForme = forme;
  dessinerEntete(ecran);
  dessinerBarre(ecran);
}

// Ce que reçoit chaque écran. « redessine » : il était déjà affiché, on le met à jour.
function pagePour(ecran, monPassage, { fenetre = false, sens = '', redessine = false, retour = false } = {}) {
  return {
    redessine, retour,
    // À appeler quand on sait que quelque chose a changé.
    actualiser() { if (monPassage === passage) actualiser().catch((erreur) => console.warn('actualiser', erreur && erreur.message)); },
    get moi() { return moi; },
    get admin() { return moi.role === 'administratrice'; },
    get categories() { return categories; },
    montrer(contenu) {
      if (monPassage !== passage) return false;
      if (fenetre) remplirFenetre(contenu);
      else dessinerEcran(ecran, contenu, sens);
      return true;
    }
  };
}

const bientot = () => new Promise((f) => setTimeout(f, 0));

async function afficher() {
  const monPassage = ++passage;
  const { arriere, hauteur, refaire, depuis } = noterPassage();
  const ecran = location.hash.replace('#/', '');
  let ouverture = false;
  const gardee = moi ? null : await reprendre();
  if (monPassage !== passage) return;
  if (!moi && !gardee) {
    let session = null;
    try { session = await connexionActuelle(); } catch (erreur) { console.warn('connexion', erreur && erreur.message); }
    if (monPassage !== passage) return;
    if (!session) {
      derriere = null;
      fermerVolets();
      fermerFenetre();
      cacherBarre();
      if (ecran === 'code') return ecranCode();
      const invitation = ecran.match(/^invitation\/([0-9a-f]{32})$/);
      if (invitation) {
        return ecranInvitation(zone, invitation[1], {
          messageErreur,
          encoreLa: () => monPassage === passage,
          async entrer(adresse) {
            await demanderCode(adresse);
            adresseEnCours = adresse;
            aller('code');
          }
        });
      }
      if (ecran !== 'connexion') return aller('connexion');
      return ecranConnexion();
    }
  }
  if (!ecran || ecran === 'connexion' || ecran === 'code' || ecran.startsWith('invitation/')) return aller('fil');

  fermerVolets();
  const enFenetre = dansLaFenetre(ecran);
  // Dans une page, on avance ; en revenant, on recule ; d'un onglet à l'autre, un fondu.
  let sens = gesteNatif() ? '' : arriere && depuis && parentDe(depuis) ? 'recule' : !arriere && parentDe(ecran) ? 'avance' : 'fondu';
  if (!arriere) oublierSuite();
  let carnet = null;
  try {
    if (!moi) {
      // L'écran d'accueil (« Knock twice ») reste là le temps d'avoir de quoi montrer.
      if (!await commencer(ecran, gardee)) { await accesRetire(); return; }
      if (monPassage !== passage) return;
      ouverture = true;
    } else if (ecran === 'fil') verifierAcces();

    if (enFenetre) {
      const feuille = estFeuille(ecran);
      const nouvelle = ouvrirFenetre(titreFenetre(ecran), () => revenir(parentDe(ecran)), feuille);
      if (feuille && nouvelle) {
        remplirFenetre(squelette(ecran));
        // On revient d'une page à la feuille : l'écran d'où elle était montée reprend sa place dessous.
        if (derriere && (arriere || derriere.startsWith(ecran + '/'))) remettreDessous(ecran, hauteur, monPassage);
      }
    }
    const refermee = !enFenetre && fermerFenetre();
    // La fenêtre se referme sur l'écran resté dessous : on ne le refait que si elle a changé quelque chose.
    if (refermee && ecran === derriere) {
      if (refaire) await actualiser({ forcer: true });
      return;
    }

    if (refermee) sens = ''; // la fenêtre qui s'efface suffit
    carnet = ouvrirCarnet();
    const page = pagePour(ecran, monPassage, { fenetre: enFenetre, sens: ouverture ? 'fondu' : sens, retour: arriere });
    const travail = Promise.resolve().then(() => ecranConnecte(page, ecran));
    travail.catch(() => {}); // l'erreur est traitée plus bas
    if (enFenetre && !derriere) {
      // L'appli s'ouvre directement sur la fenêtre : on met quand même un écran dessous.
      const dessous = parentDe(ecran).replace('#/', '');
      Promise.resolve(ecranConnecte(pagePour(dessous, monPassage), dessous))
        .catch((erreur) => console.warn('écran', dessous, erreur && erreur.message));
    }
    if (!enFenetre && !ouverture) {
      // Ce qu'on connaît déjà est dessiné tout de suite. Sinon, l'écran s'ouvre quand même,
      // avec sa forme, et le contenu y arrive.
      await Promise.race([travail.catch(() => {}), bientot()]);
      if (monPassage !== passage) return;
      if (ecran !== derriere) dessinerEcran(ecran, squelette(ecran), sens, true);
    }
    await travail;
    fermerCarnet(carnet);
    if (monPassage !== passage) return;
    // En revenant en arrière, on se retrouve où on en était dans la page.
    if (arriere && !enFenetre && window.scrollY === 0) window.scrollTo(0, hauteur);
    if (enFenetre) { verifierFenetre(ecran, carnet, monPassage); return; }
    carnetDerriere = carnet;
    if (ouverture) setTimeout(preparerOnglets, 500);
    await actualiser({ questions: carnet.sues });
  } catch (erreur) {
    console.warn('écran', ecran, erreur && erreur.message);
    if (carnet) fermerCarnet(carnet);
    if (monPassage !== passage) return;
    const phrase = `<p class="explication">${t(ecran === 'fil' ? 'filIndisponible' : 'petitProbleme')}</p>`;
    if (enFenetre) { remplirFenetre(phrase); return; }
    if (moi) dessinerEcran(ecran, phrase, sens);
    else {
      zone.querySelector('.ecran').innerHTML = phrase;
      dessinerEntete(ecran);
      dessinerBarre(ecran);
    }
    derriere = null; // pour réessayer la prochaine fois
  }
}

// Une fois que la feuille cache la page.
async function remettreDessous(ecran, hauteur, monPassage) {
  await new Promise((f) => setTimeout(f, 420));
  if (monPassage !== passage) return;
  const avant = visiteAvant();
  const dessous = avant && !dansLaFenetre(avant) && !avant.startsWith(ecran + '/') ? avant : parentDe(ecran).replace('#/', '');
  if (dessous === derriere) return;
  const carnet = ouvrirCarnet();
  try {
    await ecranConnecte(pagePour(dessous, monPassage, { retour: true }), dessous);
    if (monPassage !== passage) return;
    carnetDerriere = carnet;
    window.scrollTo(0, hauteur);
  } catch (erreur) { console.warn('dessous', erreur && erreur.message); } finally { fermerCarnet(carnet); }
}

// --- Mettre à jour l'écran affiché ---

// Quelqu'un écrit, ou un volet est ouvert : on ne refait pas l'écran sous ses doigts.
function occupe() {
  return Boolean(document.querySelector('dialog[open]:not(.part)') || zone.querySelector('.apercus img')
    || (zone.contains(document.activeElement) && document.activeElement.matches('input, textarea'))
    || [...zone.querySelectorAll('textarea, input:not([type=checkbox]):not([type=file])')].some((c) => c.value));
}

// Repose les questions de l'écran au serveur, et le redessine sur place si une réponse a changé.
// Sans « questions » : toutes celles de l'écran.
async function actualiser({ questions = null, forcer = false } = {}) {
  const [ecran, monPassage] = [derriere, passage];
  if (!ecran) return;
  const posees = new Set();
  let aPoser = [...(questions || carnetDerriere?.vues || [])];
  // Une réponse nouvelle peut amener une autre question (le pseudo d'un nouvel auteur, par exemple).
  for (let i = 0; i < 3 && (aPoser.length || forcer); i++) {
    aPoser.forEach((q) => posees.add(q));
    const change = await verifier(aPoser);
    if (monPassage !== passage || ecran !== derriere || !(change || forcer)) return;
    if (!forcer && occupe()) { regarderMaintenant(); return; }
    forcer = false;
    const carnet = await redessiner();
    if (!carnet) return;
    aPoser = [...carnet.sues].filter((q) => !posees.has(q));
  }
}

// Redessine l'écran affiché avec ce qu'on sait. Donne son carnet, ou null si on est parti ailleurs.
async function redessiner() {
  const [ecran, monPassage] = [derriere, passage];
  const carnet = ouvrirCarnet();
  try {
    await ecranConnecte(pagePour(ecran, monPassage, { redessine: true }), ecran);
  } finally { fermerCarnet(carnet); }
  if (monPassage !== passage) return null;
  carnetDerriere = carnet;
  return carnet;
}

// Un brouillon continué sur un autre téléphone, tant qu'on n'a touché à rien dans la fenêtre.
async function verifierFenetre(ecran, carnet, monPassage) {
  if (!await verifier([...carnet.sues]) || monPassage !== passage || fenetreTouchee()) return;
  const autre = ouvrirCarnet();
  try { await ecranConnecte(pagePour(ecran, monPassage, { fenetre: true }), ecran); } catch (erreur) {
    console.warn('fenêtre', erreur && erreur.message);
  } finally { fermerCarnet(autre); }
}

// Toucher l'onglet où l'on est déjà : on repart du début de l'écran, puis on regarde s'il y a du nouveau.
async function revenirEnHaut() {
  if (!derriere) return afficher();
  try { await redessiner(); } catch (erreur) { console.warn('écran', erreur && erreur.message); }
  window.scrollTo({ top: 0, behavior: 'smooth' });
  await rafraichir();
}

// Le bouton ↻, ou l'onglet où l'on est déjà. Le bouton tourne le temps de la réponse.
async function rafraichir() {
  if (!derriere) { derriere = null; return afficher(); }
  const bouton = document.getElementById('rafraichir');
  bouton?.classList.add('tourne');
  try {
    await Promise.all([actualiser(), regarderNouveautes(), new Promise((f) => setTimeout(f, 600))]);
  } catch (erreur) { console.warn('rafraîchir', erreur && erreur.message); }
  bouton?.classList.remove('tourne');
}

// Le point : on regarde s'il y a du nouveau à l'ouverture, au retour dans
// l'appli, puis une fois par minute.
function regarderNouveautes() {
  if (!moi || document.hidden) return null;
  return Promise.all([
    chargerNouveautes(), chargerMessages(), moi.role === 'administratrice' ? chargerAValider() : null
  ]);
}
setInterval(regarderNouveautes, 60000);

// Un peu après l'ouverture, quand tout est affiché : les vocaux et les vidéos qui ne servent plus libèrent leur place.
setTimeout(() => {
  if (moi?.role === 'administratrice') balayerMedias().catch((erreur) => console.warn('ménage', erreur && erreur.message));
}, 20000);
document.addEventListener('visibilitychange', regarderNouveautes);

// Les brouillons pas encore envoyés partent quand on quitte l'appli ou qu'on y revient.
document.addEventListener('visibilitychange', () => { if (moi) envoyerBrouillons(); });

preparerNotifications(aller);
window.addEventListener('hashchange', afficher);
adoucirImages(document.body);
// Sans ça, l'iPhone ne montre pas qu'un bouton est touché.
document.addEventListener('touchstart', () => {}, { passive: true });
dessinerLienLangue();
afficher().then(() => {
  regarderNouveautes();
  if (moi) envoyerBrouillons();
});
