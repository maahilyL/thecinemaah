// Les blocs d'une publication de la Watchlist : comment les lire et les montrer.
//   texte, carrousel (des titres qu'on fait défiler), fiche (un film, une série ou un épisode), extrait, images, video
// L'écran pour les composer est dans watchlist.js.

import { lesFiches, fichesMontrees, lesquellesFavorites, ajouterFavori, retirerFavori } from './memoire.js';
import { t } from './textes.js';
import { sur, selonLangue, affiche, repere, connaitre } from './commun.js';
import { nomNature } from './nature.js';
import { avecMentions } from './mentions.js';

// --- Les images ---

// La taille de l'image est dans le nom du fichier.
const formatDe = (chemin) => {
  const [, l, h] = chemin.match(/-(\d+)x(\d+)\.jpg$/) || [];
  return l ? ` style="--format: ${l} / ${h}"` : '';
};

export function lesImages(chemins, adresses) {
  const visibles = chemins.filter((c) => adresses.has(c));
  if (!visibles.length) return '';
  return `<div class="images images-${visibles.length}">${visibles.map((c) =>
    `<img src="${sur(adresses.get(c))}" alt="${t('imageJointe')}" loading="lazy"${formatDe(c)}>`).join('')}</div>`;
}

export const imagesDesBlocs = (blocs) => blocs.flatMap((b) => {
  if (b.type === 'images') return b.images;
  if (b.type === 'carrousel') return b.titres.map((x) => x.image).filter(Boolean);
  return [];
});

// Toutes les images d'une publication, qu'elle soit faite de blocs ou non.
export const imagesDe = (p) => (p.blocs ? imagesDesBlocs(p.blocs) : p.images);

// Un brouillon de la Watchlist est gardé sous forme de texte. Vide ou illisible : null.
export function lireBrouillonDeBlocs(texte) {
  try {
    const lu = JSON.parse(texte);
    return lu && Array.isArray(lu.blocs) ? lu : null;
  } catch { return null; }
}

// --- Les vidéos ---

const NOMS = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram' };

// Reconnaît un lien. Répond null si ce n'est pas un lien, sinon :
//   { lien, nom, service, lecteur }   lecteur : l'adresse de la vidéo à montrer dans l'appli
//   { lien, nom, aRetrouver: true }   un lien raccourci, à retrouver par la fonction « liens »
//   { lien, nom }                     un autre site : un simple lien
export function lireLien(texte) {
  let url;
  try { url = new URL(/^https?:\/\//i.test(texte.trim()) ? texte.trim() : 'https://' + texte.trim()); } catch { return null; }
  if (!/^https?:$/.test(url.protocol) || !url.hostname.includes('.') || /\s/.test(texte.trim())) return null;
  const site = url.hostname.replace(/^(www|m|music)\./, '');
  const trouve = (service, lecteur, debout) =>
    ({ lien: url.href, nom: NOMS[service], service, lecteur, debout });

  if (site === 'youtu.be' || site === 'youtube.com' || site === 'youtube-nocookie.com') {
    const id = (site === 'youtu.be' ? url.pathname.slice(1) : null)
      || url.searchParams.get('v')
      || url.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1] || '';
    if (/^[\w-]{11}$/.test(id)) {
      return trouve('youtube', `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0`,
        url.pathname.startsWith('/shorts/'));
    }
  }
  if (site === 'tiktok.com') {
    const id = url.pathname.match(/\/(?:video|photo)\/(\d+)/)?.[1] || url.pathname.match(/^\/v\/(\d+)/)?.[1];
    if (id) return trouve('tiktok', `https://www.tiktok.com/player/v1/${id}?rel=0`, true);
  }
  if (site === 'instagram.com') {
    const [, sorte, code] = url.pathname.match(/^(?!\/share\/)(?:\/[\w.]+)?\/(p|reel|reels|tv)\/([\w-]+)/) || [];
    if (code) return trouve('instagram', `https://www.instagram.com/${sorte === 'reels' ? 'reel' : sorte}/${code}/embed/`);
  }
  const raccourci = /^v[mt]\.tiktok\.com$/.test(site) || (site === 'tiktok.com' && url.pathname.startsWith('/t/'))
    || (site === 'instagram.com' && url.pathname.startsWith('/share/'));
  return { lien: url.href, nom: raccourci ? NOMS[site.includes('tiktok') ? 'tiktok' : 'instagram'] : site, aRetrouver: raccourci };
}

export function lecteurVideo(texte) {
  const v = lireLien(texte);
  if (!v) return '';
  const ouvrir = `<a class="retour" href="${sur(v.lien)}" target="_blank" rel="noopener">${t('ouvrirSur')} ${sur(v.nom)}</a>`;
  if (!v.lecteur) return `<p>${ouvrir}</p>`;
  return `<div class="video video-${v.service}${v.debout ? ' video-debout' : ''}">
      <iframe src="${sur(v.lecteur)}" title="${t('blocVideo')} ${v.nom}" loading="lazy" allowfullscreen
              referrerpolicy="strict-origin-when-cross-origin"
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"></iframe>
    </div>
    <p>${ouvrir}</p>`;
}

// Instagram dit lui-même quelle hauteur il lui faut.
window.addEventListener('message', (e) => {
  if (e.origin !== 'https://www.instagram.com') return;
  let message = e.data;
  try { if (typeof message === 'string') message = JSON.parse(message); } catch { return; }
  const hauteur = Number(message?.type === 'MEASURE' && message.details?.height);
  if (!(hauteur > 0)) return;
  for (const cadre of document.querySelectorAll('.video-instagram iframe')) {
    if (cadre.contentWindow === e.source) cadre.style.height = `${Math.min(hauteur, 2000)}px`;
  }
});

// --- Les fiches vers lesquelles les titres renvoient ---

const fiches = new Map();
const favorites = new Set();

const numerosDesFiches = (liste) => [...new Set(liste.flatMap((p) => p.blocs || [])
  .filter((b) => b.type === 'carrousel').flatMap((b) => b.titres).map((x) => x.oeuvre_id).filter(Boolean))];

// Les fiches montrées en entier, et leurs épisodes : numéro → la fiche, avec son résumé.
const montrees = new Map();
const episodes = new Map();

// À appeler avant de dessiner. « avecFavoris » : pour montrer aussi les boutons de favoris.
export async function chargerFiches(publications, avecFavoris) {
  const ids = numerosDesFiches(publications);
  const blocs = publications.flatMap((p) => p.blocs || []).filter((b) => b.type === 'fiche');
  const entieres = [...new Set(blocs.map((b) => b.oeuvre_id))];
  const lesEpisodes = [...new Set(blocs.map((b) => b.episode_id).filter(Boolean))];
  const aFavoris = [...new Set([...ids, ...blocs.filter((b) => !b.episode_id).map((b) => b.oeuvre_id)])];
  if (!ids.length && !entieres.length) return;
  const [trouvees, deBlocs, miennes] = await Promise.all([
    ids.length ? lesFiches(ids) : [], entieres.length ? fichesMontrees(entieres, lesEpisodes) : null,
    avecFavoris && aFavoris.length ? lesquellesFavorites(aFavoris) : null
  ]);
  // Une fiche retirée depuis : son titre reste dans la publication, sans lien.
  ids.forEach((id) => fiches.delete(id));
  trouvees.forEach((f) => fiches.set(f.id, f));
  entieres.forEach((id) => montrees.delete(id));
  lesEpisodes.forEach((id) => episodes.delete(id));
  deBlocs?.oeuvres.forEach((f) => montrees.set(f.id, f));
  deBlocs?.episodes.forEach((e) => episodes.set(e.id, e));
  connaitre([...trouvees, ...(deBlocs?.oeuvres || [])]);
  if (miennes) aFavoris.forEach((id) => (miennes.has(id) ? favorites.add(id) : favorites.delete(id)));
}

export const ficheMontree = (id) => montrees.get(id);

const deTmdb = (chemin, taille) => chemin && `https://image.tmdb.org/t/p/${taille}${chemin}`;

// La photo de l'épisode, sinon celle de l'œuvre, sinon son affiche.
export function imageDeBlocFiche(b) {
  const fiche = montrees.get(b.oeuvre_id);
  const photo = (b.episode_id && episodes.get(b.episode_id)?.photo) || b.photo || fiche?.photo;
  return deTmdb(photo, 'w780') || fiche?.image_url || deTmdb(selonLangue(fiche || b, 'affiche'), 'w780');
}

// Une fiche dans la publication : sa photo, son titre, son résumé s'il n'est pas caché. La toucher ouvre sa page.
function uneFicheMontree(b, avecFavoris) {
  const fiche = montrees.get(b.oeuvre_id);
  const episode = b.episode_id && episodes.get(b.episode_id);
  const image = imageDeBlocFiche(b);
  const oeuvre = selonLangue(fiche || b, 'titre');
  const quoi = episode || fiche;
  const resume = quoi && !quoi.resume_cache && selonLangue(quoi, episode ? 'resume' : 'description');
  const titre = b.episode_id ? (episode && selonLangue(episode, 'titre')) || `${t('episode')} ${b.numero}` : oeuvre;
  const dessus = b.episode_id ? `${oeuvre} · ${repere(b.saison, b.numero)}`
    : fiche ? [nomNature(fiche.genre), (fiche.date_sortie || '').slice(0, 4)].filter(Boolean).join(' · ') : '';
  const contenu = `${image ? `<img src="${sur(image)}" alt="" loading="lazy">` : ''}
    ${dessus ? `<span class="fiche-montree-dessus">${sur(dessus)}</span>` : ''}
    <strong>${sur(titre)}</strong>
    ${resume ? `<span class="fiche-montree-resume">${sur(resume)}</span>` : ''}`;
  if (!fiche) return `<div class="fiche-montree">${contenu}</div>`;
  const suite = episode ? `/saison-${episode.saison}/episode-${episode.numero}` : '';
  return `<a class="fiche-montree" href="#/oeuvre/${sur(fiche.adresse)}${suite}">${contenu}</a>
    ${avecFavoris && !b.episode_id ? boutonFavori(fiche.id) : ''}`;
}

const boutonFavori = (id) => `<button type="button" class="bouton-favori" data-favori="${id}"
  aria-pressed="${favorites.has(id)}">${t(favorites.has(id) ? 'dansMesFavoris' : 'ajouterFavoris')}</button>`;

// Le bouton change sous le doigt ; en cas de panne, il revient comme avant.
const enRoute = new Set();
export async function basculerFavori(bouton) {
  const id = Number(bouton.dataset.favori);
  if (enRoute.has(id)) return;
  enRoute.add(id);
  const avant = favorites.has(id);
  const mettre = (oui) => {
    favorites[oui ? 'add' : 'delete'](id);
    // Le même titre peut être dans deux carrousels de la publication.
    document.querySelectorAll(`[data-favori="${id}"]`).forEach((b) => { b.outerHTML = boutonFavori(id); });
  };
  mettre(!avant);
  try { await (avant ? retirerFavori : ajouterFavori)(id); } catch (erreur) {
    console.warn('favori', erreur && erreur.message);
    mettre(avant);
    alert(t('petitProbleme'));
  }
  enRoute.delete(id);
}

function unTitre(x, adresses, avecFavoris) {
  const fiche = x.oeuvre_id && fiches.get(x.oeuvre_id);
  const source = fiche || x;
  const titre = selonLangue(source, 'titre');
  const vue = x.image && adresses.has(x.image)
    ? `<img class="affiche" src="${sur(adresses.get(x.image))}" alt="" loading="lazy">`
    : affiche(selonLangue(source, 'affiche'), titre);
  const contenu = `${vue}<span class="grille-titre">${sur(titre)}</span>
    ${x.annee ? `<span class="discret">${sur(x.annee)}</span>` : ''}`;
  if (!fiche) return `<li>${contenu}</li>`;
  return `<li><a href="#/oeuvre/${sur(fiche.adresse)}">${contenu}</a>
    ${avecFavoris ? boutonFavori(fiche.id) : ''}</li>`;
}

// --- Montrer les blocs ---

const AVEC_MEDIAS = ['images', 'carrousel', 'fiche'];
const DANS_LE_FIL = 2; // les premiers blocs seulement
export const aDesMedias = (p) => (p.blocs ? p.blocs.slice(0, DANS_LE_FIL).some((b) => AVEC_MEDIAS.includes(b.type)) : p.images.length > 0);

// Les titres d'un bloc, sans aucune image.
function titresDuBloc(b) {
  if (b.type === 'images') return '';
  const nom = (x) => sur(selonLangue((x.oeuvre_id && (fiches.get(x.oeuvre_id) || montrees.get(x.oeuvre_id))) || x, 'titre'))
    + (x.episode_id ? ` · ${repere(x.saison, x.numero)}` : '');
  return `<p class="titres-cites">${(b.titres || [b]).map(nom).join(', ')}</p>`;
}

// « court » : dans le fil et les listes. Les longs textes y sont coupés, et une
// vidéo est annoncée sans être chargée. « sansMedias » : les titres sont écrits, sans leurs images.
export function dessinerBlocs(blocs, adresses, court, sansMedias) {
  const texte = (contenu) => `<p class="texte${court ? ' texte-court' : ''}">${avecMentions(contenu)}</p>`;
  return blocs.map((b) => {
    if (b.type === 'texte') return texte(b.texte);
    if (b.type === 'extrait') {
      return `<blockquote class="extrait">${texte(b.texte)}
        ${b.source ? `<footer class="discret">${sur(b.source)}</footer>` : ''}</blockquote>`;
    }
    if (sansMedias && AVEC_MEDIAS.includes(b.type)) return titresDuBloc(b);
    if (b.type === 'images') return lesImages(b.images, adresses);
    if (b.type === 'carrousel') {
      return `<ul class="carrousel">${b.titres.map((x) => unTitre(x, adresses, !court)).join('')}</ul>`;
    }
    if (b.type === 'fiche') return uneFicheMontree(b, !court);
    if (b.type === 'video') {
      if (!court) return lecteurVideo(b.lien);
      const v = lireLien(b.lien);
      return v ? `<p class="discret">▶ ${t('blocVideo')} ${sur(v.nom)}</p>` : '';
    }
    return ''; // une sorte de bloc plus récente que cette version de l'appli
  }).map((contenu) => (contenu ? `<div class="bloc">${contenu}</div>` : '')).join('');
}

// Ce qu'on montre dans le fil : le titre et les deux premiers blocs.
export function resume(p, adresses, sansMedias) {
  const lien = `#/publication/${p.id}`;
  const debut = p.blocs.slice(0, DANS_LE_FIL);
  const complet = p.blocs.length <= DANS_LE_FIL
    && debut.every((b) => b.type !== 'video' && (b.texte || '').length < 300);
  return `${p.titre ? `<h2 class="titre-article"><a href="${lien}">${sur(p.titre)}</a></h2>` : ''}
    ${dessinerBlocs(debut, adresses, true, sansMedias)}
    ${complet ? '' : `<p><a class="retour" href="${lien}">${t('lireLaSuite')}</a></p>`}`;
}
