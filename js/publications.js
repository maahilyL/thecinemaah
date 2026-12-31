// Lire, commenter : tout ce qui concerne les publications.
// Deux niveaux : sur une œuvre, ou sur un épisode précis.
// Celles de la Watchlist, faites de blocs, s'écrivent dans watchlist.js, les autres dans publier.js.

import {
  publicationsDe, unePublication, modifierPublication,
  supprimerPublication, commentairesDe, commenter, modifierCommentaire,
  supprimerCommentaire, lesPseudos, choisirPseudo, adressesImages,
  prevenir, envoyerMessage, lireCommentaires, lusPar,
  placerPublication, lesquellesEnregistrees, enregistrerPublication, retirerEnregistrement, publicationsEnregistrees
} from './memoire.js';
import { t, combien, momentLisible } from './textes.js';
import { sur, selonLangue, introuvable, surveiller, dessin, connaitre } from './commun.js';
import { publicationOuverte } from './nouveautes.js';
import { champMedias, brancherImages } from './images.js';
import { lesMedias, nomDuMedia, brancherMedias, mediasEnCours, oublierMedias, deplacerMedias } from './medias.js';
import { filmEnLecture } from './film.js';
import { remplacer } from './navigation.js';
import { chargerBoutonsUne, boutonUne, estALaUne } from './une.js';
import {
  lesImages, imagesDe, mediasDe, fichiersDe, fichiersDesBlocs, lireBrouillonDeBlocs, dessinerBlocs, resume, aDesMedias, chargerFiches, basculerFavori
} from './blocs.js';
import { piluleAudience, choisirAudience, pilulePlace, choisirPlace } from './fenetre.js';
import { sontMasques, phraseMasques, boutonMasquer } from './masquer.js';
import { connaitrePseudos, avecMentions, brancherMentions } from './mentions.js';
import { poser, apparaitre } from './passage.js';
import { texteEtVideos, enClair, avecVraisLiens } from './videos.js';
import { portrait, connaitrePhotos, renouvelerPhotos } from './portraits.js';
import { blocSondage, chargerSondages, rafraichirSondages, pseudoAvantDeVoter } from './sondages.js';
import { cartesVides } from './squelette.js';
import { chargerVus, aCacher, peutLire, poserQuestion, lienAvecRisque } from './vus.js';
import { ouvrirBrouillon, noterBrouillon, finirBrouillon } from './brouillons.js';

// --- Les pseudos, gardés en mémoire et rechargés si un auteur est inconnu ---

let pseudos = new Map();
let lusLe = 0;
const UN_MOMENT = 5 * 60 * 1000; // passé ce temps, on relit : quelqu'un a pu changer sa photo

export async function chargerPseudos(auteurs) {
  if (Date.now() - lusLe < UN_MOMENT && auteurs.every((a) => !a || pseudos.has(a))) { renouvelerPhotos(); return; }
  const gens = await lesPseudos();
  lusLe = Date.now();
  pseudos = new Map(gens.map((p) => [p.id, p.pseudo]));
  connaitrePseudos(pseudos.values());
  connaitrePhotos(gens); // sans attendre
}

export const connu = (membre) => pseudos.has(membre);
export const nomBrut = (auteur) => pseudos.get(auteur) || t('ancienMembre');
export const nomDe = (auteur) => sur(nomBrut(auteur));
export const portraitDe = (auteur) => (connu(auteur) ? portrait(auteur, nomBrut(auteur)) : '');
// Toucher un nom ouvre la page de cette personne. Un ancien membre n'en a plus.
export const nomQuiMene = (auteur) => (connu(auteur) ? `<a class="auteur" href="#/membre/${sur(auteur)}">${portraitDe(auteur)}${nomDe(auteur)}</a>` : nomDe(auteur));

export function oublierPseudos() {
  pseudos = new Map();
  lusLe = 0;
  gardees.clear();
}

// --- Enregistrer une publication pour la retrouver plus tard ---

const gardees = new Set(); // les numéros des publications que j'ai enregistrées

async function chargerGardees(ids) {
  try {
    const miennes = await lesquellesEnregistrees(ids);
    ids.forEach((id) => (miennes.has(id) ? gardees.add(id) : gardees.delete(id)));
  } catch (erreur) {
    console.warn('enregistrées', erreur && erreur.message); // on peut lire quand même
  }
}

const boutonGarder = (id) => `<button type="button" class="lien" data-garder="${id}"
  aria-pressed="${gardees.has(id)}">${t(gardees.has(id) ? 'dejaEnregistre' : 'garder')}</button>`;

// Le bouton change sous le doigt ; en cas de panne, il revient comme avant.
async function basculerGarde(bouton) {
  const id = Number(bouton.dataset.garder);
  if (gardeesEnRoute.has(id)) return;
  gardeesEnRoute.add(id);
  const avant = gardees.has(id);
  const mettre = (oui) => {
    gardees[oui ? 'add' : 'delete'](id);
    document.querySelectorAll(`[data-garder="${id}"]`).forEach((b) => { b.outerHTML = boutonGarder(id); });
  };
  mettre(!avant);
  try { await (avant ? retirerEnregistrement : enregistrerPublication)(id); } catch (erreur) {
    console.warn('enregistrer', erreur && erreur.message);
    mettre(avant);
    alert(t('petitProbleme'));
  }
  gardeesEnRoute.delete(id);
}
const gardeesEnRoute = new Set();

// --- Afficher des publications ---

export const adresseNiveau = (oeuvre, episode) => `oeuvre/${oeuvre.adresse}`
  + (episode ? `/saison-${episode.saison}/episode-${episode.numero}` : '');

// Là où se lisent les publications : au bas d'une fiche, ou dans la discussion d'un épisode.
export const adresseDiscussion = (oeuvre, episode) => adresseNiveau(oeuvre, episode) + (episode ? '/discussion' : '');

function etiquette(p) {
  if (p.blocs) return `<a class="etiquette" href="#/watchlist">${t('watchlist')}</a>`;
  if (!p.oeuvres) return `<span class="etiquette">${t(p.choix ? 'sondage' : 'chitChat')}</span>`;
  const precision = p.episodes
    ? ` · ${t('saison')} ${p.episodes.saison}, ${t('episode').toLowerCase()} ${p.episodes.numero}` : '';
  return `<a class="etiquette" href="#/${sur(adresseNiveau(p.oeuvres, p.episodes))}">${sur(selonLangue(p.oeuvres, 'titre'))}${precision}</a>`;
}

// « element » : une publication ou un commentaire.
export function signature(element, date, modifie, lu) {
  return `<p class="signature"><strong>${nomQuiMene(element.auteur)}</strong>${element.recommandation ? ` ${t('recommande')}` : ''}
    <span class="discret">${momentLisible(date)}${modifie ? ` (${t('modifie')})` : ''}${lu ? ` · ${t('lu')}` : ''}</span></p>`;
}

// Qui peut lire, si ce n'est pas tout le monde.
export const audience = (p) => (p.prive ? `<p class="discret audience">${dessin('cadenas')}${t('seulementMaah')}</p>` : '');

// Sur une fiche que l'administratrice n'a pas encore ouverte, ou un Chit chat pas encore validé.
const attente = (p) => audience(p) + (p.en_attente ? `<p class="discret">${t('enAttente')}</p>` : '');

// Seulement ce que tout le monde peut lire va à la une.
const boutonALaUne = (p) => (p.en_attente || p.prive ? '' : boutonUne('publication/' + p.id));
const boutonMasquerPost = (p) => (p.en_attente || p.prive ? '' : boutonMasquer('publication', p));

// Dans le fil, le dernier commentaire est montré sous la publication.
function dernierCommentaire(p) {
  const c = p.dernier && p.dernier[0];
  if (!c) return '';
  return `<a class="dernier-commentaire" href="#/publication/${p.id}">
    ${portraitDe(c.auteur)}<strong>${nomDe(c.auteur)}</strong> <span class="discret">${momentLisible(c.cree_le)}</span>
    <span class="texte texte-court">${avecMentions(enClair(c.texte)) || nomDuMedia(c.medias)}</span></a>`;
}

// Sur un épisode que la personne n'a pas vu : qui a écrit et où, jamais quoi.
function sansDevoiler(p) {
  const ou = `${selonLangue(p.oeuvres, 'titre')}, ${t('saison').toLowerCase()} ${p.episodes.saison}, ${t('episode').toLowerCase()} ${p.episodes.numero}`;
  const phrase = t('aEcritSur').replace('{nom}', () => `<strong>${nomDe(p.auteur)}</strong>`).replace('{ou}', () => sur(ou));
  return `<p class="signature"><a class="a-decouvrir" href="#/publication/${p.id}" ${lienAvecRisque(p)}>${portraitDe(p.auteur)}<span>${phrase}</span></a>
    <span class="discret">${momentLisible(p.creee_le)}</span></p>${attente(p)}`;
}

// Dans le fil filtré, les images ne se chargent que si on les demande. Celles déjà demandées restent là.
const imagesVoulues = new Set();
const boutonImages = (p) => `<button type="button" class="voir-images" data-voir-images="${p.id}">${dessin('image')}
  <span>${p.blocs ? t('voirImages') : p.images.length > 1 ? t('voirLesImages').replace('{n}', p.images.length) : t('voirLImage')}</span></button>`;

function carte(p, adresses, avecEtiquette, imagesDemandees) {
  const n = p.commentaires[0]?.count || 0;
  const attendre = imagesDemandees && aDesMedias(p) && !imagesVoulues.has(p.id);
  return `<article class="publication">
    ${avecEtiquette && aCacher(p) ? sansDevoiler(p) : `
    ${avecEtiquette ? etiquette(p) : ''}
    ${signature(p, p.creee_le, p.modifiee_le)}${attente(p)}
    ${p.blocs ? resume(p, adresses, attendre) : ''}
    ${texteEtVideos(p.texte, { court: !p.choix, sansImage: imagesDemandees })}
    ${attendre ? boutonImages(p) : lesImages(p.images, adresses)}
    ${lesMedias(p.medias, imagesDemandees)}
    ${blocSondage(p)}
    ${dernierCommentaire(p)}`}
    <p class="actions">
      <a class="retour" href="#/publication/${p.id}">${n ? combien(n, 'commentaire') : t('commenter')}</a>
      ${boutonGarder(p.id)}
      ${boutonALaUne(p)}
      ${boutonMasquerPost(p)}
    </p>
  </article>`;
}

export const LOT = 20;

// Combien de fois on a demandé « plus anciennes » dans l'écran affiché : en y revenant, on les retrouve.
const suites = {};
export function oublierSuite() { delete suites[location.hash]; }

// Remplit une zone avec des publications, un bouton pour voir les plus anciennes,
// et la garde à jour tant qu'elle est à l'écran. « aussi » : à rafraîchir en même temps.
// « imagesDemandees » : un bouton à la place des images.
export async function remplir(zone, charger, avecEtiquette, phraseVide, aussi, imagesDemandees = false) {
  let affiche = ''; // ce qui est montré, pour savoir si quelque chose a changé
  let ancienneOuverte = false;
  let suite = null; // montre les plus anciennes
  const ici = location.hash;
  const montrees = new Map(); // les publications à l'écran

  async function dessiner(liste, avant) {
    connaitre(liste.map((p) => p.oeuvres));
    // « Enregistré » ou pas : on n'attend pas cette réponse pour montrer les textes.
    // Les votes non plus.
    const boutons = chargerGardees(liste.map((p) => p.id));
    chargerSondages(liste);
    const [adresses] = await Promise.all([
      adressesImages(liste.flatMap((p) => (!imagesDemandees || imagesVoulues.has(p.id) ? fichiersDe : mediasDe)(p))),
      chargerFiches(liste),
      chargerPseudos(liste.flatMap((p) => [p.auteur, ...(p.dernier || []).map((c) => c.auteur)])),
      chargerBoutonsUne(),
      chargerVus(),
      Promise.race([boutons, new Promise((f) => setTimeout(f, 0))])
    ]);
    if (avant) zone.querySelector('.plus-anciennes')?.remove();
    else {
      affiche = JSON.stringify(liste);
    }
    liste.forEach((p) => montrees.set(p.id, p));
    const html = liste.map((p) => carte(p, adresses, avecEtiquette, imagesDemandees)).join('')
      + (liste.length === LOT ? `<button type="button" class="lien plus-anciennes">${t('plusAnciennes')}</button>` : '');
    const attendait = zone.querySelector('.os');
    if (avant) {
      const dejaLa = zone.children.length;
      zone.insertAdjacentHTML('beforeend', html);
      apparaitre([...zone.children].slice(dejaLa));
    } else {
      poser(zone, html || (phraseVide ? `<p class="explication">${phraseVide}</p>` : ''));
      if (attendait) apparaitre(zone.children);
    }
    boutons.then(() => zone.querySelectorAll('[data-garder]').forEach((b) => {
      const oui = gardees.has(Number(b.dataset.garder));
      if (b.getAttribute('aria-pressed') !== String(oui)) b.outerHTML = boutonGarder(Number(b.dataset.garder));
    }));
    const bouton = zone.querySelector('.plus-anciennes');
    if (bouton) suite = async () => {
      ancienneOuverte = true;
      const derniere = liste.at(-1);
      await dessiner(await charger(LOT, derniere), derniere);
    };
    else suite = null;
    bouton?.addEventListener('click', async () => {
      bouton.disabled = true;
      try {
        await suite();
        suites[ici] = (suites[ici] || 0) + 1;
      } catch (erreur) {
        console.warn('suite', erreur && erreur.message);
        bouton.disabled = false;
      }
    });
  }

  zone.addEventListener('click', (e) => {
    const bouton = e.target.closest('[data-garder]');
    if (bouton) basculerGarde(bouton);
    const voir = e.target.closest('[data-voir-images]');
    if (voir) montrerImages(voir);
  });
  async function montrerImages(bouton) {
    const id = Number(bouton.dataset.voirImages);
    bouton.disabled = true;
    try {
      const p = montrees.get(id);
      const adresses = await adressesImages(imagesDe(p));
      imagesVoulues.add(id);
      // Elle a pu être masquée ou montrée entre-temps.
      const article = bouton.closest('.publication');
      p.masque = article.querySelector('[data-masquer]')?.getAttribute('aria-pressed') === 'true';
      article.outerHTML = carte(p, adresses, avecEtiquette, imagesDemandees);
    } catch (erreur) {
      console.warn('images', erreur && erreur.message);
      bouton.disabled = false;
      alert(t('petitProbleme'));
    }
  }
  if (!zone.children.length) zone.innerHTML = cartesVides();
  // Demandés en même temps que les publications, pour ne pas attendre deux fois.
  for (const avance of [chargerBoutonsUne(), chargerVus()]) avance.catch(() => {});
  try {
    await dessiner(await charger(LOT));
    for (let n = suites[ici] || 0; n > 0 && suite; n--) await suite();
  } catch (erreur) {
    console.warn('publications', erreur && erreur.message);
    zone.innerHTML = `<p class="explication">${t('petitProbleme')}</p>`;
  }
  if (!zone.isConnected) return; // un autre choix du filtre a pris la place entre-temps
  surveiller(zone, async () => {
    // Ne pas faire bouger la page de quelqu'un qui est en train de lire plus bas.
    // Ni couper la vidéo qu'il regarde.
    if (ancienneOuverte || zone.getBoundingClientRect().top < -50 || zone.querySelector('.video') || filmEnLecture(zone)) return;
    await aussi?.();
    const liste = await charger(LOT);
    if (JSON.stringify(liste) !== affiche && !ancienneOuverte) await dessiner(liste);
    else await rafraichirSondages(zone);
  });
}

export const boutonPublier = (oeuvre, episode) =>
  `<a class="bouton" href="#/${sur(adresseNiveau(oeuvre, episode))}/publier">${t('publier')}</a>`;

// La discussion, au bas d'une fiche ou d'un épisode.
export function blocPublications(oeuvre, episode, admin) {
  const masques = sontMasques(oeuvre, episode);
  return `<section class="publications">
    ${masques || admin ? `<p class="explication les-masques" ${masques ? '' : 'hidden'}>${phraseMasques()}</p>` : ''}
    <div id="publications"></div></section>`;
}

export function remplirPublications(oeuvre, episode) {
  const zone = document.getElementById('publications');
  return zone && remplir(zone, (n, avant) => publicationsDe(oeuvre.id, episode ? episode.id : null, n, avant),
    false, sontMasques(oeuvre, episode) ? '' : t('discussionVide'));
}

export function remplirEnregistrees(membre, phraseVide) {
  return remplir(document.getElementById('publications'),
    (n, avant) => publicationsEnregistrees(membre, n, avant), true, phraseVide);
}

// --- Le pseudo ---

// Demandé une seule fois, avant la première publication ou le premier commentaire.
// Un membre n'en change plus ensuite : on doit toujours savoir qui a écrit quoi.
// L'administratrice change le sien dans ses réglages.
export function formulairePseudo(zone, page, apres) {
  zone.innerHTML = `
    <form class="formulaire" id="form-pseudo" novalidate>
      <p class="explication">${t(page.admin ? 'pseudoAvantAdmin' : 'pseudoAvant')}</p>
      <label for="pseudo">${t('tonPseudo')}</label>
      <input id="pseudo" type="text" maxlength="30" autocomplete="nickname" autocorrect="off" spellcheck="false">
      <button type="submit">${t('valider')}</button>
      <p class="message" role="status"></p>
    </form>`;
  const form = zone.querySelector('form');
  const champ = form.querySelector('input');
  const message = form.querySelector('.message');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pseudo = champ.value.trim();
    if (!pseudo) { message.textContent = t('pseudoVide'); return; }
    const bouton = form.querySelector('button');
    bouton.disabled = true;
    try {
      await choisirPseudo(pseudo);
      page.moi.pseudo = pseudo;
      pseudos.set(page.moi.id, pseudo);
      apres();
    } catch (erreur) {
      console.warn('pseudo', erreur && erreur.message);
      message.textContent = t(erreur && erreur.code === '23505' ? 'pseudoPris' : 'petitProbleme');
      bouton.disabled = false;
    }
  });
}

pseudoAvantDeVoter((zone, moi, apres) => formulairePseudo(zone, { admin: moi.role === 'administratrice', moi }, apres));

// --- Une publication et ses commentaires ---

export async function ecranPublication(page, id) {
  // Demandés tout de suite, sans attendre la publication : ils serviront juste après.
  for (const avance of [commentairesDe(id), ouvrirBrouillon('publication/' + id)]) avance.catch(() => {});
  const p = await unePublication(id);
  if (!p) return introuvable(page, 'publicationIntrouvable');
  chargerSondages([p]);
  const cleBrouillon = 'publication/' + id;
  // Une réponse que seule l'administratrice lira a son propre brouillon : le texte
  // ne peut pas se retrouver, plus tard, dans un commentaire pour tout le monde.
  const clePrivee = cleBrouillon + '/prive';
  const choixAudience = !page.admin && !p.prive && !p.en_attente;
  // Une publication privée et ses réponses : chacun voit si l'autre l'a lu.
  async function chargerCommentaires() {
    const [liste, lus] = await Promise.all([commentairesDe(id), p.prive && p.auteur ? lusPar(p.auteur) : []]);
    p.lue = lus.some((l) => l.sorte === 'publication' && l.id === p.id);
    return liste.map((c) => ({ ...c, lu: lus.some((l) => l.sorte === 'commentaire' && l.id === c.id) }));
  }
  const preparer = (liste) => Promise.all([
    chargerPseudos(liste.map((c) => c.auteur)), adressesImages(liste.flatMap((c) => c.medias || []))
  ]);
  // Ce qui est à l'écran est lu.
  function marquerLus() {
    if (!p.prive || document.hidden) return;
    lireCommentaires(id, commentaires.length ? commentaires.at(-1).id : 0).catch((erreur) => console.warn('lus', erreur && erreur.message));
  }
  let [commentaires, brouillon, brouillonPrive] = await Promise.all([
    chargerCommentaires(), ouvrirBrouillon(cleBrouillon), choixAudience ? ouvrirBrouillon(clePrivee) : ''
  ]);
  let enPrive = Boolean(brouillonPrive);
  if (enPrive) brouillon = brouillonPrive;
  const [adresses] = await Promise.all([
    adressesImages([...fichiersDe(p), ...commentaires.flatMap((c) => c.medias || [])]),
    chargerFiches([p], true),
    chargerPseudos([p.auteur, ...commentaires.map((c) => c.auteur)]),
    chargerGardees([p.id]),
    chargerBoutonsUne(),
    chargerVus()
  ]);

  // Pour un post à elle, l'administratrice change ici l'endroit où il s'affiche.
  const aPlacer = page.admin && p.auteur === page.moi.id && !p.en_attente;
  const placeDe = () => (estALaUne('publication/' + id) ? 'une' : p.place === 'ailleurs' ? 'ailleurs' : 'fil');

  // Un épisode pas encore vu : la question d'abord, la publication ensuite.
  if (!aCacher(p) || peutLire(p.episodes)) return dessiner();
  if (page.montrer(`${sansDevoiler(p)}<div id="question"></div>`)) {
    poserQuestion(document.getElementById('question'), p.episodes.id, dessiner);
  }

  function dessiner() {
    const actions = (quoi, element) => {
      const mien = element.auteur === page.moi.id;
      const garder = quoi === 'publication' ? boutonGarder(element.id) + (aPlacer ? '' : boutonALaUne(p)) : '';
      const masquer = quoi === 'publication' ? boutonMasquerPost(p) : p.en_attente || p.prive ? '' : boutonMasquer('commentaire', element);
      const repondre = quoi === 'commentaire' && !mien && !p.prive && connu(element.auteur);
      if (!mien && !page.admin && !garder && !repondre) return '';
      return `<p class="actions" data-quoi="${quoi}" data-id="${element.id}">
        ${repondre ? `<button type="button" class="lien" data-action="repondre">${t('repondre')}</button>` : ''}
        ${garder}${masquer}
        ${mien ? `<button type="button" class="lien" data-action="modifier">${t('modifier')}</button>` : ''}
        ${mien || page.admin ? `<button type="button" class="lien" data-action="supprimer">${t('supprimer')}</button>` : ''}</p>`;
    };

    if (!page.montrer(`
      <div id="page-publication">
        <article class="publication publication-seule" data-bloc>
          ${etiquette(p)}
          ${signature(p, p.creee_le, p.modifiee_le, p.lue)}${attente(p)}
          ${p.blocs
            ? `${p.titre ? `<h1 class="titre-page">${sur(p.titre)}</h1>` : ''}${dessinerBlocs(p.blocs, adresses)}`
            : `<div class="texte-du-post">${texteEtVideos(p.texte)}</div>${lesImages(p.images, adresses)}${lesMedias(p.medias)}${blocSondage(p)}`}
          ${aPlacer ? `<p class="pilules place-du-post">${pilulePlace(placeDe())}</p>` : ''}
          ${actions('publication', p)}
        </article>
        <h2 class="sous-titre">${t('commentaires')}</h2>
        <div id="liste-commentaires"></div>
        <div id="zone-commenter"></div>
      </div>`)) return;
    publicationOuverte(id);

    // Le choix change sous le doigt ; en cas de panne, il revient comme avant.
    const placer = document.querySelector('.place-du-post');
    placer?.addEventListener('click', (e) => {
      const bouton = e.target.closest('[data-pilule]');
      if (!bouton) return;
      const avant = placeDe();
      const ailleurs = p.blocs ? 'seulementDansWaatchlist' : p.oeuvres ? 'seulementSurLaFiche' : '';
      choisirPlace(bouton, avant, ailleurs, async (choix) => {
        if (choix === avant) return;
        placer.innerHTML = pilulePlace(choix);
        try {
          await placerPublication(id, choix);
          p.place = choix;
          await chargerBoutonsUne();
        } catch (erreur) {
          console.warn('place', erreur && erreur.message);
          placer.innerHTML = pilulePlace(avant);
          alert(t('petitProbleme'));
        }
      });
    });

    const liste = document.getElementById('liste-commentaires');
    const zone = document.getElementById('zone-commenter');

    function dessinerCommentaires() {
      poser(liste, commentaires.length ? commentaires.map((c) => `
        <article class="commentaire" data-bloc>
          ${signature(c, c.cree_le, c.modifie_le, c.lu)}
          <div class="texte-du-post">${texteEtVideos(c.texte)}</div>${lesMedias(c.medias)}
          ${actions('commentaire', c)}
        </article>`).join('') : `<p class="explication">${t('aucunCommentaire')}</p>`);
    }
    dessinerCommentaires();
    marquerLus();

    async function rechargerCommentaires() {
      const nouveaux = await chargerCommentaires();
      await preparer(nouveaux);
      commentaires = nouveaux;
      dessinerCommentaires();
      marquerLus();
    }
    surveiller(liste, async () => {
      if (p.choix) rafraichirSondages(document.getElementById('page-publication'));
      // Un commentaire est en train d'être modifié, ou sa vidéo regardée.
      if (liste.querySelector('form') || filmEnLecture(liste)) return;
      const nouveaux = await chargerCommentaires();
      if (JSON.stringify(nouveaux) === JSON.stringify(commentaires) || liste.querySelector('form')) return;
      await preparer(nouveaux);
      commentaires = nouveaux;
      dessinerCommentaires();
      marquerLus();
    });

    if (page.moi.pseudo) formulaireCommenter();
    else {
      zone.innerHTML = `<button type="button" id="commencer">${t('commenter')}</button>`;
      document.getElementById('commencer').addEventListener('click', () =>
        formulairePseudo(zone, page, formulaireCommenter));
    }

    function formulaireCommenter() {
      const cle = enPrive ? clePrivee : cleBrouillon;
      const vider = () => {
        finirBrouillon(cle);
        oublierMedias(cle);
        brouillon = '';
        formulaireCommenter();
      };
      formulaireTexte(zone, {
        avant: choixAudience ? `<div class="pilules">${piluleAudience(enPrive)}</div>` : '',
        etiquetteChamp: t(enPrive ? 'tonMessage' : 'tonCommentaire'), bouton: t('envoyer'), max: 2000, lignes: 3,
        valeur: brouillon, medias: mediasEnCours(cle),
        mentions: () => (enPrive || p.prive ? null : page.moi.id),
        frappe: (v) => { brouillon = v; noterBrouillon(cle, v); },
        action: async (texte) => {
          if (enPrive) {
            prevenir('message', await envoyerMessage(page.moi.id, texte, { publicationId: id, medias: mediasEnCours(cle) }));
            vider();
            zone.querySelector('.message').innerHTML = `${t('messageEnvoye')} <a href="#/messages">${t('voirConversation')}</a>`;
            return;
          }
          const nouveau = await commenter(id, texte, mediasEnCours(cle));
          prevenir('commentaire', nouveau);
          vider();
          await rechargerCommentaires();
        }
      });
      zone.querySelector('[data-pilule]')?.addEventListener('click', (e) => choisirAudience(e.currentTarget, enPrive, (choix) => {
        if (choix === enPrive || zone.querySelector('.enregistrement')) return; // le micro est ouvert
        // Le texte déjà tapé suit le choix, et le vocal aussi.
        finirBrouillon(cle);
        enPrive = choix;
        deplacerMedias(cle, enPrive ? clePrivee : cleBrouillon);
        if (brouillon) noterBrouillon(enPrive ? clePrivee : cleBrouillon, brouillon);
        formulaireCommenter();
      }));
    }

    // Répondre à quelqu'un : son nom est déjà écrit, et il sera prévenu.
    function repondre(commentaire) {
      const nom = `@${nomBrut(commentaire.auteur)} `;
      if (enPrive) { // la réponse que seule l'administratrice lira reste dans son brouillon
        enPrive = false;
        brouillon = '';
      }
      if (!brouillon.startsWith(nom)) brouillon = nom + brouillon;
      noterBrouillon(cleBrouillon, brouillon);
      if (!page.moi.pseudo) { document.getElementById('commencer')?.click(); return; }
      formulaireCommenter();
      const champ = zone.querySelector('textarea');
      champ.focus({ preventScroll: true });
      champ.setSelectionRange(champ.value.length, champ.value.length);
      champ.scrollIntoView({ block: 'center' });
    }

    async function supprimer(bouton, estPublication, cible) {
      if (!confirm(t(estPublication ? 'confirmerSuppression' : 'confirmerSuppressionCommentaire'))) return;
      bouton.disabled = true;
      try {
        if (estPublication) {
          // Pour la Watchlist, une modification commencée part avec la publication.
          const reste = p.blocs && lireBrouillonDeBlocs(await ouvrirBrouillon('watchlist/' + id));
          await supprimerPublication(id, [...new Set([...fichiersDe(p), ...commentaires.flatMap((c) => c.medias || []), ...(reste ? fichiersDesBlocs(reste.blocs) : [])])]);
          if (reste) finirBrouillon('watchlist/' + id);
          remplacer('#/' + (p.blocs ? 'watchlist' : p.oeuvres ? adresseDiscussion(p.oeuvres, p.episodes) : 'fil'));
        } else {
          await supprimerCommentaire(cible, commentaires.find((c) => c.id === cible)?.medias);
          await rechargerCommentaires();
        }
      } catch (erreur) {
        console.warn('supprimer', erreur && erreur.message);
        bouton.disabled = false;
        alert(t('petitProbleme'));
      }
    }

    function modifier(bloc, estPublication, cible) {
      const element = estPublication ? p : commentaires.find((c) => c.id === cible);
      // Après une modification, on redessine la publication entière ou seulement les commentaires.
      const recharger = () => {
        if (!estPublication) return rechargerCommentaires();
        if (zone.isConnected) return ecranPublication(page, id);
      };
      bloc.querySelector('.actions').remove();
      formulaireTexte(bloc.querySelector('.texte-du-post'), {
        etiquetteChamp: t(estPublication ? 'tonTexte' : 'tonCommentaire'), bouton: t('enregistrer'),
        max: estPublication ? 5000 : 2000, lignes: 5, valeur: element.texte,
        mentions: () => (p.prive ? null : page.moi.id),
        // Un vocal dit pourquoi on recommande, des images non.
        videPermis: element.medias?.length > 0 || (estPublication && p.images.length > 0 && !p.recommandation),
        annuler: recharger,
        action: async (texte) => {
          await (estPublication ? modifierPublication : modifierCommentaire)(cible, texte);
          await recharger();
        }
      });
    }

    document.getElementById('page-publication').addEventListener('click', (e) => {
      const garder = e.target.closest('[data-garder]');
      if (garder) { basculerGarde(garder); return; }
      const favori = e.target.closest('[data-favori]');
      if (favori) { basculerFavori(favori); return; }
      const bouton = e.target.closest('[data-action]');
      if (!bouton) return;
      const { quoi, id: numero } = bouton.parentElement.dataset;
      if (bouton.dataset.action === 'repondre') repondre(commentaires.find((c) => c.id === Number(numero)));
      else if (bouton.dataset.action === 'supprimer') supprimer(bouton, quoi === 'publication', Number(numero));
      else if (quoi === 'publication' && p.blocs) location.hash = `#/publication/${id}/modifier`;
      else modifier(bouton.closest('[data-bloc]'), quoi === 'publication', Number(numero));
    });
  }
}

let compteur = 0;

// Un petit formulaire avec un seul champ de texte (commenter, modifier).
export function formulaireTexte(place, options) {
  const numero = 'champ-' + (++compteur);
  const form = document.createElement('form');
  form.className = 'formulaire';
  form.noValidate = true;
  form.innerHTML = `
    ${options.avant || ''}
    <label for="${numero}">${options.etiquetteChamp}</label>
    <textarea id="${numero}" rows="${options.lignes}" maxlength="${options.max}"></textarea>
    ${options.images || options.medias ? champMedias({ images: Boolean(options.images), medias: Boolean(options.medias) }) : ''}
    <button type="submit">${options.bouton}</button>
    ${options.annuler ? `<button type="button" class="lien">${t('annuler')}</button>` : ''}
    <p class="message" role="status"></p>`;
  if (options.annuler) place.replaceWith(form); // modifier : le formulaire prend la place du texte
  else place.replaceChildren(form);
  const champ = form.querySelector('textarea');
  const message = form.querySelector('.message');
  champ.value = options.valeur;
  // « images » : la liste où ranger celles que la personne choisit.
  const preparation = options.images && brancherImages(form, options.images);
  // « medias » : pareil, pour le vocal et la vidéo. On n'envoie rien pendant qu'on enregistre.
  const capture = options.medias && brancherMedias(form, options.medias, () => {
    form.querySelector('button[type=submit]').disabled = Boolean(capture?.enregistre);
  });
  if (options.frappe) champ.addEventListener('input', () => options.frappe(champ.value));
  if (options.mentions) brancherMentions(champ, options.mentions, true);
  if (options.annuler) form.querySelector('button.lien').addEventListener('click', options.annuler);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const texte = champ.value.trim();
    if (preparation?.enPreparation || capture?.enregistre) return;
    if (!texte && !options.videPermis && !options.images?.length && !options.medias?.length) { message.textContent = t('ecrisQuelqueChose'); return; }
    const bouton = form.querySelector('button[type=submit]');
    bouton.disabled = true;
    try {
      await options.action(await avecVraisLiens(texte));
    } catch (erreur) {
      console.warn('envoi', erreur && erreur.message);
      message.textContent = t('petitProbleme');
      bouton.disabled = false;
    }
  });
}
