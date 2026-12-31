// Ce que l'appli a déjà lu, gardé tant qu'elle reste ouverte. Les écrans passent
// tous par ici ; seul donnees.js parle à Supabase.
//
// Pendant qu'un écran s'ouvre (voir app.js), ce qu'on connaît déjà est donné tout de
// suite, sans attendre le serveur. Juste après, « verifier » repose les mêmes questions,
// toutes ensemble, et l'écran n'est redessiné que si une réponse a changé.
// Le reste du temps, chaque question part au serveur, et sa réponse est retenue.
//
// Une copie reste sur le téléphone (voir placard.js) : à la prochaine ouverture, les écrans
// déjà vus sont là tout de suite. Les messages privés, les brouillons et les adresses mail des
// autres n'y sont jamais écrits. Tout est effacé à la déconnexion.

import * as donnees from './donnees.js';
import { lirePlacard, remplirPlacard, viderPlacard } from './placard.js';

const souvenirs = new Map(); // « uneFiche["the-bear"] » → { nom, args, lire, valeur, texte, plein, tour, route }
const MAX = 800;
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
  rangerBientot();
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

const nouveau = (nom, args) => ({
  nom, args, lire: () => donnees[nom](...args), plein: false, tour: 0, route: null, carnet: null, avance: 0
});

function retenir(nom) {
  return (...args) => {
    // « rien » à la fin ne change pas la question : (4, null, 20) et (4, null, 20, null) sont la même.
    while (args.length && args.at(-1) == null) args.pop();
    const cle = nom + JSON.stringify(args);
    let s = souvenirs.get(cle);
    if (s) souvenirs.delete(cle); // remis à la fin : les plus anciens partent en premier
    else s = nouveau(nom, args);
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
  compte = null;
  moi = null;
  clearTimeout(minuterie);
  minuterie = null;
  ecriture = ecriture.then(viderPlacard);
}

// --- La copie sur le téléphone ---

const PAS_SUR_LE_TELEPHONE = new Set(['conversation', 'mesConversations', 'lusPar', 'lireBrouillon', 'lesMembres',
  'lesInvitations', 'titresDuFil', 'fichesAValider', 'chitChatsAValider', 'resultatsSondages', 'telephoneAbonne', 'chercherFiches', 'chercherSurTmdb']);
// Une nouvelle version de l'appli ne relit pas la copie d'une ancienne : les réponses ont pu changer de forme.
const VERSION = localStorage.getItem('version');
const UN_MOIS = 30 * 24 * 60 * 60 * 1000;

let compte = null; // à qui est cette copie
let moi = null; // sa fiche de membre
let minuterie = null;
let ecriture = Promise.resolve(); // une écriture après l'autre

function rangerBientot() {
  if (compte && !minuterie) minuterie = setTimeout(mettreAuPlacard, 2000);
}
function mettreAuPlacard() {
  clearTimeout(minuterie);
  minuterie = null;
  if (!compte || !moi) return;
  const connus = [...souvenirs.values()].filter((s) => s.plein && !PAS_SUR_LE_TELEPHONE.has(s.nom));
  // Un post « Seulement Maah » est privé aussi : il n'est pas écrit, ni ses commentaires.
  const prives = new Set(connus.flatMap((s) => [s.valeur].flat()).filter((p) => p?.prive).map((p) => p.id));
  const liste = connus
    .filter((s) => !s.valeur?.prive && !(s.nom === 'commentairesDe' && prives.has(s.args[0])))
    .map(({ nom, args, valeur }) => ({ nom, args, valeur: Array.isArray(valeur) ? valeur.filter((p) => !p?.prive) : valeur }));
  const contenu = { compte, moi: { ...moi }, version: VERSION, quand: Date.now(), adresses: donnees.adressesGardees(), liste };
  ecriture = ecriture.then(() => (compte === contenu.compte ? remplirPlacard(contenu) : null));
}
// En quittant l'appli : l'iPhone peut la fermer sans prévenir.
document.addEventListener('visibilitychange', () => { if (document.hidden && minuterie) mettreAuPlacard(); });

// L'adresse d'une image privée ne marche qu'une heure : passé ce temps, on attend la nouvelle.
function sansVieillesAdresses(x) {
  if (!x || typeof x !== 'object') return;
  if (x.image_url && !donnees.adresseEncoreBonne(x.image)) x.image_url = null;
  (x instanceof Map ? [...x.values()] : Object.values(x)).forEach(sansVieillesAdresses);
}

// À l'ouverture : reprend la copie de la personne connectée. Donne sa fiche de membre, ou null
// s'il n'y a pas de copie : l'appli attend alors le serveur.
export async function reprendre() {
  const celui = donnees.compteConnu();
  if (!celui) return null;
  const copieGardee = await lirePlacard();
  compte = celui;
  if (!copieGardee || copieGardee.compte !== celui || copieGardee.version !== VERSION
    || Date.now() - copieGardee.quand > UN_MOIS) return null;
  donnees.reprendreAdresses(copieGardee.adresses);
  for (const { nom, args, valeur } of copieGardee.liste) {
    sansVieillesAdresses(valeur);
    if (typeof donnees[nom] === 'function') poserSouvenir(nom, args, valeur);
  }
  donnees.supposerMoi(copieGardee.moi);
  return copieGardee.moi;
}

// La personne connectée. L'objet est le même que dans app.js : ses changements suivent.
export function noterMoi(fiche) { moi = fiche; rangerBientot(); }

// Une réponse arrivée autrement que par sa question.
function poserSouvenir(nom, args, valeur) {
  const cle = nom + JSON.stringify(args);
  if (souvenirs.get(cle)?.plein) return;
  const s = souvenirs.get(cle) || nouveau(nom, args);
  garder(s, valeur);
  souvenirs.set(cle, s);
}

// Les résumés de toute une saison, demandés d'un coup : chaque épisode s'ouvre ensuite sans attendre.
export async function preparerSaison(oeuvreId, saison, numeros) {
  if (numeros.every((n) => souvenirs.has('unEpisode' + JSON.stringify([oeuvreId, saison, n])))) return;
  try {
    for (const e of await donnees.episodesDeSaison(oeuvreId, saison)) poserSouvenir('unEpisode', [oeuvreId, saison, e.numero], e);
  } catch (erreur) { console.warn('saison', erreur && erreur.message); }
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
export const fichesMontrees = retenir('fichesMontrees');
export const fichesDesTitres = retenir('fichesDesTitres');
export const uneFiche = retenir('uneFiche');
export const lesEpisodes = retenir('lesEpisodes');
export const unEpisode = retenir('unEpisode');
export const publicationsParEpisode = retenir('publicationsParEpisode');
export const fichesAValider = retenir('fichesAValider');
export const chitChatsAValider = retenir('chitChatsAValider');
export const combienAValider = retenir('combienAValider');
export const lesPseudos = retenir('lesPseudos');
export const lesMembres = retenir('lesMembres');
export const lesInvitations = retenir('lesInvitations');
export const publicationsDuFil = retenir('publicationsDuFil');
export const titresDuFil = retenir('titresDuFil');
export const publicationsDuMembre = retenir('publicationsDuMembre');
export const publicationsDe = retenir('publicationsDe');
export const unePublication = retenir('unePublication');
export const resultatsSondages = retenir('resultatsSondages');
export const publicationsWatchlist = retenir('publicationsWatchlist');
export const publicationsEnregistrees = retenir('publicationsEnregistrees');
export const laUne = retenir('laUne');
export const lesChoisis = retenir('lesChoisis');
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
  if (contenu.place === 'une') uneChangee();
  return nouvelle;
}

export async function publierBlocs(titre, blocs, place) {
  const nouvelle = await donnees.publierBlocs(titre, blocs, place);
  if (place === 'une') uneChangee();
  return nouvelle;
}

// Ce qui est à la une n'est pas dans le fil. Si Home n'avait plus de bloc « À la une », la base l'a remis.
function uneChangee() {
  oublier('laUne', 'dansLaUne', 'publicationsDuFil');
  const sansBloc = [...souvenirs.values()].some((s) => s.nom === 'lesReglages' && s.valeur?.accueil
    && !s.valeur.accueil.some((b) => b.type === 'une'));
  if (sansBloc) oublier('lesReglages');
}

export async function placerPublication(id, place) {
  await donnees.placerPublication(id, place);
  uneChangee();
  retoucher('unePublication', (p) => (p && p.id === id ? { ...p, place } : p));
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
  uneChangee();
}

export async function retirerDeLaUne(cle) {
  await donnees.retirerDeLaUne(cle);
  oublier('publicationsDuFil');
  retoucher('dansLaUne', (cles) => cles.filter((c) => c !== cle));
  retoucher('laUne', (liste) => liste.filter((u) => cle !== (u.oeuvres ? 'oeuvre/' + u.oeuvres.id : 'publication/' + u.publications?.id)));
}

const LISTES = ['publicationsDuFil', 'publicationsDe', 'publicationsWatchlist', 'publicationsEnregistrees', 'publicationsDuMembre'];

export async function supprimerPublication(id, images) {
  await donnees.supprimerPublication(id, images);
  [...LISTES, 'chitChatsAValider'].forEach((nom) => retoucher(nom, (liste) => liste.filter((p) => p.id !== id)));
  retoucher('laUne', (liste) => liste.filter((u) => u.publications?.id !== id));
  oublier('unePublication', 'commentairesDe', 'lesChoisis');
}

export async function modifierPublication(id, texte) {
  const change = await donnees.modifierPublication(id, texte);
  LISTES.forEach((nom) => retoucher(nom, (liste) => liste.map((p) => (p.id === id ? { ...p, ...change } : p))));
}

export async function validerChitChat(id, texte) {
  await donnees.validerChitChat(id, texte);
  retoucher('chitChatsAValider', (liste) => liste.filter((p) => p.id !== id));
  oublier('unePublication', 'publicationsDuFil');
}

export async function retirerFiche(fiche) {
  await donnees.retirerFiche(fiche);
  ['fichesDeCategorie', 'dernieresFiches', 'fichesComposees', 'favorisDe', 'fichesAValider', 'chercherFiches'].forEach((nom) =>
    retoucher(nom, (liste) => liste.filter((f) => f.id !== fiche.id)));
  oublier('uneFiche', 'fichesMontrees', 'laUne', 'lesChoisis', ...LISTES);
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
  oublier('fichesMontrees');
}

export async function masquerCommentaires(oeuvreId, episodeId, masquer) {
  await donnees.masquerCommentaires(oeuvreId, episodeId, masquer);
  corrigerFiche(oeuvreId, episodeId, { commentaires_masques: masquer });
}

export async function voter(id, lequel) {
  const r = await donnees.voter(id, lequel);
  retoucher('resultatsSondages', (liste) => liste.map((x) => (r && x.publication_id === id ? r : x)));
  return r;
}

export async function fermerSondage(id, fermer) {
  await donnees.fermerSondage(id, fermer);
  retoucher('resultatsSondages', (liste) => liste.map((x) => (x.publication_id === id ? { ...x, ferme: fermer } : x)));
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

export async function composerAccueil(blocs, aLaUne) {
  await donnees.composerAccueil(blocs, aLaUne);
  if (aLaUne) oublier('laUne', 'dansLaUne', 'publicationsDuFil');
  retoucher('lesReglages', (reglages) => ({ ...reglages, accueil: blocs }));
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
  rangerBientot();
}

export async function changerPhoto(image, membre, ancienne) {
  const chemin = await donnees.changerPhoto(image, membre, ancienne);
  oublier('lesPseudos');
  rangerBientot();
  return chemin;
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
  compterPublications, rafraichirFiche, inviter, creerInvitation, supprimerInvitation, invitationValable, accepterInvitation, envoyerImage, modifierBlocs, retrouverLien, lireApercus, chercherApercu,
  adressesImages, adresseGardee, effacerImages, envoyerVocal, balayerMedias, commenter, modifierCommentaire, supprimerCommentaire,
  reglerFavorisVisibles, reglerNotifications, choisirNotification, mettreEnPause, abonnerTelephone, desabonnerTelephone, essayerNotification, prevenir,
  lireMessages, lireCommentaires, envoyerMessage, modifierMessage, supprimerMessage
} from './donnees.js';
