// Glisser avec le doigt : une ligne, vers la droite ou vers la gauche, comme dans une liste de mails,
// ou une page entière, pour passer à celle d'à côté.

import { immobile } from './passage.js';

const BORD = 30; // près du bord, c'est l'iPhone qui glisse : il revient à l'écran d'avant
const SEUIL = 80; // au-delà, lâcher la ligne fait l'action
const POSE = 300; // le temps que la page prend pour se mettre en place

// Suit un doigt qui va de côté. Un doigt qui monte ou qui descend fait défiler, comme d'habitude.
//   prendre(cible)             ce que le doigt attrape, ou rien
//   bouger(prise, dx)          dx : de combien le doigt s'est déplacé, vers la droite
//   lacher(prise, dx, vitesse) dx vaut 0 si le geste est annulé ; vitesse en points par milliseconde
function suivreDoigt(zone, { prendre, bouger, lacher }) {
  let geste = null;
  let fini = { quand: 0 };

  const finir = (e, garde) => {
    if (!geste) return;
    const { prise, engage, dx, vitesse, quand } = geste;
    geste = null;
    if (!engage) return;
    const doigt = e.changedTouches[0];
    fini = { quand: Date.now(), x: doigt?.clientX, y: doigt?.clientY };
    lacher(prise, garde ? dx : 0, garde && e.timeStamp - quand < 80 ? vitesse : 0);
  };

  zone.addEventListener('touchstart', (e) => {
    finir(e, false);
    const { clientX: x, clientY: y } = e.touches[0];
    if (e.touches.length > 1 || x < BORD || x > innerWidth - BORD) return;
    const prise = prendre(e.target);
    if (prise) geste = { prise, x, y, dx: 0, vitesse: 0, quand: e.timeStamp, engage: false };
  }, { passive: true });

  zone.addEventListener('touchmove', (e) => {
    if (!geste) return;
    const { clientX: x, clientY: y } = e.touches[0];
    if (!geste.engage) {
      const dx = x - geste.x;
      const dy = y - geste.y;
      if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) { geste = null; return; } // on défile dans la page
      if (Math.abs(dx) < 8) return;
      geste.engage = true;
      geste.x += Math.sign(dx) * 8; // ça part de sous le doigt, sans sauter
    }
    if (e.cancelable) e.preventDefault();
    const dx = x - geste.x;
    const duree = e.timeStamp - geste.quand;
    if (duree > 0) geste.vitesse = 0.7 * ((dx - geste.dx) / duree) + 0.3 * geste.vitesse;
    geste.dx = dx;
    geste.quand = e.timeStamp;
    bouger(geste.prise, dx);
  }, { passive: false });

  zone.addEventListener('touchend', (e) => finir(e, true));
  zone.addEventListener('touchcancel', (e) => finir(e, false));
  // Le doigt qui se lève après avoir glissé n'ouvre rien. Toucher ailleurs marche tout de suite.
  zone.addEventListener('click', (e) => {
    if (Date.now() - fini.quand < 350 && Math.hypot(e.clientX - fini.x, e.clientY - fini.y) < 25) { e.preventDefault(); e.stopPropagation(); }
  }, true);
}

// « zone » contient les lignes. Chaque ligne a une face, qui suit le doigt, et un fond, qu'elle découvre.
//   peut(ligne, sens)   ce sens fait-il quelque chose pour cette ligne ? sens : 1 à droite, -1 à gauche
//   agir(ligne, sens)   le doigt a lâché assez loin
export function glisser(zone, { ligne: choix, face: choixFace, peut, agir }) {
  let decale = 0;
  let tenue = null;
  suivreDoigt(zone, {
    prendre: (cible) => cible.closest(choix),
    bouger(ligne, dx) {
      tenue = ligne;
      const sens = Math.sign(dx);
      const possible = peut(ligne, sens);
      // La ligne résiste quand il n'y a rien à faire de ce côté, ou quand on est déjà assez loin.
      decale = !possible ? dx * 0.12
        : sens * (Math.min(Math.abs(dx), SEUIL * 1.4) + Math.max(0, Math.abs(dx) - SEUIL * 1.4) * 0.25);
      ligne.dataset.glisse = possible ? (sens > 0 ? 'droite' : 'gauche') : '';
      ligne.classList.toggle('pret', possible && Math.abs(decale) >= SEUIL);
      const face = ligne.querySelector(choixFace);
      face.style.transition = 'none';
      face.style.transform = `translateX(${decale}px)`;
    },
    lacher(ligne, dx) {
      const face = ligne.querySelector(choixFace);
      const sens = Math.sign(decale);
      tenue = null;
      face.style.transition = '';
      face.style.transform = '';
      // Le fond reste le temps que la ligne se remette en place.
      setTimeout(() => { if (tenue !== ligne) delete ligne.dataset.glisse; }, 300);
      ligne.classList.remove('pret');
      if (dx && Math.abs(decale) >= SEUIL && peut(ligne, sens)) agir(ligne, sens);
    }
  });
}

// Passer à la page d'à côté : elle arrive en même temps que le doigt pousse celle-ci.
//   page()          la page montrée
//   voisine(sens)   pose la page d'à côté et la donne, ou null s'il n'y en a pas. sens : 1 quand le
//                   doigt va vers la droite, -1 vers la gauche
//   aller(sens)     elle est en place : on y va pour de bon
export function feuilleter(zone, { page, voisine, aller }) {
  let cote = 0;
  let autre = null;
  let decale = 0;
  const placer = (transition) => {
    for (const [element, x] of [[page(), decale], [autre, decale - cote * zone.clientWidth]]) {
      if (!element) continue;
      element.style.transition = transition;
      element.style.transform = `translateX(${x}px)`;
    }
  };
  const ranger = () => {
    autre?.remove();
    autre = null;
    cote = 0;
  };
  suivreDoigt(zone, {
    // Pas de nouveau geste tant que la page d'à côté n'a pas pris sa place.
    prendre: () => !autre?.isConnected && (ranger(), page()),
    bouger(_, dx) {
      const sens = Math.sign(dx);
      if (sens && (sens !== cote || (autre && !autre.isConnected))) {
        ranger();
        cote = sens;
        autre = voisine(sens);
      }
      // Au premier et au dernier épisode, la page résiste.
      decale = autre ? Math.max(-zone.clientWidth, Math.min(zone.clientWidth, dx)) : dx * 0.15;
      placer('none');
    },
    lacher(_, dx, vitesse) {
      const loin = Math.abs(decale) > zone.clientWidth * 0.3 || (vitesse * cote > 0.4 && decale * cote > 20);
      const passe = Boolean(autre && dx && loin && vitesse * cote > -0.2);
      const sens = cote;
      const celle = page();
      decale = passe ? sens * zone.clientWidth : 0;
      placer(`transform ${POSE}ms var(--souple)`);
      setTimeout(() => {
        if (passe) {
          // Sauf si on a fermé la feuille ou touché une flèche entre-temps.
          if (autre?.isConnected && zone.matches('[open]:not(.part)')) aller(sens);
          return;
        }
        ranger();
        celle.style.transition = '';
        celle.style.transform = '';
      }, immobile() ? 0 : POSE + 20);
    }
  });
}
