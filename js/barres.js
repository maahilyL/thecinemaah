// Quand on descend dans une page, l'en-tête et la barre du bas s'écartent pour laisser la place au contenu.
// Ils reviennent dès qu'on remonte un peu, tout en haut de la page, et à chaque nouvel écran.
// La flèche de retour, elle, reste toujours là.

const EN_HAUT = 60; // au début de la page, tout reste visible
const DESCENDRE = 24; // de quoi ne pas réagir au moindre tremblement du doigt
const REMONTER = 16;

let avant = 0; // où on en était
let trajet = 0; // le chemin fait dans le même sens
let attendre = 0; // l'appli elle-même est en train de placer la page

const reduire = (oui) => document.body.classList.toggle('barres-reduites', oui);

// À chaque nouvel écran.
export function montrerBarres() {
  reduire(false);
  trajet = 0;
  attendre = Date.now() + 500;
}

window.addEventListener('scroll', () => {
  // L'iPhone laisse tirer la page au-delà de ses bords, puis la ramène : ce n'est pas remonter.
  const fond = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const ici = Math.min(Math.max(0, window.scrollY), fond);
  const pas = ici - avant;
  avant = ici;
  if (ici < EN_HAUT) { trajet = 0; reduire(false); return; }
  // Une page replacée par l'appli saute d'un coup : ce n'est pas un doigt.
  if (Date.now() < attendre || Math.abs(pas) > window.innerHeight || document.documentElement.classList.contains('fige')) {
    trajet = 0;
    return;
  }
  trajet = Math.sign(pas) === Math.sign(trajet) ? trajet + pas : pas;
  if (trajet > DESCENDRE) reduire(true);
  else if (trajet < -REMONTER) reduire(false);
}, { passive: true });

// Au clavier, on doit voir ce qu'on va toucher.
document.addEventListener('focusin', (e) => {
  if (e.target.matches('.entete *:not(#retour), #barre *') && e.target.matches(':focus-visible')) reduire(false);
});
