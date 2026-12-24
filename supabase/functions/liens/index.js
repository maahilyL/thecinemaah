// Retrouve la vraie adresse d'une vidéo TikTok ou Instagram à partir du lien
// raccourci que donne le bouton « Copier le lien » du téléphone.
//
//   { lien }   administratrice : répond { lien: la vraie adresse, ou null }
//
// Le navigateur ne peut pas le faire lui-même : ces sites le lui interdisent.

const BASE = Deno.env.get('SUPABASE_URL');

// Même outil que dans les fonctions « tmdb » et « notifier ».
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

const ENTETES = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};
const repondre = (contenu, statut = 200) =>
  new Response(JSON.stringify(contenu), { status: statut, headers: ENTETES });

async function estAdministratrice(jeton) {
  if (!jeton) return false;
  const reponse = await fetch(`${BASE}/rest/v1/rpc/est_administratrice`, {
    method: 'POST', body: '{}',
    headers: { apikey: CLE_PUBLIQUE, Authorization: jeton, 'Content-Type': 'application/json' }
  });
  return reponse.ok && await reponse.json() === true;
}

// Seulement TikTok et Instagram : cette fonction ne doit pas pouvoir visiter autre chose.
const permis = (url) => url.protocol === 'https:' && !url.port
  && /^([a-z0-9-]+\.)?(tiktok|instagram)\.com$/.test(url.hostname);
const estUneVideo = (url) => /\/(video|photo)\/\d+/.test(url.pathname)
  || /^(?!\/share\/)(\/[\w.]+)?\/(p|reel|reels|tv)\/[\w-]+/.test(url.pathname);

export async function suivre(lien) {
  let url;
  try { url = new URL(lien); } catch { return null; }
  for (let i = 0; i < 5; i += 1) {
    if (!permis(url)) return null;
    if (estUneVideo(url)) return url.origin + url.pathname; // sans les mots de suivi publicitaire
    const reponse = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(8000) });
    await reponse.body?.cancel();
    const suite = reponse.headers.get('location');
    if (!suite) return null;
    url = new URL(suite, url);
  }
  return null;
}

export async function traiter(requete) {
  if (requete.method === 'OPTIONS') return new Response(null, { status: 204, headers: ENTETES });
  if (requete.method !== 'POST') return repondre({ erreur: 'methode' }, 405);
  try {
    if (!await estAdministratrice(requete.headers.get('Authorization'))) return repondre({ erreur: 'interdit' }, 403);
    const { lien } = await requete.json().catch(() => ({}));
    if (typeof lien !== 'string' || lien.length > 2000) return repondre({ erreur: 'demande_invalide' }, 400);
    return repondre({ lien: await suivre(lien) });
  } catch (erreur) {
    console.error(erreur.message);
    return repondre({ erreur: 'probleme' }, 500);
  }
}

Deno.serve(traiter);
