// Le dictionnaire : tous les textes de l'appli, en français et en anglais.
// Pour changer un mot, c'est ici et nulle part ailleurs.
// Chaque nouveau texte s'ajoute dans les DEUX langues.

const TEXTES = {
  fr: {
    accroche: 'Knock twice',

    // écran de connexion
    tonAdresse: 'Ton adresse mail',
    recevoirCode: 'Recevoir un code',
    tapeAdresse: 'Tape une adresse mail.',
    envoiCode: 'Envoi du code…',

    // écran du code
    codeEnvoye: "Un code à 6 chiffres vient d'être envoyé à",
    tonCode: 'Ton code',
    entrer: 'Entrer',
    sixChiffres: 'Le code a 6 chiffres.',
    verification: 'Vérification…',
    autreAdresse: 'Utiliser une adresse différente',

    // le fil
    chargement: 'Chargement…',
    bienvenue: 'Bienvenue.',
    bienvenueAdministratrice: 'Bienvenue, administratrice.',
    filVide: "Le fil est vide pour l'instant.",
    seDeconnecter: 'Se déconnecter',

    // le menu
    menu: 'Menu',
    fermer: 'Fermer',
    leFil: 'Le fil',
    rechercher: 'Rechercher',
    aPropos: 'À propos',

    // les rubriques et la recherche
    rubriqueVide: "Aucune fiche pour l'instant.",
    ajouterTitre: 'Ajouter un titre',
    titreCherche: "Titre d'un film ou d'une série",
    dansLeSalon: 'Dans le salon',
    surTmdb: 'Sur TMDB',
    rienDansLeSalon: 'Aucune fiche avec ce titre.',
    rienSurTmdb: 'TMDB ne connaît pas ce titre.',
    rechercheEnCours: 'Recherche…',
    ajouter: 'Ajouter',
    ajoutEnCours: 'Ajout…',

    // les fiches
    saison: 'Saison',
    episode: 'Épisode',
    episodesAucun: "Aucun épisode annoncé pour l'instant.",
    pasEncoreSorti: 'Pas encore sorti',
    sortieLe: 'Sortie le',
    diffuseLe: 'Diffusé le',
    prevuLe: 'Prévu le',
    discussionVide: "Aucune discussion pour l'instant.",
    ficheIntrouvable: "Cette fiche n'existe pas ou a été retirée.",
    retirerFiche: 'Retirer cette fiche',
    confirmerRetrait: 'Retirer cette fiche du salon ?',

    // à propos
    creditTmdb: 'Les affiches et les informations sur les films et les séries viennent de TMDB.',

    // messages d'erreur
    pasInvitee: 'Cette adresse ne figure pas sur la liste, désolée',
    tropDeDemandes: 'Petit pic de demandes, patiente une minute pour refaire une demande de code',
    mauvaisCode: 'Ce code semble erroné ou expiré',
    petitProbleme: 'On rencontre un petit problème, réessaye dans 1 minute',
    filIndisponible: 'Impossible de charger le fil, réessaye dans 1 minute',
    plusAcces: "Cette adresse n'a plus accès au salon."
  },

  en: {
    accroche: 'Knock twice',

    // sign-in screen
    tonAdresse: 'Your email',
    recevoirCode: 'Send me a code',
    tapeAdresse: 'Enter an email address.',
    envoiCode: 'Sending your code…',

    // code screen
    codeEnvoye: "We've just sent a 6-digit code to",
    tonCode: 'Your code',
    entrer: 'Come in',
    sixChiffres: 'The code has 6 digits.',
    verification: 'Checking…',
    autreAdresse: 'Use a different email',

    // feed
    chargement: 'Loading…',
    bienvenue: 'Welcome.',
    bienvenueAdministratrice: 'Welcome, host.',
    filVide: 'The feed is empty for now.',
    seDeconnecter: 'Sign out',

    // menu
    menu: 'Menu',
    fermer: 'Close',
    leFil: 'Feed',
    rechercher: 'Search',
    aPropos: 'About',

    // categories and search
    rubriqueVide: 'No titles yet.',
    ajouterTitre: 'Add a title',
    titreCherche: 'Film or series title',
    dansLeSalon: 'In the club',
    surTmdb: 'On TMDB',
    rienDansLeSalon: 'Nothing here with that title.',
    rienSurTmdb: "TMDB doesn't know that title.",
    rechercheEnCours: 'Searching…',
    ajouter: 'Add',
    ajoutEnCours: 'Adding…',

    // title pages
    saison: 'Season',
    episode: 'Episode',
    episodesAucun: 'No episodes announced yet.',
    pasEncoreSorti: 'Not released yet',
    sortieLe: 'Released on',
    diffuseLe: 'Aired on',
    prevuLe: 'Expected on',
    discussionVide: 'No discussion yet.',
    ficheIntrouvable: "This page doesn't exist or has been removed.",
    retirerFiche: 'Remove this title',
    confirmerRetrait: 'Remove this title from the club?',

    // about
    creditTmdb: 'Posters and film and series information come from TMDB.',

    // error messages
    pasInvitee: "Looks like your email isn't on the guest list, sorry",
    tropDeDemandes: 'We have a lot of requests right now, wait a minute before asking for a new code',
    mauvaisCode: 'Oops, that code is either wrong or has expired',
    petitProbleme: "We've hit a small problem, try again in 1 minute",
    filIndisponible: "Couldn't load the feed, try again in 1 minute",
    plusAcces: 'This email no longer has access to the club.'
  }
};

// Sans choix de la personne : français si le téléphone est en français, sinon anglais.
function langueDuTelephone() {
  return (navigator.language || '').toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

// Le choix est aussi gardé sur l'appareil, pour l'écran de connexion
// (avant de se connecter, l'appli ne sait pas encore qui est là).
let langue = localStorage.getItem('langue');
if (!TEXTES[langue]) langue = langueDuTelephone();
document.documentElement.lang = langue;

export function langueActuelle() {
  return langue;
}

export function changerLangue(nouvelle) {
  if (!TEXTES[nouvelle]) return;
  langue = nouvelle;
  localStorage.setItem('langue', nouvelle);
  document.documentElement.lang = nouvelle;
}

// Une date écrite dans la langue en cours : « 23 juin 2022 » ou « June 23, 2022 ».
export function dateLisible(date) {
  const lisible = new Date(date + 'T12:00:00').toLocaleDateString(
    langue === 'fr' ? 'fr-FR' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' });
  return langue === 'fr' ? lisible.replace(/^1 /, '1er ') : lisible;
}

// t('entrer') donne « Entrer » ou « Come in » selon la langue en cours.
export function t(cle) {
  return TEXTES[langue][cle];
}
