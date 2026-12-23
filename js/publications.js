// Publier, commenter, lire : tout ce qui concerne les publications.
// Deux niveaux : sur une œuvre, ou sur un épisode précis.

import {
  publicationsDe, publicationsDuFil, unePublication, publier, modifierPublication,
  supprimerPublication, commentairesDe, commenter, modifierCommentaire,
  supprimerCommentaire, lesPseudos, choisirPseudo, adressesImages,
  uneFiche, unEpisode
} from './donnees.js';
import { t, combien, momentLisible } from './textes.js';
import { sur, selonLangue, lienRetour, introuvable } from './commun.js';
import { reduireImage } from './images.js';

const IMAGES_MAX = 4;

// --- Les pseudos, gardés en mémoire et rechargés si un auteur est inconnu ---

let pseudos = new Map();

async function chargerPseudos(auteurs) {
  if (auteurs.every((a) => !a || pseudos.has(a))) return;
  pseudos = new Map((await lesPseudos()).map((p) => [p.id, p.pseudo]));
}

const nomDe = (auteur) => sur(pseudos.get(auteur) || t('ancienMembre'));

export function oublierPseudos() {
  pseudos = new Map();
}

// --- Afficher des publications ---

const adresseNiveau = (oeuvre, episode) => `oeuvre/${oeuvre.adresse}`
  + (episode ? `/saison-${episode.saison}/episode-${episode.numero}` : '');

function etiquette(p) {
  const precision = p.episodes
    ? ` · ${t('saison')} ${p.episodes.saison}, ${t('episode').toLowerCase()} ${p.episodes.numero}` : '';
  return `<a class="etiquette" href="#/${sur(adresseNiveau(p.oeuvres, p.episodes))}">${sur(selonLangue(p.oeuvres, 'titre'))}${precision}</a>`;
}

function signature(auteur, date, modifie) {
  return `<p class="signature"><strong>${nomDe(auteur)}</strong>
    <span class="discret">${momentLisible(date)}${modifie ? ` (${t('modifie')})` : ''}</span></p>`;
}

function lesImages(chemins, adresses) {
  const visibles = chemins.filter((c) => adresses.has(c));
  if (!visibles.length) return '';
  return `<div class="images images-${visibles.length}">${visibles.map((c) =>
    `<img src="${sur(adresses.get(c))}" alt="${t('imageJointe')}" loading="lazy">`).join('')}</div>`;
}

function carte(p, adresses, avecEtiquette) {
  const n = p.commentaires[0]?.count || 0;
  return `<article class="publication">
    ${avecEtiquette ? etiquette(p) : ''}
    ${signature(p.auteur, p.creee_le, p.modifiee_le)}
    ${p.texte ? `<p class="texte texte-court">${sur(p.texte)}</p>` : ''}
    ${lesImages(p.images, adresses)}
    <a class="retour" href="#/publication/${p.id}">${n ? combien(n, 'commentaire') : t('commenter')}</a>
  </article>`;
}

// Remplit une zone avec des publications, et un bouton pour voir les plus anciennes.
async function remplir(zone, charger, avecEtiquette, phraseVide) {
  const LOT = 20;
  async function suite(avant) {
    const liste = await charger(LOT, avant);
    const [adresses] = await Promise.all([
      adressesImages(liste.flatMap((p) => p.images)),
      chargerPseudos(liste.map((p) => p.auteur))
    ]);
    zone.querySelector('.plus-anciennes')?.remove();
    if (!liste.length && !avant) {
      zone.innerHTML = `<p class="explication">${phraseVide}</p>`;
      return;
    }
    if (!avant) zone.innerHTML = '';
    zone.insertAdjacentHTML('beforeend',
      liste.map((p) => carte(p, adresses, avecEtiquette)).join('')
      + (liste.length === LOT ? `<button type="button" class="lien plus-anciennes">${t('plusAnciennes')}</button>` : ''));
    const bouton = zone.querySelector('.plus-anciennes');
    bouton?.addEventListener('click', async () => {
      bouton.disabled = true;
      try { await suite(liste.at(-1).id); } catch (erreur) {
        console.warn('suite', erreur && erreur.message);
        bouton.disabled = false;
      }
    });
  }
  zone.innerHTML = `<p class="explication">${t('chargement')}</p>`;
  try {
    await suite();
  } catch (erreur) {
    console.warn('publications', erreur && erreur.message);
    zone.innerHTML = `<p class="explication">${t('petitProbleme')}</p>`;
  }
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

export function ecranFil(page) {
  if (page.montrer(`
    <p class="bienvenue">${t(page.admin ? 'bienvenueAdministratrice' : 'bienvenue')}</p>
    <div id="publications"></div>`)) {
    remplir(document.getElementById('publications'), publicationsDuFil, true, t('filVide'));
  }
}

// --- Le pseudo ---

function formulairePseudo(zone, page, explication, apres) {
  zone.innerHTML = `
    <form class="formulaire" id="form-pseudo" novalidate>
      <p class="explication">${explication}</p>
      <label for="pseudo">${t('tonPseudo')}</label>
      <input id="pseudo" type="text" maxlength="30" autocomplete="nickname" autocorrect="off" spellcheck="false">
      <button type="submit">${t('valider')}</button>
      <p class="message" role="status"></p>
    </form>`;
  const form = zone.querySelector('form');
  const champ = form.querySelector('input');
  const message = form.querySelector('.message');
  champ.value = page.moi.pseudo || '';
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

export function ecranPseudo(page) {
  if (!page.montrer(`<h1 class="titre-page">${t('monPseudo')}</h1><div id="zone-pseudo"></div>`)) return;
  const zone = document.getElementById('zone-pseudo');
  formulairePseudo(zone, page, t('pseudoExplication'), () => {
    zone.querySelector('.message').textContent = t('enregistre');
    zone.querySelector('button').disabled = false;
  });
}

// --- Publier ---

// Ce qui est en train d'être écrit. Le texte est aussi gardé sur le téléphone,
// pour ne pas le perdre si l'iPhone ferme l'appli ; les images, seulement en mémoire.
const CLE_BROUILLON = 'brouillon:';
const imagesEnCours = new Map();

export function oublierBrouillons() {
  imagesEnCours.clear();
  Object.keys(localStorage).filter((c) => c.startsWith(CLE_BROUILLON))
    .forEach((c) => localStorage.removeItem(c));
}

export async function ecranPublier(page, adresse, saison, numero) {
  const oeuvre = await uneFiche(adresse);
  if (!oeuvre) return introuvable(page);
  const episode = numero ? await unEpisode(oeuvre.id, saison, numero) : null;
  if (numero && !episode) return introuvable(page);

  const niveau = adresseNiveau(oeuvre, episode);
  const titre = selonLangue(oeuvre, 'titre');
  const precision = episode
    ? `${t('saison')} ${saison}, ${t('episode').toLowerCase()} ${numero} : ${selonLangue(episode, 'titre')}` : '';
  if (!page.montrer(`
    ${lienRetour('#/' + niveau, titre)}
    <h1 class="titre-page">${t('publier')}</h1>
    <p class="discret">${sur(precision ? `${titre} · ${precision}` : titre)}</p>
    <div id="zone-publier"></div>`)) return;

  const zone = document.getElementById('zone-publier');
  if (page.moi.pseudo) formulairePublier();
  else formulairePseudo(zone, page, t('pseudoAvant'), formulairePublier);

  function formulairePublier() {
    const cle = CLE_BROUILLON + niveau;
    if (!imagesEnCours.has(niveau)) imagesEnCours.set(niveau, []);
    const images = imagesEnCours.get(niveau);
    zone.innerHTML = `
      <form class="formulaire" id="form-publier" novalidate>
        <label for="texte">${t('tonTexte')}</label>
        <textarea id="texte" rows="7" maxlength="5000"></textarea>
        <div class="apercus" id="apercus"></div>
        <label class="bouton-image">${t('ajouterImages')}
          <input type="file" id="choix-images" accept="image/*" multiple>
        </label>
        <button type="submit">${t('publier')}</button>
        <p class="message" role="status"></p>
      </form>`;
    const form = zone.querySelector('form');
    const texte = form.querySelector('textarea');
    const choix = document.getElementById('choix-images');
    const apercus = document.getElementById('apercus');
    const message = form.querySelector('.message');
    const envoyer = form.querySelector('button[type=submit]');
    let reductions = 0;

    texte.value = localStorage.getItem(cle) || '';
    texte.addEventListener('input', () => localStorage.setItem(cle, texte.value));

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
      envoyer.disabled = true;
      let souci = '';
      for (const fichier of fichiers) {
        if (images.length >= IMAGES_MAX) { souci = t('quatreImages'); break; }
        try { images.push(await reduireImage(fichier)); } catch (erreur) {
          console.warn('image', erreur && erreur.message);
          souci = t('imageIllisible');
        }
      }
      reductions -= 1;
      envoyer.disabled = reductions > 0;
      message.textContent = souci;
      dessinerApercus();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!texte.value.trim() && !images.length) { message.textContent = t('ecrisQuelqueChose'); return; }
      envoyer.disabled = true;
      message.textContent = t('publicationEnCours');
      try {
        await publier({
          oeuvreId: oeuvre.id, episodeId: episode ? episode.id : null,
          texte: texte.value.trim(), images, dossier: page.moi.id
        });
        localStorage.removeItem(cle);
        imagesEnCours.delete(niveau);
        // « replace » : revenir en arrière ne ramène pas sur le formulaire vide.
        if (form.isConnected) location.replace('#/' + niveau);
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
  const [commentaires, adresses] = await Promise.all([commentairesDe(id), adressesImages(p.images)]);
  await chargerPseudos([p.auteur, ...commentaires.map((c) => c.auteur)]);

  const actions = (quoi, element) => {
    const mien = element.auteur === page.moi.id;
    if (!mien && !page.admin) return '';
    return `<p class="actions" data-quoi="${quoi}" data-id="${element.id}">
      ${mien ? `<button type="button" class="lien" data-action="modifier">${t('modifier')}</button>` : ''}
      <button type="button" class="lien" data-action="supprimer">${t('supprimer')}</button></p>`;
  };

  if (!page.montrer(`
    <article class="publication publication-seule" data-bloc>
      ${etiquette(p)}
      ${signature(p.auteur, p.creee_le, p.modifiee_le)}
      <p class="texte">${sur(p.texte)}</p>
      ${lesImages(p.images, adresses)}
      ${actions('publication', p)}
    </article>
    <h2 class="sous-titre">${t('commentaires')}</h2>
    ${commentaires.length ? '' : `<p class="explication">${t('aucunCommentaire')}</p>`}
    ${commentaires.map((c) => `
      <article class="commentaire" data-bloc>
        ${signature(c.auteur, c.cree_le, c.modifie_le)}
        <p class="texte">${sur(c.texte)}</p>
        ${actions('commentaire', c)}
      </article>`).join('')}
    <div id="zone-commenter"></div>`)) return;

  const zone = document.getElementById('zone-commenter');
  const recharger = () => { if (zone.isConnected) return ecranPublication(page, id); };
  if (page.moi.pseudo) formulaireCommenter();
  else {
    zone.innerHTML = `<button type="button" id="commencer">${t('commenter')}</button>`;
    document.getElementById('commencer').addEventListener('click', () =>
      formulairePseudo(zone, page, t('pseudoAvant'), formulaireCommenter));
  }

  function formulaireCommenter() {
    const cle = CLE_BROUILLON + 'publication/' + id;
    formulaireTexte(zone, {
      etiquetteChamp: t('tonCommentaire'), bouton: t('envoyer'), max: 2000, lignes: 3,
      valeur: localStorage.getItem(cle) || '',
      frappe: (v) => localStorage.setItem(cle, v),
      action: async (texte) => {
        await commenter(id, texte);
        localStorage.removeItem(cle);
        await recharger();
      }
    });
  }

  for (const bloc of document.querySelectorAll('[data-bloc]')) {
    const barre = bloc.querySelector('.actions');
    barre?.addEventListener('click', async (e) => {
      const action = e.target.dataset.action;
      const estPublication = barre.dataset.quoi === 'publication';
      const cible = Number(barre.dataset.id);
      if (action === 'supprimer') {
        if (!confirm(t(estPublication ? 'confirmerSuppression' : 'confirmerSuppressionCommentaire'))) return;
        e.target.disabled = true;
        try {
          if (estPublication) {
            await supprimerPublication(p);
            location.replace('#/' + adresseNiveau(p.oeuvres, p.episodes));
          } else {
            await supprimerCommentaire(cible);
            await recharger();
          }
        } catch (erreur) {
          console.warn('supprimer', erreur && erreur.message);
          e.target.disabled = false;
          alert(t('petitProbleme'));
        }
      }
      if (action === 'modifier') {
        const element = estPublication ? p : commentaires.find((c) => c.id === cible);
        const place = bloc.querySelector('.texte');
        barre.remove();
        formulaireTexte(place, {
          etiquetteChamp: t(estPublication ? 'tonTexte' : 'tonCommentaire'), bouton: t('enregistrer'),
          max: estPublication ? 5000 : 2000, lignes: 5, valeur: element.texte,
          videPermis: estPublication && p.images.length > 0,
          annuler: recharger,
          action: async (texte) => {
            await (estPublication ? modifierPublication : modifierCommentaire)(cible, texte);
            await recharger();
          }
        });
      }
    });
  }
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
