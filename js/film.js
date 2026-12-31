// Les vidéos filmées dans l'appli : la caméra, et le lecteur.

import { adressesImages, adresseGardee } from './memoire.js';
import { t } from './textes.js';
import { sur, dessin } from './commun.js';
import { capter, enMinutes, dureeDe, locaux } from './capter.js';
import { ouvrirSurTout } from './fenetre.js';

const LE_PLUS = 30; // secondes (décidé par M)
// La qualité choisie par M après essai. La largeur avant la hauteur, même tenu debout : dans l'autre sens, l'iPhone
// couche la vidéo (bug WebKit 323550). Une taille que la caméra fournit elle-même : réduite par le navigateur,
// l'image s'enregistre quand même en grand dans Chrome.
const TAILLE = { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } };
const FORMATS = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm'];

// --- Regarder ---

const adresseDe = (chemin) => locaux.get(chemin) || adresseGardee(chemin);
const formatDe = (chemin) => { const [, l, h] = chemin.match(/-(\d+)x(\d+)-\d+s\./); return `--format: ${l} / ${h}`; };

// Rien ne se charge avant qu'on la touche, sauf son image. « sansImage » : dans le fil filtré, même pas elle.
export function unFilm(chemin, sansImage) {
  const duree = enMinutes(dureeDe(chemin));
  if (sansImage) {
    return `<button type="button" class="apercu-de-video" data-film="${sur(chemin)}"><span>${dessin('lire')}${t('voirLaVideo')} · ${duree}</span></button>`;
  }
  const image = adresseDe(chemin + '.jpg');
  return `<button type="button" class="film" data-film="${sur(chemin)}" style="${formatDe(chemin)}" aria-label="${t('voirLaVideo')} · ${duree}">
    ${image ? `<img src="${sur(image)}" alt="" loading="lazy">` : ''}
    <span class="film-jouer">${dessin('lire')}</span><span class="film-duree">${duree}</span></button>`;
}

export const filmEnLecture = (zone) => [...zone.querySelectorAll('.film video')].some((v) => !v.paused && !v.ended);

document.addEventListener('click', async (e) => {
  const bouton = e.target.closest?.('[data-film]');
  if (!bouton) return;
  const chemin = bouton.dataset.film;
  try {
    // L'adresse est demandée d'avance avec celle de l'image : l'iPhone ne lance une vidéo que juste après le toucher.
    const adresse = adresseDe(chemin) || (await adressesImages([chemin])).get(chemin);
    if (!adresse) throw new Error('vidéo introuvable');
    const cadre = document.createElement('div');
    cadre.className = 'film';
    cadre.style.cssText = formatDe(chemin);
    const video = document.createElement('video');
    Object.assign(video, { controls: true, playsInline: true, src: adresse, poster: adresseDe(chemin + '.jpg') || '' });
    cadre.append(video);
    bouton.replaceWith(cadre);
    await video.play().catch((erreur) => console.warn('lecture', erreur && erreur.name)); // il reste le bouton du lecteur
  } catch (erreur) {
    console.warn('vidéo', erreur && erreur.message);
    alert(t('petitProbleme'));
  }
});

// Une seule vidéo à la fois.
document.addEventListener('play', (e) => {
  if (e.target.closest?.('.film')) arreterFilms(e.target);
}, true);
export function arreterFilms(sauf) {
  document.querySelectorAll('.film video').forEach((v) => { if (v !== sauf) v.pause(); });
}

// --- Filmer ---

// Ouvre la caméra sur tout l'écran. Donne la vidéo, avec sa taille et sa durée dans son nom, ou null si on a fermé.
export async function filmer() {
  const volet = ouvrirSurTout('camera', t('blocVideo'), `
    <video class="camera-vue" autoplay muted playsinline></video>
    <p class="camera-mot" role="status">${t('accepterCamera')}</p>
    <button type="button" class="bouton-retour camera-fermer" aria-label="${t('fermer')}">${dessin('croix')}</button>
    <p class="camera-temps" hidden><span class="point-rouge"></span><span></span></p>
    <button type="button" class="camera-declencheur" aria-label="${t('filmer')}" hidden></button>
    <button type="button" class="bouton-retour camera-tourner" aria-label="${t('changerCamera')}" hidden>${dessin('tourner')}</button>`);
  const { zone } = volet;
  const z = (nom) => zone.querySelector(nom);
  const vue = z('.camera-vue');
  let ouverte = true;
  let flux = null;
  let devant = true; // on se filme soi-même au départ
  let abandonner = () => {};
  const eteindre = () => { flux?.getTracks().forEach((piste) => piste.stop()); flux = null; };
  volet.quitter = () => { ouverte = false; abandonner(); };
  z('.camera-fermer').addEventListener('click', () => volet.fermer());

  async function allumer() {
    eteindre();
    const nouveau = await navigator.mediaDevices.getUserMedia({ audio: true, video: { facingMode: devant ? 'user' : 'environment', ...TAILLE } });
    if (!ouverte) { nouveau.getTracks().forEach((piste) => piste.stop()); return; }
    flux = nouveau;
    vue.srcObject = flux;
    vue.classList.toggle('miroir', devant);
    vue.play().catch(() => {});
  }

  try {
    // La demande d'accès peut attendre une réponse. Fermer pendant ce temps suffit pour renoncer.
    const partie = new Promise((fin) => { abandonner = fin; });
    await Promise.race([allumer(), partie]);
    if (!ouverte) return null;
    z('.camera-mot').textContent = '';
    z('.camera-declencheur').hidden = false;
    const cameras = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((a) => a.kind === 'videoinput');
    z('.camera-tourner').hidden = cameras.length < 2;

    let tourne = false;
    z('.camera-tourner').addEventListener('click', async () => {
      if (tourne) return;
      tourne = true;
      z('.camera-declencheur').disabled = true;
      devant = !devant;
      try { await allumer(); } catch (erreur) {
        console.warn('caméra', erreur && erreur.name);
        devant = !devant;
        await allumer().catch(() => volet.fermer());
      }
      z('.camera-declencheur').disabled = false;
      tourne = false;
    });

    // On touche pour commencer.
    await new Promise((commencer) => {
      abandonner = commencer;
      z('.camera-declencheur').addEventListener('click', commencer, { once: true });
    });
    if (!ouverte) return null;
    z('.camera-tourner').hidden = true;
    z('.camera-declencheur').disabled = true;

    const { apercu, taille, ...pris } = await enregistrerLaVue();
    if (!pris.fichier || !ouverte) return null;
    pris.fichier.nom = `${crypto.randomUUID()}-${taille}-${pris.duree}s.${pris.fichier.type.endsWith('webm') ? 'webm' : 'mp4'}`;
    pris.fichier.apercu = apercu;
    return pris.fichier;
  } catch (erreur) {
    if (!ouverte) return null;
    throw erreur;
  } finally {
    eteindre();
    vue.srcObject = null;
    volet.fermer();
  }

  async function enregistrerLaVue() {
    let apercu = null;
    let taille = '480x640';
    const pris = await capter(flux, {
      formats: FORMATS, debits: { videoBitsPerSecond: 1500000, audioBitsPerSecond: 64000 }, max: LE_PLUS,
      present: () => ouverte,
      commence(arreter) {
        abandonner = arreter;
        const bouton = z('.camera-declencheur');
        bouton.classList.add('filme');
        bouton.setAttribute('aria-label', t('arreter'));
        bouton.disabled = false;
        bouton.addEventListener('click', arreter, { once: true });
        z('.camera-temps').hidden = false;
        // L'image d'aperçu, prise sur ce que la caméra montre.
        if (vue.videoWidth) {
          taille = `${vue.videoWidth}x${vue.videoHeight}`;
          const toile = document.createElement('canvas');
          toile.width = vue.videoWidth;
          toile.height = vue.videoHeight;
          toile.getContext('2d').drawImage(vue, 0, 0);
          toile.toBlob((image) => { apercu = image; }, 'image/jpeg', 0.75);
        }
      },
      avance(s) {
        z('.camera-temps').lastElementChild.textContent = `${enMinutes(s)} / ${enMinutes(LE_PLUS)}`;
        z('.camera-declencheur').style.setProperty('--fait', `${(s / LE_PLUS) * 100}%`);
      }
    });
    return { ...pris, apercu, taille };
  }
}
