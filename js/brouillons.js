// Ce qui est en train d'être écrit est gardé dans le compte de la personne :
// elle le retrouve même sur un autre téléphone.
//
// Le téléphone en garde une copie seulement le temps que l'envoi soit fait,
// pour ne rien perdre sans réseau ou si l'iPhone ferme l'appli.
// Une copie vide veut dire « à effacer dans le compte ».

import { lireBrouillon, garderBrouillon, effacerBrouillon } from './donnees.js';

const COPIE = 'brouillon:';
const minuteries = new Map();
let file = Promise.resolve(); // les envois se font l'un après l'autre, dans l'ordre

async function envoyer(cle) {
  const texte = localStorage.getItem(COPIE + cle);
  if (texte === null) return; // déjà envoyé
  try {
    await (texte.trim() ? garderBrouillon(cle, texte) : effacerBrouillon(cle));
    // Si la personne a continué d'écrire entre-temps, un autre envoi suivra.
    if (localStorage.getItem(COPIE + cle) === texte) localStorage.removeItem(COPIE + cle);
  } catch (erreur) {
    console.warn('brouillon', erreur && erreur.message); // la copie reste, on réessaiera
  }
}

function programmer(cle, attente) {
  clearTimeout(minuteries.get(cle));
  minuteries.set(cle, setTimeout(() => {
    minuteries.delete(cle);
    file = file.then(() => envoyer(cle));
  }, attente));
}

// Le texte à remettre dans le champ. Une copie pas encore envoyée est la plus récente.
export async function ouvrirBrouillon(cle) {
  const copie = localStorage.getItem(COPIE + cle);
  if (copie === null) return lireBrouillon(cle);
  programmer(cle, 0);
  return copie;
}

// À chaque lettre tapée ; l'envoi part une seconde après la dernière.
export function noterBrouillon(cle, texte) {
  localStorage.setItem(COPIE + cle, texte);
  programmer(cle, 1000);
}

// Une fois le texte publié.
export function finirBrouillon(cle) {
  localStorage.setItem(COPIE + cle, '');
  programmer(cle, 0);
}

const enAttente = () => Object.keys(localStorage)
  .filter((c) => c.startsWith(COPIE)).map((c) => c.slice(COPIE.length));

// Envoie tout de suite ce qui ne l'est pas encore (en quittant l'appli, en y revenant).
export function envoyerBrouillons() {
  for (const cle of enAttente()) {
    clearTimeout(minuteries.get(cle));
    minuteries.delete(cle);
    file = file.then(() => envoyer(cle));
  }
  return file;
}

// À la déconnexion : rien ne doit rester sur ce téléphone.
export function oublierCopies() {
  minuteries.forEach(clearTimeout);
  minuteries.clear();
  enAttente().forEach((cle) => localStorage.removeItem(COPIE + cle));
}
