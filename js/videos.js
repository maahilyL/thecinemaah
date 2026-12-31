// Les vidéos YouTube, TikTok et Instagram, et les autres liens.
// Dans un post, un commentaire ou un message, il suffit de coller le lien dans le texte.

import { retrouverLien, lireApercus, chercherApercu, adressesImages } from './memoire.js';
import { t } from './textes.js';
import { sur, dessin } from './commun.js';
import { avecMentions, LIENS } from './mentions.js';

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
  const trouve = (service, lecteur, debout, miniature) =>
    ({ lien: url.href, nom: NOMS[service], service, lecteur, debout, miniature });

  if (site === 'youtu.be' || site === 'youtube.com' || site === 'youtube-nocookie.com') {
    const id = (site === 'youtu.be' ? url.pathname.slice(1) : null)
      || url.searchParams.get('v')
      || url.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1] || '';
    if (/^[\w-]{11}$/.test(id)) {
      return trouve('youtube', `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0`,
        url.pathname.startsWith('/shorts/'), `https://i.ytimg.com/vi/${id}/hqdefault.jpg`);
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

// « tout de suite » : la personne vient de toucher l'aperçu, la vidéo se lance seule si le téléphone le permet.
export function lecteurVideo(texte, toutDeSuite) {
  const v = lireLien(texte);
  if (!v) return '';
  const ouvrir = `<a class="retour" href="${sur(v.lien)}" target="_blank" rel="noopener">${t('ouvrirSur')} ${sur(v.nom)}</a>`;
  if (!v.lecteur) return apercuVideo(v);
  return `<div class="video video-${v.service}${v.debout ? ' video-debout' : ''}">
      <iframe src="${sur(v.lecteur + (toutDeSuite && v.service !== 'instagram' ? '&autoplay=1' : ''))}" title="${t('blocVideo')} ${v.nom}" loading="lazy" allowfullscreen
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

// --- Les liens collés dans un texte ---

// La ponctuation qui suit un lien n'en fait pas partie.
const sansPonctuation = (lien) => lien.replace(/[.,;:!?…»”"')\]]+$/, '');

// Sépare les liens du reste : ils ne sont plus dans le texte, mais montrés dessous.
export function decouper(texte) {
  const liens = [];
  const reste = (texte || '').replace(LIENS, (brut) => {
    const lien = sansPonctuation(brut);
    const v = lireLien(lien);
    if (!v) return brut;
    if (!liens.some((autre) => autre.lien === v.lien)) liens.push(v);
    return brut.slice(lien.length);
  });
  if (!liens.length) return { texte: texte || '', liens };
  // « Regarde https://… . » : pas de ponctuation toute seule à la place du lien.
  return { texte: reste.replace(/[ \t]+([.,])/g, '$1').replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim(), liens };
}

// --- L'aperçu d'une page : son titre et son image ---

const apercus = new Map(); // lien → { site, titre, image }, l'image prête à montrer
const enRoute = new Set();

const adresseCourte = (lien) => { const u = new URL(lien); return (u.hostname + u.pathname).replace(/^www\./, '').replace(/\/$/, ''); };

function dansLaCarte(lien, sansImage) {
  const a = apercus.get(lien);
  const nom = new URL(lien).hostname.replace(/^www\./, '');
  return `<span class="apercu-image">${dessin('lien')}${a?.image && !sansImage ? `<img src="${sur(a.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}</span>
    <span class="apercu-mots"><span class="discret">${sur(a?.site || nom)}</span><strong>${sur(a?.titre || adresseCourte(lien))}</strong></span>`;
}

const carteDeLien = (lien, sansImage) => `<a class="apercu-de-lien" href="${sur(lien)}" target="_blank" rel="noopener noreferrer"
  data-apercu="${sur(lien)}" ${sansImage ? 'data-sans-image' : ''}>${dansLaCarte(lien, sansImage)}</a>`;

function remplirApercus(lien) {
  document.querySelectorAll('[data-apercu]').forEach((e) => {
    if (e.dataset.apercu !== lien) return;
    const sansImage = 'sansImage' in e.dataset;
    if (e.matches('a')) e.innerHTML = dansLaCarte(lien, sansImage);
    else if (!sansImage && apercus.get(lien).image) e.outerHTML = apercuVideo(lireLien(e.dataset.video));
  });
}

async function noterApercu(a) {
  let image = a.image;
  if (image && !/^https:/.test(image)) image = (await adressesImages([image])).get(image) || null;
  apercus.set(a.lien, { site: a.site, titre: a.titre, image });
  remplirApercus(a.lien);
}

// Une fois les cartes à l'écran : d'abord ce que la base connaît, puis le reste. Les textes n'attendent pas.
let minuterieApercus = null;
function chercherBientot() {
  if (!minuterieApercus) minuterieApercus = setTimeout(chercherLesApercus, 30);
}
async function chercherLesApercus() {
  minuterieApercus = null;
  const liens = [...new Set([...document.querySelectorAll('[data-apercu]')].map((e) => e.dataset.apercu))]
    .filter((l) => !apercus.has(l) && !enRoute.has(l) && l.length <= 2000).slice(0, 100);
  if (!liens.length) return;
  liens.forEach((l) => enRoute.add(l));
  try {
    const connus = await lireApercus(liens);
    await Promise.all(connus.map(noterApercu));
    await Promise.all(liens.filter((l) => !connus.some((c) => c.lien === l)).map(async (l) => {
      try { await noterApercu(await chercherApercu(l)); } catch (erreur) { console.warn('aperçu', erreur && erreur.message); }
    }));
  } catch (erreur) {
    console.warn('aperçus', erreur && erreur.message); // le lien reste là, sans titre
  }
  liens.forEach((l) => enRoute.delete(l));
}

// --- Montrer ---

// Une vidéo pas encore chargée : la toucher la lance à cet endroit. « sansImage » : dans le fil filtré.
// Un autre lien : l'aperçu de sa page.
export function apercuVideo(v, sansImage) {
  if (!v.lecteur) {
    if (v.aRetrouver) return `<p><a class="retour" href="${sur(v.lien)}" target="_blank" rel="noopener">${t('ouvrirSur')} ${sur(v.nom)}</a></p>`;
    chercherBientot();
    return carteDeLien(v.lien, sansImage);
  }
  const aChercher = v.service === 'instagram' && !sansImage; // YouTube donne son image tout seul, TikTok n'en donne pas
  if (aChercher) chercherBientot();
  const image = !sansImage && (v.miniature || (aChercher && apercus.get(v.lien)?.image));
  return `<button type="button" class="apercu-de-video${image ? ' avec-miniature' : ''}" data-video="${sur(v.lien)}" ${aChercher ? `data-apercu="${sur(v.lien)}"` : ''}>
    ${image ? `<img src="${sur(image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}
    <span>${dessin('lire')}${t('voirLaVideo')} · ${v.nom}</span></button>`;
}

document.addEventListener('click', (e) => {
  const bouton = e.target.closest?.('[data-video]');
  if (bouton) bouton.outerHTML = lecteurVideo(bouton.dataset.video, true);
});
// Une image qui ne vient pas : le dessin reste.
document.addEventListener('error', (e) => {
  if (e.target.matches?.('.apercu-image img')) e.target.remove();
}, true);

// Le texte, puis ses vidéos et ses liens. « court » : dans le fil.
export function texteEtVideos(contenu, { court, sansImage } = {}) {
  const { texte, liens } = decouper(contenu);
  return (texte ? `<p class="texte${court ? ' texte-court' : ''}">${avecMentions(texte)}</p>` : '')
    + liens.map((v) => apercuVideo(v, sansImage)).join('');
}

// Là où tout est déjà un lien : seulement des mots.
export function enClair(contenu) {
  const { texte, liens: [v] } = decouper(contenu);
  if (texte || !v) return texte;
  return v.lecteur || v.aRetrouver ? `▶ ${t('blocVideo')} ${v.nom}` : adresseCourte(v.lien);
}

// Le bouton « Partager » du téléphone donne souvent un lien raccourci : on met la vraie adresse à sa place.
const retrouves = new Map();
export async function avecVraisLiens(texte) {
  const courts = decouper(texte).liens.filter((v) => v.aRetrouver);
  await Promise.all(courts.filter((v) => !retrouves.has(v.lien)).map(async (v) => {
    try {
      const vrai = await Promise.race([retrouverLien(v.lien), new Promise((f) => setTimeout(f, 8000))]);
      if (vrai) retrouves.set(v.lien, vrai);
    } catch (erreur) { console.warn('lien', erreur && erreur.message); } // il restera un simple lien
  }));
  return texte.replace(LIENS, (brut) => {
    const lien = sansPonctuation(brut);
    return (retrouves.get(lireLien(lien)?.lien) || lien) + brut.slice(lien.length);
  });
}

// Sous un champ de texte : les vidéos et les liens reconnus, pendant qu'on écrit.
export function brancherVideos(champ, place) {
  let montres = '';
  let minuterie = null;
  const montrer = () => {
    const { liens } = decouper(champ.value);
    const cles = liens.map((v) => v.lien).join(' ');
    if (cles === montres) return;
    montres = cles;
    place.innerHTML = liens.map((v) => apercuVideo(v)).join('');
  };
  async function regarder() {
    montrer();
    const avant = champ.value;
    const apres = await avecVraisLiens(avant);
    if (apres === avant || champ.value !== avant || !champ.isConnected) return;
    champ.value = apres;
    champ.dispatchEvent(new Event('input'));
  }
  champ.addEventListener('input', () => { clearTimeout(minuterie); minuterie = setTimeout(regarder, 400); });
  regarder();
}
