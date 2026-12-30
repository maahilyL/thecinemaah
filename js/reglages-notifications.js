// Les réglages des notifications : ce téléphone, la pause, et ce dont on veut être prévenu.
// Les choix valent pour la cloche et le téléphone ; la pause, seulement pour le téléphone.

import { essayerNotification, reglerNotifications, choisirNotification, mettreEnPause } from './memoire.js';
import { t, heureLisible } from './textes.js';
import { sur, dessin } from './commun.js';
import { choisirDans } from './fenetre.js';
import { chargerNouveautes } from './nouveautes.js';
import { etatNotifications, activerNotifications, desactiverNotifications } from './notifications.js';

// L'administratrice : oui ou non.
const POUR_ELLE = [
  ['publications', 'notif_publications', 'notifPublications'],
  ['miens', 'notif_commentaires_miens', 'notifCommentairesMiens'],
  ['autres', 'notif_commentaires_autres', 'notifCommentairesAutres'],
  ['messages', 'notif_messages', 'notifMessages']
];

// Un membre : de quelles fiches, ou de qui.
const FICHES = [['tous', 'toutesLesFiches'], ['favoris', 'mesFavoris'], ['non', 'non']];
const POUR_UN_MEMBRE = [
  ['reponses', 'reponsesAMesPosts', [['tous', 'toutLeMonde'], ['maah', 'seulementMaah'], ['non', 'non']]],
  ['maah_posts', 'postsDeMaah', FICHES],
  ['maah_commentaires', 'commentairesDeMaah', FICHES],
  ['news', 'lesNews', FICHES],
  ['waatchlist', 'watchlist', null] // un interrupteur
];

const PAUSES = [['', 'non'], ['1', 'pause1h'], ['4', 'pause4h'], ['8', 'pause8h'], ['infinity', 'pauseSansFin']];

const finDePause = (moi) => {
  if (moi.notif_pause === 'infinity') return t('pauseSansFin');
  return moi.notif_pause && new Date(moi.notif_pause) > new Date() ? t('jusquA').replace('{heure}', heureLisible(moi.notif_pause)) : '';
};

const interrupteur = (nom, texte, oui) => `<label class="reglage reglage-large"><span>${t(texte)}</span>
  <input type="checkbox" role="switch" data-choix="${nom}" ${oui ? 'checked' : ''}></label>`;
const aChoisir = (nom, texte, valeur) => `<button type="button" class="reglage-large reglage-choix" data-quoi="${nom}">
  <span>${t(texte)}</span><span class="reglage-valeur"><span>${sur(valeur)}</span>${dessin('bas')}</span></button>`;

export async function ecranReglagesNotifications(page) {
  const { moi } = page;
  const etat = await lireEtat();
  const nomDuChoix = (nom, choix) => t(choix.find(([cle]) => cle === moi['notif_' + nom])[1]);
  if (!page.montrer(`
    <h1 class="titre-page">${t('notifications')}</h1>
    <div id="notifications"></div>
    <div id="choix-notif">
      ${aChoisir('pause', 'pauseTelephone', finDePause(moi) || t('non'))}
      <h2 class="sous-titre">${t('mePrevenirPour')}</h2>
      ${page.admin ? POUR_ELLE.map(([nom, colonne, texte]) => interrupteur(nom, texte, moi[colonne])).join('')
        : POUR_UN_MEMBRE.map(([nom, texte, choix]) => (choix ? aChoisir(nom, texte, nomDuChoix(nom, choix))
          : interrupteur(nom, texte, moi['notif_' + nom] !== 'non'))).join('')}
      <p class="message" role="status"></p>
    </div>`)) return;
  dessinerTelephone(document.getElementById('notifications'), page, etat);

  const zone = document.getElementById('choix-notif');
  const message = zone.querySelector('.message');
  // Le choix se voit tout de suite ; en cas de panne, il revient comme avant.
  async function enregistrer(mettre, envoyer) {
    const revenir = mettre();
    message.textContent = '';
    try {
      await envoyer();
      chargerNouveautes();
    } catch (erreur) {
      console.warn('choix des notifications', erreur && erreur.message);
      revenir();
      message.textContent = t('petitProbleme');
    }
  }

  zone.addEventListener('change', (e) => {
    const { choix: nom } = e.target.dataset;
    const oui = e.target.checked;
    const colonne = page.admin ? POUR_ELLE.find(([cle]) => cle === nom)[1] : 'notif_' + nom;
    enregistrer(() => {
      const avant = moi[colonne];
      moi[colonne] = page.admin ? oui : oui ? 'tous' : 'non';
      return () => { moi[colonne] = avant; e.target.checked = !oui; };
    }, () => (page.admin ? reglerNotifications(Object.fromEntries(POUR_ELLE.map(([cle, col]) => [cle, moi[col]])))
      : choisirNotification(nom, moi[colonne])));
  });

  zone.addEventListener('click', (e) => {
    const bouton = e.target.closest('[data-quoi]');
    if (!bouton) return;
    const nom = bouton.dataset.quoi;
    const enPause = nom === 'pause';
    const colonne = 'notif_' + nom;
    const choix = enPause ? PAUSES : POUR_UN_MEMBRE.find(([cle]) => cle === nom)[2];
    const actuel = enPause ? (finDePause(moi) ? (moi.notif_pause === 'infinity' ? 'infinity' : null) : '') : moi[colonne];
    const valeur = bouton.querySelector('.reglage-valeur span');
    choisirDans(bouton.querySelector('.reglage-valeur'), t(enPause ? 'pauseTelephone' : POUR_UN_MEMBRE.find(([cle]) => cle === nom)[1]),
      choix.map(([cle, texte]) => ({ cle, nom: t(texte) })), actuel, (cle) => {
        if (cle === actuel) return;
        enregistrer(() => {
          const avant = [moi[colonne], valeur.textContent];
          moi[colonne] = !enPause || cle === 'infinity' ? cle : cle ? new Date(Date.now() + cle * 60 * 60 * 1000).toISOString() : null;
          valeur.textContent = enPause ? finDePause(moi) || t('non') : nomDuChoix(nom, choix);
          return () => { [moi[colonne], valeur.textContent] = avant; };
        }, () => (enPause ? mettreEnPause(moi.notif_pause) : choisirNotification(nom, cle)));
      });
  });
}

// --- Ce téléphone ---

async function lireEtat() {
  try { return await etatNotifications(); } catch (erreur) {
    console.warn('notifications', erreur && erreur.message);
    return 'inactif';
  }
}

function dessinerTelephone(zone, page, etat, phrase = '') {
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
    const nouvel = await lireEtat();
    if (zone.isConnected) dessinerTelephone(zone, page, nouvel, suite);
  });
}
