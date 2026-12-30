// Les blocs d'une publication de la Watchlist : comment les lire et les montrer.
//   texte, carrousel (des titres qu'on fait défiler), extrait, images, video
// L'écran pour les composer est dans watchlist.js.

import { lesFiches, lesquellesFavorites, ajouterFavori, retirerFavori } from './memoire.js';
import { t } from './textes.js';
import { sur, selonLangue, affiche } from './commun.js';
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

// À appeler avant de dessiner. « avecFavoris » : pour montrer aussi les boutons de favoris.
export async function chargerFiches(publications, avecFavoris) {
  const ids = numerosDesFiches(publications);
  if (!ids.length) return;
  const [trouvees, miennes] = await Promise.all([lesFiches(ids), avecFavoris ? lesquellesFavorites(ids) : null]);
  // Une fiche retirée depuis : son titre reste dans la liste, sans lien.
  ids.forEach((id) => fiches.delete(id));
  trouvees.forEach((f) => fiches.set(f.id, f));
  if (miennes) ids.forEach((id) => (miennes.has(id) ? favorites.add(id) : favorites.delete(id)));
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

// « court » : dans le fil et les listes. Les longs textes y sont coupés, et une
// vidéo est annoncée sans être chargée.
export function dessinerBlocs(blocs, adresses, court) {
  const texte = (contenu) => `<p class="texte${court ? ' texte-court' : ''}">${avecMentions(contenu)}</p>`;
  return blocs.map((b) => {
    if (b.type === 'texte') return texte(b.texte);
    if (b.type === 'extrait') {
      return `<blockquote class="extrait">${texte(b.texte)}
        ${b.source ? `<footer class="discret">${sur(b.source)}</footer>` : ''}</blockquote>`;
    }
    if (b.type === 'images') return lesImages(b.images, adresses);
    if (b.type === 'carrousel') {
      return `<ul class="carrousel">${b.titres.map((x) => unTitre(x, adresses, !court)).join('')}</ul>`;
    }
    if (b.type === 'video') {
      if (!court) return lecteurVideo(b.lien);
      const v = lireLien(b.lien);
      return v ? `<p class="discret">▶ ${t('blocVideo')} ${sur(v.nom)}</p>` : '';
    }
    return ''; // une sorte de bloc plus récente que cette version de l'appli
  }).map((contenu) => (contenu ? `<div class="bloc">${contenu}</div>` : '')).join('');
}

// Ce qu'on montre dans le fil : le titre et les deux premiers blocs.
export function resume(p, adresses) {
  const lien = `#/publication/${p.id}`;
  const debut = p.blocs.slice(0, 2);
  const complet = p.blocs.length <= 2
    && debut.every((b) => b.type !== 'video' && (b.texte || '').length < 300);
  return `${p.titre ? `<h2 class="titre-article"><a href="${lien}">${sur(p.titre)}</a></h2>` : ''}
    ${dessinerBlocs(debut, adresses, true)}
    ${complet ? '' : `<p><a class="retour" href="${lien}">${t('lireLaSuite')}</a></p>`}`;
}
