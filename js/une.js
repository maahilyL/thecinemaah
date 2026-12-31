// La une, en haut du fil, comme dans un magazine : des publications et des fiches
// choisies par l'administratrice. La dernière choisie est montrée en grand.

import { laUne, dansLaUne, mettreALaUne, retirerDeLaUne, adressesImages } from './memoire.js';
import { t } from './textes.js';
import { sur, selonLangue, connaitre } from './commun.js';
import { imagesDe, chargerFiches, imageDeBlocFiche } from './blocs.js';
import { nomNature } from './nature.js';
import { poser } from './passage.js';
import { miseEnPageDe } from './mise-en-page.js';
import { lienAvecRisque } from './vus.js';

// --- Le bouton, pour l'administratrice seulement ---

let admin = false;
const choisies = new Set(); // « publication/12 », « oeuvre/3 »

export function reglerUne(estAdministratrice) { admin = estAdministratrice; }

// À appeler avant de dessiner des boutons.
export async function chargerBoutonsUne() {
  if (!admin) return;
  try {
    const cles = await dansLaUne();
    choisies.clear();
    cles.forEach((cle) => choisies.add(cle));
  } catch (erreur) {
    console.warn('une', erreur && erreur.message); // on peut lire quand même
  }
}

export function boutonUne(cle, classe = 'lien') {
  if (!admin) return '';
  return `<button type="button" class="${classe}" data-une="${cle}" data-classe="${classe}"
    aria-pressed="${choisies.has(cle)}">${t(choisies.has(cle) ? 'retirerDeLaUne' : 'mettreALaUne')}</button>`;
}

document.addEventListener('click', async (e) => {
  const bouton = e.target.closest('[data-une]');
  if (!bouton) return;
  const cle = bouton.dataset.une;
  if (enRoute.has(cle)) return;
  enRoute.add(cle);
  const avant = choisies.has(cle);
  // Le bouton change sous le doigt ; en cas de panne, il revient comme avant.
  const mettre = (oui) => {
    choisies[oui ? 'add' : 'delete'](cle);
    document.querySelectorAll(`[data-une="${cle}"]`).forEach((b) => { b.outerHTML = boutonUne(cle, b.dataset.classe); });
  };
  mettre(!avant);
  try { await (avant ? retirerDeLaUne : mettreALaUne)(cle); } catch (erreur) {
    console.warn('une', erreur && erreur.message);
    mettre(avant);
    alert(t('petitProbleme'));
  }
  enRoute.delete(cle);
  rafraichirLaUne().catch((erreur) => console.warn('une', erreur && erreur.message));
});
const enRoute = new Set();

// --- La une elle-même ---

const imagesDeLUne = (u) => (u.oeuvres ? [u.oeuvres.image] : [...imagesDe(u.publications), u.publications.oeuvres?.image]);

const deTmdb = (chemin, taille) => chemin && `https://image.tmdb.org/t/p/${taille}${chemin}`;

function imageDeFiche(fiche, adresses) {
  return adresses.get(fiche.image) || deTmdb(fiche.photo, 'w780') || deTmdb(selonLangue(fiche, 'affiche'), 'w500');
}

function imageDePublication(p, adresses) {
  // Les images d'un post sur un épisode peuvent en dévoiler la suite : on montre celle de la série.
  const sienne = !p.episodes && adresses.get(imagesDe(p).find((c) => adresses.has(c)));
  if (sienne) return sienne;
  if (p.oeuvres) return imageDeFiche(p.oeuvres, adresses);
  if (!p.blocs) return null; // un Chit chat sans image
  const montree = p.blocs.find((b) => b.type === 'fiche');
  if (montree) return imageDeBlocFiche(montree);
  const titres = p.blocs.flatMap((b) => (b.type === 'carrousel' ? b.titres : []));
  return deTmdb(titres.map((x) => selonLangue(x, 'affiche')).find(Boolean), 'w500');
}

// Ce qu'on montre : { lien, image, dessus, titre, texte, dessous }
function contenuDe(u, adresses, nomDe) {
  if (u.oeuvres) {
    return {
      lien: 'oeuvre/' + u.oeuvres.adresse, image: imageDeFiche(u.oeuvres, adresses),
      dessus: nomNature(u.oeuvres.genre), titre: selonLangue(u.oeuvres, 'titre')
    };
  }
  const p = u.publications;
  const base = { lien: 'publication/' + p.id, risque: lienAvecRisque(p), image: imageDePublication(p, adresses) };
  if (p.blocs) {
    return { ...base, dessus: t('watchlist'), titre: p.titre, texte: p.titre ? '' : p.blocs.find((b) => b.texte)?.texte };
  }
  const ou = !p.oeuvres ? t('chitChat') : selonLangue(p.oeuvres, 'titre') + (p.episodes
    ? ` · ${t('saison')} ${p.episodes.saison}, ${t('episode').toLowerCase()} ${p.episodes.numero}` : '');
  // Sur un épisode, on dit qui a écrit et où, jamais quoi.
  const texte = p.episodes ? '' : p.texte;
  return { ...base, dessus: texte && ou, titre: !texte && ou, texte, dessous: nomDe(p.auteur) + (p.recommandation ? ` ${t('recommande')}` : '') };
}

function carte(u, adresses, nomDe) {
  const c = contenuDe(u, adresses, nomDe);
  return `<a class="une-carte" href="#/${sur(c.lien)}" ${u.oeuvres ? `data-mise="${miseEnPageDe(u.oeuvres)}"` : ''} ${c.risque || ''}>
    ${c.image ? `<img src="${sur(c.image)}" alt="">` : ''}
    ${c.dessus ? `<span class="discret">${sur(c.dessus)}</span>` : ''}
    ${c.titre ? `<strong class="une-titre">${sur(c.titre)}</strong>` : ''}
    ${c.texte ? `<span class="une-texte">${sur(c.texte)}</span>` : ''}
    ${c.dessous ? `<span class="discret">${c.dessous}</span>` : ''}</a>`;
}

let montree = ''; // ce qui est affiché, pour savoir si quelque chose a changé
let outils = null; // les pseudos, donnés par publications.js

// Le contenu de la une. Un problème ici ne doit pas empêcher de lire le fil.
async function composer() {
  const liste = (await laUne()).filter((u) => u.oeuvres || u.publications);
  const version = JSON.stringify(liste);
  connaitre(liste.map((u) => u.oeuvres || u.publications.oeuvres));
  const [adresses] = await Promise.all([
    adressesImages([...new Set(liste.flatMap(imagesDeLUne).filter(Boolean))]),
    outils.chargerPseudos(liste.map((u) => u.publications?.auteur)),
    // Pour l'image d'une publication qui montre une fiche.
    chargerFiches(liste.map((u) => ({ blocs: u.publications?.blocs?.filter((b) => b.type === 'fiche') }))).catch((erreur) => console.warn('une', erreur && erreur.message))
  ]);
  return { version, html: liste.map((u) => carte(u, adresses, outils.nomDe)).join('') };
}

export async function preparerLaUne(lesOutils) {
  outils = lesOutils;
  montree = '';
  let html = '';
  try { ({ version: montree, html } = await composer()); } catch (erreur) {
    console.warn('une', erreur && erreur.message);
  }
  return `<section class="une" id="une" aria-label="${t('aLaUne')}">${html}</section>`;
}

// Quand quelque chose a changé, et seulement si la une est à l'écran.
export async function rafraichirLaUne() {
  if (!document.getElementById('une')) return;
  const { version, html } = await composer();
  const zone = document.getElementById('une');
  if (!zone || version === montree) return;
  montree = version;
  poser(zone, html);
}
