// Les réglages des notifications : ce téléphone, la pause, et ce dont on veut être prévenu.
// Tout se règle pour le téléphone seulement : la cloche, dans l'appli, garde tout.

import { essayerNotification, reglerNotifications, choisirNotification, mettreEnPause } from './memoire.js';
import { t, heureLisible } from './textes.js';
import { sur, dessin } from './commun.js';
import { choisirDans } from './fenetre.js';
import { etatNotifications, activerNotifications, desactiverNotifications } from './notifications.js';

// L'administratrice : oui ou non.
const POUR_ELLE = [
  ['publications', 'notif_publications', 'notifPublications'],
  ['miens', 'notif_commentaires_miens', 'notifCommentairesMiens'],
  ['autres', 'notif_commentaires_autres', 'notifCommentairesAutres'],
  ['messages', 'notif_messages', 'notifMessages']
];

// Un membre : la fréquence, sujet par sujet. Les plus importants : ses favoris, ou ce qui vient de Maah.
const frequence = (tous, importants, cle, detail) =>
  [['tous', tous], [cle, importants, detail], ['non', 'jamais']];
const DE_MAAH = frequence('toutes', 'plusImportantes', 'maah', 'cellesDeMaah');
const POUR_UN_MEMBRE = [
  ['reponses', 'reponsesAMesPosts', DE_MAAH],
  ['mentions', 'lesMentions', DE_MAAH],
  ['maah_posts', 'postsDeMaah', frequence('tous', 'plusImportants', 'favoris', 'surMesFavoris')],
  ['maah_commentaires', 'commentairesDeMaah', frequence('tous', 'plusImportants', 'favoris', 'surMesFavoris')],
  ['news', 'lesNews', frequence('toutes', 'plusImportantes', 'favoris', 'surMesFavoris')],
  ['waatchlist', 'postsWaatchlist', frequence('tous', 'plusImportants', 'favoris', 'surMesFavoris')]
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
      ${page.admin ? interrupteur('mentions', 'lesMentions', moi.notif_mentions !== 'non')
        + POUR_ELLE.map(([nom, colonne, texte]) => interrupteur(nom, texte, moi[colonne])).join('')
        : POUR_UN_MEMBRE.map(([nom, texte, choix]) => aChoisir(nom, texte, nomDuChoix(nom, choix))).join('')}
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
    } catch (erreur) {
      console.warn('choix des notifications', erreur && erreur.message);
      revenir();
      message.textContent = t('petitProbleme');
    }
  }

  // Les interrupteurs de l'administratrice.
  zone.addEventListener('change', (e) => {
    const { choix: nom } = e.target.dataset;
    const oui = e.target.checked;
    const colonne = nom === 'mentions' ? 'notif_mentions' : POUR_ELLE.find(([cle]) => cle === nom)[1];
    enregistrer(() => {
      const avant = moi[colonne];
      moi[colonne] = nom !== 'mentions' ? oui : oui ? 'tous' : 'non';
      return () => { moi[colonne] = avant; e.target.checked = !oui; };
    }, () => (nom === 'mentions' ? choisirNotification(nom, moi[colonne])
      : reglerNotifications(Object.fromEntries(POUR_ELLE.map(([cle, col]) => [cle, moi[col]])))));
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
      choix.map(([cle, texte, detail]) => ({ cle, nom: t(texte), detail: detail && t(detail) })), actuel, (cle) => {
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
