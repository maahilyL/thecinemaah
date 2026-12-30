// Un petit placard sur le téléphone (« IndexedDB », le rangement du navigateur) : memoire.js y met
// ce que l'appli a déjà lu, pour le remontrer tout de suite à la prochaine ouverture.
// Ce n'est qu'une copie : s'il est vide ou en panne, l'appli demande tout au serveur, comme avant.

let ouvert = null;

function ouvrir() {
  ouvert ??= new Promise((bien, mal) => {
    const demande = indexedDB.open('the-cinemaah', 1);
    demande.onupgradeneeded = () => demande.result.createObjectStore('placard');
    demande.onsuccess = () => bien(demande.result);
    demande.onerror = () => mal(demande.error);
  });
  ouvert.catch(() => { ouvert = null; });
  return ouvert;
}

async function faire(mode, action) {
  const base = await ouvrir();
  return new Promise((bien, mal) => {
    const echange = base.transaction('placard', mode);
    const demande = action(echange.objectStore('placard'));
    echange.oncomplete = () => bien(demande.result);
    echange.onerror = echange.onabort = () => mal(echange.error);
  });
}

const sansPanne = (promesse) => promesse.catch((erreur) => { console.warn('placard', erreur && erreur.message); return null; });

// Pas plus d'une seconde : un placard bloqué ne doit pas empêcher l'appli de s'ouvrir.
export const lirePlacard = () => Promise.race([
  sansPanne(faire('readonly', (p) => p.get('souvenirs'))), new Promise((f) => setTimeout(f, 1000, null))]);
export const remplirPlacard = (contenu) => sansPanne(faire('readwrite', (p) => p.put(contenu, 'souvenirs')));
export const viderPlacard = () => sansPanne(faire('readwrite', (p) => p.delete('souvenirs')));
