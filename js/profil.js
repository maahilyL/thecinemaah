// Le profil : ce qu'on suit, ce qu'on a enregistré, les réglages.
// L'administratrice y trouve en plus ses invités.

import {
  favorisDe, mesRangements, membresAvecFavoris, reglerFavorisVisibles, choisirPseudo,
  lesMembres, inviter, corrigerPseudo, retirerMembre, lesInvitations, creerInvitation, supprimerInvitation
} from './memoire.js';
import { t, langueActuelle, momentLisible } from './textes.js';
import { sur, introuvable } from './commun.js';
import { chargerAValider } from './valider.js';
import { chargerMessages } from './messagerie.js';
import { combienDe } from './compteur.js';
import { grille, nomCategorie } from './fiches.js';
import { oublierPseudos, chargerPseudos } from './publications.js';
import { tetePhoto, brancherPhoto } from './ma-photo.js';
import { seriesAvecNouveau, chargerNouveautes } from './nouveautes.js';
import { vusEnregistres } from './vus.js';

const ligne = (ecran, texte) => `<li><a class="ligne-lien" href="#/${ecran}">${sur(texte)}</a></li>`;

// « À valider (2) »
const avecNombre = (nom, quoi = nom) => t(nom) + (combienDe(quoi) ? ` (${combienDe(quoi)})` : '');

// --- La page du profil ---

let categorieChoisie = 'series';
// À voir, en cours, vu : la base range chaque favori (voir mes_rangements).
const ETATS = [['a_voir', 'aVoir'], ['en_cours', 'enCours'], ['vu', 'vu']];
let etatChoisi = null; // tant que la personne n'a rien touché, on montre ce qui est en cours, sinon à voir

export async function ecranProfil(page) {
  const [fiches, rangements, autres] = await Promise.all([
    favorisDe(page.moi.id), vusEnregistres().then(() => mesRangements()), membresAvecFavoris(), chargerNouveautes(), chargerMessages(),
    page.admin ? chargerAValider() : null, chargerPseudos([page.moi.id])
  ]);
  if (!page.montrer(`
    ${tetePhoto(page.moi)}
    ${page.admin ? `<section class="toi-seule">
      <h2>${t('toiSeule')}</h2>
      <ul class="liste">${ligne('a-valider', avecNombre('aValider'))}
        ${ligne('fil/composer', t('composerHome'))}
        ${ligne('mises-en-page', t('miseEnPage'))}
        ${ligne('invites', t('invites'))}
        ${ligne('essai-video', t('essaiTitre'))}</ul>
    </section>` : ''}
    <ul class="liste liens-profil">
      ${ligne('messages', avecNombre('messagerie', 'messages'))}
      ${ligne('enregistres', t('enregistres'))}
      ${autres.length ? ligne('favoris', t('favorisDesAutres')) : ''}
      ${ligne('reglages', t('reglages'))}
    </ul>
    <h2 class="sous-titre">${t('mesFavoris')}</h2>
    <div class="filtre" id="filtre-rubrique" role="group" aria-label="${t('rubriques')}">${page.categories.map((c) =>
      `<button type="button" data-categorie="${sur(c.cle)}">${sur(nomCategorie(c))}</button>`).join('')}</div>
    <div class="filtre filtre-etat" id="filtre-etat" role="group" aria-label="${t('etatDesFavoris')}">${ETATS.map(([cle, nom]) =>
      `<button type="button" data-etat="${cle}">${t(nom)}</button>`).join('')}</div>
    <div id="suivis"></div>`)) return;

  brancherPhoto(page.moi);
  const rubriques = document.getElementById('filtre-rubrique');
  const etats = document.getElementById('filtre-etat');
  const suivis = document.getElementById('suivis');
  const allumer = (filtre, nom, choisi) => filtre.querySelectorAll('button').forEach((b) =>
    b.setAttribute('aria-pressed', b.dataset[nom] === choisi));
  function dessiner() {
    const deLaRubrique = fiches.filter((f) => f.categorie === categorieChoisie);
    const parEtat = (etat) => deLaRubrique.filter((f) => (rangements.get(f.id) || 'a_voir') === etat);
    // Un film n'est jamais « en cours ».
    const enSerie = categorieChoisie === 'series';
    etats.querySelector('[data-etat=en_cours]').hidden = !enSerie;
    const etat = etatChoisi && (enSerie || etatChoisi !== 'en_cours') ? etatChoisi
      : ['en_cours', 'a_voir', 'vu'].find((e) => parEtat(e).length) || 'a_voir';
    allumer(rubriques, 'categorie', categorieChoisie);
    allumer(etats, 'etat', etat);
    const choisies = parEtat(etat);
    suivis.innerHTML = choisies.length ? grille(choisies, seriesAvecNouveau())
      : `<p class="explication">${t(deLaRubrique.length ? 'rienIci' : 'aucunFavori')}</p>`;
  }
  rubriques.addEventListener('click', (e) => {
    const bouton = e.target.closest('button');
    if (!bouton) return;
    categorieChoisie = bouton.dataset.categorie;
    dessiner();
  });
  etats.addEventListener('click', (e) => {
    const bouton = e.target.closest('button');
    if (!bouton) return;
    etatChoisi = bouton.dataset.etat;
    dessiner();
  });
  dessiner();
}

// --- Les réglages ---

export async function ecranReglages(page, { changerDeLangue, deconnecter }) {
  if (!page.montrer(`
    <h1 class="titre-page">${t('reglages')}</h1>
    <h2 class="sous-titre">${t('tonPseudo')}</h2>
    <div id="mon-pseudo"></div>
    <h2 class="sous-titre">${t('adresseMail')}</h2>
    <p class="explication adresse-mail">${sur(page.moi.email)}</p>
    <ul class="liste liens-profil">${ligne('reglages/notifications', t('notifications'))}</ul>
    <h2 class="sous-titre">${t('quiVoitMesFavoris')}</h2>
    <label class="reglage"><input type="checkbox" role="switch" id="visibles" ${page.moi.favoris_visibles ? 'checked' : ''}>
      <span>${t('favorisVisibles')}</span></label>
    <p class="message" id="message" role="status"></p>
    <h2 class="sous-titre">${t('langue')}</h2>
    <p><button type="button" class="lien" id="changer-langue" lang="${langueActuelle() === 'fr' ? 'en' : 'fr'}">${langueActuelle() === 'fr' ? 'English' : 'Français'}</button></p>
    <ul class="liste liens-profil">${ligne('a-propos', t('aPropos'))}</ul>
    <p><button type="button" class="lien" id="deconnexion">${t('seDeconnecter')}</button></p>`)) return;

  document.getElementById('changer-langue').addEventListener('click', changerDeLangue);
  document.getElementById('deconnexion').addEventListener('click', (e) => {
    e.target.disabled = true;
    deconnecter();
  });

  // Un membre choisit son pseudo une seule fois ; l'administratrice change le sien quand elle veut.
  const place = document.getElementById('mon-pseudo');
  if (page.admin || !page.moi.pseudo) montrerPseudo(place, page.moi.pseudo, async (pseudo) => {
    await choisirPseudo(pseudo);
    page.moi.pseudo = pseudo;
    oublierPseudos();
    if (place.isConnected) ecranReglages(page, { changerDeLangue, deconnecter });
  }, page.admin ? '' : t('pseudoAvant'));
  else place.innerHTML = `<p class="explication">${sur(page.moi.pseudo)}</p>`;

  const visibles = document.getElementById('visibles');
  visibles.addEventListener('change', async () => {
    const message = document.getElementById('message');
    visibles.disabled = true;
    message.textContent = '';
    try {
      await reglerFavorisVisibles(visibles.checked);
      page.moi.favoris_visibles = visibles.checked;
    } catch (erreur) {
      console.warn('favoris visibles', erreur && erreur.message);
      visibles.checked = !visibles.checked;
      message.textContent = t('petitProbleme');
    }
    visibles.disabled = false;
  });
}

// Le pseudo, avec « Modifier » à côté. Pas encore de pseudo : directement le champ.
function montrerPseudo(place, pseudo, garder, explication = '') {
  if (!pseudo) { formulaireDePseudo(place, '', garder, null, explication); return; }
  place.innerHTML = `<p class="actions"><strong>${sur(pseudo)}</strong>
    <button type="button" class="lien">${t('modifier')}</button></p>`;
  place.querySelector('button').addEventListener('click', () =>
    formulaireDePseudo(place, pseudo, garder, () => montrerPseudo(place, pseudo, garder, explication), explication));
}

let compteur = 0;

function formulaireDePseudo(place, valeur, garder, annuler, explication) {
  const numero = 'pseudo-' + (++compteur);
  place.innerHTML = `
    <form class="formulaire" novalidate>
      ${explication ? `<p class="explication">${explication}</p>` : ''}
      <label for="${numero}">${t('pseudo')}</label>
      <input id="${numero}" type="text" maxlength="30" autocomplete="off" autocorrect="off" spellcheck="false">
      <button type="submit">${t('valider')}</button>
      ${annuler ? `<button type="button" class="lien">${t('annuler')}</button>` : ''}
      <p class="message" role="status"></p>
    </form>`;
  const form = place.querySelector('form');
  const champ = form.querySelector('input');
  const message = form.querySelector('.message');
  champ.value = valeur;
  form.querySelector('button.lien')?.addEventListener('click', annuler);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pseudo = champ.value.trim();
    if (!pseudo) { message.textContent = t('pseudoVide'); return; }
    const bouton = form.querySelector('button[type=submit]');
    bouton.disabled = true;
    try { await garder(pseudo); } catch (erreur) {
      console.warn('pseudo', erreur && erreur.message);
      message.textContent = t(erreur && erreur.code === '23505' ? 'pseudoPris' : 'petitProbleme');
      bouton.disabled = false;
    }
  });
}

// --- Les invités (pour l'administratrice) ---

export async function ecranInvites(page) {
  if (!page.admin) return introuvable(page);
  let [membres, liens] = await Promise.all([lesMembres(), lesInvitations()]);
  if (!page.montrer(`
    <h1 class="titre-page">${t('invites')}</h1>
    <section class="liens-invitation">
      <button type="button" id="creer-lien">${t('creerLien')}</button>
      <p class="discret">${t('lienPourUnePersonne')}</p>
      <p class="message" role="status"></p>
      <ul class="liste" id="liens"></ul>
    </section>
    <h2 class="sous-titre">${t('ouAdresse')}</h2>
    <form class="formulaire" id="form-inviter" novalidate>
      <label for="invitee">${t('adresseAInviter')}</label>
      <input id="invitee" type="email" inputmode="email" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">
      <button type="submit">${t('inviter')}</button>
      <p class="message" role="status"></p>
    </form>
    <ul class="liste" id="membres"></ul>`)) return;

  brancherLiens(liens);
  const liste = document.getElementById('membres');
  const form = document.getElementById('form-inviter');
  const champ = document.getElementById('invitee');
  const message = form.querySelector('.message');

  async function recharger() {
    membres = await lesMembres();
    dessiner();
  }

  function dessiner() {
    liste.replaceChildren(...membres.map((m) => {
      const moi = m.id === page.moi.id;
      const element = document.createElement('li');
      element.className = 'membre';
      element.innerHTML = `
        <div class="nom-membre"></div>
        <p class="discret adresse-mail">${sur(m.email)}${moi ? ` · ${t('cestToi')}` : ''}</p>
        ${m.role === 'membre' ? `<p><button type="button" class="lien" data-retirer>${t('retirerInvite')}</button></p>` : ''}`;
      const place = element.querySelector('.nom-membre');
      // Sans pseudo, c'est à la personne de le choisir en arrivant.
      if (!m.pseudo) place.innerHTML = `<p class="explication">${t('pasEncoreDePseudo')}</p>`;
      else montrerPseudo(place, m.pseudo, async (pseudo) => {
        await corrigerPseudo(m.id, pseudo);
        if (moi) page.moi.pseudo = pseudo;
        oublierPseudos();
        await recharger();
      });
      element.querySelector('[data-retirer]')?.addEventListener('click', async (e) => {
        if (!confirm(t('confirmerRetraitInvite').replace('{nom}', () => m.pseudo || m.email))) return;
        e.target.disabled = true;
        try {
          await retirerMembre(m.id);
          oublierPseudos();
          await recharger();
        } catch (erreur) {
          console.warn('retirer', erreur && erreur.message);
          e.target.disabled = false;
          alert(t('petitProbleme'));
        }
      });
      return element;
    }));
  }
  dessiner();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const adresse = champ.value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adresse)) { message.textContent = t('tapeAdresse'); return; }
    const bouton = form.querySelector('button');
    bouton.disabled = true;
    message.textContent = '';
    try {
      await inviter(adresse);
      champ.value = '';
      message.textContent = t('inviteAjoute');
      await recharger();
    } catch (erreur) {
      console.warn('inviter', erreur && erreur.code);
      message.textContent = t(erreur && erreur.code === '23505' ? 'dejaInvitee' : 'petitProbleme');
    }
    bouton.disabled = false;
  });
}

// Les liens qui n'ont pas encore servi : les envoyer, ou les supprimer.
function brancherLiens(liens) {
  const zone = document.querySelector('.liens-invitation');
  const liste = zone.querySelector('#liens');
  const message = zone.querySelector('.message');
  const creer = zone.querySelector('#creer-lien');

  const essayer = async (bouton, action) => {
    bouton.disabled = true;
    message.textContent = '';
    try {
      await action();
      liens = await lesInvitations();
      dessiner();
    } catch (erreur) {
      console.warn('lien', erreur && erreur.message);
      message.textContent = t('petitProbleme');
    }
    bouton.disabled = false;
  };

  // La fenêtre d'envoi du téléphone (Messages, WhatsApp…) ; sans elle, le lien est copié.
  async function envoyer(lien) {
    message.textContent = '';
    try {
      if (navigator.share) await navigator.share({ url: lien });
      else {
        await navigator.clipboard.writeText(lien);
        message.textContent = t('lienCopie');
      }
    } catch (erreur) {
      if (erreur && erreur.name === 'AbortError') return; // fenêtre refermée sans envoyer
      console.warn('envoi du lien', erreur && erreur.message);
      message.textContent = t('petitProbleme');
    }
  }

  function dessiner() {
    liste.replaceChildren(...liens.map((lien) => {
      const element = document.createElement('li');
      element.className = 'lien-invitation';
      element.innerHTML = `<p class="discret">${t('lienCree').replace('{quand}', momentLisible(lien.creee_le))}</p>
        <button type="button" class="envoyer-lien">${t('envoyerLien')}</button>
        <button type="button" class="lien">${t('supprimerLien')}</button>`;
      const [partager, supprimer] = element.querySelectorAll('button');
      partager.addEventListener('click', () => envoyer(new URL('./#/invitation/' + lien.jeton, document.baseURI).href));
      supprimer.addEventListener('click', () => {
        if (confirm(t('confirmerSuppressionLien'))) essayer(supprimer, () => supprimerInvitation(lien.id));
      });
      return element;
    }));
  }
  creer.addEventListener('click', () => essayer(creer, creerInvitation));
  dessiner();
}
