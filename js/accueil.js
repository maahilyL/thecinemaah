// Home : une suite de blocs que l'administratrice compose comme la page d'un magazine
// (l'écran pour la composer est dans composer-home.js).
//   { type: 'bienvenue' }                     la phrase d'accueil
//   { type: 'une', forme }                    ce qui est à la une
//   { type: 'selection', forme, choix }       des fiches, des épisodes et des posts choisis un par un
//   { type: 'watchlist', forme }              les dernières publications de la Waatchlist
//   { type: 'texte', texte }                  un texte d'elle
//   { type: 'posts', sans_waatchlist }        les derniers posts, avec les publications de la Waatchlist ou sans
// Chacun peut avoir un titre. « forme » : grand, deux, carrousel ou liste.

import { lesReglages, laUne, lesChoisis, publicationsWatchlist, publicationsDuFil } from './memoire.js';
import { t } from './textes.js';
import { sur, surveiller } from './commun.js';
import { chargerPseudos, nomDe, remplir, LOT } from './publications.js';
import { lesCartes, apresLaUne } from './une.js';
import { poser } from './passage.js';

// Tant que rien n'est composé.
const DEPART = [{ type: 'bienvenue' }, { type: 'une', forme: 'grand' }, { type: 'posts' }];
const DE_LA_WAATCHLIST = 5;

export const homeActuelle = async () => (await lesReglages()).accueil || structuredClone(DEPART);

// Les blocs faits de cartes, et ce qu'il y a dedans.
const CARTES = {
  // « choix » : dans l'aperçu seulement, ce qu'elle est en train d'y mettre.
  une: (b) => (b.choix ? lesChoisis(b.choix) : laUne()),
  selection: (b) => lesChoisis(b.choix),
  watchlist: async () => (await publicationsWatchlist(DE_LA_WAATCHLIST)).map((p) => ({ publications: p }))
};

const outils = { chargerPseudos, nomDe };

// Un problème dans un bloc ne doit pas empêcher de lire les autres.
async function cartesDe(bloc) {
  try { return await lesCartes(await CARTES[bloc.type](bloc), outils); } catch (erreur) {
    console.warn('home', bloc.type, erreur && erreur.message);
    return null;
  }
}

const titreDe = (b) => (b.titre ? `<h2 class="sous-titre">${sur(b.titre)}</h2>` : '');

// Donne la page, et le contenu de chaque bloc de cartes pour savoir plus tard s'il a changé.
async function dessiner(blocs, admin) {
  const cartes = await Promise.all(blocs.map((b) => (CARTES[b.type] ? cartesDe(b) : null)));
  const html = blocs.map((b, i) => {
    if (b.type === 'bienvenue') return `${titreDe(b)}<p class="bienvenue">${t(admin ? 'bienvenueAdministratrice' : 'bienvenue')}</p>`;
    if (b.type === 'texte') return `<section class="bloc-home">${titreDe(b)}<p class="texte">${sur(b.texte)}</p></section>`;
    if (b.type === 'posts') return `${titreDe(b)}<div id="publications"></div>`;
    if (!CARTES[b.type]) return ''; // une sorte de bloc plus récente que cette version de l'appli
    // Sans rien dedans, son titre ne se montre pas non plus.
    return `<section class="bloc-home" data-bloc-home="${i}" ${cartes[i] ? '' : 'hidden'}>${titreDe(b)}
      <div class="cartes cartes-${b.forme}">${cartes[i] || ''}</div></section>`;
  }).join('');
  return { html, cartes };
}

// Ce que montre le bloc des derniers posts.
const postsDe = (blocs) => {
  const choix = {
    ...(!blocs.some((b) => b.type === 'une') && { avecUne: true }),
    ...(blocs.find((b) => b.type === 'posts')?.sans_waatchlist && { sansWaatchlist: true })
  };
  return (n, avant) => publicationsDuFil(n, avant, Object.keys(choix).length ? choix : null);
};

let montree = null; // Home à l'écran : { blocs, cartes, actualiser }

// Quand quelque chose a changé, et seulement si Home est à l'écran.
async function rafraichir() {
  const celle = montree;
  if (!document.querySelector('#app [data-bloc-home]') || !celle) return;
  await Promise.all(celle.blocs.map(async (b, i) => {
    if (!CARTES[b.type]) return;
    const html = await cartesDe(b);
    const zone = document.querySelector(`#app [data-bloc-home="${i}"]`);
    if (!zone || celle !== montree || html === null || html === celle.cartes[i]) return;
    celle.cartes[i] = html;
    zone.hidden = !html;
    poser(zone.querySelector('.cartes'), html);
  }));
}
// La une vient de changer. Si Home n'avait pas ce bloc, il vient d'y revenir : la page est à refaire.
apresLaUne(async () => {
  if (montree && !montree.blocs.some((b) => b.type === 'une')) montree.actualiser();
  else await rafraichir();
});

export async function ecranFil(page) {
  // Tout est demandé ensemble. Une panne des posts est traitée par « remplir ».
  const reglages = homeActuelle().catch((erreur) => {
    console.warn('home', erreur && erreur.message);
    return structuredClone(DEPART);
  });
  const blocs = await reglages;
  if (blocs.some((b) => b.type === 'posts')) postsDe(blocs)(LOT).catch(() => {});
  const { html, cartes } = await dessiner(blocs, page.admin);
  if (!page.montrer(`
    ${page.admin ? `<a class="composer-home" href="#/fil/composer">${t('composerHome')}</a>` : ''}
    ${html}`)) return;
  montree = { blocs, cartes, actualiser: () => page.actualiser() };
  const posts = document.querySelector('#app #publications');
  if (posts) await remplir(posts, postsDe(blocs), true, t('filVide'), rafraichir);
  else surveiller(document.querySelector('#app > .ecran-fil'), rafraichir);
}

// La même page, sans rien publier : l'administratrice la regarde avant.
export async function apercuHome(zone, blocs, admin) {
  const { html } = await dessiner(blocs, admin);
  if (!zone.isConnected) return;
  zone.innerHTML = html;
  const posts = zone.querySelector('#publications');
  if (!posts) return;
  posts.id = 'apercu-publications';
  await remplir(posts, postsDe(blocs), true, t('filVide'));
}
