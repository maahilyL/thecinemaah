// Les écrans de l'appli. Ce fichier ne parle jamais directement à Supabase :
// il passe par donnees.js.
//
// Chaque écran a sa propre adresse (règle 4 de CLAUDE.md) :
//   #/connexion  taper son adresse
//   #/code       taper le code reçu par mail
//   #/fil        le fil (vide pour l'instant)

import {
  demanderCode, verifierCode, connexionActuelle, maFiche, seDeconnecter
} from './donnees.js';

const zone = document.getElementById('app');

// L'adresse tapée à l'écran précédent, gardée le temps de taper le code.
let adresseEnCours = '';

function aller(ecran) {
  if (location.hash !== '#/' + ecran) location.hash = '#/' + ecran;
  else afficher();
}

function messageErreur(erreur) {
  const texte = (erreur && (erreur.message || '')).toLowerCase();
  const code = erreur && erreur.status;
  if (code === 403 || texte.includes('pas invitée') || texte.includes('not allowed') || texte.includes('signups not allowed')) {
    return "Cette adresse n'est pas invitée.";
  }
  if (code === 429 || texte.includes('rate limit') || texte.includes('security purposes')) {
    return 'Trop de demandes. Attends une minute avant de redemander un code.';
  }
  if (texte.includes('expired') || texte.includes('invalid')) {
    return "Ce code n'est pas bon, ou il a expiré.";
  }
  return "Quelque chose n'a pas marché. Réessaie dans un instant.";
}

function ecranConnexion() {
  zone.innerHTML = `
    <section class="ecran ecran-entree">
      <h1 class="titre">The Cinemaah</h1>
      <p class="accroche">Knock twice</p>
      <form class="formulaire" id="form-adresse" novalidate>
        <label for="adresse">Ton adresse mail</label>
        <input id="adresse" name="adresse" type="email" inputmode="email"
               autocomplete="email" autocapitalize="off" autocorrect="off"
               spellcheck="false" required>
        <button type="submit">Recevoir un code</button>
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
      message.textContent = 'Tape une adresse mail.';
      return;
    }
    const bouton = form.querySelector('button');
    bouton.disabled = true;
    message.textContent = 'Envoi du code…';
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
        <p class="explication">Un code à 6 chiffres vient d'être envoyé à <strong></strong>.</p>
        <label for="code">Ton code</label>
        <input id="code" name="code" type="text" inputmode="numeric"
               autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" required>
        <button type="submit">Entrer</button>
        <p class="message" id="message" role="status"></p>
        <button type="button" class="lien" id="autre-adresse">Changer d'adresse</button>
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
      message.textContent = 'Le code a 6 chiffres.';
      return;
    }
    const bouton = form.querySelector('button[type=submit]');
    bouton.disabled = true;
    message.textContent = 'Vérification…';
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
  zone.innerHTML = `<section class="ecran"><p class="explication">Chargement…</p></section>`;
  let fiche;
  try {
    fiche = await maFiche();
  } catch (erreur) {
    zone.innerHTML = `<section class="ecran"><p class="explication">Impossible de charger le fil. Réessaie dans un instant.</p></section>`;
    return;
  }
  if (!fiche) {
    // Connecté, mais plus dans la liste des membres : l'accès a été retiré.
    await seDeconnecter();
    zone.innerHTML = `
      <section class="ecran ecran-entree">
        <h1 class="titre">The Cinemaah</h1>
        <p class="explication">Cette adresse n'a plus accès au salon.</p>
      </section>`;
    return;
  }
  zone.innerHTML = `
    <section class="ecran ecran-fil">
      <header class="entete">
        <span class="entete-titre">The Cinemaah</span>
        <button type="button" class="lien" id="deconnexion">Se déconnecter</button>
      </header>
      <p class="bienvenue">Bienvenue${fiche.role === 'administratrice' ? ', administratrice' : ''}.</p>
      <p class="explication">Le fil est vide pour l'instant.</p>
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
afficher();
