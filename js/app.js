// Les écrans de l'appli. Ce fichier ne parle jamais directement à Supabase :
// il passe par donnees.js.
//
// Chaque écran a sa propre adresse (règle 4 de CLAUDE.md) :
//   #/connexion  taper son adresse
//   #/code       taper le code reçu par mail
//   #/fil        « Home », le fil : les dernières publications
//   #/affiche    « À l'affiche », sur la dernière rubrique ouverte, avec la recherche en haut
//   #/series, #/films, #/autre     une rubrique d'« À l'affiche »
//   #/autre/ajouter                une nouvelle entrée libre (pour M)
//   #/publier, #/recommander       les fenêtres pour écrire un post, une recommandation
//   #/a-valider                    les titres sans fiche qui attendent (pour M)
//   #/profil, #/reglages           le profil et ses réglages
//   #/messages, #/messages/…       la messagerie : une conversation par membre
//   #/invites                      les invités et leurs pseudos (pour M)
//   #/publication/12               une publication et ses commentaires
//   #/publication/12/modifier      modifier une publication de la Watchlist (pour M)
//   #/watchlist, #/watchlist/publier   la Watchlist / Reco, et l'écran pour composer (pour M)
//   #/oeuvre/…/publier             publier sur une œuvre ou un épisode
//   #/oeuvre/the-bear              une fiche
//   #/oeuvre/l-etranger/modifier   modifier une entrée libre (pour M)
//   #/oeuvre/the-bear/saison-1     la fiche, ouverte à cette saison
//   #/oeuvre/the-bear/saison-1/episode-3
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
  enregistrerLangue, lesCategories
} from './donnees.js';
import { t, langueActuelle, changerLangue } from './textes.js';
import {
  ecranCategorie, ecranEntreeLibre,
  ecranFiche, ecranEpisode, ecranAPropos, ecranRecherche, oublierRecherches
} from './fiches.js';
import { ecranFil, ecranPublication, oublierPseudos } from './publications.js';
import { ecranPublier, choisirSorte, oublierBrouillons } from './publier.js';
import { ouvrirFenetre, remplirFenetre, fermerFenetre, fermerVolets } from './fenetre.js';
import { ecranWatchlist, ecranComposer } from './watchlist.js';
import { ecranFavoris, ecranEnregistres } from './favoris.js';
import { ecranProfil, ecranReglages, ecranInvites } from './profil.js';
import { chargerNouveautes, dessinerPoint, oublierNouveautes, ecranNotifications } from './nouveautes.js';
import { preparerNotifications, desactiverNotifications } from './notifications.js';
import { envoyerBrouillons } from './brouillons.js';
import { introuvable, dessin } from './commun.js';
import { noterPassage, revenir, parentDe, dansLaFenetre } from './navigation.js';
import { reglerUne } from './une.js';
import { ecranAValider, chargerAValider } from './valider.js';
import { ecranMessagerie, chargerMessages } from './messagerie.js';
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
  await afficher();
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
  if (/^(profil|messages|reglages|invites|a-valider|favoris|enregistres|a-propos)(\/|$)/.test(ecran)) return 'profil';
  return 'home';
}

function dessinerBarre(ecran) {
  barre.hidden = false;
  pied.hidden = true;
  barre.setAttribute('aria-label', t('menu'));
  const allume = ongletDe(ecran);
  barre.innerHTML = ONGLETS.map(([onglet, adresse, nom, icone]) => `
    <a href="#/${adresse}" data-onglet="${onglet}" ${onglet === allume ? 'aria-current="page"' : ''}>${dessin(icone)}<span>${t(nom)}</span></a>`).join('');
  dessinerCompteur();
}

function cacherBarre() {
  barre.hidden = true;
  pied.hidden = false;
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
  barre.querySelector('[aria-current]')?.removeAttribute('aria-current');
  lien.setAttribute('aria-current', 'page');
  if (location.hash === lien.getAttribute('href')) {
    e.preventDefault();
    window.scrollTo(0, 0);
    afficher();
  }
});

async function deconnecter() {
  // Ce téléphone ne doit plus recevoir les notifications de cette personne.
  try { await desactiverNotifications(); } catch (erreur) {
    console.warn('notifications', erreur && erreur.message);
  }
  await envoyerBrouillons();
  await seDeconnecter();
  oublierBrouillons();
  oublierPseudos();
  oublierNouveautes();
  compter('aValider', 0);
  compter('messages', 0);
  oublierRecherches();
  moi = null;
  aller('connexion');
}

// --- Les écrans une fois connecté ---

function cadre(contenu, ecran) {
  return `
    <section class="ecran ecran-fil">
      <header class="entete">
        ${parentDe(ecran) ? `<button type="button" class="bouton-retour" id="retour" aria-label="${t('retour')}">${dessin('retour')}</button>` : ''}
        <span class="entete-titre">The Cinemaah</span>
        <a class="bouton-haut" id="loupe" href="#/rechercher" aria-label="${t('rechercher')}">${dessin('loupe')}</a>
        <a class="bouton-haut" id="cloche" href="#/notifications" aria-label="${t('notifications')}">${dessin('cloche')}</a>
        <button type="button" class="bouton-rafraichir" id="rafraichir" aria-label="${t('rafraichir')}">↻</button>
      </header>
      ${contenu}
    </section>`;
}

zone.addEventListener('click', (e) => {
  if (e.target.closest('#rafraichir')) afficher();
  if (e.target.closest('#retour')) revenir(parentDe(location.hash.replace('#/', '')));
  if (e.target.closest('#loupe')) {
    oublierRecherches();
    if (location.hash === '#/rechercher') document.querySelector('.form-recherche input')?.focus();
  }
});

function ecranConnecte(page, ecran) {
  if (ecran === 'fil') return ecranFil(page);
  if (ecran === 'rechercher') return ecranRecherche(page);
  if (ecran === 'notifications') return ecranNotifications(page);
  if (ecran === 'affiche') return ecranCategorie(page);
  if (ecran === 'autre/ajouter') return ecranEntreeLibre(page);
  if (ecran === 'publier') return ecranPublier(page);
  if (ecran === 'recommander') return ecranPublier(page, { recommande: true });
  if (ecran === 'a-valider') return ecranAValider(page);
  if (ecran === 'profil') return ecranProfil(page);
  if (ecran === 'reglages') return ecranReglages(page, { changerDeLangue, deconnecter });
  if (ecran === 'invites') return ecranInvites(page);
  if (ecran === 'watchlist') return ecranWatchlist(page);
  if (ecran === 'watchlist/publier') return ecranComposer(page);
  if (ecran === 'a-propos') return ecranAPropos(page);
  const liste = ecran.match(/^(favoris|enregistres)(?:\/([0-9a-f-]{36}))?$/);
  if (liste) return (liste[1] === 'favoris' ? ecranFavoris : ecranEnregistres)(page, liste[2]);
  const messages = ecran.match(/^messages(?:\/([0-9a-f-]{36}))?$/);
  if (messages) return ecranMessagerie(page, messages[1]);
  const publication = ecran.match(/^publication\/(\d+)(\/modifier)?$/);
  if (publication) return (publication[2] ? ecranComposer : ecranPublication)(page, Number(publication[1]));
  if (categories.some((c) => c.cle === ecran)) return ecranCategorie(page, ecran);
  const libre = ecran.match(/^oeuvre\/([a-z0-9-]+)\/modifier$/);
  if (libre) return ecranEntreeLibre(page, libre[1]);
  const morceaux = ecran.match(/^oeuvre\/([a-z0-9-]+)(?:\/saison-(\d+)(?:\/episode-(\d+))?)?(\/publier)?$/);
  if (!morceaux) return introuvable(page);
  const [, adresse, saison, episode, publier] = morceaux;
  if (publier) {
    if (saison && !episode) return introuvable(page); // on ne publie pas sur une saison entière
    return ecranPublier(page, { depart: { adresse, saison: Number(saison), numero: Number(episode) } });
  }
  if (episode) return ecranEpisode(page, adresse, Number(saison), Number(episode));
  return ecranFiche(page, adresse, saison && Number(saison));
}

// Vérifie que la personne est toujours membre, et charge ce qui sert partout.
// Répond false si elle n'a plus accès.
async function preparer() {
  const fiche = await maFiche();
  if (!fiche) return false;
  moi = fiche;
  reglerUne(moi.role === 'administratrice');
  await accorderLangue();
  if (!categories.length) categories = await lesCategories();
  return true;
}

// Chaque affichage a un numéro : si la personne change d'écran pendant un
// chargement, l'ancien écran n'a plus le droit de s'afficher.
let passage = 0;

// L'écran dessiné dans la page, sous la fenêtre s'il y en a une.
let derriere = null;

function titreFenetre(ecran) {
  if (ecran === 'autre/ajouter') return t('ajouterEntreeLibre');
  if (ecran === 'watchlist/publier') return t('watchlist');
  if (ecran === 'recommander') return t('recommander');
  return t(ecran.endsWith('/modifier') ? 'modifier' : 'publier');
}

async function afficher() {
  const monPassage = ++passage;
  const { arriere, hauteur, refaire } = noterPassage();
  const session = await connexionActuelle();
  if (monPassage !== passage) return;
  const ecran = location.hash.replace('#/', '');
  if (!session) {
    moi = null;
    derriere = null;
    fermerVolets();
    fermerFenetre();
    cacherBarre();
    if (ecran === 'code') return ecranCode();
    if (ecran !== 'connexion') return aller('connexion');
    return ecranConnexion();
  }
  if (!ecran || ecran === 'connexion' || ecran === 'code') return aller('fil');

  fermerVolets();
  const enFenetre = dansLaFenetre(ecran);
  if (enFenetre) ouvrirFenetre(titreFenetre(ecran), () => revenir(parentDe(ecran)));
  // La fenêtre se referme sur l'écran resté dessous : rien à redessiner, sauf si elle a changé quelque chose.
  else if (fermerFenetre() && ecran === derriere && !refaire) return;

  const pagePour = (celui, fenetre) => ({
    get moi() { return moi; },
    get admin() { return moi.role === 'administratrice'; },
    get categories() { return categories; },
    montrer(contenu) {
      if (monPassage !== passage) return false;
      if (fenetre) { remplirFenetre(contenu); return true; }
      const nouveau = celui !== derriere;
      derriere = celui;
      zone.innerHTML = cadre(contenu, celui);
      if (nouveau) {
        window.scrollTo(0, 0);
        zone.firstElementChild.classList.add(arriere ? 'vient-de-gauche' : parentDe(celui) ? 'vient-de-droite' : 'apparait');
      }
      dessinerBarre(celui);
      dessinerPoint();
      return true;
    }
  });
  const page = pagePour(ecran, enFenetre);
  if (!moi) zone.innerHTML = `<section class="ecran"><p class="explication">${t('chargement')}</p></section>`;
  try {
    if (!moi || ecran === 'fil') {
      if (!await preparer()) {
        // Connecté, mais plus dans la liste des membres : l'accès a été retiré.
        await seDeconnecter();
        moi = null;
        derriere = null;
        if (monPassage !== passage) return;
        fermerFenetre();
        cacherBarre();
        zone.innerHTML = `
          <section class="ecran ecran-entree">
            <h1 class="titre">The Cinemaah</h1>
            <p class="explication">${t('plusAcces')}</p>
          </section>`;
        return;
      }
      if (monPassage !== passage) return;
    }
    if (enFenetre && !derriere) {
      // L'appli s'ouvre directement sur la fenêtre : on met quand même un écran dessous.
      const dessous = parentDe(ecran).replace('#/', '');
      Promise.resolve(ecranConnecte(pagePour(dessous), dessous))
        .catch((erreur) => console.warn('écran', dessous, erreur && erreur.message));
    }
    await ecranConnecte(page, ecran);
    // En revenant en arrière, on se retrouve où on en était dans la page.
    if (monPassage === passage && arriere && !enFenetre && window.scrollY === 0) window.scrollTo(0, hauteur);
  } catch (erreur) {
    console.warn('écran', ecran, erreur && erreur.message);
    if (monPassage !== passage) return;
    if (enFenetre) { remplirFenetre(`<p class="explication">${t('petitProbleme')}</p>`); return; }
    derriere = null; // pour réessayer la prochaine fois
    zone.innerHTML = cadre(`<p class="explication">${t(ecran === 'fil' ? 'filIndisponible' : 'petitProbleme')}</p>`, ecran);
    dessinerBarre(ecran);
    dessinerPoint();
  }
}

// Le point : on regarde s'il y a du nouveau à l'ouverture, au retour dans
// l'appli, puis une fois par minute.
function regarderNouveautes() {
  if (!moi || document.hidden) return;
  chargerNouveautes();
  chargerMessages();
  if (moi.role === 'administratrice') chargerAValider();
}
setInterval(regarderNouveautes, 60000);
document.addEventListener('visibilitychange', regarderNouveautes);

// Les brouillons pas encore envoyés partent quand on quitte l'appli ou qu'on y revient.
document.addEventListener('visibilitychange', () => { if (moi) envoyerBrouillons(); });

preparerNotifications(aller);
window.addEventListener('hashchange', afficher);
// Sans ça, l'iPhone ne montre pas qu'un bouton est touché.
document.addEventListener('touchstart', () => {}, { passive: true });
dessinerLienLangue();
afficher().then(() => {
  regarderNouveautes();
  if (moi) envoyerBrouillons();
});
