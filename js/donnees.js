// Tout ce qui parle à Supabase est rangé ici (règle 2 de CLAUDE.md).
// Les autres fichiers ne font qu'afficher : ce fichier pourra être repris
// tel quel dans une future appli mobile.
//
// La clé ci-dessous est la clé PUBLIQUE du projet : elle est faite pour être
// dans le code. Ce sont les règles de sécurité de la base qui protègent les données.

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { estFilm } from './capter.js';

const ADRESSE_SUPABASE = 'https://ccqsdmhfeszypmfjipmg.supabase.co';
const CLE_PUBLIQUE = 'sb_publishable_DXNoWyQ6WrogxkYJVWGy_A_bfJ6Sut8';

// Clé PUBLIQUE des notifications. L'autre moitié, secrète, est dans les secrets de Supabase.
export const CLE_NOTIFICATIONS = 'BA7F2RYvXgnw2oUBdFVoFFkNkbdIL-aw66SQq8PeqUFZdprjx9cCnnt-80csoOpXWE_-qsT1byiu7gSnxIUpt18';

const supabase = createClient(ADRESSE_SUPABASE, CLE_PUBLIQUE, {
  auth: {
    persistSession: true,     // rester connecté entre deux ouvertures de l'appli
    autoRefreshToken: true,
    detectSessionInUrl: false // pas de lien de connexion : on utilise un code
  }
});

// Demande l'envoi d'un code à 6 chiffres à cette adresse.
// Supabase refuse si l'adresse n'est pas dans la liste des membres.
export async function demanderCode(email) {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true }
  });
  if (error) throw error;
}

// Vérifie le code tapé par la personne. Si c'est le bon, elle est connectée.
export async function verifierCode(email, code) {
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
  if (error) throw error;
}

// Le numéro du compte connecté sur ce téléphone, sans rien demander au serveur, ou null.
export function compteConnu() {
  try {
    const cle = `sb-${new URL(ADRESSE_SUPABASE).hostname.split('.')[0]}-auth-token`;
    return JSON.parse(localStorage.getItem(cle)).user.id || null;
  } catch { return null; }
}

// La connexion en cours, ou null si personne n'est connecté.
export async function connexionActuelle() {
  const { data, error } = await supabase.auth.getSession();
  if (error && compteConnu()) throw error; // pas de réseau : la personne est toujours connectée
  return data.session;
}

// Le numéro de la personne connectée, retenu par maFiche().
let monId = null;
let suisAdministratrice = false;

// Le rôle de la dernière visite, en attendant que maFiche() le confirme. Il ne sert qu'à
// demander le fil plus tôt : ce sont les règles de la base qui décident de ce qu'on a le droit de lire.
export function supposerRole(role) { suisAdministratrice = role === 'administratrice'; }

// Pareil, avec toute la fiche de la dernière visite.
export function supposerMoi(fiche) {
  monId = fiche.id;
  supposerRole(fiche.role);
}

// La fiche de la personne connectée dans la table des membres
// (numéro, adresse mail, rôle, pseudo, langue, réglages), ou null si elle n'y est plus.
export async function maFiche() {
  const session = await connexionActuelle();
  if (!session) return null;
  const { data, error } = await supabase
    .from('membres')
    .select('id, email, role, pseudo, photo, langue, favoris_visibles, notif_publications, notif_commentaires_miens, notif_commentaires_autres, notif_messages, notif_maah_posts, notif_maah_commentaires, notif_news, notif_waatchlist, notif_reponses, notif_mentions, notif_pause')
    .eq('email', session.user.email.toLowerCase())
    .maybeSingle();
  if (error) throw error;
  monId = data && data.id;
  suisAdministratrice = Boolean(data) && data.role === 'administratrice';
  return data;
}

// Enregistre la langue choisie ('fr' ou 'en') pour la personne connectée.
export async function enregistrerLangue(langue) {
  const { error } = await supabase.rpc('choisir_langue', { nouvelle: langue });
  if (error) throw error;
}

export async function seDeconnecter() {
  adressesDonnees.clear();
  await supabase.auth.signOut();
}

// --- Les rubriques et les fiches ---

export async function lesCategories() {
  const { data, error } = await supabase
    .from('categories').select('cle, nom_fr, nom_en').order('ordre');
  if (error) throw error;
  return data;
}

const POUR_LISTE = 'id, adresse, categorie, genre, titre_fr, titre_en, affiche_fr, affiche_en, image, date_sortie, mise_en_page';

// L'image d'une entrée libre est dans notre rangement : on ajoute son adresse (« image_url »).
async function avecImages(fiches) {
  const adresses = await adressesImages(fiches.map((f) => f.image).filter(Boolean));
  fiches.forEach((f) => { f.image_url = adresses.get(f.image) || null; });
  return fiches;
}

// Les fiches d'une rubrique, la dernière ajoutée en premier.
export async function fichesDeCategorie(categorie) {
  const { data, error } = await supabase
    .from('oeuvres').select(POUR_LISTE)
    .eq('categorie', categorie).eq('etat', 'validee').order('creee_le', { ascending: false });
  if (error) throw error;
  return avecImages(data);
}

// Les dernières fiches ajoutées, toutes rubriques confondues.
export async function dernieresFiches(combien) {
  const { data, error } = await supabase
    .from('oeuvres').select(POUR_LISTE).eq('etat', 'validee')
    .order('creee_le', { ascending: false }).limit(combien);
  if (error) throw error;
  return avecImages(data);
}

// Les fiches du salon dont le titre contient ce texte, en français ou en anglais.
export async function chercherFiches(texte) {
  // Ces signes ont un sens spécial pour la base : on les remplace par « n'importe quoi ».
  const motif = '%' + texte.replace(/[%_\\,()"*.:]/g, '_') + '%';
  const { data, error } = await supabase
    .from('oeuvres').select(POUR_LISTE).eq('etat', 'validee')
    .or(`titre_fr.ilike."${motif}",titre_en.ilike."${motif}",titre_original.ilike."${motif}"`)
    .order('titre_fr').limit(30);
  if (error) throw error;
  return avecImages(data);
}

// Les fiches qui portent ces numéros.
export async function lesFiches(ids) {
  if (!ids.length) return [];
  const { data, error } = await supabase.from('oeuvres').select(POUR_LISTE).in('id', ids);
  if (error) throw error;
  return avecImages(data);
}

// Parmi ces titres de TMDB, ceux qui ont une fiche : Map('series/136315' → numéro de la fiche).
export async function fichesDesTitres(titres) {
  const ids = [...new Set(titres.map((x) => x.tmdb_id).filter(Boolean))];
  if (!ids.length) return new Map();
  const { data, error } = await supabase
    .from('oeuvres').select('id, categorie, tmdb_id').eq('etat', 'validee').in('tmdb_id', ids);
  if (error) throw error;
  return new Map(data.map((f) => [`${f.categorie}/${f.tmdb_id}`, f.id]));
}

// Une fiche complète, ou null si elle n'existe pas.
export async function uneFiche(adresse) {
  const { data, error } = await supabase
    .from('oeuvres').select('*').eq('adresse', adresse).maybeSingle();
  if (error) throw error;
  return data && (await avecImages([data]))[0];
}

// Tous les épisodes d'une série, dans l'ordre. La base en donne 1000 à la fois au plus.
export async function lesEpisodes(oeuvreId) {
  const tous = [];
  for (;;) {
    const { data, error } = await supabase
      .from('episodes').select('id, saison, numero, titre_fr, titre_en, date_diffusion, photo')
      .eq('oeuvre_id', oeuvreId).order('saison').order('numero')
      .range(tous.length, tous.length + 999);
    if (error) throw error;
    tous.push(...data);
    if (data.length < 1000) return tous;
  }
}

const POUR_EPISODE = 'id, saison, numero, titre_fr, titre_en, resume_fr, resume_en, resume_cache, commentaires_masques, date_diffusion, photo';

// Tous les épisodes d'une saison, avec leurs résumés, en une seule demande.
export async function episodesDeSaison(oeuvreId, saison) {
  const { data, error } = await supabase
    .from('episodes').select(POUR_EPISODE).eq('oeuvre_id', oeuvreId).eq('saison', saison).order('numero');
  if (error) throw error;
  return data;
}

// Les fiches et les épisodes montrés dans une publication de la Waatchlist, avec leurs résumés.
export async function fichesMontrees(ids, idsEpisodes) {
  const [oeuvres, episodes] = await Promise.all([
    supabase.from('oeuvres').select(`${POUR_LISTE}, photo, description_fr, description_en, resume_cache`).in('id', ids),
    idsEpisodes.length ? supabase.from('episodes').select(POUR_EPISODE).in('id', idsEpisodes) : { data: [] }
  ]);
  if (oeuvres.error || episodes.error) throw oeuvres.error || episodes.error;
  return { oeuvres: await avecImages(oeuvres.data), episodes: episodes.data };
}

// Un seul épisode, avec son résumé, ou null s'il n'existe pas.
export async function unEpisode(oeuvreId, saison, numero) {
  const { data, error } = await supabase
    .from('episodes')
    .select(POUR_EPISODE)
    .eq('oeuvre_id', oeuvreId).eq('saison', saison).eq('numero', numero).maybeSingle();
  if (error) throw error;
  return data;
}

// Combien de publications contient une fiche, épisodes compris.
export async function compterPublications(oeuvreId) {
  const { count, error } = await supabase
    .from('publications').select('id', { count: 'exact', head: true }).eq('oeuvre_id', oeuvreId);
  if (error) throw error;
  return count;
}

// Retire la fiche, avec son image, ses publications, leurs commentaires et leurs images.
export async function retirerFiche({ id, image }) {
  const images = image ? [image] : [];
  for (let debut = 0; ; debut += 1000) {
    const { data, error } = await supabase
      .from('publications').select('images, medias, commentaires(medias)').eq('oeuvre_id', id).order('id').range(debut, debut + 999);
    if (error) throw error;
    images.push(...data.flatMap((p) => [...p.images, ...p.medias, ...p.commentaires.flatMap((c) => c.medias)]));
    if (data.length < 1000) break;
  }
  const { error } = await supabase.from('oeuvres').delete().eq('id', id);
  if (error) throw error;
  await effacerImages(images);
}

// --- L'avant-propos et la mise en page, choisis par l'administratrice ---

export async function lesReglages() {
  const { data, error } = await supabase.from('reglages').select('mise_en_page, accueil').single();
  if (error) throw error;
  return data;
}

export async function reglerMiseEnPage(laquelle) {
  const { error } = await supabase.rpc('regler_mise_en_page', { laquelle });
  if (error) throw error;
}

// Les blocs de Home, dans l'ordre (voir accueil.js). « aLaUne » : « oeuvre/3 », « publication/12 »… ;
// null : la une ne change pas.
export async function composerAccueil(blocs, aLaUne) {
  const { error } = await supabase.rpc('composer_accueil', { les_blocs: blocs, la_une: aLaUne });
  if (error) throw error;
}

// Toutes les fiches ; « avant_propos_de » est rempli quand un avant-propos est écrit.
export async function fichesComposees() {
  const { data, error } = await supabase
    .from('oeuvres').select(`${POUR_LISTE}, avant_propos_de`)
    .eq('etat', 'validee').order('creee_le', { ascending: false });
  if (error) throw error;
  return avecImages(data);
}

// Un texte vide enlève l'avant-propos. Sans mise en page, celle de la fiche ne change pas.
// Répond true si la fiche n'avait pas encore d'avant-propos.
export async function composerFiche(id, texte, miseEnPage) {
  const { data, error } = await supabase.rpc('composer_fiche', { fiche: id, le_texte: texte, la_mise_en_page: miseEnPage });
  if (error) throw error;
  return data;
}

// Une news ou une alerte sur une fiche. Un texte vide l'enlève. « encore » : prévenir aussi pour une news
// changée. Répond true s'il faut envoyer les notifications.
export async function annoncer(id, texte, encore) {
  const { data, error } = await supabase.rpc('annoncer', { fiche: id, le_texte: texte, prevenir: encore });
  if (error) throw error;
  return data;
}

// Cache ou montre le résumé d'une œuvre, ou celui d'un épisode si son numéro est donné.
export async function cacherResume(oeuvreId, episodeId, cache) {
  const { error } = await supabase.rpc('cacher_resume', { fiche: oeuvreId, l_episode: episodeId, cache });
  if (error) throw error;
}

// Masque ou montre les commentaires d'une œuvre entière, ou d'un épisode si son numéro est donné.
export async function masquerCommentaires(oeuvreId, episodeId, masquer) {
  const { error } = await supabase.rpc('masquer_commentaires', { fiche: oeuvreId, l_episode: episodeId, masquer });
  if (error) throw error;
}

// Un seul post, un seul commentaire.
export async function masquerPublication(id, masquer) {
  const { error } = await supabase.rpc('masquer_publication', { laquelle: id, masquer });
  if (error) throw error;
}

export async function masquerCommentaire(id, masquer) {
  const { error } = await supabase.rpc('masquer_commentaire', { lequel: id, masquer });
  if (error) throw error;
}

// --- Les entrées libres (« Autre »), écrites par l'administratrice ---

// Donne l'adresse de la nouvelle fiche.
export async function creerFicheLibre({ titre, genre, description, image }) {
  const { data, error } = await supabase.rpc('creer_fiche_libre',
    { le_titre: titre, le_genre: genre, la_description: description, l_image: image });
  if (error) throw error;
  return data;
}

export async function modifierFicheLibre(id, { titre, genre, description, image }) {
  const { error } = await supabase.rpc('modifier_fiche_libre',
    { fiche: id, le_titre: titre, le_genre: genre, la_description: description, l_image: image });
  if (error) throw error;
}

// Proposée par un membre : un titre et ce que c'est. La fiche attend que l'administratrice l'ouvre.
export async function proposerFicheLibre({ titre, genre }) {
  const { data, error } = await supabase.rpc('proposer_fiche_libre', { le_titre: titre, le_genre: genre });
  if (error) throw error;
  return data;
}

// --- Les fiches en attente (pour l'administratrice) ---
// Un titre choisi par un membre qui n'a finalement rien écrit n'y est pas.

export async function fichesAValider() {
  const { data, error } = await supabase.from('oeuvres')
    .select(`${POUR_LISTE}, publications!inner(id, auteur, texte, images, medias, recommandation, prive, creee_le, episodes(saison, numero))`)
    .eq('etat', 'en_attente').order('id').order('id', { referencedTable: 'publications' });
  if (error) throw error;
  return avecImages(data);
}

// Les Chit chat des membres : des posts sans œuvre, qui attendent aussi.
export async function chitChatsAValider() {
  const { data, error } = await supabase.from('publications')
    .select('id, auteur, texte, images, medias, creee_le')
    .eq('en_attente', true).is('oeuvre_id', null).order('id');
  if (error) throw error;
  return data;
}

export async function combienAValider() {
  const reponses = await Promise.all([
    supabase.from('oeuvres')
      .select('id, publications!inner(id)', { count: 'exact', head: true }).eq('etat', 'en_attente'),
    supabase.from('publications')
      .select('id', { count: 'exact', head: true }).eq('en_attente', true).is('oeuvre_id', null)
  ]);
  for (const { error } of reponses) if (error) throw error;
  return reponses[0].count + reponses[1].count;
}

// « texte » : celui qu'elle a sous les yeux. S'il a changé entre-temps, la base refuse (code P0002).
export async function validerChitChat(id, texte) {
  const { error } = await supabase.rpc('valider_chit_chat', { lequel: id, le_texte: texte });
  if (error) throw error;
}

export async function ouvrirFiche(id) {
  const { error } = await supabase.rpc('ouvrir_fiche', { fiche: id });
  if (error) throw error;
}

// --- TMDB, par la petite fonction rangée dans Supabase (elle garde la clé cachée) ---

async function demanderATmdb(demande) {
  const { data, error } = await supabase.functions.invoke('tmdb', { body: demande });
  if (error) throw error;
  return data;
}

export async function chercherSurTmdb(texte, langue) {
  return (await demanderATmdb({ action: 'chercher', texte, langue })).resultats;
}

// Crée la fiche et donne son adresse (the-bear). Si elle existe déjà, donne la même adresse.
// Demandée par un membre, une nouvelle fiche reste en attente.
export async function ajouterFiche(categorie, tmdbId) {
  return (await demanderATmdb({ action: 'ajouter', categorie, tmdb_id: tmdbId })).adresse;
}

// Demande une mise à jour de la fiche. Répond true si quelque chose a pu changer.
export async function rafraichirFiche(id) {
  return (await demanderATmdb({ action: 'rafraichir', oeuvre_id: id })).change;
}

// --- Les pseudos ---

export async function lesPseudos() {
  const { data, error } = await supabase.rpc('les_pseudos');
  if (error) throw error;
  return data;
}

// Une seule fois pour un membre : la base refuse ensuite. L'administratrice change le sien quand elle veut.
export async function choisirPseudo(pseudo) {
  const { error } = await supabase.rpc('choisir_pseudo', { nouveau: pseudo });
  if (error) throw error;
}

// Sa photo de profil ; « image » vide la retire. Donne son nouveau chemin.
export async function changerPhoto(image, membre, ancienne) {
  const chemin = image ? await envoyerImage(image, membre + '/profil') : null;
  const { error } = await supabase.rpc('choisir_photo', { chemin });
  if (error) {
    if (chemin) await effacerImages([chemin]);
    throw error;
  }
  if (ancienne) await effacerImages([ancienne]);
  return chemin;
}

// --- Les invités : la base ne répond ici qu'à l'administratrice ---

export async function lesMembres() {
  const { data, error } = await supabase
    .from('membres').select('id, email, role, pseudo').order('ajoute_le');
  if (error) throw error;
  return data;
}

export async function inviter(email) {
  const { error } = await supabase.from('membres').insert({ email });
  if (error) throw error;
}

// --- Les liens d'invitation ---

// Ceux qui n'ont pas encore servi, le dernier créé en premier.
export async function lesInvitations() {
  const { data, error } = await supabase
    .from('invitations').select('id, jeton, creee_le').is('utilisee_le', null).order('id', { ascending: false });
  if (error) throw error;
  return data;
}

export async function creerInvitation() {
  const { error } = await supabase.rpc('creer_invitation');
  if (error) throw error;
}

export async function supprimerInvitation(id) {
  const { error } = await supabase.from('invitations').delete().eq('id', id);
  if (error) throw error;
}

// Avant la connexion : ce lien peut-il encore servir ?
export async function invitationValable(jeton) {
  const { data, error } = await supabase.rpc('invitation_valable', { le_jeton: jeton });
  if (error) throw error;
  return data;
}

// Met cette adresse sur la liste des membres. Répond false si le lien ne peut plus servir.
export async function accepterInvitation(jeton, adresse) {
  const { data, error } = await supabase.rpc('accepter_invitation', { le_jeton: jeton, l_adresse: adresse });
  if (error) throw error;
  return data;
}

export async function corrigerPseudo(id, pseudo) {
  const { error } = await supabase.from('membres').update({ pseudo }).eq('id', id);
  if (error) throw error;
}

// Enlève l'adresse de la liste et supprime le compte. Ce que la personne a écrit reste.
export async function retirerMembre(id) {
  // Sa conversation est effacée avec lui : ses images aussi, et sa photo.
  const [messages, membre] = await Promise.all([
    supabase.from('messages').select('images, medias').eq('membre', id),
    supabase.from('membres').select('photo').eq('id', id).maybeSingle()
  ]);
  if (messages.error) throw messages.error;
  const { error } = await supabase.rpc('retirer_membre', { qui: id });
  if (error) throw error;
  await effacerImages([...messages.data.flatMap((x) => [...x.images, ...x.medias]), membre.data?.photo].filter(Boolean));
}

// --- Les publications ---

// « blocs » et « titre » ne sont remplis que pour la Watchlist (voir blocs.js).
const POUR_PUBLICATION = `id, auteur, texte, images, medias, titre, blocs, creee_le, modifiee_le, en_attente, recommandation, prive, masque, place, choix, sondage_ferme_le,
  oeuvres(id, adresse, categorie, titre_fr, titre_en), episodes(id, saison, numero, titre_fr, titre_en, date_diffusion), commentaires(count)`;

// Les plus récentes d'abord ; « avant » est la dernière publication déjà affichée.
async function lirePublications(requete, combien, avant) {
  if (avant) requete = requete.lt('id', avant.id);
  const { data, error } = await requete.order('id', { ascending: false }).limit(combien);
  if (error) throw error;
  return data;
}

// Le fil : une publication remonte en haut quand on la commente,
// et vient avec son dernier commentaire (« dernier »).
// L'administratrice choisit où vont les siennes (« place ») : ce qui est à la une n'est pas répété dans le fil.
//   choix.avecUne          Home n'a pas de bloc « À la une » : on les laisse dans le fil
//   choix.sansWaatchlist   la Waatchlist n'y est pas, sauf une publication qu'elle a mise exprès dans le fil
//   choix.tout             tout, même ce qui n'est pas dans Home
//   choix.chitChat, choix.sondages, choix.oeuvre    le filtre du fil : les Chit chat seulement, les sondages,
//                                   ou une œuvre : ses posts,
//                                   et ce qui la cite dans la Waatchlist
export async function publicationsDuFil(combien, avant, choix) {
  let requete = supabase.from('publications')
    .select(POUR_PUBLICATION + ', activite_le, dernier:commentaires(auteur, texte, medias, cree_le), une(id)')
    .order('activite_le', { ascending: false }).order('id', { ascending: false }).limit(combien)
    .order('id', { ascending: false, referencedTable: 'dernier' }).limit(1, { referencedTable: 'dernier' });
  // Ce qui attend l'administratrice est dans « À valider », pas dans son fil.
  if (suisAdministratrice) requete = requete.eq('en_attente', false);
  if (!choix?.tout) {
    requete = requete.or('place.is.null,place.neq.ailleurs');
    if (!choix?.avecUne) requete = requete.is('une', null);
    if (choix?.sansWaatchlist) requete = requete.or('blocs.is.null,place.in.(fil,une)');
  }
  if (choix?.chitChat) requete = requete.is('oeuvre_id', null).is('blocs', null).is('choix', null);
  if (choix?.sondages) requete = requete.not('choix', 'is', null);
  if (choix?.oeuvre) requete = requete.or(`oeuvre_id.eq.${Number(choix.oeuvre)},titres.cs.{${Number(choix.oeuvre)}}`);
  if (avant) {
    const quand = `"${avant.activite_le}"`;
    requete = requete.or(`activite_le.lt.${quand},and(activite_le.eq.${quand},id.lt.${avant.id})`);
  }
  const { data, error } = await requete;
  if (error) throw error;
  return data;
}

// Les œuvres qui ont au moins un post dans le fil, pour le filtre. « choix » : les mêmes réglages que le fil.
export async function titresDuFil(choix) {
  const { data, error } = await supabase
    .rpc('titres_du_fil', { avec_une: Boolean(choix?.avecUne), sans_waatchlist: Boolean(choix?.sansWaatchlist) })
    .select('id, categorie, titre_fr, titre_en');
  if (error) throw error;
  return data;
}

// Les publications d'une œuvre (episodeId vide : seulement les générales) ou d'un épisode.
export function publicationsDe(oeuvreId, episodeId, combien, avant) {
  let requete = supabase.from('publications').select(POUR_PUBLICATION).eq('oeuvre_id', oeuvreId);
  requete = episodeId ? requete.eq('episode_id', episodeId) : requete.is('episode_id', null);
  return lirePublications(requete, combien, avant);
}

// Ce qu'un membre a écrit pour tout le monde. Ce qui est privé ou en attente n'est pas sur sa page.
export function publicationsDuMembre(membre, combien, avant) {
  return lirePublications(supabase.from('publications').select(POUR_PUBLICATION)
    .eq('auteur', membre).eq('prive', false).eq('en_attente', false), combien, avant);
}

// Le nombre de publications par épisode : Map(numéro de l'épisode → nombre).
export async function publicationsParEpisode(oeuvreId) {
  const { data, error } = await supabase.rpc('publications_par_episode', { oeuvre: oeuvreId });
  if (error) throw error;
  return new Map(data.map((l) => [l.episode_id, l.nombre]));
}

export async function unePublication(id) {
  const { data, error } = await supabase
    .from('publications').select(POUR_PUBLICATION).eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

// Range une image et donne son chemin. Le nom du fichier finit par sa taille (« -1600x1200.jpg ») :
// l'appli lui garde sa place à l'écran avant de l'avoir reçue, et la page ne saute pas.
export async function envoyerImage(image, dossier) {
  const chemin = `${dossier}/${crypto.randomUUID()}${image.format ? '-' + image.format : ''}.jpg`;
  const { error } = await supabase.storage.from('images')
    .upload(chemin, image, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw error;
  return chemin;
}

// Range un vocal ou une vidéo filmée, avec son image d'aperçu, et donne son chemin. C'est un autre rangement
// que celui des images ; la fin du nom le dit (voir rangementDe).
export async function envoyerMedia(media, dossier) {
  const chemin = `${dossier}/${media.nom}`;
  const ranger = async (nom, fichier) => {
    const { error } = await supabase.storage.from('medias')
      .upload(nom, fichier, { contentType: fichier.type, cacheControl: '31536000' });
    // Déjà rangé : la réponse du premier envoi s'était perdue.
    if (error && !/exists/i.test(error.message)) throw error;
  };
  await Promise.all([ranger(chemin, media), media.apercu && ranger(chemin + '.jpg', media.apercu)]);
  return chemin;
}

// Range tout ce qui accompagne un texte, puis enregistre. En cas de panne, rien d'inutile ne reste.
async function avecFichiers({ images = [], medias = [] }, dossierImages, enregistrer) {
  const chemins = [];
  const ranger = async (liste, envoyer) => {
    const siens = [];
    for (const fichier of liste) {
      siens.push(await envoyer(fichier));
      chemins.push(siens.at(-1));
    }
    return siens;
  };
  try {
    return await enregistrer({
      images: await ranger(images, (i) => envoyerImage(i, dossierImages)), medias: await ranger(medias, (v) => envoyerMedia(v, monId))
    });
  } catch (erreur) {
    await effacerImages(chemins);
    throw erreur;
  }
}

// Envoie d'abord les images, le vocal et la vidéo, puis enregistre la publication. Donne son numéro.
// Sans œuvre, c'est un Chit chat, ou un sondage s'il a des réponses (« choix »).
export async function publier({ oeuvreId, episodeId, texte, images, medias, dossier, recommandation = false, prive = false, place = null, choix = null }) {
  return avecFichiers({ images, medias }, dossier, async (fichiers) => {
    const { data, error } = await supabase.from('publications')
      .insert({ oeuvre_id: oeuvreId, episode_id: episodeId, texte, ...fichiers, recommandation, prive, place, ...(choix && { choix }) })
      .select('id').single();
    if (error) throw error;
    return data.id;
  });
}

// Donne ce qui a changé : un Chit chat modifié par un membre attend de nouveau.
export async function modifierPublication(id, texte) {
  const { data, error } = await supabase.from('publications').update({ texte }).eq('id', id)
    .select('texte, en_attente').single();
  if (error) throw error;
  return data;
}

export async function supprimerPublication(id, images) {
  const { error } = await supabase.from('publications').delete().eq('id', id);
  if (error) throw error;
  await effacerImages(images);
}

// --- Les sondages ---

// Pour chacun : { publication_id, ferme, mien, nombres, votants } (voir sondages.js).
export async function resultatsSondages(ids) {
  const { data, error } = await supabase.rpc('resultats_sondages', { lesquels: ids });
  if (error) throw error;
  return data;
}

// Donne les résultats de ce sondage, avec ce vote.
export async function voter(id, lequel) {
  const { data, error } = await supabase.rpc('voter', { sondage: id, lequel });
  if (error) throw error;
  return data[0];
}

export async function fermerSondage(id, fermer) {
  const { error } = await supabase.rpc('fermer_sondage', { sondage: id, fermer });
  if (error) throw error;
}

// --- La une, en haut du fil : l'administratrice y met des publications et des fiches ---

// Ce qu'il faut pour une carte, à la une ou dans une sélection de Home.
const FICHE_EN_CARTE = POUR_LISTE + ', photo';
const POST_EN_CARTE = `id, auteur, texte, images, medias, titre, blocs, choix, recommandation,
  oeuvres(${FICHE_EN_CARTE}), episodes(id, saison, numero, date_diffusion)`;

// La dernière mise à la une en premier. Une fiche ou une publication, jamais les deux.
export async function laUne() {
  const { data, error } = await supabase.from('une')
    .select(`id, oeuvres(${FICHE_EN_CARTE}), publications(${POST_EN_CARTE})`)
    .order('id', { ascending: false });
  if (error) throw error;
  return data;
}

// « oeuvre/3 », « episode/44 », « publication/12 » : ce qu'il y a derrière, dans le même ordre.
// Ce qui n'existe plus, ou que la personne n'a pas le droit de lire, n'y est pas.
export async function lesChoisis(cles) {
  const numeros = (quoi) => cles.filter((c) => c.startsWith(quoi + '/')).map((c) => Number(c.split('/')[1]));
  const lire = async (quoi, table, colonnes, ranger) => {
    const ids = numeros(quoi);
    if (!ids.length) return [];
    let requete = supabase.from(table).select(colonnes).in('id', ids);
    if (quoi === 'publication') requete = requete.eq('prive', false);
    const { data, error } = await requete;
    if (error) throw error;
    return data.map((x) => [`${quoi}/${x.id}`, ranger(x)]);
  };
  const trouves = new Map((await Promise.all([
    lire('oeuvre', 'oeuvres', FICHE_EN_CARTE, (f) => ({ oeuvres: f })),
    lire('episode', 'episodes', `id, saison, numero, titre_fr, titre_en, photo, oeuvres(${FICHE_EN_CARTE})`,
      ({ oeuvres, ...episode }) => ({ episode, oeuvres })),
    lire('publication', 'publications', POST_EN_CARTE, (p) => ({ publications: p }))
  ])).flat());
  return cles.filter((c) => trouves.has(c)).map((cle) => ({ cle, ...trouves.get(cle) }));
}

// Ce qui est à la une, sous la forme « publication/12 » ou « oeuvre/3 ».
export async function dansLaUne() {
  const { data, error } = await supabase.from('une').select('oeuvre_id, publication_id');
  if (error) throw error;
  return data.map((u) => (u.oeuvre_id ? 'oeuvre/' + u.oeuvre_id : 'publication/' + u.publication_id));
}

const colonneUne = (cle) => {
  const [quoi, id] = cle.split('/');
  return [quoi + '_id', Number(id)];
};

export async function mettreALaUne(cle) {
  const [colonne, id] = colonneUne(cle);
  const { error } = await supabase.from('une').insert({ [colonne]: id });
  if (error && !dejaFait(error)) throw error;
}

// « fil », « une » ou « ailleurs » : où un de ses posts s'affiche dans Home.
export async function placerPublication(id, place) {
  const { error } = await supabase.rpc('placer_publication', { laquelle: id, ou: place });
  if (error) throw error;
}

export async function retirerDeLaUne(cle) {
  const { error } = await supabase.from('une').delete().eq(...colonneUne(cle));
  if (error) throw error;
}

// --- La Watchlist / Reco : des publications faites de blocs, écrites par l'administratrice ---

export function publicationsWatchlist(combien, avant) {
  return lirePublications(supabase.from('publications').select(POUR_PUBLICATION)
    .not('blocs', 'is', null), combien, avant);
}

// Donne le numéro de la nouvelle publication.
export async function publierBlocs(titre, blocs, place) {
  const { data, error } = await supabase.from('publications')
    .insert({ titre, blocs, place }).select('id').single();
  if (error) throw error;
  return data.id;
}

export async function modifierBlocs(id, titre, blocs) {
  const { error } = await supabase.from('publications').update({ titre, blocs }).eq('id', id);
  if (error) throw error;
}

// La vraie adresse d'un lien TikTok ou Instagram raccourci, ou null.
export async function retrouverLien(lien) {
  const { data, error } = await supabase.functions.invoke('liens', { body: { lien } });
  if (error) throw error;
  return data.lien;
}

// L'aperçu des pages (titre, image) : ceux déjà connus, puis un par un ceux que la fonction doit aller chercher.
export async function lireApercus(liens) {
  const { data, error } = await supabase.rpc('lire_apercus', { liens });
  if (error) throw error;
  return data;
}

export async function chercherApercu(lien) {
  const { data, error } = await supabase.functions.invoke('liens', { body: { apercu: lien } });
  if (error) throw error;
  return data;
}

// --- Les images, les vocaux et les vidéos filmées : rangements privés, on demande des adresses valables une heure ---
// Tout ce qui dit « images » ci-dessous vaut aussi pour les vocaux et les vidéos.

const rangementDe = (chemin) => (/-\d+s\.\w+(\.jpg)?$/.test(chemin) ? 'medias' : 'images');
// L'image d'aperçu d'une vidéo la suit partout.
const avecApercus = (chemins) => [...new Set(chemins.flatMap((c) => (estFilm(c) ? [c, c + '.jpg'] : [c])))];
const parRangement = (chemins) => ['images', 'medias']
  .map((r) => [r, chemins.filter((c) => rangementDe(c) === r)]).filter(([, siens]) => siens.length);

// Les adresses déjà données resservent pendant 50 minutes : la même adresse, c'est une
// image que le téléphone n'a pas à télécharger une deuxième fois.
const adressesDonnees = new Map(); // chemin → { adresse, jusqua }

// Pour les garder sur le téléphone avec le reste, et les reprendre à la prochaine ouverture.
export const adressesGardees = () => [...adressesDonnees];
export function reprendreAdresses(liste) {
  for (const [chemin, a] of liste) if (a.jusqua > Date.now()) adressesDonnees.set(chemin, a);
}
export const adresseEncoreBonne = (chemin) => adressesDonnees.get(chemin)?.jusqua > Date.now();

export const adresseGardee = (chemin) => (adresseEncoreBonne(chemin) ? adressesDonnees.get(chemin).adresse : null);

export async function adressesImages(chemins) {
  const maintenant = Date.now();
  const manquantes = avecApercus(chemins).filter((c) => !(adressesDonnees.get(c)?.jusqua > maintenant));
  if (manquantes.length) {
    await Promise.all(parRangement(manquantes).map(async ([rangement, siens]) => {
      const { data, error } = await supabase.storage.from(rangement).createSignedUrls(siens, 3600);
      if (error) console.warn(rangement, error.message); // le texte reste lisible sans les images
      else for (const i of data) {
        if (i.signedUrl) adressesDonnees.set(i.path, { adresse: i.signedUrl, jusqua: maintenant + 50 * 60 * 1000 });
      }
    }));
  }
  return new Map(chemins.filter((c) => adressesDonnees.get(c)?.jusqua > maintenant)
    .map((c) => [c, adressesDonnees.get(c).adresse]));
}

export async function effacerImages(liste) {
  const chemins = avecApercus(liste);
  for (let i = 0; i < chemins.length; i += 100) {
    for (const [rangement, siens] of parRangement(chemins.slice(i, i + 100))) {
      const { error } = await supabase.storage.from(rangement).remove(siens);
      if (error) console.warn(rangement, 'pas effacés', error.message);
    }
  }
}

// Les vocaux et les vidéos qui ne servent plus à rien (voir medias_inutiles, 047_videos_filmees.sql). Pour l'administratrice.
export async function balayerMedias() {
  const { data, error } = await supabase.rpc('medias_inutiles');
  if (error) throw error;
  await effacerImages(data);
}

// --- Les commentaires ---

export async function commentairesDe(publicationId) {
  const { data, error } = await supabase
    .from('commentaires').select('id, auteur, texte, medias, cree_le, modifie_le, masque')
    .eq('publication_id', publicationId).order('id');
  if (error) throw error;
  return data;
}

// Donne le numéro du nouveau commentaire.
export async function commenter(publicationId, texte, medias) {
  return avecFichiers({ medias }, monId, async ({ medias }) => {
    const { data, error } = await supabase.from('commentaires')
      .insert({ publication_id: publicationId, texte, medias }).select('id').single();
    if (error) throw error;
    return data.id;
  });
}

export async function modifierCommentaire(id, texte) {
  const { error } = await supabase.from('commentaires').update({ texte }).eq('id', id);
  if (error) throw error;
}

export async function supprimerCommentaire(id, medias = []) {
  const { error } = await supabase.from('commentaires').delete().eq('id', id);
  if (error) throw error;
  await effacerImages(medias);
}

// --- Les brouillons : chacun ne peut lire que les siens ---

export async function lireBrouillon(cle) {
  const { data, error } = await supabase.from('brouillons').select('texte')
    .eq('membre', monId).eq('cle', cle).maybeSingle();
  if (error) throw error;
  return data ? data.texte : '';
}

export async function garderBrouillon(cle, texte) {
  const { error } = await supabase.from('brouillons')
    .upsert({ cle, texte }, { onConflict: 'membre,cle' });
  if (error) throw error;
}

export async function effacerBrouillon(cle) {
  const { error } = await supabase.from('brouillons').delete().eq('membre', monId).eq('cle', cle);
  if (error) throw error;
}

// --- Les favoris (séries, films, autre) ---

// Déjà fait depuis un autre téléphone : ce n'est pas une erreur.
const dejaFait = (error) => error && error.code === '23505';

export async function estFavori(oeuvreId) {
  const { data, error } = await supabase.from('favoris').select('oeuvre_id')
    .eq('membre', monId).eq('oeuvre_id', oeuvreId).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

// Parmi ces fiches, celles que j'ai en favori.
export async function lesquellesFavorites(ids) {
  if (!ids.length) return new Set();
  const { data, error } = await supabase.from('favoris').select('oeuvre_id')
    .eq('membre', monId).in('oeuvre_id', ids);
  if (error) throw error;
  return new Set(data.map((l) => l.oeuvre_id));
}

export async function ajouterFavori(oeuvreId) {
  const { error } = await supabase.from('favoris').insert({ oeuvre_id: oeuvreId });
  if (error && !dejaFait(error)) throw error;
}

export async function retirerFavori(oeuvreId) {
  const { error } = await supabase.from('favoris').delete()
    .eq('membre', monId).eq('oeuvre_id', oeuvreId);
  if (error) throw error;
}

// Les favoris d'un membre, le dernier ajouté en premier.
// La base ne donne que ceux qu'on a le droit de voir.
export async function favorisDe(membre) {
  const { data, error } = await supabase.from('favoris')
    .select(`ajoute_le, oeuvres(${POUR_LISTE})`)
    .eq('membre', membre).order('ajoute_le', { ascending: false });
  if (error) throw error;
  return avecImages(data.map((f) => f.oeuvres));
}

// Les autres membres dont on peut voir quelque chose dans cette table.
async function autresMembresDans(table) {
  const { data, error } = await supabase.from(table).select('membre').neq('membre', monId);
  if (error) throw error;
  return [...new Set(data.map((l) => l.membre))];
}
export const membresAvecFavoris = () => autresMembresDans('favoris');
export const membresAvecEnregistrements = () => autresMembresDans('enregistrements');

export async function reglerFavorisVisibles(visibles) {
  const { error } = await supabase.rpc('regler_favoris_visibles', { visibles });
  if (error) throw error;
}

// Où ranger chacun de mes favoris : Map(numéro de la fiche → 'a_voir', 'en_cours' ou 'vu').
export async function mesRangements() {
  const { data, error } = await supabase.rpc('mes_rangements');
  if (error) throw error;
  return new Map(data.map((l) => [l.oeuvre_id, l.rangement]));
}

// --- Ce que j'ai vu ---

// { episodes: [numéros], oeuvres: [numéros] }
export async function mesVus() {
  const { data, error } = await supabase.rpc('mes_vus');
  if (error) throw error;
  return data;
}

export async function marquerEpisodes(ids, vu) {
  // Par paquets : une très longue série donnerait une adresse trop longue à la base.
  for (let i = 0; i < ids.length; i += 200) {
    const lot = ids.slice(i, i + 200);
    const { error } = await (vu
      ? supabase.from('episodes_vus').upsert(lot.map((id) => ({ episode_id: id })), { onConflict: 'membre,episode_id', ignoreDuplicates: true })
      : supabase.from('episodes_vus').delete().eq('membre', monId).in('episode_id', lot));
    if (error) throw error;
  }
}

// Un film ou une entrée libre.
export async function marquerOeuvre(id, vu) {
  const { error } = await (vu
    ? supabase.from('oeuvres_vues').upsert({ oeuvre_id: id }, { onConflict: 'membre,oeuvre_id', ignoreDuplicates: true })
    : supabase.from('oeuvres_vues').delete().eq('membre', monId).eq('oeuvre_id', id));
  if (error) throw error;
}

// Ce que l'administratrice a écrit de nouveau sur mes séries favorites, le plus récent d'abord.
export async function mesNouveautes() {
  const { data, error } = await supabase.rpc('mes_nouveautes');
  if (error) throw error;
  return data;
}

// Ce que montre la cloche : les 30 dernières choses dont on a été prévenu.
export async function mesNotifications() {
  const { data, error } = await supabase.rpc('mes_notifications');
  if (error) throw error;
  return data;
}

// Ce dont l'administratrice veut être prévenue (cloche et téléphone).
export async function reglerNotifications({ publications, miens, autres, messages }) {
  const { error } = await supabase.rpc('regler_notifications', { publications, miens, autres, messages });
  if (error) throw error;
}

// Ce qui fait sonner le téléphone, sujet par sujet. La cloche, elle, garde tout.
export async function choisirNotification(quoi, choix) {
  const { error } = await supabase.rpc('choisir_notification', { quoi, choix });
  if (error) throw error;
}

// Rien sur le téléphone jusque-là. « infinity » : sans fin. null : la pause est finie.
export async function mettreEnPause(jusqua) {
  const { error } = await supabase.rpc('mettre_en_pause', { jusqua });
  if (error) throw error;
}

export async function voirNotifications(jusqua) {
  const { error } = await supabase.rpc('voir_notifications', { jusqua });
  if (error) throw error;
}

export async function marquerVu(oeuvreId, jusqua) {
  const { error } = await supabase.rpc('marquer_vu', { oeuvre: oeuvreId, jusqua });
  if (error) throw error;
}

// --- Les publications enregistrées ---

// Parmi ces publications, celles que j'ai enregistrées.
export async function lesquellesEnregistrees(ids) {
  if (!ids.length) return new Set();
  const { data, error } = await supabase.from('enregistrements').select('publication_id')
    .eq('membre', monId).in('publication_id', ids);
  if (error) throw error;
  return new Set(data.map((l) => l.publication_id));
}

export async function enregistrerPublication(id) {
  const { error } = await supabase.from('enregistrements').insert({ publication_id: id });
  if (error && !dejaFait(error)) throw error;
}

export async function retirerEnregistrement(id) {
  const { error } = await supabase.from('enregistrements').delete()
    .eq('membre', monId).eq('publication_id', id);
  if (error) throw error;
}

export function publicationsEnregistrees(membre, combien, avant) {
  return lirePublications(supabase.from('publications')
    .select(POUR_PUBLICATION + ', enregistrements!inner(membre)')
    .eq('enregistrements.membre', membre), combien, avant);
}

// --- Les notifications, envoyées par la petite fonction « notifier » rangée dans Supabase ---

export async function telephoneAbonne(endpoint) {
  const { data, error } = await supabase.from('abonnements').select('endpoint')
    .eq('endpoint', endpoint).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function abonnerTelephone(adresse, cle, secret) {
  const { error } = await supabase.rpc('abonner', { adresse, cle, secret });
  if (error) throw error;
}

export async function desabonnerTelephone(endpoint) {
  const { error } = await supabase.from('abonnements').delete().eq('endpoint', endpoint);
  if (error) throw error;
}

async function notifier(demande) {
  const { data, error } = await supabase.functions.invoke('notifier', { body: demande });
  if (error) throw error;
  return data.envoyees;
}

// Répond true si la notification d'essai est bien partie.
export async function essayerNotification(endpoint) {
  return await notifier({ action: 'essai', endpoint }) > 0;
}

// quoi : 'publication', 'commentaire', 'avant-propos'…, que la personne connectée vient d'écrire.
// C'est la fonction « notifier » qui décide qui prévenir.
// Un échec n'empêche pas de publier : le point dans l'appli reste là.
// « important » : l'administratrice prévient tout le monde, quels que soient les choix de chacun.
export async function prevenir(quoi, id, important = false) {
  try { await notifier({ action: quoi, id, important }); } catch (erreur) {
    console.warn('notifications pas envoyées', erreur && erreur.message);
  }
}

// --- La messagerie ---

// Les derniers échanges privés avec ce membre, du plus ancien au plus récent.
export async function conversation(avec, nombre) {
  const { data, error } = await supabase.rpc('conversation', { avec, nombre });
  if (error) throw error;
  return data;
}

// Pour l'administratrice : tous les membres, avec leurs messages pas encore lus.
export async function mesConversations() {
  const { data, error } = await supabase.rpc('mes_conversations');
  if (error) throw error;
  return data;
}

export async function messagesNonLus() {
  const { data, error } = await supabase.rpc('messages_non_lus');
  if (error) throw error;
  return data;
}

// Tout ce qui est à l'écran : jusqu'à ce message, ce commentaire et cette publication privée.
export async function lireMessages(avec, jusqua, commentaire, publication) {
  const { error } = await supabase.rpc('lire_messages', { avec, jusqua, commentaire, publication });
  if (error) throw error;
}

export async function lireCommentaires(publication, jusqua) {
  const { error } = await supabase.rpc('lire_commentaires', { publication, jusqua });
  if (error) throw error;
}

// Dans la conversation de ce membre, ce que l'autre a lu de moi : [{ sorte, id }].
export async function lusPar(avec) {
  const { data, error } = await supabase.rpc('lus_par', { avec });
  if (error) throw error;
  return data;
}

// « membre » : la conversation. « publicationId » : la publication à laquelle on répond en privé.
// Envoie d'abord les images, dans le rangement privé, le vocal et la vidéo. Donne le numéro du nouveau message.
export async function envoyerMessage(membre, texte, { publicationId = null, images, medias } = {}) {
  return avecFichiers({ images, medias }, monId + '/prive', async (fichiers) => {
    const { data, error } = await supabase.from('messages')
      .insert({ membre, texte, publication_id: publicationId, ...fichiers }).select('id').single();
    if (error) throw error;
    return data.id;
  });
}

export async function modifierMessage(id, texte) {
  const { error } = await supabase.from('messages').update({ texte }).eq('id', id);
  if (error) throw error;
}

export async function supprimerMessage(id, images) {
  const { error } = await supabase.from('messages').delete().eq('id', id);
  if (error) throw error;
  await effacerImages(images);
}
