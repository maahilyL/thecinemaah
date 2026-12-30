// Ce que l'appli a déjà lu, gardé tant qu'elle reste ouverte. Les écrans passent
// tous par ici ; seul donnees.js parle à Supabase.
//
// Pendant qu'un écran s'ouvre (voir app.js), ce qu'on connaît déjà est donné tout de
// suite, sans attendre le serveur. Juste après, « verifier » repose les mêmes questions,
// toutes ensemble, et l'écran n'est redessiné que si une réponse a changé.
// Le reste du temps, chaque question part au serveur, et sa réponse est retenue.
//
// Rien n'est écrit sur le téléphone, et tout est oublié à la déconnexion.

import * as donnees from './donnees.js';

const souvenirs = new Map(); // « uneFiche["the-bear"] » → { nom, args, lire, valeur, texte, plein, tour, route }
const MAX = 400;
// Les questions posées par l'écran qui s'ouvre : toutes (« vues »), et celles dont
// on connaissait déjà la réponse (« sues »), à vérifier ensuite.
let carnet = null;
let enPreparation = false;
let tour = 0;

// Pour comparer deux réponses.
const enTexte = (valeur) => JSON.stringify(valeur, (_, v) => (v instanceof Map || v instanceof Set ? [...v] : v));

function garder(s, valeur, texte = enTexte(valeur)) {
  s.valeur = valeur;
  s.texte = texte;
  s.plein = true;
}

// Pose la question au serveur. Donne true si la réponse a changé.
function demander(s) {
  const monTour = ++tour;
  s.route = s.lire().then((valeur) => {
    if (monTour < s.tour) return false; // une réponse plus récente est déjà arrivée
    s.tour = monTour;
    const texte = enTexte(valeur);
    const change = !s.plein || texte !== s.texte;
    garder(s, valeur, texte);
    return change;
  });
  return s.route;
}

// Chaque écran reçoit sa propre copie : il peut la modifier sans abîmer le souvenir.
const copie = (s) => structuredClone(s.valeur);

function retenir(nom) {
  return (...args) => {
    const cle = nom + JSON.stringify(args);
    let s = souvenirs.get(cle);
    if (s) souvenirs.delete(cle); // remis à la fin : les plus anciens partent en premier
    else s = { nom, args, lire: () => donnees[nom](...args), plein: false, tour: 0, route: null, carnet: null, avance: 0 };
    souvenirs.set(cle, s);
    if (souvenirs.size > MAX) souvenirs.delete(souvenirs.keys().next().value);
    if (carnet) {
      carnet.vues.add(s);
      if (s.plein || s.route) {
        // Demandée pour ce même écran, ou préparée à l'instant : la réponse est toute fraîche.
        if (s.carnet !== carnet && Date.now() - s.avance > 5000) carnet.sues.add(s);
        s.avance = 0;
        return s.plein ? Promise.resolve(copie(s)) : s.route.then(() => copie(s));
      }
    }
    s.carnet = carnet;
    s.avance = enPreparation ? Date.now() : 0;
    const route = demander(s);
    route.catch(() => {}).then(() => { if (s.route === route) s.route = null; });
    return route.then(() => copie(s));
  };
}

// Un écran s'ouvre : à partir de maintenant, les souvenirs servent. Donne son carnet.
export function ouvrirCarnet() {
  carnet = { vues: new Set(), sues: new Set() };
  return carnet;
}

// L'écran est dessiné. « celui » : son carnet, si aucun autre écran ne s'est ouvert depuis.
export function fermerCarnet(celui) {
  if (carnet === celui) carnet = null;
}

// Repose toutes ces questions en même temps. Répond true si une réponse a changé.
export async function verifier(questions) {
  const reponses = await Promise.allSettled(questions.map(demander));
  const panne = reponses.find((r) => r.status === 'rejected');
  if (panne) console.warn('vérifier', panne.reason && panne.reason.message);
  return reponses.some((r) => r.value);
}

// Pour un volet : ce qu'on sait déjà si on le sait, sinon la réponse du serveur.
export function siConnu(question) {
  const avant = carnet;
  ouvrirCarnet();
  try { return question(); } finally { carnet = avant; }
}

// Pose des questions à l'avance, pour un écran qui va sans doute s'ouvrir.
export function preparer(...questions) {
  const avant = carnet;
  carnet = null;
  enPreparation = true;
  try {
    for (const question of questions) {
      question().catch((erreur) => console.warn('préparer', erreur && erreur.message));
    }
  } finally { enPreparation = false; carnet = avant; }
}

export function oublierTout() {
  souvenirs.clear();
  carnet = null;
}

// Après une action, corrige ce qu'on sait déjà sans attendre le serveur.
function retoucher(nom, corriger) {
  for (const s of souvenirs.values()) {
    if (s.nom === nom && s.plein) garder(s, corriger(copie(s), ...s.args));
  }
}
function oublier(...noms) {
  for (const [cle, s] of souvenirs) if (noms.includes(s.nom)) souvenirs.delete(cle);
}

// --- Les lectures ---

export const lesCategories = retenir('lesCategories');
export const fichesDeCategorie = retenir('fichesDeCategorie');
export const dernieresFiches = retenir('dernieresFiches');
export const lesFiches = retenir('lesFiches');
export const fichesDesTitres = retenir('fichesDesTitres');
export const uneFiche = retenir('uneFiche');
export const lesEpisodes = retenir('lesEpisodes');
export const unEpisode = retenir('unEpisode');
export const publicationsParEpisode = retenir('publicationsParEpisode');
export const fichesAValider = retenir('fichesAValider');
export const combienAValider = retenir('combienAValider');
export const lesPseudos = retenir('lesPseudos');
export const lesMembres = retenir('lesMembres');
export const publicationsDuFil = retenir('publicationsDuFil');
export const publicationsDe = retenir('publicationsDe');
export const unePublication = retenir('unePublication');
export const publicationsWatchlist = retenir('publicationsWatchlist');
export const publicationsEnregistrees = retenir('publicationsEnregistrees');
export const laUne = retenir('laUne');
export const dansLaUne = retenir('dansLaUne');
export const commentairesDe = retenir('commentairesDe');
export const estFavori = retenir('estFavori');
export const lesquellesFavorites = retenir('lesquellesFavorites');
export const lesquellesEnregistrees = retenir('lesquellesEnregistrees');
export const favorisDe = retenir('favorisDe');
export const mesRangements = retenir('mesRangements');
export const mesVus = retenir('mesVus');
export const membresAvecFavoris = retenir('membresAvecFavoris');
export const membresAvecEnregistrements = retenir('membresAvecEnregistrements');
export const mesNouveautes = retenir('mesNouveautes');
export const mesNotifications = retenir('mesNotifications');
export const conversation = retenir('conversation');
export const mesConversations = retenir('mesConversations');
export const messagesNonLus = retenir('messagesNonLus');
export const lusPar = retenir('lusPar');
export const lireBrouillon = retenir('lireBrouillon');
export const telephoneAbonne = retenir('telephoneAbonne');
export const lesReglages = retenir('lesReglages');
export const fichesComposees = retenir('fichesComposees');
export const chercherFiches = retenir('chercherFiches');
export const chercherSurTmdb = retenir('chercherSurTmdb');

// --- Les actions qui changent ce qu'on sait déjà ---

// L'ancien rangement des favoris est faux : le nouveau est demandé tout de suite, pour le profil.
const ranger = () => { oublier('mesRangements'); preparer(mesRangements); };

async function marquer(nom, quoi, ids, vu, ...args) {
  await donnees[nom](...args);
  retoucher('mesVus', (miens) => {
    const garde = miens[quoi].filter((id) => !ids.includes(id));
    return { ...miens, [quoi]: (vu ? [...garde, ...ids] : garde).sort((a, b) => a - b) };
  });
  ranger();
}
export const marquerEpisodes = (ids, vu) => marquer('marquerEpisodes', 'episodes', ids, vu, ids, vu);
export const marquerOeuvre = (id, vu) => marquer('marquerOeuvre', 'oeuvres', [id], vu, id, vu);

export async function publier(contenu) {
  const nouvelle = await donnees.publier(contenu);
  // Écrire sur un épisode le marque comme vu : la base s'en charge.
  if (contenu.episodeId) { oublier('mesVus'); ranger(); }
  return nouvelle;
}

export async function ajouterFavori(id) {
  await donnees.ajouterFavori(id);
  ranger();
  retoucher('estFavori', (oui, fiche) => (fiche === id ? true : oui));
  retoucher('lesquellesFavorites', (miennes, ids) => (ids.includes(id) ? miennes.add(id) : miennes));
}

export async function retirerFavori(id) {
  await donnees.retirerFavori(id);
  retoucher('estFavori', (oui, fiche) => (fiche === id ? false : oui));
  retoucher('lesquellesFavorites', (miennes) => { miennes.delete(id); return miennes; });
}

export async function enregistrerPublication(id) {
  await donnees.enregistrerPublication(id);
  retoucher('lesquellesEnregistrees', (miennes, ids) => (ids.includes(id) ? miennes.add(id) : miennes));
}

export async function retirerEnregistrement(id) {
  await donnees.retirerEnregistrement(id);
  retoucher('lesquellesEnregistrees', (miennes) => { miennes.delete(id); return miennes; });
}

export async function mettreALaUne(cle) {
  await donnees.mettreALaUne(cle);
  retoucher('dansLaUne', (cles) => [...new Set([...cles, cle])]);
}

export async function retirerDeLaUne(cle) {
  await donnees.retirerDeLaUne(cle);
  retoucher('dansLaUne', (cles) => cles.filter((c) => c !== cle));
  retoucher('laUne', (liste) => liste.filter((u) => cle !== (u.oeuvres ? 'oeuvre/' + u.oeuvres.id : 'publication/' + u.publications?.id)));
}

const LISTES = ['publicationsDuFil', 'publicationsDe', 'publicationsWatchlist', 'publicationsEnregistrees'];

export async function supprimerPublication(id, images) {
  await donnees.supprimerPublication(id, images);
  LISTES.forEach((nom) => retoucher(nom, (liste) => liste.filter((p) => p.id !== id)));
  retoucher('laUne', (liste) => liste.filter((u) => u.publications?.id !== id));
  oublier('unePublication', 'commentairesDe');
}

export async function modifierPublication(id, texte) {
  await donnees.modifierPublication(id, texte);
  LISTES.forEach((nom) => retoucher(nom, (liste) => liste.map((p) => (p.id === id ? { ...p, texte } : p))));
}

export async function retirerFiche(fiche) {
  await donnees.retirerFiche(fiche);
  ['fichesDeCategorie', 'dernieresFiches', 'fichesComposees', 'favorisDe', 'fichesAValider', 'chercherFiches'].forEach((nom) =>
    retoucher(nom, (liste) => liste.filter((f) => f.id !== fiche.id)));
  oublier('uneFiche', 'laUne', ...LISTES);
}

// Une fiche de plus, ou une fiche changée : les recherches et sa page sont à refaire.
const apresFiche = (nom) => async (...args) => {
  const reponse = await donnees[nom](...args);
  oublier('uneFiche', 'chercherFiches', 'dernieresFiches', 'fichesDeCategorie', 'fichesDesTitres', 'fichesComposees');
  return reponse;
};
export const ajouterFiche = apresFiche('ajouterFiche');
export const creerFicheLibre = apresFiche('creerFicheLibre');
export const modifierFicheLibre = apresFiche('modifierFicheLibre');
export const proposerFicheLibre = apresFiche('proposerFicheLibre');
export const ouvrirFiche = apresFiche('ouvrirFiche');
export const composerFiche = apresFiche('composerFiche');
export const annoncer = apresFiche('annoncer');

// Un choix de l'administratrice sur une fiche, ou sur un épisode si son numéro est donné.
const corrigerFiche = (oeuvreId, episodeId, choix) => retoucher(episodeId ? 'unEpisode' : 'uneFiche',
  (lu) => (lu && lu.id === (episodeId || oeuvreId) ? { ...lu, ...choix } : lu));

export async function cacherResume(oeuvreId, episodeId, cache) {
  await donnees.cacherResume(oeuvreId, episodeId, cache);
  corrigerFiche(oeuvreId, episodeId, { resume_cache: cache });
}

export async function masquerCommentaires(oeuvreId, episodeId, masquer) {
  await donnees.masquerCommentaires(oeuvreId, episodeId, masquer);
  corrigerFiche(oeuvreId, episodeId, { commentaires_masques: masquer });
}

const masquerDans = (liste, id, masque) => liste.map((x) => (x.id === id ? { ...x, masque } : x));
export async function masquerPublication(id, masquer) {
  await donnees.masquerPublication(id, masquer);
  LISTES.forEach((nom) => retoucher(nom, (liste) => masquerDans(liste, id, masquer)));
  retoucher('unePublication', (p) => (p && p.id === id ? { ...p, masque: masquer } : p));
}

export async function masquerCommentaire(id, masquer) {
  await donnees.masquerCommentaire(id, masquer);
  retoucher('commentairesDe', (liste) => masquerDans(liste, id, masquer));
}

export async function reglerMiseEnPage(laquelle) {
  await donnees.reglerMiseEnPage(laquelle);
  retoucher('lesReglages', (reglages) => ({ ...reglages, mise_en_page: laquelle }));
}

export async function garderBrouillon(cle, texte) {
  await donnees.garderBrouillon(cle, texte);
  retoucher('lireBrouillon', (ancien, laquelle) => (laquelle === cle ? texte : ancien));
}

export async function effacerBrouillon(cle) {
  await donnees.effacerBrouillon(cle);
  retoucher('lireBrouillon', (ancien, laquelle) => (laquelle === cle ? '' : ancien));
}

export async function voirNotifications(jusqua) {
  await donnees.voirNotifications(jusqua);
  retoucher('mesNotifications', (liste) => liste.map((n) => (n.quand <= jusqua ? { ...n, neuf: false } : n)));
}

export async function marquerVu(oeuvreId, jusqua) {
  await donnees.marquerVu(oeuvreId, jusqua);
  retoucher('mesNouveautes', (liste) => liste.filter((n) => n.oeuvre_id !== oeuvreId));
}

export async function choisirPseudo(pseudo) {
  await donnees.choisirPseudo(pseudo);
  oublier('lesPseudos', 'lesMembres');
}

export async function corrigerPseudo(id, pseudo) {
  await donnees.corrigerPseudo(id, pseudo);
  oublier('lesPseudos', 'lesMembres', 'mesConversations');
}

export async function retirerMembre(id) {
  await donnees.retirerMembre(id);
  oublier('lesPseudos', 'lesMembres', 'mesConversations');
}

// --- Le reste passe tel quel ---

export {
  CLE_NOTIFICATIONS, supposerRole, demanderCode, verifierCode, connexionActuelle, maFiche, enregistrerLangue, seDeconnecter,
  compterPublications, rafraichirFiche, inviter, envoyerImage, publierBlocs, modifierBlocs, retrouverLien,
  adressesImages, effacerImages, commenter, modifierCommentaire, supprimerCommentaire,
  reglerFavorisVisibles, reglerNotifications, choisirNotification, mettreEnPause, abonnerTelephone, desabonnerTelephone, essayerNotification, prevenir,
  lireMessages, lireCommentaires, envoyerMessage, modifierMessage, supprimerMessage
} from './donnees.js';
