// Les écrans de l'appli. Ce fichier ne parle jamais directement à Supabase :
// il passe par donnees.js.
//
// Chaque écran a sa propre adresse (règle 4 de CLAUDE.md) :
//   #/connexion  taper son adresse
//   #/code       taper le code reçu par mail
//   #/fil        le fil : les dernières publications du salon
//   #/publication/12               une publication et ses commentaires
//   #/publication/12/modifier      modifier une publication de la Watchlist (pour M)
//   #/watchlist, #/watchlist/publier   la Watchlist / Reco, et l'écran pour composer (pour M)
//   #/oeuvre/…/publier             publier sur une œuvre ou un épisode
//   #/films, #/series              une rubrique
//   #/rechercher                   chercher un titre (et l'ajouter, pour M)
//   #/oeuvre/the-bear              une fiche
//   #/oeuvre/the-bear/saison-1     la fiche, ouverte à cette saison
//   #/oeuvre/the-bear/saison-1/episode-3
//   #/favoris, #/favoris/…         mes favoris, ceux d'un autre membre
//   #/enregistres, #/enregistres/… mes publications enregistrées, celles d'un membre (pour M)
//   #/a-propos
//
// Aucun texte n'est écrit ici : ils sont tous dans textes.js, en deux langues.

import {
  demanderCode, verifierCode, connexionActuelle, maFiche, seDeconnecter,
  enregistrerLangue, lesCategories
} from './donnees.js';
import { t, langueActuelle, changerLangue } from './textes.js';
import {
  ecranCategorie, ecranRecherche, ecranFiche, ecranEpisode, ecranAPropos, nomCategorie
} from './fiches.js';
import {
  ecranFil, ecranPublier, ecranPublication, oublierBrouillons, oublierPseudos
} from './publications.js';
import { ecranWatchlist, ecranComposer } from './watchlist.js';
import { ecranFavoris, ecranEnregistres } from './favoris.js';
import { aDuNouveau, chargerNouveautes, dessinerPoint, oublierNouveautes } from './nouveautes.js';
import { preparerNotifications, desactiverNotifications } from './notifications.js';
import { envoyerBrouillons } from './brouillons.js';
import { sur, introuvable } from './commun.js';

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

lienLangue.addEventListener('click', async () => {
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
});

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

// --- Le menu ---

const menu = document.getElementById('menu');

function dessinerMenu() {
  const liens = [
    ['fil', t('leFil')],
    ...categories.map((c) => [c.cle, nomCategorie(c)]),
    ['watchlist', t('watchlist')],
    ['rechercher', t('rechercher')],
    ['favoris', t('mesFavoris'), aDuNouveau()],
    ['enregistres', t('enregistres')],
    ['a-propos', t('aPropos')]
  ];
  menu.setAttribute('aria-label', t('menu'));
  menu.innerHTML = `
    <button type="button" class="lien" id="fermer-menu">${t('fermer')}</button>
    <nav>${liens.map(([ecran, nom, point]) => `
      <a href="#/${sur(ecran)}" ${location.hash === '#/' + ecran ? 'aria-current="page"' : ''}>${sur(nom)}${point ? ` <span class="point" role="img" aria-label="${t('duNouveau')}"></span>` : ''}</a>`).join('')}
    </nav>
    <button type="button" class="lien" id="deconnexion">${t('seDeconnecter')}</button>`;
}

menu.addEventListener('click', async (e) => {
  // Toucher un lien, « Fermer » ou l'extérieur du menu le referme.
  if (e.target === menu || e.target.closest('a, button')) menu.close();
  if (e.target.id === 'deconnexion') {
    // Ce téléphone ne doit plus recevoir les notifications de cette personne.
    try { await desactiverNotifications(); } catch (erreur) {
      console.warn('notifications', erreur && erreur.message);
    }
    await envoyerBrouillons();
    await seDeconnecter();
    oublierBrouillons();
    oublierPseudos();
    oublierNouveautes();
    moi = null;
    aller('connexion');
  }
});

// --- Les écrans une fois connecté ---

function cadre(contenu) {
  return `
    <section class="ecran ecran-fil">
      <header class="entete">
        <button type="button" class="bouton-menu" id="ouvrir-menu" aria-label="${t('menu')}"><span></span><span></span><span></span></button>
        <span class="entete-titre">The Cinemaah</span>
        <button type="button" class="bouton-rafraichir" id="rafraichir" aria-label="${t('rafraichir')}">↻</button>
      </header>
      ${contenu}
    </section>`;
}

zone.addEventListener('click', (e) => {
  if (e.target.closest('#rafraichir')) { afficher(); return; }
  if (!e.target.closest('#ouvrir-menu')) return;
  dessinerMenu();
  menu.showModal();
});

function ecranConnecte(page, ecran) {
  if (ecran === 'fil') return ecranFil(page);
  if (ecran === 'rechercher') return ecranRecherche(page);
  if (ecran === 'watchlist') return ecranWatchlist(page);
  if (ecran === 'watchlist/publier') return ecranComposer(page);
  if (ecran === 'a-propos') return ecranAPropos(page);
  const liste = ecran.match(/^(favoris|enregistres)(?:\/([0-9a-f-]{36}))?$/);
  if (liste) return (liste[1] === 'favoris' ? ecranFavoris : ecranEnregistres)(page, liste[2]);
  const publication = ecran.match(/^publication\/(\d+)(\/modifier)?$/);
  if (publication) return (publication[2] ? ecranComposer : ecranPublication)(page, Number(publication[1]));
  const categorie = categories.find((c) => c.cle === ecran);
  if (categorie) return ecranCategorie(page, categorie);
  const morceaux = ecran.match(/^oeuvre\/([a-z0-9-]+)(?:\/saison-(\d+)(?:\/episode-(\d+))?)?(\/publier)?$/);
  if (!morceaux) return introuvable(page);
  const [, adresse, saison, episode, publier] = morceaux;
  if (publier) {
    if (saison && !episode) return introuvable(page); // on ne publie pas sur une saison entière
    return ecranPublier(page, adresse, Number(saison), Number(episode));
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
  await accorderLangue();
  if (!categories.length) categories = await lesCategories();
  return true;
}

// Chaque affichage a un numéro : si la personne change d'écran pendant un
// chargement, l'ancien écran n'a plus le droit de s'afficher.
let passage = 0;

async function afficher() {
  const monPassage = ++passage;
  if (menu.open) menu.close();
  const session = await connexionActuelle();
  if (monPassage !== passage) return;
  const ecran = location.hash.replace('#/', '');
  if (!session) {
    moi = null;
    if (ecran === 'code') return ecranCode();
    if (ecran !== 'connexion') return aller('connexion');
    return ecranConnexion();
  }
  if (!ecran || ecran === 'connexion' || ecran === 'code') return aller('fil');

  const page = {
    get moi() { return moi; },
    get admin() { return moi.role === 'administratrice'; },
    get categories() { return categories; },
    montrer(contenu) {
      if (monPassage !== passage) return false;
      zone.innerHTML = cadre(contenu);
      dessinerPoint();
      return true;
    }
  };
  if (!moi) zone.innerHTML = `<section class="ecran"><p class="explication">${t('chargement')}</p></section>`;
  try {
    if (!moi || ecran === 'fil') {
      if (!await preparer()) {
        // Connecté, mais plus dans la liste des membres : l'accès a été retiré.
        await seDeconnecter();
        moi = null;
        if (monPassage !== passage) return;
        zone.innerHTML = `
          <section class="ecran ecran-entree">
            <h1 class="titre">The Cinemaah</h1>
            <p class="explication">${t('plusAcces')}</p>
          </section>`;
        return;
      }
      if (monPassage !== passage) return;
    }
    await ecranConnecte(page, ecran);
  } catch (erreur) {
    console.warn('écran', ecran, erreur && erreur.message);
    if (monPassage !== passage) return;
    zone.innerHTML = cadre(`<p class="explication">${t(ecran === 'fil' ? 'filIndisponible' : 'petitProbleme')}</p>`);
  }
}

// Le point : on regarde s'il y a du nouveau à l'ouverture, au retour dans
// l'appli, puis une fois par minute.
function regarderNouveautes() {
  if (moi && !document.hidden) chargerNouveautes();
}
setInterval(regarderNouveautes, 60000);
document.addEventListener('visibilitychange', regarderNouveautes);

// Les brouillons pas encore envoyés partent quand on quitte l'appli ou qu'on y revient.
document.addEventListener('visibilitychange', () => { if (moi) envoyerBrouillons(); });

preparerNotifications(aller);
window.addEventListener('hashchange', () => { window.scrollTo(0, 0); afficher(); });
dessinerLienLangue();
afficher().then(() => {
  regarderNouveautes();
  if (moi) envoyerBrouillons();
});
