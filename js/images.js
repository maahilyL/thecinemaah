// Réduit une photo avant l'envoi : 1600 points de côté au plus, en JPEG.
// Une photo d'iPhone de 3 à 5 Mo descend en général sous 500 Ko.

const COTE_MAX = 1600;
const POIDS_MAX = 2 * 1024 * 1024; // la limite fixée dans Supabase

export async function reduireImage(fichier) {
  const adresse = URL.createObjectURL(fichier);
  try {
    const image = new Image();
    image.src = adresse;
    await image.decode();
    const echelle = Math.min(1, COTE_MAX / Math.max(image.naturalWidth, image.naturalHeight));
    const toile = document.createElement('canvas');
    toile.width = Math.round(image.naturalWidth * echelle);
    toile.height = Math.round(image.naturalHeight * echelle);
    const dessin = toile.getContext('2d');
    dessin.fillStyle = '#ffffff'; // le JPEG n'a pas de transparence
    dessin.fillRect(0, 0, toile.width, toile.height);
    dessin.drawImage(image, 0, 0, toile.width, toile.height);
    for (const qualite of [0.82, 0.6, 0.4]) {
      const reduite = await new Promise((fin) => toile.toBlob(fin, 'image/jpeg', qualite));
      if (reduite && reduite.size <= POIDS_MAX) return reduite;
    }
    throw new Error('image trop lourde');
  } finally {
    URL.revokeObjectURL(adresse);
  }
}
