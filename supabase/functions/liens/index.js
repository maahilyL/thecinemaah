// Ce que le navigateur ne peut pas faire lui-même avec un lien collé dans un texte. Pour les membres :
//
//   { lien }     un lien TikTok ou Instagram raccourci, que donne le bouton « Partager » du téléphone :
//                répond { lien: la vraie adresse, ou null }
//   { apercu }   le lien d'une page : répond { lien, site, titre, image }, et le range dans la table apercus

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
const CLE_SERVEUR = cleSupabase('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEYS');
const CLE_PUBLIQUE = cleSupabase('SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEYS');

const ENTETES = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};
const repondre = (contenu, statut = 200) =>
  new Response(JSON.stringify(contenu), { status: statut, headers: ENTETES });

async function estMembre(jeton) {
  if (!jeton) return false;
  const reponse = await fetch(`${BASE}/rest/v1/rpc/est_membre`, {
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

// --- L'aperçu d'une page ---

const DELAI = 8000;
const POIDS_MAX = 1_000_000; // le titre et l'image sont au début de la page
const IMAGE_MAX = 2 * 1024 * 1024;

const PRIVEE = /^(0|10|127|169\.254|172\.(1[6-9]|2\d|3[01])|192\.168|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])|2(2[4-9]|[34]\d|5[0-5]))\.|^(::|f[cde]|64:ff9b)/i;

// Seulement un vrai site public : jamais une adresse interne.
async function estPublic(url) {
  if (!/^https?:$/.test(url.protocol) || url.port || url.username) return false;
  const nom = url.hostname.toLowerCase();
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]*$/.test(nom) || /\.(local|localhost|internal|lan|home|arpa)$/.test(nom)) return false;
  try {
    const adresses = (await Promise.all(['A', 'AAAA'].map((sorte) => Deno.resolveDns(nom, sorte).catch(() => [])))).flat();
    return !adresses.some((a) => PRIVEE.test(a));
  } catch { return true; } // pas de recherche possible ici : le nom a déjà été vérifié
}

async function visiter(url) {
  for (let i = 0; i < 5; i += 1) {
    if (!await estPublic(url)) return null;
    const reponse = await fetch(url, {
      redirect: 'manual', signal: AbortSignal.timeout(DELAI),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LinkPreview/1.0)', Accept: 'text/html,image/*;q=0.9', 'Accept-Language': 'fr,en;q=0.8' }
    });
    const suite = reponse.status >= 300 && reponse.status < 400 && reponse.headers.get('location');
    if (!suite) return { reponse, url };
    await reponse.body?.cancel();
    url = new URL(suite, url);
  }
  return null;
}

async function lireAuPlus(reponse, poids, complet) {
  const morceaux = [];
  let total = 0;
  for await (const m of reponse.body) {
    morceaux.push(m);
    total += m.length;
    if (total > poids) { if (complet) return null; break; }
  }
  const tout = new Uint8Array(total);
  let ou = 0;
  for (const m of morceaux) { tout.set(m, ou); ou += m.length; }
  return tout;
}

const NOMMES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë', agrave: 'à', acirc: 'â',
  ccedil: 'ç', icirc: 'î', iuml: 'ï', ocirc: 'ô', ugrave: 'ù', ucirc: 'û', uuml: 'ü', ouml: 'ö', auml: 'ä', oelig: 'œ', Eacute: 'É', Egrave: 'È',
  Agrave: 'À', Ccedil: 'Ç', ntilde: 'ñ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', hellip: '…', middot: '·', bull: '•'
};
const enMots = (texte) => texte.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (tout, code) => {
  if (code[0] !== '#') return NOMMES[code] ?? tout;
  const n = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
}).replace(/\s+/g, ' ').trim();

// Le titre, le nom du site et l'image, comme la page les annonce elle-même.
export function lirePage(html, adresse) {
  const annonces = {};
  for (const [balise] of html.matchAll(/<meta\s[^>]*>/gi)) {
    const attribut = (nom) => { const m = balise.match(new RegExp(`\\s${nom}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i')); return m && (m[1] ?? m[2]); };
    const cle = (attribut('property') || attribut('name') || '').toLowerCase();
    const valeur = attribut('content');
    if (cle && valeur && !annonces[cle]) annonces[cle] = enMots(valeur);
  }
  const titre = annonces['og:title'] || annonces['twitter:title'] || enMots(html.match(/<title[^>]*>([^<]*)/i)?.[1] || '');
  let image = null;
  try {
    const annoncee = annonces['og:image:secure_url'] || annonces['og:image'] || annonces['twitter:image'];
    const url = annoncee && new URL(annoncee, adresse);
    if (url && /^https?:$/.test(url.protocol)) { url.protocol = 'https:'; image = url.href.length <= 3000 ? url.href : null; }
  } catch { /* pas d'image */ }
  return { titre: titre.slice(0, 300) || null, site: (annonces['og:site_name'] || '').slice(0, 80) || null, image };
}

// Les adresses des images d'Instagram ne durent que quelques jours : on garde une copie.
async function garderImage(image) {
  const visite = await visiter(new URL(image));
  if (!visite || !visite.reponse.ok || !/^image\/jpeg/.test(visite.reponse.headers.get('content-type') || '')) return null;
  const contenu = await lireAuPlus(visite.reponse, IMAGE_MAX, true);
  if (!contenu) return null;
  const chemin = `apercus/${crypto.randomUUID()}.jpg`;
  const envoi = await fetch(`${BASE}/storage/v1/object/images/${chemin}`, {
    method: 'POST', body: contenu,
    headers: { apikey: CLE_SERVEUR, Authorization: `Bearer ${CLE_SERVEUR}`, 'Content-Type': 'image/jpeg', 'cache-control': 'max-age=31536000' }
  });
  if (!envoi.ok) console.error('rangement', envoi.status);
  return envoi.ok ? chemin : null;
}

const table = (suite, options = {}) => fetch(`${BASE}/rest/v1/apercus${suite}`, {
  ...options, headers: { apikey: CLE_SERVEUR, Authorization: `Bearer ${CLE_SERVEUR}`, 'Content-Type': 'application/json', ...options.headers }
});

async function apercu(lien) {
  const url = new URL(lien);
  const deja = await table(`?lien=eq.${encodeURIComponent(lien)}&select=lien,site,titre,image,quand`);
  const [connu] = deja.ok ? await deja.json() : [];
  if (connu && (connu.titre || Date.now() - Date.parse(connu.quand) < 24 * 60 * 60 * 1000)) return connu;
  let trouve = { titre: null, site: null, image: null };
  try {
    const visite = await visiter(url);
    const sorte = visite?.reponse.headers.get('content-type') || '';
    if (visite?.reponse.ok && /html/.test(sorte)) {
      const octets = await lireAuPlus(visite.reponse, POIDS_MAX);
      const debut = new TextDecoder('latin1').decode(octets.slice(0, 3000));
      const ecriture = (sorte + ' ' + debut).match(/charset\s*=\s*["']?([\w-]+)/i)?.[1] || 'utf-8';
      let html;
      try { html = new TextDecoder(ecriture).decode(octets); } catch { html = new TextDecoder().decode(octets); }
      trouve = lirePage(html, visite.url);
      if (trouve.image && /(^|\.)instagram\.com$/.test(url.hostname)) trouve.image = await garderImage(trouve.image);
    } else await visite?.reponse.body?.cancel();
  } catch (erreur) { console.error('page', url.hostname, erreur.message); }
  const ligne = { lien, ...trouve, quand: new Date().toISOString() };
  const rangement = await table('?on_conflict=lien', { method: 'POST', body: JSON.stringify(ligne), headers: { Prefer: 'resolution=merge-duplicates' } });
  if (!rangement.ok) console.error('table', rangement.status);
  return ligne;
}

export async function traiter(requete) {
  if (requete.method === 'OPTIONS') return new Response(null, { status: 204, headers: ENTETES });
  if (requete.method !== 'POST') return repondre({ erreur: 'methode' }, 405);
  try {
    if (!await estMembre(requete.headers.get('Authorization'))) return repondre({ erreur: 'interdit' }, 403);
    const { lien, apercu: page } = await requete.json().catch(() => ({}));
    if (typeof page === 'string' && page.length <= 2000 && URL.canParse(page)) {
      const { site, titre, image } = await apercu(page);
      return repondre({ lien: page, site, titre, image });
    }
    if (typeof lien !== 'string' || lien.length > 2000) return repondre({ erreur: 'demande_invalide' }, 400);
    return repondre({ lien: await suivre(lien) });
  } catch (erreur) {
    console.error(erreur.message);
    return repondre({ erreur: 'probleme' }, 500);
  }
}

Deno.serve(traiter);
