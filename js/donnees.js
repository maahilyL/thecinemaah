// Tout ce qui parle à Supabase est rangé ici (règle 2 de CLAUDE.md).
// Les autres fichiers ne font qu'afficher : ce fichier pourra être repris
// tel quel dans une future appli mobile.
//
// La clé ci-dessous est la clé PUBLIQUE du projet : elle est faite pour être
// dans le code. Ce sont les règles de sécurité de la base qui protègent les données.

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const ADRESSE_SUPABASE = 'https://ccqsdmhfeszypmfjipmg.supabase.co';
const CLE_PUBLIQUE = 'sb_publishable_DXNoWyQ6WrogxkYJVWGy_A_bfJ6Sut8';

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

// La connexion en cours, ou null si personne n'est connecté.
export async function connexionActuelle() {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

// La fiche de la personne connectée dans la table des membres
// (rôle, pseudo, langue), ou null si elle n'y est plus.
export async function maFiche() {
  const session = await connexionActuelle();
  if (!session) return null;
  const { data, error } = await supabase
    .from('membres')
    .select('email, role, pseudo, langue')
    .eq('email', session.user.email.toLowerCase())
    .maybeSingle();
  if (error) throw error;
  return data;
}

// Enregistre la langue choisie ('fr' ou 'en') pour la personne connectée.
export async function enregistrerLangue(langue) {
  const { error } = await supabase.rpc('choisir_langue', { nouvelle: langue });
  if (error) throw error;
}

export async function seDeconnecter() {
  await supabase.auth.signOut();
}

// --- Les rubriques et les fiches ---

export async function lesCategories() {
  const { data, error } = await supabase
    .from('categories').select('cle, nom_fr, nom_en').order('ordre');
  if (error) throw error;
  return data;
}

const POUR_LISTE = 'adresse, categorie, titre_fr, titre_en, affiche_fr, affiche_en, date_sortie';

// Les fiches d'une rubrique, la dernière ajoutée en premier.
export async function fichesDeCategorie(categorie) {
  const { data, error } = await supabase
    .from('oeuvres').select(POUR_LISTE)
    .eq('categorie', categorie).order('creee_le', { ascending: false });
  if (error) throw error;
  return data;
}

// Les fiches du salon dont le titre contient ce texte, en français ou en anglais.
export async function chercherFiches(texte) {
  // Ces signes ont un sens spécial pour la base : on les remplace par « n'importe quoi ».
  const motif = '%' + texte.replace(/[%_\\,()"*.:]/g, '_') + '%';
  const { data, error } = await supabase
    .from('oeuvres').select(POUR_LISTE)
    .or(`titre_fr.ilike."${motif}",titre_en.ilike."${motif}",titre_original.ilike."${motif}"`)
    .order('titre_fr').limit(30);
  if (error) throw error;
  return data;
}

// Une fiche complète, ou null si elle n'existe pas.
export async function uneFiche(adresse) {
  const { data, error } = await supabase
    .from('oeuvres').select('*').eq('adresse', adresse).maybeSingle();
  if (error) throw error;
  return data;
}

// Tous les épisodes d'une série, dans l'ordre. La base en donne 1000 à la fois au plus.
export async function lesEpisodes(oeuvreId) {
  const tous = [];
  for (;;) {
    const { data, error } = await supabase
      .from('episodes').select('saison, numero, titre_fr, titre_en, date_diffusion')
      .eq('oeuvre_id', oeuvreId).order('saison').order('numero')
      .range(tous.length, tous.length + 999);
    if (error) throw error;
    tous.push(...data);
    if (data.length < 1000) return tous;
  }
}

// Un seul épisode, avec son résumé, ou null s'il n'existe pas.
export async function unEpisode(oeuvreId, saison, numero) {
  const { data, error } = await supabase
    .from('episodes')
    .select('saison, numero, titre_fr, titre_en, resume_fr, resume_en, date_diffusion')
    .eq('oeuvre_id', oeuvreId).eq('saison', saison).eq('numero', numero).maybeSingle();
  if (error) throw error;
  return data;
}

export async function retirerFiche(id) {
  const { error } = await supabase.from('oeuvres').delete().eq('id', id);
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
export async function ajouterFiche(categorie, tmdbId) {
  return (await demanderATmdb({ action: 'ajouter', categorie, tmdb_id: tmdbId })).adresse;
}

// Demande une mise à jour de la fiche. Répond true si quelque chose a pu changer.
export async function rafraichirFiche(id) {
  return (await demanderATmdb({ action: 'rafraichir', oeuvre_id: id })).change;
}
