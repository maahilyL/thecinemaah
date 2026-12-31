// Mettre, changer ou retirer sa photo, en haut de son profil.

import { changerPhoto } from './memoire.js';
import { t } from './textes.js';
import { sur } from './commun.js';
import { portrait } from './portraits.js';
import { reduireEnCarre } from './images.js';
import { oublierPseudos, chargerPseudos } from './publications.js';

export const tetePhoto = (moi) => `<div class="tete-profil">
    <label class="ma-photo" for="choix-photo">${portrait(moi.id, moi.pseudo, true)}</label>
    <div>
      <h1 class="titre-page">${sur(moi.pseudo || t('profil'))}</h1>
      <p class="actions"><input type="file" accept="image/*" id="choix-photo" class="invisible">
        <label class="lien" for="choix-photo" id="nom-photo">${t(moi.photo ? 'changerPhoto' : 'ajouterPhoto')}</label>
        <button type="button" class="lien" id="retirer-photo" ${moi.photo ? '' : 'hidden'}>${t('retirer')}</button></p>
      <p class="message" id="message-photo" role="status"></p>
    </div>
  </div>`;

export function brancherPhoto(moi) {
  const choix = document.getElementById('choix-photo');
  const retirer = document.getElementById('retirer-photo');
  const message = document.getElementById('message-photo');
  const rond = document.querySelector('.ma-photo .portrait');

  // La photo change tout de suite ; en cas de panne, l'ancienne revient.
  async function mettre(photo) {
    const avant = rond.querySelector('img');
    avant?.remove();
    let apercu = null;
    if (photo) {
      apercu = new Image();
      apercu.alt = '';
      apercu.src = URL.createObjectURL(photo);
      rond.append(apercu);
    }
    choix.disabled = retirer.disabled = true;
    message.textContent = '';
    try {
      moi.photo = await changerPhoto(photo, moi.id, moi.photo);
      oublierPseudos();
      chargerPseudos([moi.id]).catch(() => {});
    } catch (erreur) {
      console.warn('photo', erreur && erreur.message);
      apercu?.remove();
      if (avant) rond.append(avant);
      message.textContent = t('petitProbleme');
    }
    choix.disabled = retirer.disabled = false;
    retirer.hidden = !moi.photo;
    document.getElementById('nom-photo').textContent = t(moi.photo ? 'changerPhoto' : 'ajouterPhoto');
  }

  choix.addEventListener('change', async () => {
    const [fichier] = choix.files;
    choix.value = '';
    if (!fichier) return;
    let photo;
    try { photo = await reduireEnCarre(fichier); } catch (erreur) {
      console.warn('photo', erreur && erreur.message);
      message.textContent = t('imageIllisible');
      return;
    }
    await mettre(photo);
  });
  retirer.addEventListener('click', () => mettre(null));
}
