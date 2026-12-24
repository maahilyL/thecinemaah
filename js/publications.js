// Publier, commenter, lire : tout ce qui concerne les publications.
// Deux niveaux : sur une œuvre, ou sur un épisode précis.
// Celles de la Watchlist, faites de blocs, s'écrivent dans watchlist.js.

import {
  publicationsDe, publicationsDuFil, unePublication, publier, modifierPublication,
  supprimerPublication, commentairesDe, commenter, modifierCommentaire,
  supprimerCommentaire, lesPseudos, choisirPseudo, adressesImages,
  uneFiche, unEpisode, prevenir,
  lesquellesEnregistrees, enregistrerPublication, retirerEnregistrement, publicationsEnregistrees
} from './donnees.js';
import { t, combien, momentLisible } from './textes.js';
import { sur, selonLangue, introuvable, surveiller } from './commun.js';
import { reduireImage } from './images.js';
import { publicationOuverte } from './nouveautes.js';
import { remplacer } from './navigation.js';
import { chargerBoutonsUne, boutonUne, preparerLaUne, rafraichirLaUne } from './une.js';
import {
  lesImages, imagesDe, imagesDesBlocs, lireBrouillonDeBlocs, dessinerBlocs, resume, chargerFiches, basculerFavori
} from './blocs.js';
import { ouvrirBrouillon, noterBrouillon, finirBrouillon, oublierCopies } from './brouillons.js';

const IMAGES_MAX = 4;

// --- Les pseudos, gardés en mémoire et rechargés si un auteur est inconnu ---

let pseudos = new Map();

export async function chargerPseudos(auteurs) {
  if (auteurs.every((a) => !a || pseudos.has(a))) return;
  pseudos = new Map((await lesPseudos()).map((p) => [p.id, p.pseudo]));
}

const nomDe = (auteur) => sur(pseudos.get(auteur) || t('ancienMembre'));

export function oublierPseudos() {
  pseudos = new Map();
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

async function basculerGarde(bouton) {
  const id = Number(bouton.dataset.garder);
  bouton.disabled = true;
  try {
    if (gardees.has(id)) { await retirerEnregistrement(id); gardees.delete(id); }
    else { await enregistrerPublication(id); gardees.add(id); }
    bouton.outerHTML = boutonGarder(id);
  } catch (erreur) {
    console.warn('enregistrer', erreur && erreur.message);
    bouton.disabled = false;
    alert(t('petitProbleme'));
  }
}

// --- Afficher des publications ---

const adresseNiveau = (oeuvre, episode) => `oeuvre/${oeuvre.adresse}`
  + (episode ? `/saison-${episode.saison}/episode-${episode.numero}` : '');

function etiquette(p) {
  if (p.blocs) return `<a class="etiquette" href="#/watchlist">${t('watchlist')}</a>`;
  const precision = p.episodes
    ? ` · ${t('saison')} ${p.episodes.saison}, ${t('episode').toLowerCase()} ${p.episodes.numero}` : '';
  return `<a class="etiquette" href="#/${sur(adresseNiveau(p.oeuvres, p.episodes))}">${sur(selonLangue(p.oeuvres, 'titre'))}${precision}</a>`;
}

// « element » : une publication ou un commentaire.
export function signature(element, date, modifie) {
  return `<p class="signature"><strong>${nomDe(element.auteur)}</strong>${element.recommandation ? ` ${t('recommande')}` : ''}
    <span class="discret">${momentLisible(date)}${modifie ? ` (${t('modifie')})` : ''}</span></p>`;
}

// Sur une fiche que l'administratrice n'a pas encore ouverte.
const attente = (p) => (p.en_attente ? `<p class="discret">${t('enAttente')}</p>` : '');

// Dans le fil, le dernier commentaire est montré sous la publication.
function dernierCommentaire(p) {
  const c = p.dernier && p.dernier[0];
  if (!c) return '';
  return `<a class="dernier-commentaire" href="#/publication/${p.id}">
    <strong>${nomDe(c.auteur)}</strong> <span class="discret">${momentLisible(c.cree_le)}</span>
    <span class="texte texte-court">${sur(c.texte)}</span></a>`;
}

function carte(p, adresses, avecEtiquette) {
  const n = p.commentaires[0]?.count || 0;
  return `<article class="publication">
    ${avecEtiquette ? etiquette(p) : ''}
    ${signature(p, p.creee_le, p.modifiee_le)}${attente(p)}
    ${p.blocs ? resume(p, adresses) : ''}
    ${p.texte ? `<p class="texte texte-court">${sur(p.texte)}</p>` : ''}
    ${lesImages(p.images, adresses)}
    ${dernierCommentaire(p)}
    <p class="actions">
      <a class="retour" href="#/publication/${p.id}">${n ? combien(n, 'commentaire') : t('commenter')}</a>
      ${boutonGarder(p.id)}
      ${p.en_attente ? '' : boutonUne('publication/' + p.id)}
    </p>
  </article>`;
}

// Remplit une zone avec des publications, un bouton pour voir les plus anciennes,
// et la garde à jour tant qu'elle est à l'écran. « aussi » : à rafraîchir en même temps.
export async function remplir(zone, charger, avecEtiquette, phraseVide, aussi) {
  const LOT = 20;
  let affiche = ''; // ce qui est montré, pour savoir si quelque chose a changé
  let ancienneOuverte = false;

  async function dessiner(liste, avant) {
    const [adresses] = await Promise.all([
      adressesImages(liste.flatMap(imagesDe)),
      chargerFiches(liste),
      chargerPseudos(liste.flatMap((p) => [p.auteur, ...(p.dernier || []).map((c) => c.auteur)])),
      chargerGardees(liste.map((p) => p.id)),
      chargerBoutonsUne()
    ]);
    if (avant) zone.querySelector('.plus-anciennes')?.remove();
    else {
      affiche = JSON.stringify(liste);
      zone.innerHTML = liste.length ? '' : `<p class="explication">${phraseVide}</p>`;
    }
    zone.insertAdjacentHTML('beforeend',
      liste.map((p) => carte(p, adresses, avecEtiquette)).join('')
      + (liste.length === LOT ? `<button type="button" class="lien plus-anciennes">${t('plusAnciennes')}</button>` : ''));
    const bouton = zone.querySelector('.plus-anciennes');
    bouton?.addEventListener('click', async () => {
      bouton.disabled = true;
      ancienneOuverte = true;
      const derniere = liste.at(-1);
      try { await dessiner(await charger(LOT, derniere), derniere); } catch (erreur) {
        console.warn('suite', erreur && erreur.message);
        bouton.disabled = false;
      }
    });
  }

  zone.addEventListener('click', (e) => {
    const bouton = e.target.closest('[data-garder]');
    if (bouton) basculerGarde(bouton);
  });
  zone.innerHTML = `<p class="explication">${t('chargement')}</p>`;
  try {
    await dessiner(await charger(LOT));
  } catch (erreur) {
    console.warn('publications', erreur && erreur.message);
    zone.innerHTML = `<p class="explication">${t('petitProbleme')}</p>`;
  }
  surveiller(zone, async () => {
    // Ne pas faire bouger la page de quelqu'un qui est en train de lire plus bas.
    if (ancienneOuverte || zone.getBoundingClientRect().top < -50) return;
    await aussi?.();
    const liste = await charger(LOT);
    if (JSON.stringify(liste) !== affiche && !ancienneOuverte) await dessiner(liste);
  });
}

// Le bloc placé au bas d'une fiche ou d'un épisode.
export function blocPublications(oeuvre, episode) {
  return `<section class="publications">
    <a class="bouton" href="#/${sur(adresseNiveau(oeuvre, episode))}/publier">${t('publier')}</a>
    <div id="publications"></div>
  </section>`;
}

export function remplirPublications(oeuvre, episode) {
  const zone = document.getElementById('publications');
  if (zone) {
    remplir(zone, (n, avant) => publicationsDe(oeuvre.id, episode ? episode.id : null, n, avant),
      false, t('discussionVide'));
  }
}

export function remplirEnregistrees(membre, phraseVide) {
  remplir(document.getElementById('publications'),
    (n, avant) => publicationsEnregistrees(membre, n, avant), true, phraseVide);
}

export async function ecranFil(page) {
  const une = await preparerLaUne({ chargerPseudos, nomDe });
  if (page.montrer(`
    <p class="bienvenue">${t(page.admin ? 'bienvenueAdministratrice' : 'bienvenue')}</p>
    ${une}
    <div id="publications"></div>`)) {
    remplir(document.getElementById('publications'), publicationsDuFil, true, t('filVide'), rafraichirLaUne);
  }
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

// --- Publier ---

// Le texte en cours est gardé par brouillons.js ; les images, seulement
// tant que l'appli reste ouverte.
const imagesEnCours = new Map();

export function oublierBrouillons() {
  imagesEnCours.clear();
  oublierCopies();
}

// « recommander » : sur une œuvre entière, et il faut dire pourquoi.
export async function ecranPublier(page, adresse, saison, numero, recommander) {
  const oeuvre = await uneFiche(adresse);
  if (!oeuvre) return introuvable(page);
  const episode = numero ? await unEpisode(oeuvre.id, saison, numero) : null;
  if (numero && !episode) return introuvable(page);

  const niveau = adresseNiveau(oeuvre, episode);
  const cle = recommander ? 'recommander/' + oeuvre.adresse : niveau;
  const brouillon = await ouvrirBrouillon(cle);
  const titre = selonLangue(oeuvre, 'titre');
  const precision = episode
    ? `${t('saison')} ${saison}, ${t('episode').toLowerCase()} ${numero} : ${selonLangue(episode, 'titre')}` : '';
  if (!page.montrer(`
    <h1 class="titre-page">${t(recommander ? 'recommander' : 'publier')}</h1>
    <p class="discret">${sur(precision ? `${titre} · ${precision}` : titre)}</p>
    <div id="zone-publier"></div>`)) return;

  const zone = document.getElementById('zone-publier');
  if (page.moi.pseudo) formulairePublier();
  else formulairePseudo(zone, page, formulairePublier);

  function formulairePublier() {
    if (!imagesEnCours.has(cle)) imagesEnCours.set(cle, []);
    const images = imagesEnCours.get(cle);
    zone.innerHTML = `
      <form class="formulaire" id="form-publier" novalidate>
        <label for="texte">${t(recommander ? 'pourquoi' : 'tonTexte')}</label>
        <textarea id="texte" rows="7" maxlength="5000"></textarea>
        <div class="apercus" id="apercus"></div>
        <label class="bouton-image">${t('ajouterImages')}
          <input type="file" id="choix-images" accept="image/*" multiple>
        </label>
        <button type="submit">${t(recommander ? 'recommander' : 'publier')}</button>
        <p class="message" role="status"></p>
      </form>`;
    const form = zone.querySelector('form');
    const texte = form.querySelector('textarea');
    const choix = document.getElementById('choix-images');
    const apercus = document.getElementById('apercus');
    const message = form.querySelector('.message');
    const envoyer = form.querySelector('button[type=submit]');
    let reductions = 0;

    texte.value = brouillon;
    texte.addEventListener('input', () => { noterBrouillon(cle, texte.value); regler(); });

    // Pour recommander, le bouton ne s'allume que quand on a dit pourquoi.
    function regler() { envoyer.disabled = reductions > 0 || Boolean(recommander && !texte.value.trim()); }
    regler();

    function dessinerApercus() {
      apercus.innerHTML = '';
      images.forEach((image, i) => {
        const cadre = document.createElement('div');
        const vue = document.createElement('img');
        vue.src = URL.createObjectURL(image);
        vue.alt = '';
        vue.onload = () => URL.revokeObjectURL(vue.src);
        const retirer = document.createElement('button');
        retirer.type = 'button';
        retirer.textContent = '×';
        retirer.setAttribute('aria-label', `${t('retirerImage')} ${i + 1}`);
        retirer.addEventListener('click', () => { images.splice(images.indexOf(image), 1); dessinerApercus(); });
        cadre.append(vue, retirer);
        apercus.append(cadre);
      });
    }
    dessinerApercus();

    choix.addEventListener('change', async () => {
      const fichiers = [...choix.files];
      choix.value = '';
      message.textContent = t('preparationImages');
      reductions += 1;
      regler();
      let souci = '';
      for (const fichier of fichiers) {
        if (images.length >= IMAGES_MAX) { souci = t('quatreImages'); break; }
        try { images.push(await reduireImage(fichier)); } catch (erreur) {
          console.warn('image', erreur && erreur.message);
          souci = t('imageIllisible');
        }
      }
      reductions -= 1;
      regler();
      message.textContent = souci;
      dessinerApercus();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!texte.value.trim() && !images.length) { message.textContent = t('ecrisQuelqueChose'); return; }
      envoyer.disabled = true;
      message.textContent = t('publicationEnCours');
      try {
        const nouvelle = await publier({
          oeuvreId: oeuvre.id, episodeId: episode ? episode.id : null,
          texte: texte.value.trim(), images, dossier: page.moi.id, recommandation: Boolean(recommander)
        });
        finirBrouillon(cle);
        imagesEnCours.delete(cle);
        prevenir('publication', nouvelle);
        if (form.isConnected) remplacer('#/' + niveau);
      } catch (erreur) {
        console.warn('publier', erreur && erreur.message);
        message.textContent = t('petitProbleme');
        envoyer.disabled = false;
      }
    });
  }
}

// --- Une publication et ses commentaires ---

export async function ecranPublication(page, id) {
  const p = await unePublication(id);
  if (!p) return introuvable(page, 'publicationIntrouvable');
  const cleBrouillon = 'publication/' + id;
  let [commentaires, brouillon] = await Promise.all([commentairesDe(id), ouvrirBrouillon(cleBrouillon)]);
  const [adresses] = await Promise.all([
    adressesImages(imagesDe(p)),
    chargerFiches([p], true),
    chargerPseudos([p.auteur, ...commentaires.map((c) => c.auteur)]),
    chargerGardees([p.id]),
    chargerBoutonsUne()
  ]);

  const actions = (quoi, element) => {
    const mien = element.auteur === page.moi.id;
    const garder = quoi === 'publication' ? boutonGarder(element.id) + (p.en_attente ? '' : boutonUne('publication/' + element.id)) : '';
    if (!mien && !page.admin && !garder) return '';
    return `<p class="actions" data-quoi="${quoi}" data-id="${element.id}">
      ${garder}
      ${mien ? `<button type="button" class="lien" data-action="modifier">${t('modifier')}</button>` : ''}
      ${mien || page.admin ? `<button type="button" class="lien" data-action="supprimer">${t('supprimer')}</button>` : ''}</p>`;
  };

  if (!page.montrer(`
    <div id="page-publication">
      <article class="publication publication-seule" data-bloc>
        ${etiquette(p)}
        ${signature(p, p.creee_le, p.modifiee_le)}${attente(p)}
        ${p.blocs
          ? `${p.titre ? `<h1 class="titre-page">${sur(p.titre)}</h1>` : ''}${dessinerBlocs(p.blocs, adresses)}`
          : `<p class="texte">${sur(p.texte)}</p>${lesImages(p.images, adresses)}`}
        ${actions('publication', p)}
      </article>
      <h2 class="sous-titre">${t('commentaires')}</h2>
      <div id="liste-commentaires"></div>
      <div id="zone-commenter"></div>
    </div>`)) return;
  publicationOuverte(id);

  const liste = document.getElementById('liste-commentaires');
  const zone = document.getElementById('zone-commenter');

  function dessinerCommentaires() {
    liste.innerHTML = commentaires.length ? commentaires.map((c) => `
      <article class="commentaire" data-bloc>
        ${signature(c, c.cree_le, c.modifie_le)}
        <p class="texte">${sur(c.texte)}</p>
        ${actions('commentaire', c)}
      </article>`).join('') : `<p class="explication">${t('aucunCommentaire')}</p>`;
  }
  dessinerCommentaires();

  async function rechargerCommentaires() {
    const nouveaux = await commentairesDe(id);
    await chargerPseudos(nouveaux.map((c) => c.auteur));
    commentaires = nouveaux;
    dessinerCommentaires();
  }
  surveiller(liste, async () => {
    if (liste.querySelector('form')) return; // un commentaire est en train d'être modifié
    const nouveaux = await commentairesDe(id);
    if (JSON.stringify(nouveaux) === JSON.stringify(commentaires) || liste.querySelector('form')) return;
    await chargerPseudos(nouveaux.map((c) => c.auteur));
    commentaires = nouveaux;
    dessinerCommentaires();
  });

  if (page.moi.pseudo) formulaireCommenter();
  else {
    zone.innerHTML = `<button type="button" id="commencer">${t('commenter')}</button>`;
    document.getElementById('commencer').addEventListener('click', () =>
      formulairePseudo(zone, page, formulaireCommenter));
  }

  function formulaireCommenter() {
    formulaireTexte(zone, {
      etiquetteChamp: t('tonCommentaire'), bouton: t('envoyer'), max: 2000, lignes: 3,
      valeur: brouillon,
      frappe: (v) => noterBrouillon(cleBrouillon, v),
      action: async (texte) => {
        const nouveau = await commenter(id, texte);
        prevenir('commentaire', nouveau);
        finirBrouillon(cleBrouillon);
        brouillon = '';
        formulaireCommenter();
        await rechargerCommentaires();
      }
    });
  }

  async function supprimer(bouton, estPublication, cible) {
    if (!confirm(t(estPublication ? 'confirmerSuppression' : 'confirmerSuppressionCommentaire'))) return;
    bouton.disabled = true;
    try {
      if (estPublication) {
        // Pour la Watchlist, une modification commencée part avec la publication.
        const reste = p.blocs && lireBrouillonDeBlocs(await ouvrirBrouillon('watchlist/' + id));
        await supprimerPublication(id, [...new Set([...imagesDe(p), ...(reste ? imagesDesBlocs(reste.blocs) : [])])]);
        if (reste) finirBrouillon('watchlist/' + id);
        remplacer('#/' + (p.blocs ? 'watchlist' : adresseNiveau(p.oeuvres, p.episodes)));
      } else {
        await supprimerCommentaire(cible);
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
    formulaireTexte(bloc.querySelector('.texte'), {
      etiquetteChamp: t(estPublication ? 'tonTexte' : 'tonCommentaire'), bouton: t('enregistrer'),
      max: estPublication ? 5000 : 2000, lignes: 5, valeur: element.texte,
      videPermis: estPublication && p.images.length > 0 && !p.recommandation,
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
    if (bouton.dataset.action === 'supprimer') supprimer(bouton, quoi === 'publication', Number(numero));
    else if (quoi === 'publication' && p.blocs) location.hash = `#/publication/${id}/modifier`;
    else modifier(bouton.closest('[data-bloc]'), quoi === 'publication', Number(numero));
  });
}

let compteur = 0;

// Un petit formulaire avec un seul champ de texte (commenter, modifier).
function formulaireTexte(place, options) {
  const numero = 'champ-' + (++compteur);
  const form = document.createElement('form');
  form.className = 'formulaire';
  form.noValidate = true;
  form.innerHTML = `
    <label for="${numero}">${options.etiquetteChamp}</label>
    <textarea id="${numero}" rows="${options.lignes}" maxlength="${options.max}"></textarea>
    <button type="submit">${options.bouton}</button>
    ${options.annuler ? `<button type="button" class="lien">${t('annuler')}</button>` : ''}
    <p class="message" role="status"></p>`;
  if (options.annuler) place.replaceWith(form); // modifier : le formulaire prend la place du texte
  else place.replaceChildren(form);
  const champ = form.querySelector('textarea');
  const message = form.querySelector('.message');
  champ.value = options.valeur;
  if (options.frappe) champ.addEventListener('input', () => options.frappe(champ.value));
  form.querySelector('button.lien')?.addEventListener('click', options.annuler);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const texte = champ.value.trim();
    if (!texte && !options.videPermis) { message.textContent = t('ecrisQuelqueChose'); return; }
    const bouton = form.querySelector('button[type=submit]');
    bouton.disabled = true;
    try {
      await options.action(texte);
    } catch (erreur) {
      console.warn('envoi', erreur && erreur.message);
      message.textContent = t('petitProbleme');
      bouton.disabled = false;
    }
  });
}
