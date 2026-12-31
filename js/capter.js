// Enregistrer : ce qui est commun au micro (vocal.js) et à la caméra (film.js).

const attendre = (promesse, secondes) => Promise.race([promesse,
  new Promise((_, non) => { setTimeout(() => non(new Error('trop long')), secondes * 1000); })]);

export const enMinutes = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// La durée est dans le nom du fichier : « …-83s.m4a », et la taille aussi pour une vidéo : « …-480x640-12s.mp4 ».
export const dureeDe = (chemin) => Number(chemin.match(/-(\d+)s\.\w+$/)?.[1] || 0);
export const estFilm = (chemin) => /-\d+x\d+-\d+s\.\w+$/.test(chemin);

// Ce qu'on vient d'enregistrer, à revoir ou réécouter avant de l'envoyer : chemin → adresse dans le téléphone.
export const locaux = new Map();
export function garderLocal(chemin, fichier) {
  locaux.set(chemin, URL.createObjectURL(fichier));
  if (fichier.apercu) locaux.set(chemin + '.jpg', URL.createObjectURL(fichier.apercu));
}
export function oublierLocal(chemin) {
  for (const c of [chemin, chemin + '.jpg']) {
    if (locaux.has(c)) URL.revokeObjectURL(locaux.get(c));
    locaux.delete(c);
  }
}

// Enregistre jusqu'à « max » secondes, ou jusqu'à ce qu'on arrête. Donne { fichier, duree }, ou null si la
// personne est partie (« present » répond non). « commence » reçoit de quoi arrêter ; « avance », les secondes passées.
export async function capter(flux, { formats, debits, max, present, commence, avance }) {
  let compte = null;
  let eveil = null;
  let auLoin = null;
  try {
    const type = formats.find((f) => MediaRecorder.isTypeSupported(f));
    const machine = new MediaRecorder(flux, { ...(type && { mimeType: type }), ...debits });
    const morceaux = [];
    machine.ondataavailable = (e) => { if (e.data.size) morceaux.push(e.data); };
    const partie = new Promise((oui, non) => { machine.onstart = oui; machine.onerror = (e) => non(e.error || new Error('erreur')); });
    const finie = new Promise((oui) => { machine.onstop = oui; });
    machine.start();
    await attendre(partie, 5);
    // Sans ça, le téléphone se verrouille au bout d'un moment et coupe tout.
    navigator.wakeLock?.request('screen').then((v) => { if (compte) eveil = v; else v.release(); }).catch(() => {});
    const debut = Date.now();
    const passees = () => (Date.now() - debut) / 1000;
    await new Promise((arreter) => {
      commence(arreter);
      avance(0);
      compte = setInterval(() => {
        avance(Math.min(max, passees()));
        if (passees() >= max || !present()) arreter();
      }, 200);
      // Un appel, ou l'appli mise de côté : on garde ce qui est déjà enregistré.
      auLoin = () => { if (document.hidden) arreter(); };
      document.addEventListener('visibilitychange', auLoin);
      flux.getTracks().forEach((piste) => piste.addEventListener('ended', arreter));
    });
    const duree = Math.min(max, Math.max(1, Math.round(passees())));
    if (machine.state !== 'inactive') machine.stop();
    await attendre(finie, 5);
    if (!present()) return null;
    // Le rangement n'accepte que le nom simple du format.
    const fichier = new Blob(morceaux, { type: (machine.mimeType || type || formats[0]).split(';')[0] });
    if (fichier.size < 1000) throw new Error('vide');
    return { fichier, duree };
  } finally {
    clearInterval(compte);
    compte = null;
    eveil?.release().catch(() => {});
    if (auLoin) document.removeEventListener('visibilitychange', auLoin);
  }
}
