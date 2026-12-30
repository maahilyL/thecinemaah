// Le profil : ce qu'on suit, ce qu'on a enregistré, les réglages.
// L'administratrice y trouve en plus ses invités.

import {
  favorisDe, mesRangements, membresAvecFavoris, reglerFavorisVisibles, choisirPseudo, essayerNotification, reglerNotifications,
  lesMembres, inviter, corrigerPseudo, retirerMembre
} from './memoire.js';
import { t, langueActuelle } from './textes.js';
import { sur, introuvable } from './commun.js';
import { chargerAValider } from './valider.js';
import { chargerMessages } from './messagerie.js';
import { combienDe } from './compteur.js';
import { grille, nomCategorie } from './fiches.js';
import { oublierPseudos } from './publications.js';
import { seriesAvecNouveau, chargerNouveautes } from './nouveautes.js';
import { vusEnregistres } from './vus.js';
import { etatNotifications, activerNotifications, desactiverNotifications } from './notifications.js';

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
    page.admin ? chargerAValider() : null
  ]);
  if (!page.montrer(`
    <h1 class="titre-page">${sur(page.moi.pseudo || t('profil'))}</h1>
    ${page.admin ? `<section class="toi-seule">
      <h2>${t('toiSeule')}</h2>
      <ul class="liste">${ligne('a-valider', avecNombre('aValider'))}
        ${ligne('mises-en-page', t('miseEnPage'))}
        ${ligne('invites', t('invites'))}</ul>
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

// Ce dont l'administratrice peut être prévenue.
const CHOIX_NOTIF = [
  ['publications', 'notif_publications', 'notifPublications'],
  ['miens', 'notif_commentaires_miens', 'notifCommentairesMiens'],
  ['autres', 'notif_commentaires_autres', 'notifCommentairesAutres'],
  ['messages', 'notif_messages', 'notifMessages']
];

export async function ecranReglages(page, { changerDeLangue, deconnecter }) {
  const etat = await lireEtatNotifications();
  if (!page.montrer(`
    <h1 class="titre-page">${t('reglages')}</h1>
    <h2 class="sous-titre">${t('tonPseudo')}</h2>
    <div id="mon-pseudo"></div>
    <h2 class="sous-titre">${t('adresseMail')}</h2>
    <p class="explication adresse-mail">${sur(page.moi.email)}</p>
    <h2 class="sous-titre">${t('notifications')}</h2>
    <div id="notifications"></div>
    ${page.admin ? `<div id="choix-notif">
      <p class="explication">${t('mePrevenirPour')}</p>
      ${CHOIX_NOTIF.map(([nom, colonne, texte]) => `<label class="reglage"><input type="checkbox" role="switch"
        data-choix="${nom}" ${page.moi[colonne] ? 'checked' : ''}> <span>${t(texte)}</span></label>`).join('')}
      <p class="message" role="status"></p>
    </div>` : ''}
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

  const choix = document.getElementById('choix-notif');
  choix?.addEventListener('change', async (e) => {
    const boutons = [...choix.querySelectorAll('input')];
    const message = choix.querySelector('.message');
    boutons.forEach((b) => { b.disabled = true; });
    message.textContent = '';
    try {
      await reglerNotifications(Object.fromEntries(boutons.map((b) => [b.dataset.choix, b.checked])));
      CHOIX_NOTIF.forEach(([, colonne], i) => { page.moi[colonne] = boutons[i].checked; });
      chargerNouveautes();
    } catch (erreur) {
      console.warn('choix des notifications', erreur && erreur.message);
      e.target.checked = !e.target.checked;
      message.textContent = t('petitProbleme');
    }
    boutons.forEach((b) => { b.disabled = false; });
  });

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
  dessinerNotifications(document.getElementById('notifications'), page, etat);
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

async function lireEtatNotifications() {
  try { return await etatNotifications(); } catch (erreur) {
    console.warn('notifications', erreur && erreur.message);
    return 'inactif';
  }
}

function dessinerNotifications(zone, page, etat, phrase = '') {
  const phrases = {
    'a-installer': t('notifAInstaller'), impossible: t('notifImpossible'), bloque: t('notifBloquees'),
    actif: t('notifActives'), inactif: t(page.admin ? 'notifExplicationAdmin' : 'notifExplication')
  };
  zone.innerHTML = `
    <p class="explication">${phrases[etat]}</p>
    ${etat === 'inactif' ? `<p><button type="button" id="bouton-notif">${t('activerNotif')}</button></p>` : ''}
    ${etat === 'actif' ? `<p><button type="button" class="lien" id="bouton-notif">${t('desactiverNotif')}</button></p>` : ''}
    <p class="message" role="status">${phrase}</p>`;
  const bouton = document.getElementById('bouton-notif');
  bouton?.addEventListener('click', async () => {
    bouton.disabled = true;
    let suite = '';
    try {
      if (etat === 'actif') await desactiverNotifications();
      else {
        const telephone = await activerNotifications();
        // Une première notification, pour voir tout de suite que ça marche.
        if (telephone) suite = t(await essayerNotification(telephone) ? 'notifEnvoyee' : 'petitProbleme');
      }
    } catch (erreur) {
      console.warn('notifications', erreur && erreur.message);
      suite = t('petitProbleme');
    }
    const nouvel = await lireEtatNotifications();
    if (zone.isConnected) dessinerNotifications(zone, page, nouvel, suite);
  });
}

// --- Les invités (pour l'administratrice) ---

export async function ecranInvites(page) {
  if (!page.admin) return introuvable(page);
  let membres = await lesMembres();
  if (!page.montrer(`
    <h1 class="titre-page">${t('invites')}</h1>
    <form class="formulaire" id="form-inviter" novalidate>
      <label for="invitee">${t('adresseAInviter')}</label>
      <input id="invitee" type="email" inputmode="email" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">
      <button type="submit">${t('inviter')}</button>
      <p class="message" role="status"></p>
    </form>
    <ul class="liste" id="membres"></ul>`)) return;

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
