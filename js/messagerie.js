// La messagerie : une conversation par membre, entre lui et l'administratrice.
// Les membres ne s'écrivent pas entre eux (décidé par M).
//
// Une conversation réunit les messages, les réponses privées sous une publication, et les
// publications « Seulement Maah » avec leurs commentaires.

import {
  conversation, mesConversations, messagesNonLus, lireMessages, envoyerMessage, supprimerMessage,
  adressesImages, prevenir
} from './donnees.js';
import { t, momentLisible } from './textes.js';
import { sur, selonLangue, introuvable, surveiller } from './commun.js';
import { compter } from './compteur.js';
import { lesImages } from './blocs.js';
import { choisirDans } from './fenetre.js';
import { chargerPseudos, nomDe, connu, formulairePseudo, formulaireTexte } from './publications.js';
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
  let conversations = await mesConversations();
  if (!page.montrer(`
    <h1 class="titre-page">${t('messagerie')}</h1>
    <ul class="liste liens-profil" id="conversations"></ul>`)) return;
  const liste = document.getElementById('conversations');
  const dessiner = () => {
    liste.innerHTML = conversations.map((c) => `<li><a class="ligne-lien" href="#/messages/${sur(c.membre)}">
      <span>${sur(c.pseudo)}${c.non_lus ? ` <b class="compteur-ligne" aria-label="${t('duNouveau')} : ${c.non_lus}">${c.non_lus}</b>` : ''}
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
  const charger = async () => {
    const liste = await conversation(avec, nombre);
    [adresses] = await Promise.all([
      adressesImages(liste.flatMap((m) => m.images)),
      chargerPseudos([avec, ...liste.flatMap((m) => [m.auteur, m.publication_auteur])])
    ]);
    return liste;
  };
  let [messages, brouillon] = await Promise.all([charger(), ouvrirBrouillon(cleBrouillon)]);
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
      : [t('watchlist'), m.publication_titre];
    const deQui = m.sorte === 'message'
      ? `${t('publicationDe').replace('{nom}', () => nomDe(m.publication_auteur))} · ` : '';
    return `<a class="etiquette" href="#/publication/${m.publication_id}">${deQui}${sur(ou.filter(Boolean).join(' · '))}</a>`;
  }

  const bulle = (m) => {
    const mien = m.auteur === page.moi.id;
    return `<article class="bulle ${mien ? 'bulle-mienne' : ''}">
      ${contexte(m)}
      ${m.texte ? `<p class="texte">${sur(m.texte)}</p>` : ''}
      ${lesImages(m.images, adresses)}
      <p class="bulle-bas"><span class="invisible">${mien ? t('toi') : nomDe(m.auteur)}</span>
        <span class="discret">${momentLisible(m.quand)}</span>
        ${mien && m.sorte === 'message' ? `<button type="button" class="bulle-plus" data-message="${m.id}" aria-label="${t('supprimer')}">⋯</button>` : ''}</p>
    </article>`;
  };

  function dessiner() {
    liste.innerHTML = (messages.length === nombre ? `<button type="button" class="lien" id="plus-anciens">${t('messagesPlusAnciens')}</button>` : '')
      + (messages.map(bulle).join('') || `<p class="explication">${t(page.admin ? 'conversationVideAdmin' : 'conversationVide')}</p>`);
  }

  // Ce qui est à l'écran est lu.
  async function marquerLus() {
    const recus = messages.filter((m) => m.sorte === 'message' && m.auteur !== page.moi.id);
    if (!recus.length || document.hidden) return;
    try { await lireMessages(avec, Math.max(...recus.map((m) => m.id))); } catch (erreur) {
      console.warn('lus', erreur && erreur.message); // on réessaiera à la prochaine ouverture
    }
    chargerMessages();
  }

  async function recharger(descendre) {
    const nouveaux = await charger();
    if (!liste.isConnected || JSON.stringify(nouveaux) === JSON.stringify(messages)) return;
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
      frappe: (v) => noterBrouillon(cleBrouillon, v),
      action: async (texte) => {
        prevenir('message', await envoyerMessage(avec, texte));
        finirBrouillon(cleBrouillon);
        brouillon = '';
        formulaire();
        // Le message est parti : si la liste ne se recharge pas, elle le fera au tour suivant.
        try { await recharger(true); } catch (erreur) { console.warn('conversation', erreur && erreur.message); }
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
        messages = await charger();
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
    choisirDans(t('supprimer'), [{ cle: 'supprimer', nom: t('supprimer'), icone: 'corbeille' }], '', async () => {
      try {
        await supprimerMessage(Number(bouton.dataset.message));
        await recharger(false);
      } catch (erreur) {
        console.warn('supprimer', erreur && erreur.message);
        alert(t('petitProbleme'));
      }
    });
  });
}
