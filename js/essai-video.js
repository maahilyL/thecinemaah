// ÉCRAN PROVISOIRE, pour l'administratrice seule : enregistrer sa voix et se filmer dans deux qualités,
// pour choisir la qualité et vérifier que l'iPhone sait encore enregistrer quand on rouvre l'appli.
// Rien n'est envoyé ni gardé. À enlever une fois l'essai fait (adresse #/essai-video).

import { t } from './textes.js';
import { sur } from './commun.js';

const LE_PLUS = 10; // secondes
// La largeur avant la hauteur, même tenu debout : dans l'autre sens, l'iPhone couche la vidéo (bug WebKit 323550).
// Des tailles que la caméra fournit elle-même : réduite par le navigateur (854 × 480), l'image s'enregistre
// quand même en grand dans Chrome.
const ESSAIS = [
  { cle: 'voix', nom: 'essaiVoix' },
  { cle: 'standard', nom: 'essaiStandard', largeur: 640, hauteur: 480, debit: 1500000 },
  { cle: 'hd', nom: 'essaiHd', largeur: 1280, hauteur: 720, debit: 3000000 }
];

const format = (video) => (video
  ? ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm']
  : ['audio/mp4', 'audio/webm']).find((f) => MediaRecorder.isTypeSupported(f));

const attendre = (promesse, secondes) => Promise.race([promesse,
  new Promise((_, non) => { setTimeout(() => non(new Error('trop long')), secondes * 1000); })]);

export function ecranEssaiVideo(page) {
  if (!page.montrer(`
    <h1 class="titre-page">${t('essaiTitre')}</h1>
    <p class="explication">${t('essaiExplication')}</p>
    ${ESSAIS.map((e) => `<section class="essai" data-essai="${e.cle}">
      <h2>${t(e.nom)}</h2>
      <div class="essai-image"></div>
      <button type="button">${t('essaiEnregistrer')}</button>
      <p class="discret" role="status"></p>
    </section>`).join('')}`)) return;

  const adresses = new Map(); // ce qu'on relit, libéré quand on recommence ou qu'on s'en va
  let arreter = null; // l'enregistrement en cours
  const liberer = (cle) => { if (adresses.has(cle)) URL.revokeObjectURL(adresses.get(cle)); adresses.delete(cle); };

  async function enregistrer(essai, zone) {
    const video = Boolean(essai.debit);
    const image = zone.querySelector('.essai-image');
    const bouton = zone.querySelector('button');
    const mot = zone.querySelector('[role=status]');
    const boutons = [...document.querySelectorAll('.essai button')];
    let flux = null;
    let compte = null;
    boutons.forEach((b) => { b.disabled = true; });
    liberer(essai.cle);
    image.innerHTML = '';
    mot.textContent = t('essaiAutorisation');
    try {
      // L'autorisation peut attendre une réponse : pas de limite de temps ici.
      flux = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: video && { facingMode: 'user', width: { ideal: essai.largeur }, height: { ideal: essai.hauteur }, frameRate: { ideal: 30 } }
      });
      if (!zone.isConnected) return;
      if (video) {
        image.innerHTML = '<video class="miroir" autoplay muted playsinline></video>';
        image.firstChild.srcObject = flux;
      }
      const type = format(video);
      const machine = new MediaRecorder(flux, { ...(type && { mimeType: type }), audioBitsPerSecond: 64000, ...(video && { videoBitsPerSecond: essai.debit }) });
      const morceaux = [];
      machine.ondataavailable = (e) => { if (e.data.size) morceaux.push(e.data); };
      const partie = new Promise((oui, non) => { machine.onstart = oui; machine.onerror = (e) => non(e.error || new Error('erreur')); });
      const finie = new Promise((oui) => { machine.onstop = oui; });
      machine.start();
      await attendre(partie, 5);
      const debut = Date.now();
      const dire = () => { mot.textContent = t('essaiEnCours').replace('{n}', Math.max(0, LE_PLUS - Math.floor((Date.now() - debut) / 1000))); };
      dire();
      compte = setInterval(dire, 250);
      bouton.textContent = t('essaiArreter');
      bouton.disabled = false;
      await new Promise((suite) => {
        arreter = suite;
        setTimeout(suite, LE_PLUS * 1000);
      });
      arreter = null;
      const secondes = (Date.now() - debut) / 1000;
      clearInterval(compte);
      if (machine.state !== 'inactive') machine.stop();
      await attendre(finie, 5);
      if (!zone.isConnected) return;
      const fichier = new Blob(morceaux, { type: machine.mimeType || type || '' });
      if (fichier.size < 1000) throw new Error('vide');

      const adresse = URL.createObjectURL(fichier);
      adresses.set(essai.cle, adresse);
      image.innerHTML = video ? '<video controls playsinline></video>' : '<audio controls></audio>';
      const lecteur = image.firstChild;
      const lu = new Promise((oui, non) => { lecteur.onloadedmetadata = oui; lecteur.onerror = () => non(new Error('illisible')); });
      lecteur.src = adresse;
      await attendre(lu, 8);
      const poids = (fichier.size / 1e6).toLocaleString(document.documentElement.lang || 'fr', { maximumFractionDigits: 2 });
      mot.textContent = [t('essaiReussi'), video ? `${lecteur.videoWidth} × ${lecteur.videoHeight}` : '',
        t('essaiPoids').replace('{mo}', poids).replace('{s}', Math.round(secondes)), fichier.type.split(';')[0]].filter(Boolean).join(' · ');
    } catch (erreur) {
      if (!zone.isConnected) return;
      // Le nom exact aide à comprendre : M peut en envoyer une capture.
      mot.innerHTML = `${t(erreur?.name === 'NotAllowedError' ? 'essaiRefuse' : 'essaiRate')} (${sur(erreur?.name || '')} ${sur(erreur?.message || String(erreur))})`;
    } finally {
      clearInterval(compte);
      arreter = null;
      flux?.getTracks().forEach((piste) => piste.stop());
      image.querySelector('.miroir')?.remove();
      bouton.textContent = t('essaiRecommencer');
      boutons.forEach((b) => { b.disabled = false; });
    }
  }

  document.querySelectorAll('.essai').forEach((zone) => {
    const essai = ESSAIS.find((e) => e.cle === zone.dataset.essai);
    zone.querySelector('button').addEventListener('click', () => (arreter ? arreter() : enregistrer(essai, zone)));
  });

  // En quittant l'écran, le micro et la caméra s'éteignent tout de suite.
  const auDepart = () => { arreter?.(); [...adresses.keys()].forEach(liberer); };
  window.addEventListener('hashchange', auDepart, { once: true });
}
