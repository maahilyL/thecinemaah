// La petite fonction qui parle à TMDB, installée chez Supabase.
// Elle seule connaît la clé TMDB (rangée dans les secrets de Supabase) :
// l'appli ne la voit jamais.
//
// Elle sait faire trois choses :
//   chercher    { texte, langue }    membre : trouver un film ou une série
//   ajouter     { categorie, tmdb_id } administratrice : créer la fiche, ou ouvrir celle qui attend
//                                      membre : la proposer, elle reste en attente
//   rafraichir  { oeuvre_id }        membre : remettre une fiche à jour (une fois par jour au plus)

const BASE = Deno.env.get('SUPABASE_URL');
const CLE_TMDB = Deno.env.get('CLE_TMDB');

// Supabase fournit ses clés à la fonction sous l'un de ces deux noms.
function cleSupabase(ancienNom, nouveauNom) {
  const nouvelles = Deno.env.get(nouveauNom);
  if (nouvelles) {
    try {
      const valeur = Object.values(JSON.parse(nouvelles))[0];
      if (valeur) return valeur;
    } catch { /* on essaie l'autre nom */ }
  }
  return Deno.env.get(ancienNom);
}
const CLE_PUBLIQUE = cleSupabase('SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEYS');
const CLE_SERVEUR = cleSupabase('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEYS');

const ENTETES = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};
const repondre = (contenu, statut = 200) =>
  new Response(JSON.stringify(contenu), { status: statut, headers: ENTETES });

class Refus extends Error {
  constructor(raison, statut) { super(raison); this.statut = statut; }
}

// --- TMDB ---

async function tmdb(chemin, parametres = {}) {
  const adresse = new URL('https://api.themoviedb.org/3/' + chemin);
  for (const [nom, valeur] of Object.entries(parametres)) adresse.searchParams.set(nom, valeur);
  adresse.searchParams.set('api_key', CLE_TMDB);
  let reponse;
  try {
    reponse = await fetch(adresse);
  } catch {
    // Ne pas reprendre le message d'origine : il contiendrait la clé.
    throw new Error('TMDB injoignable');
  }
  if (reponse.status === 404) throw new Refus('introuvable', 404);
  if (!reponse.ok) throw new Error('TMDB a répondu ' + reponse.status);
  return reponse.json();
}

const LANGUES = { fr: 'fr-FR', en: 'en-US' };
const TYPES = { films: 'movie', series: 'tv' };

async function chercher(texte, langue) {
  const page = await tmdb('search/multi', {
    query: texte, language: LANGUES[langue] || LANGUES.fr, include_adult: 'false'
  });
  return page.results
    .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
    .map((r) => ({
      categorie: r.media_type === 'movie' ? 'films' : 'series',
      tmdb_id: r.id,
      titre: r.title || r.name,
      annee: (r.release_date || r.first_air_date || '').slice(0, 4),
      affiche: r.poster_path
    }));
}

// Tout ce qu'il faut pour une fiche, dans les deux langues.
async function lireOeuvre(categorie, id) {
  const type = TYPES[categorie];
  const [fr, en] = await Promise.all(
    Object.values(LANGUES).map((language) => tmdb(`${type}/${id}`, { language })));
  const oeuvre = {
    titre_fr: fr.title || fr.name,
    titre_en: en.title || en.name,
    titre_original: fr.original_title || fr.original_name || null,
    description_fr: fr.overview || null,
    description_en: en.overview || null,
    affiche_fr: fr.poster_path || null,
    affiche_en: en.poster_path || null,
    photo: fr.backdrop_path || null,
    date_sortie: fr.release_date || fr.first_air_date || null,
    statut: fr.status || null
  };

  const episodes = [];
  if (type === 'tv') {
    // La « saison 0 » de TMDB contient les bonus : on ne la prend pas.
    const saisons = fr.seasons.map((s) => s.season_number).filter((n) => n > 0);
    // TMDB accepte 20 saisons par demande.
    for (let i = 0; i < saisons.length; i += 20) {
      const append_to_response = saisons.slice(i, i + 20).map((n) => 'season/' + n).join(',');
      const [lotFr, lotEn] = await Promise.all(
        Object.values(LANGUES).map((language) => tmdb(`tv/${id}`, { language, append_to_response })));
      for (const n of saisons.slice(i, i + 20)) {
        const enAnglais = new Map(
          (lotEn['season/' + n]?.episodes || []).map((e) => [e.episode_number, e]));
        for (const e of lotFr['season/' + n]?.episodes || []) {
          episodes.push({
            saison: n,
            numero: e.episode_number,
            titre_fr: e.name || null,
            titre_en: enAnglais.get(e.episode_number)?.name || null,
            resume_fr: e.overview || null,
            resume_en: enAnglais.get(e.episode_number)?.overview || null,
            date_diffusion: e.air_date || null,
            photo: e.still_path || null
          });
        }
      }
    }
  }
  return { oeuvre, episodes };
}

// --- La base ---

async function base(chemin, { cle = CLE_SERVEUR, jeton, methode = 'GET', corps, preferer } = {}) {
  const entetes = { apikey: cle, 'Content-Type': 'application/json' };
  // Les nouvelles clés (sb_…) ne vont que dans « apikey » ; les anciennes vont aussi ici.
  if (jeton) entetes.Authorization = jeton;
  else if (!cle.startsWith('sb_')) entetes.Authorization = 'Bearer ' + cle;
  if (preferer) entetes.Prefer = preferer;
  const reponse = await fetch(`${BASE}/rest/v1/${chemin}`, {
    method: methode, headers: entetes, body: corps && JSON.stringify(corps)
  });
  const texte = await reponse.text();
  if (!reponse.ok) {
    const erreur = new Error(`base ${reponse.status} : ${texte}`);
    erreur.statutBase = reponse.status;
    throw erreur;
  }
  return texte ? JSON.parse(texte) : null;
}

// Pose une question à la base au nom de la personne connectée.
async function demander(question, jeton, corps = {}) {
  if (!jeton) throw new Refus('non_connecte', 401);
  try {
    return await base('rpc/' + question, { cle: CLE_PUBLIQUE, jeton, methode: 'POST', corps });
  } catch (erreur) {
    if (erreur.statutBase === 401 || erreur.statutBase === 403) throw new Refus('non_connecte', 401);
    throw erreur;
  }
}

async function verifier(question, jeton) {
  if (await demander(question, jeton) !== true) throw new Refus('interdit', 403);
}

// « The Bear » devient « the-bear ».
function enAdresse(titre) {
  return titre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

async function choisirAdresse(oeuvre, categorie, id) {
  const debut = enAdresse(oeuvre.titre_fr) || enAdresse(oeuvre.titre_en) || categorie;
  const annee = (oeuvre.date_sortie || '').slice(0, 4);
  const essais = [debut, annee && `${debut}-${annee}`, `${debut}-${categorie}-${id}`].filter(Boolean);
  const prises = await base(`oeuvres?select=adresse&adresse=in.(${essais.join(',')})`);
  return essais.find((a) => !prises.some((p) => p.adresse === a));
}

async function enregistrerEpisodes(oeuvreId, episodes) {
  if (!episodes.length) return;
  await base('episodes?on_conflict=oeuvre_id,saison,numero', {
    methode: 'POST',
    preferer: 'resolution=merge-duplicates,return=minimal',
    corps: episodes.map((e) => ({ oeuvre_id: oeuvreId, ...e }))
  });
}

// « membre » : le numéro du membre qui propose, vide pour l'administratrice.
async function ajouter(categorie, id, jeton, membre) {
  const [deja] = await base(`oeuvres?select=id,adresse,etat&categorie=eq.${categorie}&tmdb_id=eq.${id}`);
  if (deja) {
    if (deja.etat === 'en_attente') {
      if (membre) await proposer(deja.id, membre);
      else await demander('ouvrir_fiche', jeton, { fiche: deja.id });
    }
    return { adresse: deja.adresse };
  }
  const { oeuvre, episodes } = await lireOeuvre(categorie, id);
  const adresse = await choisirAdresse(oeuvre, categorie, id);
  const [creee] = await base('oeuvres?select=id,adresse', {
    methode: 'POST',
    preferer: 'return=representation',
    corps: { adresse, categorie, tmdb_id: id, ...oeuvre, etat: membre ? 'en_attente' : 'validee' }
  });
  await enregistrerEpisodes(creee.id, episodes);
  if (membre) await proposer(creee.id, membre);
  return { adresse: creee.adresse };
}

// Celui qui propose une fiche peut la voir et y écrire en attendant.
async function proposer(oeuvreId, membre) {
  await base('propositions?on_conflict=oeuvre_id,membre', {
    methode: 'POST', preferer: 'resolution=ignore-duplicates,return=minimal',
    corps: { oeuvre_id: oeuvreId, membre }
  });
}

const UN_JOUR = 24 * 60 * 60 * 1000;

async function rafraichir(oeuvreId) {
  const [fiche] = await base(
    `oeuvres?select=categorie,tmdb_id,origine,mise_a_jour_le&id=eq.${oeuvreId}`);
  if (!fiche || fiche.origine !== 'tmdb') return { change: false };
  if (Date.now() - new Date(fiche.mise_a_jour_le).getTime() < UN_JOUR) return { change: false };
  const { oeuvre, episodes } = await lireOeuvre(fiche.categorie, fiche.tmdb_id);
  // Les épisodes d'abord : si ça échoue, la fiche reste « à remettre à jour ».
  await enregistrerEpisodes(oeuvreId, episodes);
  await base(`oeuvres?id=eq.${oeuvreId}`, {
    methode: 'PATCH', preferer: 'return=minimal',
    corps: { ...oeuvre, mise_a_jour_le: new Date().toISOString() }
  });
  return { change: true };
}

// --- L'entrée ---

const estNumero = (n) => Number.isInteger(n) && n > 0;

export async function traiter(requete) {
  if (requete.method === 'OPTIONS') return new Response(null, { status: 204, headers: ENTETES });
  if (requete.method !== 'POST') return repondre({ erreur: 'methode' }, 405);
  try {
    if (!BASE || !CLE_TMDB || !CLE_PUBLIQUE || !CLE_SERVEUR) throw new Error('réglage manquant');
    const jeton = requete.headers.get('Authorization');
    const demande = await requete.json().catch(() => ({}));

    if (demande.action === 'chercher') {
      await verifier('est_membre', jeton);
      const texte = String(demande.texte || '').trim().slice(0, 200);
      if (!texte) return repondre({ resultats: [] });
      return repondre({ resultats: await chercher(texte, demande.langue) });
    }
    if (demande.action === 'ajouter') {
      await verifier('est_membre', jeton);
      if (!Object.hasOwn(TYPES, demande.categorie) || !estNumero(demande.tmdb_id)) {
        throw new Refus('demande_invalide', 400);
      }
      const membre = await demander('est_administratrice', jeton) === true ? null : await demander('mon_id', jeton);
      return repondre(await ajouter(demande.categorie, demande.tmdb_id, jeton, membre));
    }
    if (demande.action === 'rafraichir') {
      await verifier('est_membre', jeton);
      if (!estNumero(demande.oeuvre_id)) throw new Refus('demande_invalide', 400);
      return repondre(await rafraichir(demande.oeuvre_id));
    }
    throw new Refus('demande_invalide', 400);
  } catch (erreur) {
    if (erreur instanceof Refus) return repondre({ erreur: erreur.message }, erreur.statut);
    console.error(erreur.message);
    return repondre({ erreur: 'probleme' }, 500);
  }
}

Deno.serve(traiter);
