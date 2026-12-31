// Le filtre au-dessus des posts du fil : tout, les Chit chat, les sondages, ou les posts d'une série, d'un film…
// Il ne change que les posts. Le choix tient tant que l'appli reste ouverte.

import { titresDuFil, lesCategories, siConnu } from './memoire.js';
import { t } from './textes.js';
import { sur, selonLangue, dessin } from './commun.js';
import { ouvrirPlein, choisirDans } from './fenetre.js';

let choisi = null; // rien : tout ; { chitChat: true } ; { sondages: true } ; { fiche }
export function oublierFiltre() { choisi = null; }
export const filtreActuel = () => choisi;

// Ce qui s'ajoute à la question posée au serveur (voir publicationsDuFil).
export const choixDuFiltre = (choisi) => (!choisi ? {} : choisi.fiche ? { oeuvre: choisi.fiche.id } : choisi);

// Un petit bouton à droite. Quand un filtre est mis, il est plein et dit lequel.
export function dessinerFiltre(choisi) {
  const nom = !choisi ? '' : choisi.fiche ? selonLangue(choisi.fiche, 'titre') : t(choisi.sondages ? 'sondages' : 'chitChat');
  return `<button type="button" class="tri" aria-haspopup="dialog" aria-pressed="${Boolean(choisi)}"
    aria-label="${sur(t('filtrerLesPosts') + (nom ? ` : ${nom}` : ''))}">${nom ? `<span>${sur(nom)}</span>` : ''}${dessin('filtre')}</button>`;
}

// « reglages » : ceux du fil (voir publicationsDuFil). « change » : le choix n'est plus le même.
export function brancherFiltre(bouton, reglages, change) {
  const mettre = (nouveau) => {
    choisi = nouveau;
    const neuf = document.createRange().createContextualFragment(dessinerFiltre(choisi)).firstElementChild;
    bouton.replaceWith(neuf);
    brancherFiltre(neuf, reglages, change);
    change();
  };
  bouton.addEventListener('click', () => choisirDans(bouton, t('filtrerLesPosts'), [
    { cle: 'tout', nom: t('filtreTout') },
    { cle: 'chit-chat', nom: t('chitChat') },
    { cle: 'sondages', nom: t('sondages') },
    { cle: 'titre', nom: t('filtreTitre'), detail: choisi?.fiche && selonLangue(choisi.fiche, 'titre') }
  ], !choisi ? 'tout' : choisi.fiche ? 'titre' : choisi.sondages ? 'sondages' : 'chit-chat', (cle) => {
    if (cle === 'tout' && choisi) mettre(null);
    if (cle === 'chit-chat' && !choisi?.chitChat) mettre({ chitChat: true });
    if (cle === 'sondages' && !choisi?.sondages) mettre({ sondages: true });
    if (cle === 'titre') choisirDansLeFil(reglages, (fiche) => mettre({ fiche }));
  }));
}

// Sans accents ni majuscules, pour chercher.
const simple = (texte) => texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// Les titres qui ont des posts dans le fil, le plus récent d'abord. On tape pour aller plus vite.
function choisirDansLeFil(reglages, choisir) {
  const volet = ouvrirPlein(t('filtreQuelTitre'), `
    <form class="form-recherche" role="search">
      <input type="search" enterkeyhint="search" autocomplete="off" autocorrect="off"
             placeholder="${t('chercherTitre')}" aria-label="${t('chercherTitre')}">
      <button type="submit" aria-label="${t('rechercher')}">${dessin('loupe')}</button>
    </form>
    <div class="titres-du-fil" aria-live="polite"><p class="explication">${t('chargement')}</p></div>`);
  const champ = volet.zone.querySelector('input');
  const liste = volet.zone.querySelector('.titres-du-fil');
  let titres = null;
  let categories = [];

  function dessiner() {
    if (!titres) return;
    const cherche = simple(champ.value.trim());
    // Le titre français et l'anglais : on trouve avec les deux.
    const trouves = titres.filter((f) => simple(`${f.titre_fr || ''} ${f.titre_en || ''}`).includes(cherche));
    liste.innerHTML = trouves.length ? `<ul class="volet-choix">${trouves.map((f) => {
      const categorie = categories.find((c) => c.cle === f.categorie);
      return `<li><button type="button" data-fiche="${f.id}"><span>${sur(selonLangue(f, 'titre'))}
        ${categorie ? `<small class="discret">${sur(selonLangue(categorie, 'nom'))}</small>` : ''}</span></button></li>`;
    }).join('')}</ul>` : `<p class="explication">${t(titres.length ? 'filtreRienTrouve' : 'filtreAucunTitre')}</p>`;
  }

  champ.addEventListener('input', dessiner);
  volet.zone.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); champ.blur(); });
  liste.addEventListener('click', (e) => {
    const touche = e.target.closest('[data-fiche]');
    if (!touche) return;
    volet.fermer();
    choisir(titres.find((f) => f.id === Number(touche.dataset.fiche)));
  });

  // La liste déjà connue tout de suite, puis celle du serveur.
  const recevoir = (lus) => { titres = lus; dessiner(); };
  const fraiche = titresDuFil(reglages);
  siConnu(() => titresDuFil(reglages)).then((lus) => { if (!titres) recevoir(lus); }).catch(() => {});
  siConnu(lesCategories).then((lues) => { categories = lues; dessiner(); }).catch(() => {});
  fraiche.then(recevoir).catch((erreur) => {
    console.warn('titres du fil', erreur && erreur.message);
    if (!titres) liste.innerHTML = `<p class="explication">${t('petitProbleme')}</p>`;
  });
}
