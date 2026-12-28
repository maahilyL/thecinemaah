// Le mouvement : passer d'un écran à l'autre, et changer un contenu sans à-coup.

const SOUPLE = 'cubic-bezier(0.32, 0.72, 0, 1)'; // la même courbe que --souple dans style.css
export const immobile = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let finir = null; // termine tout de suite le passage en cours

// Met « nouvelle » à la place de « ancienne », qui reste à l'écran le temps de partir.
//   sens : 'avance' (on entre dans une page), 'recule' (on en revient), 'fondu' (un autre onglet), '' (rien)
export function changerEcran(zone, ancienne, nouvelle, sens) {
  finir?.();
  if (!ancienne || !sens || immobile()) {
    ancienne?.remove();
    zone.append(nouvelle);
    window.scrollTo(0, 0);
    return;
  }
  const place = ancienne.getBoundingClientRect();
  const voile = document.createElement('div');
  voile.className = sens === 'recule' ? 'sortant sortant-dessus' : 'sortant';
  voile.inert = true;
  Object.assign(ancienne.style, {
    position: 'absolute', top: `${place.top}px`, left: `${place.left}px`, width: `${place.width}px`, margin: 0
  });
  voile.append(ancienne);
  zone.append(nouvelle);
  document.body.append(voile);
  window.scrollTo(0, 0);
  nouvelle.classList.add('entrant');

  const reglage = { duration: sens === 'fondu' ? 180 : 380, easing: sens === 'fondu' ? 'ease-out' : SOUPLE, fill: 'both' };
  const mouvements = sens === 'fondu'
    ? [nouvelle.animate({ opacity: [0, 1] }, reglage)]
    : sens === 'avance'
      ? [nouvelle.animate({ transform: ['translateX(100%)', 'none'] }, reglage),
        ancienne.animate({ transform: ['none', 'translateX(-28%)'], opacity: [1, 0.4] }, reglage)]
      : [ancienne.animate({ transform: ['none', 'translateX(100%)'] }, reglage),
        nouvelle.animate({ transform: ['translateX(-28%)', 'none'], opacity: [0.4, 1] }, reglage)];
  const celui = () => {
    if (finir !== celui) return;
    finir = null;
    mouvements.forEach((m) => m.cancel());
    voile.remove();
    nouvelle.classList.remove('entrant');
  };
  finir = celui;
  Promise.allSettled(mouvements.map((m) => m.finished)).then(celui);
  setTimeout(celui, reglage.duration + 250); // si le téléphone n'a pas joué l'animation
}

// Change le contenu d'une zone. Les images déjà affichées sont reprises telles quelles, sans
// clignoter, et les saisons ouvertes le restent. « source » : où prendre ces images.
export function poser(zone, html, source = zone) {
  const images = new Map();
  for (const i of source.querySelectorAll('img')) if (i.complete && i.naturalWidth) images.set(i.src, i);
  const saisons = new Map([...zone.querySelectorAll('details[id]')].map((d) => [d.id, d.open]));
  zone.innerHTML = html;
  for (const i of zone.querySelectorAll('img')) {
    const deja = images.get(i.src);
    if (!deja) continue;
    images.delete(i.src);
    deja.className = i.className;
    i.replaceWith(deja);
  }
  for (const d of zone.querySelectorAll('details[id]')) if (saisons.has(d.id)) d.open = saisons.get(d.id);
}

// Ce qui vient d'arriver apparaît en douceur. « sauf » : ce qui était déjà là.
export function apparaitre(elements, sauf = '') {
  if (immobile()) return;
  for (const e of elements) {
    if (!sauf || !e.matches(sauf)) e.animate({ opacity: [0, 1] }, { duration: 260, easing: 'ease-out' });
  }
}

// Le contenu d'une fenêtre qui s'ouvre se pose juste après elle, un élément après l'autre.
export function installer(elements) {
  if (immobile()) return;
  [...elements].slice(0, 6).forEach((e, i) => e.animate(
    { opacity: [0, 1], transform: ['translateY(18px)', 'none'] },
    { duration: 420, delay: 70 + i * 45, easing: SOUPLE, fill: 'backwards' }
  ));
}

// Une image qui n'est pas encore là apparaît en fondu, au lieu de surgir.
export function adoucirImages(racine) {
  const attendre = (image) => {
    if (image.complete && image.naturalWidth) return;
    image.classList.add('en-chemin');
    const arrivee = () => image.classList.remove('en-chemin');
    image.addEventListener('load', arrivee, { once: true });
    image.addEventListener('error', arrivee, { once: true });
  };
  new MutationObserver((changements) => {
    for (const { addedNodes } of changements) {
      for (const n of addedNodes) {
        if (n.nodeType !== 1) continue;
        if (n.tagName === 'IMG') attendre(n);
        else n.querySelectorAll('img').forEach(attendre);
      }
    }
  }).observe(racine, { childList: true, subtree: true });
}
