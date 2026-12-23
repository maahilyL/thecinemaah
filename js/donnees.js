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
