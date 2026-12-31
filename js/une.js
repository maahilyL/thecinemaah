// La une, comme dans un magazine : des publications et des fiches choisies par l'administratrice.
// Ici, le bouton pour les choisir, et les cartes qui les montrent. Les blocs de Home
// (voir accueil.js) sont faits des mêmes cartes.

import { dansLaUne, mettreALaUne, retirerDeLaUne, adressesImages } from './memoire.js';
import { t } from './textes.js';
import { sur, selonLangue, connaitre, repere } from './commun.js';
import { nomDuMedia } from './medias.js';
import { estFilm } from './capter.js';
import { imagesDe, mediasDe, chargerFiches, imageDeBlocFiche } from './blocs.js';
import { decouper, enClair, lireLien } from './videos.js';
import { nomNature } from './nature.js';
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

export const estALaUne = (cle) => choisies.has(cle);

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
  changement().catch((erreur) => console.warn('une', erreur && erreur.message));
});
const enRoute = new Set();

// Ce qu'il faut refaire quand la une vient de changer.
let changement = async () => {};
export function apresLaUne(fonction) { changement = fonction; }

// --- Les cartes ---

// L'image d'aperçu de la vidéo filmée d'un post.
const apercuDuFilm = (p) => { const film = mediasDe(p).find(estFilm); return film && film + '.jpg'; };

const imagesDeLUne = (u) => (u.oeuvres ? [u.oeuvres.image]
  : [...imagesDe(u.publications), apercuDuFilm(u.publications), u.publications.oeuvres?.image]);

const deTmdb = (chemin, taille) => chemin && `https://image.tmdb.org/t/p/${taille}${chemin}`;

function imageDeFiche(fiche, adresses) {
  return adresses.get(fiche.image) || deTmdb(fiche.photo, 'w780') || deTmdb(selonLangue(fiche, 'affiche'), 'w500');
}

function imageDePublication(p, adresses) {
  // Les images d'un post sur un épisode peuvent en dévoiler la suite : on montre celle de la série.
  const sienne = !p.episodes && adresses.get(imagesDe(p).find((c) => adresses.has(c)));
  if (sienne) return sienne;
  const film = !p.episodes && !p.blocs && adresses.get(apercuDuFilm(p));
  if (film) return film;
  const vue = !p.episodes && !p.blocs && decouper(p.texte).liens.find((v) => v.miniature);
  if (vue) return vue.miniature;
  if (p.oeuvres) return imageDeFiche(p.oeuvres, adresses);
  if (!p.blocs) return null; // un Chit chat sans image
  const montree = p.blocs.find((b) => b.type === 'fiche');
  if (montree) return imageDeBlocFiche(montree);
  const titres = p.blocs.flatMap((b) => (b.type === 'carrousel' ? b.titres : []));
  return deTmdb(titres.map((x) => selonLangue(x, 'affiche')).find(Boolean), 'w500')
    || p.blocs.map((b) => b.type === 'video' && !b.film && lireLien(b.lien)?.miniature).find(Boolean)
    || adresses.get(apercuDuFilm(p));
}

// Ce qu'on montre : { lien, image, dessus, titre, texte, dessous }
function contenuDe(u, adresses, nomDe) {
  if (u.episode) {
    const e = u.episode;
    return {
      lien: `oeuvre/${u.oeuvres.adresse}/saison-${e.saison}/episode-${e.numero}`,
      image: deTmdb(e.photo, 'w780') || imageDeFiche(u.oeuvres, adresses),
      dessus: `${selonLangue(u.oeuvres, 'titre')} · ${repere(e.saison, e.numero)}`,
      titre: selonLangue(e, 'titre') || `${t('episode')} ${e.numero}`
    };
  }
  if (u.oeuvres) {
    return {
      lien: 'oeuvre/' + u.oeuvres.adresse, image: imageDeFiche(u.oeuvres, adresses),
      dessus: nomNature(u.oeuvres.genre), titre: selonLangue(u.oeuvres, 'titre')
    };
  }
  const p = u.publications;
  const base = { lien: 'publication/' + p.id, risque: lienAvecRisque(p), image: imageDePublication(p, adresses) };
  if (p.blocs) {
    return { ...base, dessus: t('watchlist'), titre: p.titre, texte: p.titre ? '' : p.blocs.find((b) => b.texte)?.texte || nomDuMedia(mediasDe(p)) };
  }
  const ou = !p.oeuvres ? t(p.choix ? 'sondage' : 'chitChat') : selonLangue(p.oeuvres, 'titre') + (p.episodes
    ? ` · ${t('saison')} ${p.episodes.saison}, ${t('episode').toLowerCase()} ${p.episodes.numero}` : '');
  // Sur un épisode, on dit qui a écrit et où, jamais quoi.
  const texte = p.episodes ? '' : enClair(p.texte) || nomDuMedia(p.medias);
  return { ...base, dessus: texte && ou, titre: !texte && ou, texte, dessous: nomDe(p.auteur) + (p.recommandation ? ` ${t('recommande')}` : '') };
}

function carte(c, mise) {
  return `<a class="une-carte${c.image ? '' : ' sans-image'}" href="#/${sur(c.lien)}" ${mise ? `data-mise="${mise}"` : ''} ${c.risque || ''}>
    ${c.image ? `<img src="${sur(c.image)}" alt="">` : ''}
    ${c.dessus ? `<span class="discret">${sur(c.dessus)}</span>` : ''}
    ${c.titre ? `<strong class="une-titre">${sur(c.titre)}</strong>` : ''}
    ${c.texte ? `<span class="une-texte">${sur(c.texte)}</span>` : ''}
    ${c.dessous ? `<span class="discret">${c.dessous}</span>` : ''}</a>`;
}

// « liste » : des { oeuvres }, des { publications } ou des { episode, oeuvres }.
// « outils » : les pseudos, donnés par publications.js.
export async function contenus(liste, outils) {
  connaitre(liste.map((u) => u.oeuvres || u.publications.oeuvres));
  const [adresses] = await Promise.all([
    adressesImages([...new Set(liste.flatMap(imagesDeLUne).filter(Boolean))]),
    outils.chargerPseudos(liste.map((u) => u.publications?.auteur)),
    // Pour l'image d'une publication qui montre une fiche.
    chargerFiches(liste.map((u) => ({ blocs: u.publications?.blocs?.filter((b) => b.type === 'fiche') }))).catch((erreur) => console.warn('une', erreur && erreur.message))
  ]);
  return liste.map((u) => contenuDe(u, adresses, outils.nomDe));
}

export async function lesCartes(tout, outils) {
  const liste = tout.filter((u) => u.oeuvres || u.publications);
  return (await contenus(liste, outils)).map((c, i) =>
    carte(c, liste[i].oeuvres && !liste[i].episode && miseEnPageDe(liste[i].oeuvres))).join('');
}
