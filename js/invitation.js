// L'arrivée d'une personne invitée : elle ouvre son lien, tape son adresse, et installe l'icône.
//
// Sur iPhone, l'appli de l'écran d'accueil ne partage pas sa connexion avec Safari : le code se
// demande donc depuis l'icône, pas ici. Sur un ordinateur, on passe tout de suite au code.

import { invitationValable, accepterInvitation } from './memoire.js';
import { t } from './textes.js';
import { sur } from './commun.js';

const entree = (contenu) => `
  <section class="ecran ecran-entree">
    <h1 class="titre">The Cinemaah</h1>
    <p class="accroche">${t('accroche')}</p>
    ${contenu}
  </section>`;

// Une fois l'adresse acceptée, pour retrouver la page si on la redessine (changement de langue).
const acceptees = new Map(); // le lien → l'adresse

// « entrer(adresse) » demande le code et ouvre l'écran suivant. « encoreLa() » : on n'a pas changé d'écran.
export async function ecranInvitation(zone, jeton, { entrer, encoreLa, messageErreur }) {
  const adresse = acceptees.get(jeton);
  if (adresse) { montrerIcone(zone, jeton, adresse, entrer, messageErreur); return; }
  zone.innerHTML = entree(`<p class="explication" role="status">${t('chargement')}</p>`);
  let valable;
  try { valable = await invitationValable(jeton); } catch (erreur) {
    console.warn('invitation', erreur && erreur.message);
    if (encoreLa()) zone.innerHTML = entree(`<p class="explication">${t('petitProbleme')}</p>`);
    return;
  }
  if (!encoreLa()) return;
  if (!valable) { montrerLienMort(zone); return; }

  zone.innerHTML = entree(`
    <form class="formulaire" id="form-invitation" novalidate>
      <p class="explication">${t('maahTinvite')}</p>
      <label for="adresse">${t('tonAdresse')}</label>
      <input id="adresse" name="adresse" type="email" inputmode="email" autocomplete="email" autocapitalize="off"
             autocorrect="off" spellcheck="false" required>
      <button type="submit">${t('continuer')}</button>
      <p class="message" role="status"></p>
    </form>`);
  const form = zone.querySelector('form');
  const message = form.querySelector('.message');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const tapee = form.querySelector('input').value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(tapee)) { message.textContent = t('tapeAdresse'); return; }
    const bouton = form.querySelector('button');
    bouton.disabled = true;
    message.textContent = t('verification');
    try {
      const acceptee = await accepterInvitation(jeton, tapee);
      if (!encoreLa()) return;
      if (!acceptee) { montrerLienMort(zone); return; }
      if (telephone()) {
        acceptees.set(jeton, tapee);
        montrerIcone(zone, jeton, tapee, entrer, messageErreur);
        window.scrollTo(0, 0);
      } else await entrer(tapee);
    } catch (erreur) {
      console.warn('invitation', erreur && erreur.message);
      message.textContent = messageErreur(erreur);
      bouton.disabled = false;
    }
  });
}

function montrerLienMort(zone) {
  zone.innerHTML = entree(`
    <p class="explication">${t('lienMort')}</p>
    <p class="explication">${t('dejaInscrit')} <a href="#/connexion">${t('seConnecter')}</a></p>`);
}

// 'iphone', 'android', ou rien : sur un ordinateur, ou déjà dans l'appli installée, il n'y a pas d'icône à mettre.
function telephone() {
  if (navigator.standalone || matchMedia('(display-mode: standalone)').matches) return '';
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iphone';
  return /Android/.test(ua) ? 'android' : '';
}

function montrerIcone(zone, jeton, adresse, entrer, messageErreur) {
  const iphone = telephone() !== 'android';
  // Ouvert dans Instagram, Messenger… : l'icône ne peut pas s'ajouter depuis là.
  const dansUneAppli = /Instagram|FBAN|FBAV|Messenger|Snapchat|TikTok|musical_ly/.test(navigator.userAgent);
  const etapes = [
    dansUneAppli && (iphone ? 'iconeSafari' : 'iconeChrome'),
    iphone ? 'iconePartager' : 'iconeMenu', iphone ? 'iconeAjouter' : 'iconeAjouterAndroid', 'iconeOuvrir'
  ].filter(Boolean);
  zone.innerHTML = entree(`
    <p class="explication">${t('surLaListe')} <strong>${sur(adresse)}</strong></p>
    <section class="mettre-icone">
      <h2>${t('mettreIcone')}</h2>
      <ol>${etapes.map((e) => `<li>${t(e)}</li>`).join('')}</ol>
    </section>
    <button type="button" class="lien" id="continuer-ici">${t('continuerIci')}</button>
    <button type="button" class="lien" id="autre-adresse">${t('autreAdresse')}</button>
    <p class="message" role="status"></p>`);
  const ici = zone.querySelector('#continuer-ici');
  const message = zone.querySelector('.message');
  ici.addEventListener('click', async () => {
    ici.disabled = true;
    message.textContent = t('envoiCode');
    try { await entrer(adresse); } catch (erreur) {
      console.warn('demande de code refusée', erreur && erreur.message);
      message.textContent = messageErreur(erreur);
      ici.disabled = false;
    }
  });
  // Une adresse mal tapée : le même lien permet de la corriger.
  zone.querySelector('#autre-adresse').addEventListener('click', () => {
    acceptees.delete(jeton);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}
