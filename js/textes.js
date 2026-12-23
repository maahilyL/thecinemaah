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

// t('entrer') donne « Entrer » ou « Come in » selon la langue en cours.
export function t(cle) {
  return TEXTES[langue][cle];
}
