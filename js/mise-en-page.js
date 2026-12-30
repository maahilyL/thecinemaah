// La mise en page des fiches, choisie par l'administratrice comme pour un magazine :
//   texte    son avant-propos en avant
//   affiche  l'affiche en grand
// Il y en a une de départ, pour toutes les fiches, et on peut en choisir une autre fiche par fiche.
// C'est aussi là que s'écrit l'avant-propos : son texte sur l'œuvre entière, avant les épisodes et les posts.

import { lesReglages, reglerMiseEnPage, fichesComposees, composerFiche, prevenir, uneFiche } from './memoire.js';
import { t } from './textes.js';
import { sur, selonLangue, introuvable, afficheAdresse } from './commun.js';
import { terminer } from './navigation.js';
import { ouvrirBrouillon, noterBrouillon, finirBrouillon } from './brouillons.js';

const MISES = [['texte', 'miseTexte'], ['affiche', 'miseAffiche']];
const nomMise = (mise) => t(MISES.find(([cle]) => cle === mise)[1]);

let depart = 'texte';

// À appeler avant de dessiner une fiche.
export async function chargerMiseEnPage() {
  try { depart = (await lesReglages()).mise_en_page; } catch (erreur) {
    console.warn('mise en page', erreur && erreur.message); // on peut lire quand même
  }
}

export const miseEnPageDe = (fiche) => fiche?.mise_en_page || depart;

// --- Les deux petites pages à toucher ---

// Une page en petit : son affiche, son titre, et l'avant-propos s'il est écrit.
function miniature(mise, fiche, texte) {
  const image = fiche && afficheAdresse(fiche);
  const titre = `<strong>${sur(fiche ? selonLangue(fiche, 'titre') : 'The Cinemaah')}</strong>`;
  const mots = `<span class="mini-mots">${sur(texte) || '<i></i><i></i><i></i>'}</span>`;
  const vignette = image ? `<img src="${sur(image)}" alt="">` : '<b></b>';
  return `<span class="mini mini-${mise}" aria-hidden="true">${mise === 'texte'
    ? `<span class="mini-tete">${titre}${vignette}</span>${mots}<i></i><i></i><i></i>`
    : `${vignette}${titre}<span class="mini-panneau">${mots}<span class="mini-onglets"><i></i><i></i></span><i></i><i></i></span>`}</span>`;
}

const lesDeux = (fiche, texte, choisie) => `<div class="mises" role="group" aria-label="${t('miseEnPage')}">${MISES.map(([mise, nom]) =>
  `<button type="button" class="mise" data-mise="${mise}" aria-pressed="${mise === choisie}">${miniature(mise, fiche, texte)}<span>${t(nom)}</span></button>`).join('')}</div>`;

const allumer = (zone, choisie) => zone.querySelectorAll('[data-mise]').forEach((b) =>
  b.setAttribute('aria-pressed', b.dataset.mise === choisie));

// --- Dans le profil de l'administratrice : la mise en page de départ, puis fiche par fiche ---

let rubrique = '';

export async function ecranMises(page) {
  if (!page.admin) return introuvable(page);
  const [fiches] = await Promise.all([fichesComposees(), chargerMiseEnPage()]);
  if (!page.montrer(`
    <h1 class="titre-page">${t('miseEnPage')}</h1>
    <h2 class="sous-titre">${t('pourToutesLesFiches')}</h2>
    ${lesDeux(fiches[0], '', depart)}
    <p class="message" role="status"></p>
    <h2 class="sous-titre">${t('ficheParFiche')}</h2>
    <p class="explication">${t('ficheParFicheAide')}</p>
    <div class="filtre" role="group" aria-label="${t('rubriques')}">${page.categories.map((c) =>
      `<button type="button" data-rubrique="${sur(c.cle)}">${sur(selonLangue(c, 'nom'))}</button>`).join('')}</div>
    <ul class="liste" id="fiches-composees"></ul>`)) return;

  const zone = document.querySelector('#app > .ecran-fil');
  const liste = document.getElementById('fiches-composees');
  const message = zone.querySelector('.message');
  if (!rubrique) rubrique = fiches[0]?.categorie || page.categories[0].cle;

  function dessiner() {
    zone.querySelectorAll('[data-rubrique]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.rubrique === rubrique));
    const celles = fiches.filter((f) => f.categorie === rubrique);
    liste.innerHTML = celles.map((f) => {
      const image = afficheAdresse(f);
      return `<li><a class="ligne-composee" href="#/oeuvre/${sur(f.adresse)}/mise-en-page">
        ${image ? `<img src="${sur(image)}" alt="" loading="lazy">` : '<span class="sans-affiche"></span>'}
        <span class="ligne-texte"><strong>${sur(selonLangue(f, 'titre'))}</strong>
          <span class="discret">${nomMise(miseEnPageDe(f))}${f.avant_propos_de ? ` · ${t('avantPropos')}` : ''}</span></span></a></li>`;
    }).join('') || `<li class="explication">${t('rubriqueVide')}</li>`;
  }
  dessiner();

  zone.querySelector('.filtre').addEventListener('click', (e) => {
    const bouton = e.target.closest('[data-rubrique]');
    if (!bouton) return;
    rubrique = bouton.dataset.rubrique;
    dessiner();
  });

  // Le choix change sous le doigt ; en cas de panne, il revient comme avant.
  zone.querySelector('.mises').addEventListener('click', async (e) => {
    const mise = e.target.closest('[data-mise]')?.dataset.mise;
    if (!mise || mise === depart) return;
    const avant = depart;
    const mettre = (laquelle) => { depart = laquelle; if (liste.isConnected) { allumer(zone, depart); dessiner(); } };
    mettre(mise);
    message.textContent = '';
    try { await reglerMiseEnPage(mise); } catch (erreur) {
      console.warn('mise en page', erreur && erreur.message);
      if (depart === mise) mettre(avant);
      message.textContent = t('petitProbleme');
    }
  });
}

// --- Une fiche : son avant-propos et sa mise en page, dans la fenêtre ---

export async function ecranComposition(page, adresse) {
  if (!page.admin) return introuvable(page);
  const cle = `avant-propos/${adresse}`;
  const [fiche, brouillon] = await Promise.all([uneFiche(adresse), ouvrirBrouillon(cle), chargerMiseEnPage()]);
  if (!fiche) return introuvable(page);
  if (!page.montrer(`
    <form class="composition" id="form-composition" novalidate>
      <p class="composition-titre">${sur(selonLangue(fiche, 'titre'))}</p>
      <label for="avant-propos">${t('avantPropos')}</label>
      <textarea id="avant-propos" rows="6" maxlength="5000" placeholder="${t('avantProposAide')}"></textarea>
      <h2>${t('miseEnPage')}</h2>
      ${lesDeux(fiche, '', miseEnPageDe(fiche))}
      <p class="message" role="status"></p>
      <button type="submit" form="form-composition" data-action-fenetre>${t('enregistrer')}</button>
    </form>`)) return;

  const form = document.getElementById('form-composition');
  const texte = form.querySelector('textarea');
  const mises = form.querySelector('.mises');
  const message = form.querySelector('.message');
  const envoyer = document.querySelector('[data-action-fenetre]');
  let choisie = null; // rien de touché : la fiche continue de suivre la mise en page de départ
  texte.value = brouillon || fiche.avant_propos || '';

  // Les petites pages montrent ce qu'on est en train d'écrire.
  const montrerTexte = () => mises.querySelectorAll('.mini-mots').forEach((m) => {
    m.innerHTML = sur(texte.value.trim().slice(0, 300)) || '<i></i><i></i><i></i>';
  });
  // Le champ grandit avec le texte.
  const grandir = () => { texte.style.height = 'auto'; texte.style.height = `${texte.scrollHeight}px`; };
  montrerTexte();
  grandir();
  texte.addEventListener('input', () => { noterBrouillon(cle, texte.value); montrerTexte(); grandir(); });
  mises.addEventListener('click', (e) => {
    const mise = e.target.closest('[data-mise]')?.dataset.mise;
    if (mise) { choisie = mise; allumer(mises, mise); }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    envoyer.disabled = true;
    message.textContent = '';
    try {
      if (await composerFiche(fiche.id, texte.value.trim(), choisie)) prevenir('avant-propos', fiche.id);
      finirBrouillon(cle);
      if (form.isConnected) terminer('#/oeuvre/' + adresse);
    } catch (erreur) {
      console.warn('mise en page', erreur && erreur.message);
      message.textContent = t('petitProbleme');
      envoyer.disabled = false;
    }
  });
}
