// Glisser une ligne avec le doigt : vers la droite ou vers la gauche, comme dans une liste de mails.

const BORD = 30; // près du bord, c'est l'iPhone qui glisse : il revient à l'écran d'avant
const SEUIL = 80; // au-delà, lâcher la ligne fait l'action

// « zone » contient les lignes. Chaque ligne a une face, qui suit le doigt, et un fond, qu'elle découvre.
//   peut(ligne, sens)   ce sens fait-il quelque chose pour cette ligne ? sens : 1 à droite, -1 à gauche
//   agir(ligne, sens)   le doigt a lâché assez loin
export function glisser(zone, { ligne: choix, face: choixFace, peut, agir }) {
  let geste = null;
  let fini = 0;

  const lacher = (faire) => {
    if (!geste) return;
    const { ligne, face, decale, engage } = geste;
    geste = null;
    if (!engage) return;
    fini = Date.now();
    face.style.transition = '';
    face.style.transform = '';
    // Le fond reste le temps que la ligne se remette en place.
    setTimeout(() => { if (geste?.ligne !== ligne) delete ligne.dataset.glisse; }, 300);
    ligne.classList.remove('pret');
    const sens = Math.sign(decale);
    if (faire && Math.abs(decale) >= SEUIL && peut(ligne, sens)) agir(ligne, sens);
  };

  zone.addEventListener('touchstart', (e) => {
    lacher(false);
    const ligne = e.target.closest(choix);
    const { clientX: x, clientY: y } = e.touches[0];
    if (!ligne || e.touches.length > 1 || x < BORD || x > innerWidth - BORD) return;
    geste = { ligne, face: ligne.querySelector(choixFace), x, y, decale: 0, engage: false };
  }, { passive: true });

  zone.addEventListener('touchmove', (e) => {
    if (!geste) return;
    const dx = e.touches[0].clientX - geste.x;
    const dy = e.touches[0].clientY - geste.y;
    if (!geste.engage) {
      if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) { geste = null; return; } // on défile dans la page
      if (Math.abs(dx) < 8) return;
      geste.engage = true;
      geste.x += Math.sign(dx) * 8; // la ligne part de sous le doigt, sans sauter
      geste.face.style.transition = 'none';
    }
    if (e.cancelable) e.preventDefault();
    const voulu = e.touches[0].clientX - geste.x;
    const sens = Math.sign(voulu);
    const possible = peut(geste.ligne, sens);
    // La ligne résiste quand il n'y a rien à faire de ce côté, ou quand on est déjà assez loin.
    geste.decale = !possible ? voulu * 0.12
      : sens * (Math.min(Math.abs(voulu), SEUIL * 1.4) + Math.max(0, Math.abs(voulu) - SEUIL * 1.4) * 0.25);
    geste.ligne.dataset.glisse = possible ? (sens > 0 ? 'droite' : 'gauche') : '';
    geste.ligne.classList.toggle('pret', possible && Math.abs(geste.decale) >= SEUIL);
    geste.face.style.transform = `translateX(${geste.decale}px)`;
  }, { passive: false });

  zone.addEventListener('touchend', () => lacher(true));
  zone.addEventListener('touchcancel', () => lacher(false));
  // Le doigt qui se lève après avoir glissé n'ouvre pas la ligne.
  zone.addEventListener('click', (e) => {
    if (Date.now() - fini < 350) { e.preventDefault(); e.stopPropagation(); }
  }, true);
}
