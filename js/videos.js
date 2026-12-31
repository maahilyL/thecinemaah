// Les vidéos YouTube, TikTok et Instagram, et les autres liens.
// Dans un post, un commentaire ou un message, il suffit de coller le lien dans le texte.

import { retrouverLien } from './memoire.js';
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
  if (!v.lecteur) return `<p>${ouvrir}</p>`;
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

// Sépare les vidéos du reste : leur lien n'est plus dans le texte, elles sont montrées dessous.
export function decouper(texte) {
  const videos = [];
  const reste = (texte || '').replace(LIENS, (brut) => {
    const lien = sansPonctuation(brut);
    const v = lireLien(lien);
    if (!v || !(v.lecteur || v.aRetrouver)) return brut;
    if (!videos.some((autre) => autre.lien === v.lien)) videos.push(v);
    return brut.slice(lien.length);
  });
  if (!videos.length) return { texte: texte || '', videos };
  return { texte: reste.replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim(), videos };
}

// Une vidéo pas encore chargée : la toucher la lance à cet endroit. « sansImage » : dans le fil filtré.
export function apercuVideo(v, sansImage) {
  if (!v.lecteur) return `<p><a class="retour" href="${sur(v.lien)}" target="_blank" rel="noopener">${t('ouvrirSur')} ${sur(v.nom)}</a></p>`;
  const image = !sansImage && v.miniature;
  return `<button type="button" class="apercu-de-video${image ? ' avec-miniature' : ''}" data-video="${sur(v.lien)}">
    ${image ? `<img src="${sur(image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}
    <span>${dessin('lire')}${t('voirLaVideo')} · ${v.nom}</span></button>`;
}

document.addEventListener('click', (e) => {
  const bouton = e.target.closest?.('[data-video]');
  if (bouton) bouton.outerHTML = lecteurVideo(bouton.dataset.video, true);
});

// Le texte, puis ses vidéos. « court » : dans le fil.
export function texteEtVideos(contenu, { court, sansImage } = {}) {
  const { texte, videos } = decouper(contenu);
  return (texte ? `<p class="texte${court ? ' texte-court' : ''}">${avecMentions(texte)}</p>` : '')
    + videos.map((v) => apercuVideo(v, sansImage)).join('');
}

// Là où tout est déjà un lien : seulement des mots.
export function enClair(contenu) {
  const { texte, videos } = decouper(contenu);
  return texte || (videos.length ? `▶ ${t('blocVideo')} ${videos[0].nom}` : '');
}

// Le bouton « Partager » du téléphone donne souvent un lien raccourci : on met la vraie adresse à sa place.
const retrouves = new Map();
export async function avecVraisLiens(texte) {
  const courts = decouper(texte).videos.filter((v) => v.aRetrouver);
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

// Sous un champ de texte : les vidéos reconnues, pendant qu'on écrit.
export function brancherVideos(champ, place) {
  let montres = '';
  let minuterie = null;
  const montrer = () => {
    const { videos } = decouper(champ.value);
    const cles = videos.map((v) => v.lien).join(' ');
    if (cles === montres) return;
    montres = cles;
    place.innerHTML = videos.map((v) => apercuVideo(v)).join('');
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
