// Envoie les notifications sur les téléphones, installée chez Supabase.
//
//   { action: 'essai', endpoint }          un membre vérifie que son téléphone reçoit bien
//   { action: 'publication', id }          la personne connectée vient de publier
//   { action: 'commentaire', id }          la personne connectée vient de commenter
//   { action: 'avant-propos', id }         l'administratrice vient d'écrire l'avant-propos de cette fiche
//   { action: 'message', id }              la personne connectée vient d'envoyer un message privé
//
// La notification dit où on a écrit, jamais quoi (contre les spoilers).
//
// Une publication privée ne concerne que son auteur et l'administratrice.
//
// Quand l'administratrice écrit, sont prévenus les membres qui ont mis la série en
// favori ; pour une nouvelle publication de la Waatchlist, tous ceux qui ont activé
// les notifications.
// Quand un membre écrit, l'administratrice est prévenue, selon ses choix (réglages).

import webpush from 'npm:web-push@3.6.7';

const BASE = Deno.env.get('SUPABASE_URL');
const VAPID_PUBLIQUE = Deno.env.get('VAPID_PUBLIQUE');
const VAPID_PRIVEE = Deno.env.get('VAPID_PRIVEE');
const SITE = 'https://thisiscinemaah.com/';

// Mêmes outils que dans la fonction « tmdb ».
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

async function base(chemin, { cle = CLE_SERVEUR, jeton, methode = 'GET', corps } = {}) {
  const entetes = { apikey: cle, 'Content-Type': 'application/json' };
  if (jeton) entetes.Authorization = jeton;
  else if (!cle.startsWith('sb_')) entetes.Authorization = 'Bearer ' + cle;
  const reponse = await fetch(`${BASE}/rest/v1/${chemin}`, {
    method: methode, headers: entetes, body: corps && JSON.stringify(corps)
  });
  const texte = await reponse.text();
  if (!reponse.ok) {
    if (jeton && (reponse.status === 401 || reponse.status === 403)) throw new Refus('non_connecte', 401);
    throw new Error(`base ${reponse.status} : ${texte}`);
  }
  return texte ? JSON.parse(texte) : null;
}

// Le numéro de la personne connectée, demandé à la base en son nom.
async function quiEstCe(jeton) {
  if (!jeton) throw new Refus('non_connecte', 401);
  const id = await base('rpc/mon_id', { cle: CLE_PUBLIQUE, jeton, methode: 'POST', corps: {} });
  if (!id) throw new Refus('interdit', 403);
  return id;
}

const TEXTES = {
  fr: {
    essai: ['The Cinemaah', 'Les notifications sont activées.'],
    titre: (nom, oeuvre) => `${nom} a écrit sur ${oeuvre}`,
    episode: (s, n) => `Saison ${s}, épisode ${n}`,
    watchlist: (nom) => `${nom} a publié dans la Waatchlist`,
    avant_propos: 'Avant-propos',
    general: 'Touche pour lire.',
    sondage: 'Sondage',
    publication: (nom) => `${nom} a publié`,
    recommandation: (nom) => `${nom} recommande`,
    a_valider: (nom) => `${nom} attend ta validation`,
    prive: (nom) => `${nom} t'a écrit en privé`,
    reponse: (nom) => `${nom} t'a répondu en privé`,
    commentaire_mien: (nom) => `${nom} a commenté ta publication`,
    commentaire: (nom) => `${nom} a commenté une publication`,
    mention: (nom) => `${nom} a mentionné ton nom`
  },
  en: {
    essai: ['The Cinemaah', 'Notifications are on.'],
    titre: (nom, oeuvre) => `${nom} wrote about ${oeuvre}`,
    episode: (s, n) => `Season ${s}, episode ${n}`,
    watchlist: (nom) => `${nom} posted in the Waatchlist`,
    sondage: 'Poll',
    avant_propos: 'Foreword',
    general: 'Tap to read.',
    publication: (nom) => `${nom} posted`,
    recommandation: (nom) => `${nom} recommends`,
    a_valider: (nom) => `${nom} is waiting for your approval`,
    prive: (nom) => `${nom} wrote to you privately`,
    reponse: (nom) => `${nom} replied to you privately`,
    commentaire_mien: (nom) => `${nom} commented on your post`,
    commentaire: (nom) => `${nom} commented on a post`,
    mention: (nom) => `${nom} mentioned you`
  }
};
const langueDe = (membre) => (membre && membre.langue === 'en' ? 'en' : 'fr');

async function envoyer(abonnement, message) {
  const demande = webpush.generateRequestDetails(
    { endpoint: abonnement.endpoint, keys: { p256dh: abonnement.p256dh, auth: abonnement.auth } },
    JSON.stringify(message),
    {
      vapidDetails: { subject: SITE, publicKey: VAPID_PUBLIQUE, privateKey: VAPID_PRIVEE },
      TTL: 24 * 60 * 60
    }
  );
  const { 'Content-Length': _, ...entetes } = demande.headers;
  const reponse = await fetch(demande.endpoint, {
    method: 'POST', headers: entetes, body: demande.body, signal: AbortSignal.timeout(15000)
  });
  if (reponse.status === 404 || reponse.status === 410) {
    // Le téléphone n'accepte plus les notifications : on l'oublie.
    await base('abonnements?endpoint=eq.' + encodeURIComponent(abonnement.endpoint), { methode: 'DELETE' });
    return false;
  }
  if (!reponse.ok) {
    console.error('envoi refusé', new URL(demande.endpoint).host, reponse.status, (await reponse.text()).slice(0, 200));
    return false;
  }
  return true;
}

async function essai(moi, endpoint) {
  const [abonnement] = await base(
    `abonnements?select=endpoint,p256dh,auth&membre=eq.${moi}&endpoint=eq.${encodeURIComponent(endpoint)}`);
  if (!abonnement) throw new Refus('introuvable', 404);
  const [membre] = await base(`membres?select=langue&id=eq.${moi}`);
  const [titre, texte] = TEXTES[langueDe(membre)].essai;
  return { envoyees: await envoyer(abonnement, { titre, texte, adresse: '#/notifications' }) ? 1 : 0 };
}

// « important » : l'administratrice passe outre les choix de chacun pour ce post.
async function prevenir(moi, quoi, id, important) {
  const [auteur] = await base(`membres?select=role,pseudo&id=eq.${moi}`);
  if (!auteur) throw new Refus('interdit', 403);
  if (quoi === 'message') return prevenirDuMessage(moi, auteur, id);
  if (quoi === 'validation') return prevenirDeLaValidation(auteur, id);
  if (quoi === 'avant-propos' || quoi === 'annonce') return prevenirDeLaFiche(moi, auteur, quoi, id);

  let publicationId = id;
  let mentions = null;
  if (quoi === 'commentaire') {
    const [c] = await base(`commentaires?select=publication_id,auteur,cree_le,mentions&id=eq.${id}`);
    verifierRecent(c, moi, c && c.cree_le);
    publicationId = c.publication_id;
    mentions = c.mentions;
  }
  const [p] = await base(`publications?select=id,auteur,creee_le,oeuvre_id,titre,en_attente,recommandation,prive,masque,mentions,blocs,choix,`
    + `oeuvres(titre_fr,titre_en,commentaires_masques),episodes(saison,numero,commentaires_masques)&id=eq.${publicationId}`);
  if (quoi === 'publication') verifierRecent(p, moi, p && p.creee_le);
  if (p && p.prive && quoi === 'commentaire' && auteur.role === 'administratrice') return prevenirDeLaReponse(auteur, p);
  // Sur une fiche en attente, l'administratrice a déjà été prévenue de la publication.
  if (!p || (p.en_attente && (quoi === 'commentaire' || auteur.role === 'administratrice'))) return { envoyees: 0 };
  return prevenirDeLEcrit(moi, auteur, p, quoi, mentions || p.mentions, important);
}

// L'administratrice vient de valider le post d'un membre : ceux qu'il mentionne peuvent enfin le lire.
async function prevenirDeLaValidation(auteur, id) {
  if (auteur.role !== 'administratrice') throw new Refus('interdit', 403);
  const [p] = await base('publications?select=id,oeuvre_id,titre,blocs,choix,en_attente,prive,masque,mentions,validee_le,auteur:membres!publications_auteur_fkey(id,pseudo),'
    + `oeuvres(titre_fr,titre_en,commentaires_masques),episodes(saison,numero,commentaires_masques)&id=eq.${id}`);
  if (!p || !p.auteur || p.en_attente || p.prive || estMasque(p)) return { envoyees: 0 };
  if (Date.now() - new Date(p.validee_le || 0).getTime() > 10 * 60 * 1000) throw new Refus('trop_ancien', 400);
  const mentionnes = p.mentions.filter((m) => m !== p.auteur.id);
  if (!mentionnes.length) return { envoyees: 0 };
  const membres = await base(`membres?select=id&role=eq.membre&notif_mentions=eq.tous&id=in.(${mentionnes.join(',')})`);
  return envoyerATous(await telephonesDe(membres.map((m) => m.id)), (mots, langue) => ({
    titre: mots.mention(p.auteur.pseudo), texte: ouEstCe(p, mots, langue), adresse: '#/publication/' + p.id
  }));
}

// La messagerie : le membre à qui elle écrit, ou l'administratrice, si elle veut être prévenue.
async function prevenirDuMessage(moi, auteur, id) {
  const [m] = await base(`messages?select=membre,auteur,cree_le&id=eq.${id}`);
  verifierRecent(m, moi, m && m.cree_le);
  const versMembre = auteur.role === 'administratrice';
  const destinataires = versMembre ? [m.membre]
    : (await base('membres?select=id&role=eq.administratrice&notif_messages=is.true')).map((e) => e.id);
  if (!destinataires.length) return { envoyees: 0 };
  const abonnements = await base(
    `abonnements?select=endpoint,p256dh,auth,membre&membre=in.(${destinataires.join(',')})`);
  return envoyerATous(abonnements, (mots) => ({
    titre: mots.prive(auteur.pseudo), texte: mots.general, adresse: '#/messages/' + m.membre
  }));
}

// L'administratrice a répondu à une publication privée : son auteur est toujours prévenu.
async function prevenirDeLaReponse(auteur, p) {
  if (!p.auteur) return { envoyees: 0 }; // un ancien membre
  const abonnements = await base(`abonnements?select=endpoint,p256dh,auth,membre&membre=eq.${p.auteur}`);
  return envoyerATous(abonnements, (mots, langue) => ({
    titre: mots.reponse(auteur.pseudo), texte: ouEstCe(p, mots, langue), adresse: '#/publication/' + p.id
  }));
}

// « The Bear · Saison 1, épisode 3 »
const ouEstCe = (p, mots, langue) =>
  (p.oeuvres ? [p.oeuvres['titre_' + langue], p.episodes && mots.episode(p.episodes.saison, p.episodes.numero)]
    : p.blocs ? ['Waatchlist', p.titre] : [p.choix ? mots.sondage : 'Chit chat']).filter(Boolean).join(' · ');

// Les membres qui veulent être prévenus. « choix » : la colonne où c'est réglé. Ils veulent tout,
// ou seulement les fiches qu'ils ont en favori.
async function quiVeut(choix, oeuvreId) {
  const membres = await base(`membres?select=id,choix:${choix}&role=eq.membre&${choix}=neq.non`);
  const favoris = membres.some((m) => m.choix === 'favoris')
    ? new Set((await base(`favoris?select=membre&oeuvre_id=eq.${oeuvreId}`)).map((f) => f.membre)) : new Set();
  return membres.filter((m) => m.choix === 'tous' || favoris.has(m.id)).map((m) => m.id);
}

const telephonesDe = (membres) => (membres.length
  ? base(`abonnements?select=endpoint,p256dh,auth,membre&membre=in.(${membres.join(',')})`) : []);

// Un avant-propos, ou une news : elle ne contient jamais de spoiler, on la montre.
async function prevenirDeLaFiche(moi, auteur, quoi, id) {
  const news = quoi === 'annonce';
  const champ = news ? 'annonce' : 'avant_propos';
  if (auteur.role !== 'administratrice') throw new Refus('interdit', 403);
  const [o] = await base(`oeuvres?select=adresse,etat,titre_fr,titre_en,annonce,auteur:${champ}_de,le:${champ}_le&id=eq.${id}`);
  verifierRecent(o, moi, o && o.le);
  if (o.etat !== 'validee') return { envoyees: 0 };
  return envoyerATous(await telephonesDe(await quiVeut(news ? 'notif_news' : 'notif_maah_posts', id)), (mots, langue) => ({
    titre: mots.titre(auteur.pseudo, o['titre_' + langue]), texte: news ? abrege(o.annonce) : mots.avant_propos, adresse: '#/oeuvre/' + o.adresse
  }));
}

const abrege = (texte) => (texte.length > 200 ? texte.slice(0, 199) + '…' : texte);

// C'est masqué : personne ne pourrait lire.
const estMasque = (p) => Boolean(p.masque || p.oeuvres?.commentaires_masques || p.episodes?.commentaires_masques);

// « tous », « les plus importants » (ses favoris, ou l'administratrice), « jamais ».
const veut = (choix, important) => choix === 'tous' || (choix !== 'non' && important);

// Pourquoi le téléphone de cette personne sonne, ou rien. Une seule raison, la plus personnelle.
function raison(m, { elle, p, publiee, mentions, favoris, important }) {
  const mentionnee = mentions.includes(m.id) && !p.prive && !p.en_attente;
  if (m.role === 'administratrice') {
    if (mentionnee && m.notif_mentions !== 'non') return 'mention';
    if (publiee) return m.notif_publications && (p.en_attente ? 'a_valider' : p.prive ? 'prive' : p.recommandation ? 'recommandation' : 'publication');
    if (p.auteur === m.id) return m.notif_commentaires_miens && 'commentaire_mien';
    return m.notif_commentaires_autres && (p.prive ? 'prive' : 'commentaire');
  }
  if (p.en_attente || p.prive || estMasque(p)) return null;
  if (mentionnee && veut(m.notif_mentions, elle)) return 'mention';
  if (p.auteur === m.id) return veut(m.notif_reponses, elle) && 'commentaire_mien';
  if (!elle) return null;
  if (p.blocs) return publiee && (important || veut(m.notif_waatchlist, favoris.has(m.id))) && 'watchlist';
  return (important || veut(publiee ? m.notif_maah_posts : m.notif_maah_commentaires, favoris.has(m.id))) && (p.oeuvres ? 'titre' : publiee ? 'publication' : 'commentaire');
}

// Les fiches dont parle ce texte : la sienne, ou celles des titres et des fiches d'une publication de la Waatchlist.
const fichesDe = (p) => (p.oeuvre_id ? [p.oeuvre_id]
  : (p.blocs || []).flatMap((b) => [...(b.titres || []), b]).map((x) => x.oeuvre_id).filter(estNumero));

async function prevenirDeLEcrit(moi, auteur, p, quoi, mentions, important) {
  const fiches = fichesDe(p);
  const [membres, favoris] = await Promise.all([
    base('membres?select=id,role,notif_publications,notif_commentaires_miens,notif_commentaires_autres,'
      + `notif_maah_posts,notif_maah_commentaires,notif_waatchlist,notif_reponses,notif_mentions&id=neq.${moi}`),
    fiches.length ? base(`favoris?select=membre&oeuvre_id=in.(${fiches.join(',')})`) : []
  ]);
  const ecrit = {
    elle: auteur.role === 'administratrice', p, publiee: quoi === 'publication', mentions,
    favoris: new Set(favoris.map((f) => f.membre)), important: important && quoi === 'publication'
  };
  const gestes = new Map(membres.map((m) => [m.id, raison(m, ecrit)]).filter(([, geste]) => geste));
  return envoyerATous(await telephonesDe([...gestes.keys()]), (mots, langue, membre) => {
    const geste = gestes.get(membre);
    return {
      titre: geste === 'titre' ? mots.titre(auteur.pseudo, p.oeuvres['titre_' + langue]) : mots[geste](auteur.pseudo),
      texte: geste === 'watchlist' ? p.titre || mots.general
        : geste === 'titre' ? (p.episodes ? mots.episode(p.episodes.saison, p.episodes.numero) : mots.general)
          : ouEstCe(p, mots, langue),
      adresse: p.en_attente ? '#/a-valider' : '#/publication/' + p.id
    };
  });
}

// Chacun reçoit le message dans sa langue.
async function envoyerATous(abonnements, message) {
  if (!abonnements.length) return { envoyees: 0 };
  const membres = await base(
    `membres?select=id,langue,notif_pause&id=in.(${[...new Set(abonnements.map((a) => a.membre))].join(',')})`);
  // « infinity » : en pause jusqu'à ce que la personne l'enlève.
  const enPause = (m) => m.notif_pause === 'infinity' || new Date(m.notif_pause || 0) > new Date();
  const langues = new Map(membres.filter((m) => !enPause(m)).map((m) => [m.id, langueDe(m)]));
  const resultats = await Promise.allSettled(abonnements.filter((a) => langues.has(a.membre)).map((a) => {
    const langue = langues.get(a.membre);
    return envoyer(a, message(TEXTES[langue], langue, a.membre));
  }));
  return { envoyees: resultats.filter((r) => r.status === 'fulfilled' && r.value).length };
}

// Seulement ce que la personne vient d'écrire elle-même, pour ne pas prévenir deux fois plus tard.
function verifierRecent(element, moi, date) {
  if (!element || element.auteur !== moi) throw new Refus('introuvable', 404);
  if (Date.now() - new Date(date).getTime() > 10 * 60 * 1000) throw new Refus('trop_ancien', 400);
}

const estNumero = (n) => Number.isInteger(n) && n > 0;

export async function traiter(requete) {
  if (requete.method === 'OPTIONS') return new Response(null, { status: 204, headers: ENTETES });
  if (requete.method !== 'POST') return repondre({ erreur: 'methode' }, 405);
  try {
    if (!BASE || !VAPID_PUBLIQUE || !VAPID_PRIVEE || !CLE_PUBLIQUE || !CLE_SERVEUR) throw new Error('réglage manquant');
    const moi = await quiEstCe(requete.headers.get('Authorization'));
    const demande = await requete.json().catch(() => ({}));
    if (demande.action === 'essai' && typeof demande.endpoint === 'string') {
      return repondre(await essai(moi, demande.endpoint));
    }
    if (['publication', 'commentaire', 'validation', 'avant-propos', 'annonce', 'message'].includes(demande.action) && estNumero(demande.id)) {
      return repondre(await prevenir(moi, demande.action, demande.id, demande.important === true));
    }
    throw new Refus('demande_invalide', 400);
  } catch (erreur) {
    if (erreur instanceof Refus) return repondre({ erreur: erreur.message }, erreur.statut);
    console.error(erreur.message);
    return repondre({ erreur: 'probleme' }, 500);
  }
}

Deno.serve(traiter);
