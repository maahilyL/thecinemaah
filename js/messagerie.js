// La messagerie : une conversation par membre, entre lui et l'administratrice.
// Les membres ne s'écrivent pas entre eux (décidé par M).
//
// Une conversation réunit les messages, les réponses privées sous une publication, et les
// publications « Seulement Maah » avec leurs commentaires.

import {
  conversation, mesConversations, messagesNonLus, lireMessages, envoyerMessage,
  modifierMessage, supprimerMessage,
  adressesImages, prevenir
} from './memoire.js';
import { t, momentLisible } from './textes.js';
import { sur, selonLangue, introuvable, surveiller } from './commun.js';
import { compter } from './compteur.js';
import { poser } from './passage.js';
import { lesImages } from './blocs.js';
import { texteEtVideos } from './videos.js';
import { imagesEnCours, oublierImages } from './images.js';
import { lesMedias, mediasEnCours, oublierMedias } from './medias.js';
import { filmEnLecture } from './film.js';
import { choisirDans } from './fenetre.js';
import { chargerPseudos, nomDe, connu, formulairePseudo, formulaireTexte } from './publications.js';
import { portrait } from './portraits.js';
import { ouvrirBrouillon, noterBrouillon, finirBrouillon } from './brouillons.js';

export async function chargerMessages() {
  try { compter('messages', await messagesNonLus()); } catch (erreur) {
    console.warn('messages', erreur && erreur.message); // on réessaiera plus tard
  }
}

// Un membre arrive directement dans sa conversation ; l'administratrice, sur la liste.
export function ecranMessagerie(page, avec) {
  if (!page.admin) return avec && avec !== page.moi.id ? introuvable(page) : ecranConversation(page, page.moi.id);
  return avec ? ecranConversation(page, avec) : ecranConversations(page);
}

async function ecranConversations(page) {
  let [conversations] = await Promise.all([mesConversations(), chargerPseudos([page.moi.id])]);
  if (!page.montrer(`
    <h1 class="titre-page">${t('messagerie')}</h1>
    <ul class="liste liens-profil" id="conversations"></ul>`)) return;
  const liste = document.getElementById('conversations');
  const dessiner = () => {
    liste.innerHTML = conversations.map((c) => `<li><a class="ligne-lien" href="#/messages/${sur(c.membre)}">
      ${portrait(c.membre, c.pseudo)}<span>${sur(c.pseudo)}${c.non_lus ? ` <b class="compteur-ligne" aria-label="${t('duNouveau')} : ${c.non_lus}">${c.non_lus}</b>` : ''}
      ${c.quand ? `<br><span class="discret">${momentLisible(c.quand)}</span>` : ''}</span></a></li>`).join('')
      || `<li><p class="explication">${t('aucuneConversation')}</p></li>`;
  };
  dessiner();
  surveiller(liste, async () => {
    const nouvelles = await mesConversations();
    if (JSON.stringify(nouvelles) === JSON.stringify(conversations)) return;
    conversations = nouvelles;
    dessiner();
  });
}

const LOT = 50;

async function ecranConversation(page, avec) {
  const cleBrouillon = 'messages/' + avec;
  let nombre = LOT;
  let adresses = new Map();
  // Les adresses des images et les pseudos, seulement quand il y a du nouveau.
  const preparer = async (liste) => {
    [adresses] = await Promise.all([
      adressesImages(liste.flatMap((m) => [...m.images, ...(m.medias || [])])),
      chargerPseudos([avec, ...liste.flatMap((m) => [m.auteur, m.publication_auteur])])
    ]);
    return liste;
  };
  let [messages, brouillon] = await Promise.all([
    conversation(avec, nombre).then(preparer), ouvrirBrouillon(cleBrouillon)
  ]);
  if (page.admin && !connu(avec)) return introuvable(page);
  if (!page.montrer(`
    <h1 class="titre-page">${page.admin ? nomDe(avec) : 'Maah'}</h1>
    <div id="conversation"></div>
    <div id="ecrire"></div>`)) return;

  const liste = document.getElementById('conversation');
  const zone = document.getElementById('ecrire');
  const enBas = () => window.scrollTo(0, document.documentElement.scrollHeight);

  // « The Bear · Saison 1, épisode 3 », qui mène à la publication.
  function contexte(m) {
    if (!m.publication_id) return '';
    const ou = m.serie_fr || m.serie_en
      ? [selonLangue(m, 'serie'), m.saison && `${t('saison')} ${m.saison}, ${t('episode').toLowerCase()} ${m.numero}`]
      : m.chit_chat ? [t('chitChat')] : m.sondage ? [t('sondage')] : [t('watchlist'), m.publication_titre];
    const deQui = m.sorte === 'message'
      ? `${t('publicationDe').replace('{nom}', () => nomDe(m.publication_auteur))} · ` : '';
    return `<a class="etiquette" href="#/publication/${m.publication_id}">${deQui}${sur(ou.filter(Boolean).join(' · '))}</a>`;
  }

  const bulle = (m) => {
    const mien = m.auteur === page.moi.id;
    return `<article class="bulle ${mien ? 'bulle-mienne' : ''}">
      ${contexte(m)}
      ${m.texte ? `<div class="texte-du-post">${texteEtVideos(m.texte)}</div>` : ''}
      ${lesImages(m.images, adresses)}${lesMedias(m.medias)}
      <p class="bulle-bas"><span class="invisible">${mien ? t('toi') : nomDe(m.auteur)}</span>
        <span class="discret">${momentLisible(m.quand)}${m.modifie ? ` (${t('modifie')})` : ''}${m.lu ? ` · ${t('lu')}` : ''}</span>
        ${mien && m.sorte === 'message' ? `<button type="button" class="bulle-plus" data-message="${m.id}" aria-label="${t('modifierOuSupprimer')}">⋯</button>` : ''}</p>
    </article>`;
  };

  function dessiner() {
    poser(liste, (messages.length === nombre ? `<button type="button" class="lien" id="plus-anciens">${t('messagesPlusAnciens')}</button>` : '')
      + (messages.map(bulle).join('') || `<p class="explication">${t(page.admin ? 'conversationVideAdmin' : 'conversationVide')}</p>`));
  }

  // Ce qui est à l'écran est lu.
  async function marquerLus() {
    const dernier = (sorte) => Math.max(0, ...messages
      .filter((m) => m.sorte === sorte && m.auteur !== page.moi.id).map((m) => m.id));
    const [message, commentaire, publication] = ['message', 'commentaire', 'publication'].map(dernier);
    if (!(message || commentaire || publication) || document.hidden) return;
    try { await lireMessages(avec, message, commentaire, publication); } catch (erreur) {
      console.warn('lus', erreur && erreur.message); // on réessaiera à la prochaine ouverture
    }
    chargerMessages();
  }

  async function recharger(descendre) {
    // Un message est en train d'être modifié, ou sa vidéo regardée.
    if (liste.querySelector('form') || (!descendre && filmEnLecture(liste))) return;
    const nouveaux = await conversation(avec, nombre);
    if (JSON.stringify(nouveaux) === JSON.stringify(messages)) return;
    await preparer(nouveaux);
    if (!liste.isConnected || liste.querySelector('form')) return;
    // Ne pas faire bouger la page de quelqu'un qui relit plus haut.
    const suivait = window.innerHeight + window.scrollY > document.documentElement.scrollHeight - 150;
    messages = nouveaux;
    dessiner();
    if (descendre || suivait) enBas();
    marquerLus();
  }

  dessiner();
  if (page.moi.pseudo) formulaire();
  else {
    zone.innerHTML = `<button type="button">${t('ecrireMessage')}</button>`;
    zone.querySelector('button').addEventListener('click', () => formulairePseudo(zone, page, formulaire));
  }
  enBas();
  marquerLus();
  surveiller(liste, () => recharger(false), 5000);

  function formulaire() {
    formulaireTexte(zone, {
      etiquetteChamp: t('tonMessage'), bouton: t('envoyer'), max: 5000, lignes: 2, valeur: brouillon,
      images: imagesEnCours(cleBrouillon), medias: mediasEnCours(cleBrouillon),
      frappe: (v) => noterBrouillon(cleBrouillon, v),
      action: async (texte) => {
        prevenir('message', await envoyerMessage(avec, texte, {
          images: imagesEnCours(cleBrouillon), medias: mediasEnCours(cleBrouillon)
        }));
        finirBrouillon(cleBrouillon);
        oublierImages(cleBrouillon);
        oublierMedias(cleBrouillon);
        brouillon = '';
        formulaire();
        // Le message est parti : si la liste ne se recharge pas, elle le fera au tour suivant.
        try { await recharger(true); } catch (erreur) { console.warn('conversation', erreur && erreur.message); }
      }
    });
  }

  // Le champ prend la place du texte dans la bulle. Pendant ce temps, on n'écrit pas ailleurs.
  function modifier(bulleTouchee, m) {
    if (!bulleTouchee.isConnected || liste.querySelector('form')) return;
    const texte = bulleTouchee.querySelector('.texte-du-post') || bulleTouchee.insertBefore(document.createElement('p'), bulleTouchee.firstChild);
    bulleTouchee.classList.add('bulle-large');
    bulleTouchee.querySelector('.bulle-bas').remove();
    zone.hidden = true;
    const finir = () => { zone.hidden = false; dessiner(); };
    formulaireTexte(texte, {
      etiquetteChamp: t('tonMessage'), bouton: t('enregistrer'), max: 5000, lignes: 3, valeur: m.texte,
      videPermis: m.images.length > 0 || m.medias?.length > 0,
      annuler: finir,
      action: async (nouveau) => {
        if (nouveau !== m.texte) {
          await modifierMessage(m.id, nouveau);
          Object.assign(m, { texte: nouveau, modifie: true });
        }
        finir();
      }
    });
  }

  liste.addEventListener('click', async (e) => {
    const plus = e.target.closest('#plus-anciens');
    if (plus) {
      plus.disabled = true;
      const avant = document.documentElement.scrollHeight - window.scrollY;
      nombre += LOT;
      try {
        messages = await preparer(await conversation(avec, nombre));
        dessiner();
        window.scrollTo(0, document.documentElement.scrollHeight - avant); // on reste au même message
      } catch (erreur) {
        console.warn('suite', erreur && erreur.message);
        nombre -= LOT;
        plus.disabled = false;
      }
      return;
    }
    const bouton = e.target.closest('[data-message]');
    if (!bouton) return;
    const m = messages.find((x) => x.sorte === 'message' && x.id === Number(bouton.dataset.message));
    choisirDans(bouton, t('modifierOuSupprimer'), [
      { cle: 'modifier', nom: t('modifier'), icone: 'crayon' },
      { cle: 'supprimer', nom: t('supprimer'), icone: 'corbeille' }
    ], '', async (choix) => {
      if (choix === 'modifier') { modifier(bouton.closest('.bulle'), m); return; }
      try {
        await supprimerMessage(m.id, [...m.images, ...(m.medias || [])]);
        await recharger(false);
      } catch (erreur) {
        console.warn('supprimer', erreur && erreur.message);
        alert(t('petitProbleme'));
      }
    });
  });
}
