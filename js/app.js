// Les écrans de l'appli. Ce fichier ne parle jamais directement à Supabase :
// il passe par donnees.js.
//
// Chaque écran a sa propre adresse (règle 4 de CLAUDE.md) :
//   #/connexion  taper son adresse
//   #/code       taper le code reçu par mail
//   #/fil        le fil (vide pour l'instant)
//
// Aucun texte n'est écrit ici : ils sont tous dans textes.js, en deux langues.

import {
  demanderCode, verifierCode, connexionActuelle, maFiche, seDeconnecter,
  enregistrerLangue
} from './donnees.js';
import { t, langueActuelle, changerLangue } from './textes.js';

const zone = document.getElementById('app');

// L'adresse tapée à l'écran précédent, gardée le temps de taper le code.
let adresseEnCours = '';

function aller(ecran) {
  if (location.hash !== '#/' + ecran) location.hash = '#/' + ecran;
  else afficher();
}

function messageErreur(erreur) {
  const texte = ((erreur && erreur.message) || '').toLowerCase();
  const nom = (erreur && erreur.code) || '';
  const statut = erreur && erreur.status;
  // Le mauvais code d'abord : Supabase le signale avec le même numéro (403)
  // qu'une adresse pas invitée.
  if (nom === 'otp_expired' || texte.includes('expired')) return t('mauvaisCode');
  if (nom === 'email_address_invalid' || nom === 'validation_failed') return t('tapeAdresse');
  if (statut === 429) return t('tropDeDemandes');
  if (statut === 403) return t('pasInvitee');
  return t('petitProbleme');
}

// --- La langue ---

// Vrai quand la personne vient de toucher le lien de langue et que ce choix
// n'est pas encore enregistré dans Supabase (elle n'était pas connectée).
const CHOIX_EN_ATTENTE = 'langue-a-enregistrer';

// Une fois connecté : un choix tout juste fait est enregistré dans Supabase ;
// sinon, on reprend la langue déjà enregistrée pour ce membre.
async function accorderLangue(fiche) {
  if (localStorage.getItem(CHOIX_EN_ATTENTE)) {
    try {
      await enregistrerLangue(langueActuelle());
      localStorage.removeItem(CHOIX_EN_ATTENTE);
    } catch (erreur) {
      // Pas grave : la langue change quand même à l'écran, on réessaiera.
      console.warn('langue pas enregistrée', erreur && erreur.message);
    }
  } else if (fiche.langue) {
    changerLangue(fiche.langue);
  }
  dessinerLienLangue();
}

const lienLangue = document.getElementById('lien-langue');

function dessinerLienLangue() {
  const autre = langueActuelle() === 'fr' ? 'en' : 'fr';
  lienLangue.textContent = autre === 'en' ? 'English' : 'Français';
  lienLangue.lang = autre;
}

lienLangue.addEventListener('click', async () => {
  // Garder ce qui est déjà tapé dans l'écran en cours.
  const tapes = [...zone.querySelectorAll('input')].map((champ) => [champ.id, champ.value]);
  changerLangue(langueActuelle() === 'fr' ? 'en' : 'fr');
  localStorage.setItem(CHOIX_EN_ATTENTE, 'oui');
  dessinerLienLangue();
  await afficher();
  for (const [id, valeur] of tapes) {
    const champ = document.getElementById(id);
    if (champ) champ.value = valeur;
  }
});

function ecranConnexion() {
  zone.innerHTML = `
    <section class="ecran ecran-entree">
      <h1 class="titre">The Cinemaah</h1>
      <p class="accroche">${t('accroche')}</p>
      <form class="formulaire" id="form-adresse" novalidate>
        <label for="adresse">${t('tonAdresse')}</label>
        <input id="adresse" name="adresse" type="email" inputmode="email"
               autocomplete="email" autocapitalize="off" autocorrect="off"
               spellcheck="false" required>
        <button type="submit">${t('recevoirCode')}</button>
        <p class="message" id="message" role="status"></p>
      </form>
    </section>`;
  const form = document.getElementById('form-adresse');
  const champ = document.getElementById('adresse');
  const message = document.getElementById('message');
  if (adresseEnCours) champ.value = adresseEnCours;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const adresse = champ.value.trim().toLowerCase();
    if (!adresse || !adresse.includes('@')) {
      message.textContent = t('tapeAdresse');
      return;
    }
    const bouton = form.querySelector('button');
    bouton.disabled = true;
    message.textContent = t('envoiCode');
    try {
      await demanderCode(adresse);
      adresseEnCours = adresse;
      aller('code');
    } catch (erreur) {
      console.warn('demande de code refusée', erreur && erreur.status, erreur && erreur.message);
      message.textContent = messageErreur(erreur);
      bouton.disabled = false;
    }
  });
}

function ecranCode() {
  if (!adresseEnCours) return aller('connexion');
  zone.innerHTML = `
    <section class="ecran ecran-entree">
      <h1 class="titre">The Cinemaah</h1>
      <form class="formulaire" id="form-code" novalidate>
        <p class="explication">${t('codeEnvoye')} <strong></strong></p>
        <label for="code">${t('tonCode')}</label>
        <input id="code" name="code" type="text" inputmode="numeric"
               autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" required>
        <button type="submit">${t('entrer')}</button>
        <p class="message" id="message" role="status"></p>
        <button type="button" class="lien" id="autre-adresse">${t('autreAdresse')}</button>
      </form>
    </section>`;
  zone.querySelector('.explication strong').textContent = adresseEnCours;
  const form = document.getElementById('form-code');
  const champ = document.getElementById('code');
  const message = document.getElementById('message');
  champ.focus();

  document.getElementById('autre-adresse').addEventListener('click', () => aller('connexion'));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = champ.value.replace(/\D/g, '');
    if (code.length !== 6) {
      message.textContent = t('sixChiffres');
      return;
    }
    const bouton = form.querySelector('button[type=submit]');
    bouton.disabled = true;
    message.textContent = t('verification');
    try {
      await verifierCode(adresseEnCours, code);
      adresseEnCours = '';
      aller('fil');
    } catch (erreur) {
      console.warn('code refusé', erreur && erreur.status, erreur && erreur.message);
      message.textContent = messageErreur(erreur);
      bouton.disabled = false;
    }
  });
}

async function ecranFil() {
  zone.innerHTML = `<section class="ecran"><p class="explication">${t('chargement')}</p></section>`;
  let fiche;
  try {
    fiche = await maFiche();
    if (fiche) await accorderLangue(fiche);
  } catch (erreur) {
    zone.innerHTML = `<section class="ecran"><p class="explication">${t('filIndisponible')}</p></section>`;
    return;
  }
  if (!fiche) {
    // Connecté, mais plus dans la liste des membres : l'accès a été retiré.
    await seDeconnecter();
    zone.innerHTML = `
      <section class="ecran ecran-entree">
        <h1 class="titre">The Cinemaah</h1>
        <p class="explication">${t('plusAcces')}</p>
      </section>`;
    return;
  }
  zone.innerHTML = `
    <section class="ecran ecran-fil">
      <header class="entete">
        <span class="entete-titre">The Cinemaah</span>
        <button type="button" class="lien" id="deconnexion">${t('seDeconnecter')}</button>
      </header>
      <p class="bienvenue">${t(fiche.role === 'administratrice' ? 'bienvenueAdministratrice' : 'bienvenue')}</p>
      <p class="explication">${t('filVide')}</p>
    </section>`;
  document.getElementById('deconnexion').addEventListener('click', async () => {
    await seDeconnecter();
    aller('connexion');
  });
}

async function afficher() {
  const session = await connexionActuelle();
  const ecran = location.hash.replace('#/', '') || '';
  if (!session) {
    if (ecran === 'code') return ecranCode();
    if (ecran !== 'connexion') return aller('connexion');
    return ecranConnexion();
  }
  if (ecran !== 'fil') return aller('fil');
  return ecranFil();
}

window.addEventListener('hashchange', afficher);
dessinerLienLangue();
afficher();
