// La Watchlist / Reco : la rubrique, et l'écran où l'administratrice compose
// une publication en empilant des blocs. Leur affichage est dans blocs.js.

import {
  publicationsWatchlist, unePublication, publierBlocs, modifierBlocs, prevenir,
  envoyerImage, envoyerMedia, effacerImages, adressesImages,
  chercherSurTmdb, fichesDesTitres, ajouterFiche, uneFiche, retrouverLien
} from './memoire.js';
import { t, langueActuelle } from './textes.js';
import { sur, selonLangue, introuvable, affiche, dessin, interrupteurImportant } from './commun.js';
import { brancherMentions } from './mentions.js';
import { reduireImage } from './images.js';
import { brancherCapture } from './medias.js';
import { garderLocal } from './capter.js';
import { remplacer } from './navigation.js';
import { fichiersDesBlocs, lireBrouillonDeBlocs, chargerFiches, ficheMontree, dessinerBlocs } from './blocs.js';
import { lireLien, lecteurVideo } from './videos.js';
import { choisirTitre, choisirEpisode } from './publier.js';
import { pilule, pilulePlace, choisirPlace } from './fenetre.js';
import { homeActuelle } from './accueil.js';
import { remplir, formulairePseudo } from './publications.js';
import { ouvrirBrouillon, noterBrouillon, finirBrouillon } from './brouillons.js';

export function ecranWatchlist(page) {
  if (page.montrer(`
    <h1 class="titre-page">${t('watchlist')}</h1>
    ${page.admin ? `<a class="bouton" href="#/watchlist/publier">${t('publier')}</a>` : ''}
    <div id="publications"></div>`)) {
    return remplir(document.getElementById('publications'), publicationsWatchlist, false, t('watchlistVide'));
  }
}

// --- Composer ---

const IMAGES_MAX = 4; // par bloc
const SORTES = {
  texte: { nom: 'blocTexte', vide: () => ({ type: 'texte', texte: '' }) },
  carrousel: { nom: 'blocCarrousel', vide: () => ({ type: 'carrousel', titres: [] }) },
  fiche: { nom: 'blocFiche' }, // le bloc arrive une fois le titre choisi
  extrait: { nom: 'blocExtrait', vide: () => ({ type: 'extrait', texte: '', source: '' }) },
  images: { nom: 'blocImages', vide: () => ({ type: 'images', images: [] }) },
  video: { nom: 'blocVideo', vide: () => ({ type: 'video', lien: '', film: '' }) },
  vocal: { nom: 'vocal', vide: () => ({ type: 'vocal', vocal: '' }) }
};

// Ce qu'il y a dans un bloc. Rien : il ne sera pas publié.
const contenuDe = (b) => (b.texte || b.lien || b.vocal || b.film || '').trim() || b.titres?.length || b.images?.length || b.oeuvre_id;

// Le bloc d'une fiche. Le titre et l'image restent dedans, au cas où la fiche serait retirée.
const blocFiche = (f, e) => ({
  type: 'fiche', oeuvre_id: f.id, episode_id: e?.id || null, saison: e?.saison ?? null, numero: e?.numero ?? null,
  titre_fr: f.titre_fr, titre_en: f.titre_en, affiche_fr: f.affiche_fr, affiche_en: f.affiche_en, photo: f.photo || null
});

let compteur = 0;

function element(html) {
  const modele = document.createElement('template');
  modele.innerHTML = html.trim();
  return modele.content.firstElementChild;
}

// Le champ s'agrandit avec le texte.
function suivreHauteur(champ) {
  const ajuster = () => {
    champ.style.height = 'auto';
    champ.style.height = `${champ.scrollHeight + 2}px`;
  };
  champ.addEventListener('input', ajuster);
  requestAnimationFrame(ajuster);
}

// Sans numéro : une nouvelle publication. Avec : on modifie celle-là.
export async function ecranComposer(page, id) {
  if (!page.admin) return introuvable(page);
  const publiee = id ? await unePublication(id) : null;
  if (id && (!publiee || !publiee.blocs || publiee.auteur !== page.moi.id)) {
    return introuvable(page, 'publicationIntrouvable');
  }

  const cle = 'watchlist/' + (id || 'nouvelle');
  const brouillon = lireBrouillonDeBlocs(await ouvrirBrouillon(cle));
  const etat = brouillon || { titre: publiee?.titre || '', blocs: structuredClone(publiee?.blocs || []) };
  // Une nouvelle publication va dans le fil, sauf si Home y montre les posts sans la Waatchlist.
  if (!id) etat.place ||= (await homeActuelle()).some((b) => b.sans_waatchlist) ? 'ailleurs' : 'fil';
  const enLigne = new Set(publiee ? fichiersDesBlocs(publiee.blocs) : []);
  const titresDuDepart = etat.blocs.flatMap((b) => b.titres || []);
  // Les fiches qui existent déjà pour ces titres : « series/136315 » → numéro de la fiche.
  const [adresses, fiches] = await Promise.all([
    adressesImages(fichiersDesBlocs(etat.blocs)), fichesDesTitres(titresDuDepart)
  ]);

  if (!page.montrer(`
    <div id="zone-composer"></div>`)) return;
  const zone = document.getElementById('zone-composer');
  if (page.moi.pseudo) composer();
  else formulairePseudo(zone, page, composer);

  function composer() {
    zone.innerHTML = `
      <div class="formulaire">
        <label for="titre-publication">${t('titreFacultatif')}</label>
        <input id="titre-publication" type="text" maxlength="200" autocomplete="off">
      </div>
      <div id="blocs"></div>
      <h2 class="sous-titre">${t('ajouterBloc')}</h2>
      <p class="sortes">${Object.entries(SORTES).map(([type, { nom }]) =>
        `<button type="button" class="secondaire" data-sorte="${type}">${t(nom)}</button>`).join('')}</p>
      <div class="formulaire">
        ${id ? '' : `<div class="pilules" id="place-publication">${pilulePlace(etat.place)}</div>${interrupteurImportant(etat.important)}`}
        <button type="button" id="envoyer">${t(id ? 'enregistrer' : 'publier')}</button>
        ${id ? `<button type="button" class="lien" id="abandonner">${t('annuler')}</button>` : ''}
        <p class="message" id="message" role="status"></p>
      </div>`;
    const liste = document.getElementById('blocs');
    const message = document.getElementById('message');
    const envoyer = document.getElementById('envoyer');
    const titre = document.getElementById('titre-publication');
    const cadres = new Map(); // bloc → son cadre à l'écran
    let enPreparation = 0;    // images en cours d'envoi
    let modifie = Boolean(brouillon);

    const noter = () => {
      modifie = true;
      noterBrouillon(cle, etat.titre.trim() || etat.blocs.length || id ? JSON.stringify(etat) : '');
    };
    document.getElementById('important')?.addEventListener('change', (e) => { etat.important = e.target.checked; noter(); });
    document.getElementById('place-publication')?.addEventListener('click', (e) => {
      const bouton = e.target.closest('[data-pilule]');
      if (bouton) choisirPlace(bouton, etat.place, 'seulementDansWaatchlist', (choix) => {
        etat.place = choix;
        document.getElementById('place-publication').innerHTML = pilulePlace(choix);
        noter();
      });
    });
    titre.value = etat.titre;
    titre.addEventListener('input', () => { etat.titre = titre.value; noter(); });

    // Une image retirée est effacée tout de suite, sauf si la version en ligne la montre encore.
    function jeterImages(chemins) {
      const inutiles = chemins.filter((c) => c && !enLigne.has(c));
      if (inutiles.length) effacerImages(inutiles).catch((erreur) => console.warn('image', erreur && erreur.message));
    }

    // Réduit et range une image. Donne son chemin, ou null si ça n'a pas marché.
    async function rangerImage(fichier) {
      enPreparation += 1;
      envoyer.disabled = true;
      message.textContent = t('preparationImages');
      let souci = '';
      try {
        let reduite;
        try { reduite = await reduireImage(fichier); } catch (erreur) { souci = 'imageIllisible'; throw erreur; }
        const chemin = await envoyerImage(reduite, page.moi.id);
        if (!zone.isConnected) { effacerImages([chemin]); return null; } // partie sur un autre écran entre-temps
        adresses.set(chemin, URL.createObjectURL(reduite));
        return chemin;
      } catch (erreur) {
        console.warn('image', erreur && erreur.message);
        souci ||= 'petitProbleme';
        return null;
      } finally {
        enPreparation -= 1;
        envoyer.disabled = enPreparation > 0;
        if (souci || !enPreparation) message.textContent = souci ? t(souci) : '';
      }
    }

    // --- Les blocs, l'un sous l'autre ---

    function dessinerListe() {
      liste.replaceChildren(...etat.blocs.map((b) => {
        if (!cadres.has(b)) cadres.set(b, cadreDe(b));
        return cadres.get(b);
      }));
      etat.blocs.forEach((b, i) => {
        cadres.get(b).querySelector('[data-monter]').disabled = i === 0;
        cadres.get(b).querySelector('[data-descendre]').disabled = i === etat.blocs.length - 1;
      });
    }

    function cadreDe(bloc) {
      const nom = t(SORTES[bloc.type].nom);
      const cadre = element(`
        <section class="edition" aria-label="${nom}">
          <header class="edition-haut"><h2>${nom}</h2>
            <button type="button" class="petit" data-monter aria-label="${t('monter')} : ${nom}">↑</button>
            <button type="button" class="petit" data-descendre aria-label="${t('descendre')} : ${nom}">↓</button>
            <button type="button" class="petit" data-retirer aria-label="${t('retirer')} : ${nom}">×</button>
          </header>
          <div class="formulaire"></div>
        </section>`);
      const deplacer = (pas) => {
        const i = etat.blocs.indexOf(bloc);
        etat.blocs.splice(i, 1);
        etat.blocs.splice(i + pas, 0, bloc);
        noter();
        dessinerListe();
        cadre.scrollIntoView({ block: 'nearest' });
      };
      cadre.querySelector('[data-monter]').addEventListener('click', () => deplacer(-1));
      cadre.querySelector('[data-descendre]').addEventListener('click', () => deplacer(1));
      cadre.querySelector('[data-retirer]').addEventListener('click', () => {
        if (contenuDe(bloc) && !confirm(t('confirmerRetraitBloc'))) return;
        jeterImages(fichiersDesBlocs([bloc]));
        etat.blocs.splice(etat.blocs.indexOf(bloc), 1);
        cadres.delete(bloc);
        noter();
        dessinerListe();
      });
      REMPLIR[bloc.type](bloc, cadre.querySelector('.formulaire'));
      return cadre;
    }

    zone.querySelector('.sortes').addEventListener('click', (e) => {
      const bouton = e.target.closest('[data-sorte]');
      if (!bouton) return;
      if (bouton.dataset.sorte === 'fiche') choisirTitre(page, 'choisirTitre', (fiche) => ajouterBloc(blocFiche(fiche)));
      else ajouterBloc(SORTES[bouton.dataset.sorte].vide());
    });

    function ajouterBloc(bloc) {
      etat.blocs.push(bloc);
      noter();
      dessinerListe();
      cadres.get(bloc).scrollIntoView({ block: 'center' });
      cadres.get(bloc).querySelector('textarea, input:not([type=file])')?.focus({ preventScroll: true });
    }

    // Un champ de texte relié à une case du bloc.
    function champ(place, bloc, cas, etiquette, max, lignes) {
      const numero = 'champ-bloc-' + (++compteur);
      place.append(
        element(`<label for="${numero}">${etiquette}</label>`),
        element(lignes ? `<textarea id="${numero}" rows="${lignes}" maxlength="${max}"></textarea>`
          : `<input id="${numero}" type="text" maxlength="${max}" autocomplete="off">`));
      const c = place.lastElementChild;
      c.value = bloc[cas] || '';
      c.addEventListener('input', () => { bloc[cas] = c.value; noter(); });
      if (lignes) {
        suivreHauteur(c);
        brancherMentions(c, () => page.moi.id);
      }
      return c;
    }

    function boutonImage(texte, plusieurs, choisir) {
      const etiquette = element(`<label class="bouton-image">${texte}
        <input type="file" accept="image/*" ${plusieurs ? 'multiple' : ''}></label>`);
      const choix = etiquette.querySelector('input');
      choix.addEventListener('change', () => {
        const fichiers = [...choix.files];
        choix.value = '';
        choisir(fichiers);
      });
      return etiquette;
    }

    // Un vocal ou une vidéo filmée, dans la case « cas » du bloc. Rangé dès qu'il est enregistré, comme les
    // images : le brouillon le retrouve.
    function capture(bloc, cas, place, change = () => {}) {
      const film = cas === 'film';
      const zoneCapture = element(`<div class="${film ? 'film' : 'vocal'}-prepare"></div>`);
      const bouton = element(`<button type="button" class="ajout-image">${dessin(film ? 'camera' : 'micro')}<span>${t(film ? 'filmer' : 'enregistrerVocal')}</span></button>`);
      place.append(zoneCapture, bouton);
      let occupe = false;
      const enregistreur = brancherCapture(zoneCapture, bouton, {
        film,
        lire: () => bloc[cas],
        garder: async (fichier) => {
          const chemin = await envoyerMedia(fichier, page.moi.id);
          // Partie ailleurs, ou bloc retiré, pendant l'envoi.
          if (!zone.isConnected || !etat.blocs.includes(bloc)) { effacerImages([chemin]); return; }
          garderLocal(chemin, fichier);
          jeterImages([bloc[cas]]);
          bloc[cas] = chemin;
          noter();
        },
        retirer: () => { jeterImages([bloc[cas]]); bloc[cas] = ''; noter(); },
        change: () => {
          change(bouton);
          const maintenant = Boolean(enregistreur?.enregistre);
          if (maintenant === occupe) return;
          occupe = maintenant;
          enPreparation += occupe ? 1 : -1;
          envoyer.disabled = enPreparation > 0;
        }
      });
    }

    const REMPLIR = {
      texte(bloc, place) { champ(place, bloc, 'texte', t('tonTexte'), 50000, 6); },

      // La fiche comme elle sera montrée, sous les deux choix : le titre, et l'épisode pour une série.
      fiche(bloc, place) {
        const choix = element('<div class="pilules"></div>');
        const vue = element('<div class="apercu-fiche" inert></div>');
        place.append(choix, vue);
        let serie = null; // la fiche choisie, si c'est une série
        let tour = 0;

        const changer = (fiche, episode) => {
          Object.assign(bloc, blocFiche(fiche, episode));
          noter();
          dessiner();
        };
        async function dessiner() {
          const monTour = ++tour;
          let fiche = null;
          try {
            await chargerFiches([{ blocs: [bloc] }]);
            fiche = ficheMontree(bloc.oeuvre_id);
          } catch (erreur) {
            console.warn('fiche', erreur && erreur.message);
            message.textContent = t('petitProbleme');
          }
          if (monTour !== tour) return; // un autre choix entre-temps
          serie = fiche?.categorie === 'series' ? fiche : null;
          choix.innerHTML = pilule('titre', selonLangue(bloc, 'titre'))
            + (serie ? pilule('episode', bloc.episode_id ? `${t('saison')} ${bloc.saison}, ${t('episode').toLowerCase()} ${bloc.numero}` : t('touteLaSerie')) : '');
          vue.innerHTML = dessinerBlocs([bloc], adresses, true);
        }
        choix.addEventListener('click', (e) => {
          const bouton = e.target.closest('[data-pilule]');
          if (bouton?.dataset.pilule === 'titre') choisirTitre(page, 'choisirTitre', (fiche) => changer(fiche));
          if (bouton?.dataset.pilule === 'episode') {
            choisirEpisode(bouton, serie, bloc.episode_id && { id: bloc.episode_id, saison: bloc.saison }, (episode) => changer(serie, episode));
          }
        });
        dessiner();
      },

      extrait(bloc, place) {
        champ(place, bloc, 'texte', t('blocExtrait'), 10000, 3);
        champ(place, bloc, 'source', t('sourceExtrait'), 200);
      },

      images(bloc, place) {
        const apercus = element('<div class="apercus"></div>');
        const dessiner = () => {
          apercus.replaceChildren(...bloc.images.map((chemin, i) => {
            const vue = element(`<div><img src="${sur(adresses.get(chemin) || '')}" alt="">
              <button type="button" aria-label="${t('retirerImage')} ${i + 1}">×</button></div>`);
            vue.querySelector('button').addEventListener('click', () => {
              bloc.images.splice(bloc.images.indexOf(chemin), 1);
              jeterImages([chemin]);
              noter();
              dessiner();
            });
            return vue;
          }));
        };
        place.append(apercus, boutonImage(t('ajouterImages'), true, async (fichiers) => {
          for (const fichier of fichiers) {
            if (bloc.images.length >= IMAGES_MAX) { message.textContent = t('quatreImages'); break; }
            const chemin = await rangerImage(fichier);
            if (!chemin) continue;
            // Le bloc a pu être retiré, ou rempli par un autre choix, pendant l'envoi.
            if (!etat.blocs.includes(bloc) || bloc.images.length >= IMAGES_MAX) { jeterImages([chemin]); break; }
            bloc.images.push(chemin);
            noter();
            dessiner();
          }
        }));
        dessiner();
      },

      vocal(bloc, place) { capture(bloc, 'vocal', place); },

      // Un lien, ou une vidéo filmée : l'un des deux.
      video(bloc, place) {
        bloc.lien ||= ''; // une publication en ligne n'a que l'un des deux
        const zoneLien = element('<div class="zone-lien"></div>');
        place.append(zoneLien);
        let boutonFilmer = null;
        const choisir = () => {
          zoneLien.hidden = Boolean(bloc.film);
          if (boutonFilmer && bloc.lien.trim()) boutonFilmer.hidden = true;
        };
        capture(bloc, 'film', place, (bouton) => { boutonFilmer = bouton; choisir(); });
        const c = champ(zoneLien, bloc, 'lien', t('lienVideo'), 2000);
        c.inputMode = 'url';
        c.autocapitalize = 'off';
        c.spellcheck = false;
        const vue = element('<div class="apercu-video"></div>');
        zoneLien.append(vue);
        let tour = 0;
        let attente;
        async function regarder() {
          const monTour = ++tour;
          let v = lireLien(bloc.lien);
          if (v?.aRetrouver) {
            vue.innerHTML = `<p class="explication">${t('chargement')}</p>`;
            try {
              const vrai = await retrouverLien(v.lien);
              if (monTour !== tour) return; // le lien a changé pendant la recherche
              if (vrai) {
                bloc.lien = vrai;
                c.value = vrai;
                noter();
                v = lireLien(vrai);
              }
            } catch (erreur) { console.warn('lien', erreur && erreur.message); }
            if (monTour !== tour) return;
          }
          if (!bloc.lien.trim()) vue.innerHTML = '';
          else if (!v) vue.innerHTML = `<p class="explication">${t('lienIllisible')}</p>`;
          else vue.innerHTML = `${v.lecteur ? '' : `<p class="explication">${t('videoAilleurs')}</p>`}${lecteurVideo(bloc.lien)}`;
        }
        c.addEventListener('input', () => { boutonFilmer.hidden = Boolean(bloc.lien.trim()); tour += 1; clearTimeout(attente); attente = setTimeout(regarder, 600); });
        if (bloc.lien) regarder();
      },

      carrousel(bloc, place) {
        const choisis = element('<ul class="liste"></ul>');
        const numero = 'champ-bloc-' + (++compteur);
        const recherche = element(`<div class="recherche-titre">
          <label for="${numero}">${t('chercherTitre')}</label>
          <div class="ligne-recherche">
            <input id="${numero}" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off">
            <button type="button">${t('rechercher')}</button>
          </div></div>`);
        const resultats = element('<div aria-live="polite"></div>');
        place.append(choisis, recherche, resultats);
        const c = recherche.querySelector('input');
        const cleDe = (x) => `${x.categorie}/${x.tmdb_id}`;

        function dessinerChoisis() {
          choisis.replaceChildren(...bloc.titres.map(ligneChoisie));
        }

        function ligneChoisie(x, i) {
          const nom = selonLangue(x, 'titre');
          const fiche = x.tmdb_id && fiches.get(cleDe(x));
          const vue = x.image && adresses.has(x.image)
            ? `<img class="affiche" src="${sur(adresses.get(x.image))}" alt="">` : affiche(selonLangue(x, 'affiche'), '');
          const ligne = element(`<li class="ligne-tmdb">${vue}
            <span class="ligne-texte">${sur(nom)} <span class="discret">${sur(x.annee || '')}</span>
              ${fiche ? `<label class="reglage"><input type="checkbox" ${x.oeuvre_id ? 'checked' : ''}><span>${t('ouvreSaFiche')}</span></label>` : ''}
              ${!fiche && x.tmdb_id ? `<button type="button" class="lien" data-creer>${t('creerSaFiche')}</button>` : ''}
            </span>
            <span class="ordre">
              <button type="button" class="petit" data-pas="-1" ${i === 0 ? 'disabled' : ''} aria-label="${t('monter')} : ${sur(nom)}">↑</button>
              <button type="button" class="petit" data-pas="1" ${i === bloc.titres.length - 1 ? 'disabled' : ''} aria-label="${t('descendre')} : ${sur(nom)}">↓</button>
              <button type="button" class="petit" data-retirer aria-label="${t('retirer')} : ${sur(nom)}">×</button>
            </span></li>`);
          ligne.querySelector('[type=checkbox]')?.addEventListener('change', (e) => {
            x.oeuvre_id = e.target.checked ? fiche : null;
            noter();
          });
          ligne.querySelector('[data-creer]')?.addEventListener('click', async (e) => {
            e.target.disabled = true;
            e.target.textContent = t('ajoutEnCours');
            try {
              const creee = await uneFiche(await ajouterFiche(x.categorie, x.tmdb_id));
              fiches.set(cleDe(x), creee.id);
              x.oeuvre_id = creee.id;
              noter();
            } catch (erreur) {
              console.warn('fiche', erreur && erreur.message);
              message.textContent = t('petitProbleme');
              alert(t('petitProbleme'));
            }
            dessinerChoisis();
          });
          ligne.querySelectorAll('[data-pas]').forEach((b) => b.addEventListener('click', () => {
            const ou = bloc.titres.indexOf(x);
            bloc.titres.splice(ou, 1);
            bloc.titres.splice(ou + Number(b.dataset.pas), 0, x);
            noter();
            dessinerChoisis();
          }));
          ligne.querySelector('[data-retirer]').addEventListener('click', () => {
            bloc.titres.splice(bloc.titres.indexOf(x), 1);
            jeterImages([x.image]);
            noter();
            dessinerChoisis();
            dessinerResultats();
          });
          // Un titre que TMDB ne connaît pas, ou sans affiche : on peut lui mettre une image.
          if (!x.affiche_fr && !x.affiche_en && !x.image) {
            ligne.querySelector('.ligne-texte').append(boutonImage(t('ajouterUneImage'), false, async ([fichier]) => {
              const chemin = fichier && await rangerImage(fichier);
              if (!chemin) return;
              if (!etat.blocs.includes(bloc) || !bloc.titres.includes(x) || x.image) { jeterImages([chemin]); return; }
              x.image = chemin;
              noter();
              dessinerChoisis();
            }));
          }
          return ligne;
        }

        let trouves = null; // la dernière recherche
        let cherche = '';
        let tour = 0;

        function dessinerResultats() {
          if (!trouves) { resultats.innerHTML = ''; return; }
          const deja = new Set(bloc.titres.map(cleDe));
          resultats.innerHTML = `
            ${trouves.length ? '' : `<p class="explication">${t('rienSurTmdb')}</p>`}
            <ul class="liste">${trouves.map((r, i) => {
              const categorie = page.categories.find((k) => k.cle === r.categorie);
              return `<li class="ligne-tmdb">${affiche(r.affiche, '')}
                <span class="ligne-texte">${sur(r.titre)}
                  <span class="discret">${[categorie && sur(selonLangue(categorie, 'nom')), sur(r.annee)].filter(Boolean).join(' · ')}</span></span>
                <button type="button" data-choix="${i}" ${deja.has(cleDe(r)) ? 'disabled' : ''}
                  aria-label="${t('ajouter')} : ${sur(r.titre)}">${t(deja.has(cleDe(r)) ? 'dejaAjoute' : 'ajouter')}</button></li>`;
            }).join('')}</ul>
            <button type="button" class="lien" data-tel-quel>${sur(t('ajouterCeTitre').replace('{titre}', () => cherche))}</button>`;
        }

        async function chercher() {
          const texte = c.value.trim();
          const monTour = ++tour;
          trouves = null;
          if (!texte) { dessinerResultats(); return; }
          resultats.innerHTML = `<p class="explication">${t('rechercheEnCours')}</p>`;
          try {
            const reponse = await chercherSurTmdb(texte, langueActuelle());
            const connues = await fichesDesTitres(reponse);
            if (monTour !== tour) return;
            connues.forEach((numeroFiche, k) => fiches.set(k, numeroFiche));
            trouves = reponse;
            cherche = texte;
            dessinerResultats();
          } catch (erreur) {
            console.warn('recherche', erreur && erreur.message);
            if (monTour === tour) resultats.innerHTML = `<p class="explication">${t('petitProbleme')}</p>`;
          }
        }
        recherche.querySelector('button').addEventListener('click', () => { c.blur(); chercher(); });
        c.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); c.blur(); chercher(); } });

        resultats.addEventListener('click', (e) => {
          if (e.target.closest('[data-tel-quel]')) {
            bloc.titres.push({ titre_fr: cherche, titre_en: cherche });
          } else {
            const bouton = e.target.closest('[data-choix]');
            if (!bouton) return;
            ajouterTitre(trouves[bouton.dataset.choix]);
          }
          noter();
          dessinerChoisis();
          dessinerResultats();
        });

        // Si le titre a déjà sa fiche, il y renvoie au départ ; la case permet de l'enlever.
        function ajouterTitre(r) {
          const langue = langueActuelle();
          const autre = langue === 'fr' ? 'en' : 'fr';
          const x = {
            categorie: r.categorie, tmdb_id: r.tmdb_id, annee: r.annee,
            ['titre_' + langue]: r.titre, ['affiche_' + langue]: r.affiche,
            oeuvre_id: fiches.get(cleDe(r)) || null
          };
          bloc.titres.push(x);
          // Le titre et l'affiche dans l'autre langue arrivent juste après.
          chercherSurTmdb(cherche, autre).then((liste) => {
            const lui = liste.find((k) => cleDe(k) === cleDe(r));
            if (!lui || !bloc.titres.includes(x) || !zone.isConnected) return;
            x['titre_' + autre] = lui.titre;
            x['affiche_' + autre] = lui.affiche;
            noter();
          }).catch((erreur) => console.warn('autre langue', erreur && erreur.message));
        }

        dessinerChoisis();
      }
    };

    // --- Publier ---

    envoyer.addEventListener('click', async () => {
      if (etat.blocs.some((b) => b.type === 'video' && !b.film && b.lien.trim() && !lireLien(b.lien))) {
        message.textContent = t('lienIllisible');
        return;
      }
      const blocs = etat.blocs.filter(contenuDe).map((b) => (b.type !== 'video' ? b : b.film ? { type: 'video', film: b.film } : { type: 'video', lien: lireLien(b.lien).lien }));
      if (!blocs.length) { message.textContent = t('auMoinsUnBloc'); return; }
      const nom = etat.titre.trim() || null;
      envoyer.disabled = true;
      message.textContent = t('publicationEnCours');
      try {
        let numero = id;
        if (id) await modifierBlocs(id, nom, blocs);
        else numero = await publierBlocs(nom, blocs, etat.place);
        finirBrouillon(cle);
        if (id) {
          const gardees = new Set(fichiersDesBlocs(blocs));
          const retirees = [...enLigne].filter((c) => !gardees.has(c));
          if (retirees.length) effacerImages(retirees).catch((erreur) => console.warn('image', erreur && erreur.message));
        } else prevenir('publication', numero, Boolean(etat.important));
        // « replace » : revenir en arrière ne ramène pas sur l'écran pour composer.
        if (zone.isConnected) remplacer('#/publication/' + numero);
      } catch (erreur) {
        console.warn('publier', erreur && erreur.message);
        message.textContent = t('petitProbleme');
        envoyer.disabled = false;
      }
    });

    document.getElementById('abandonner')?.addEventListener('click', () => {
      if (modifie && !confirm(t('confirmerAbandon'))) return;
      jeterImages(fichiersDesBlocs(etat.blocs));
      finirBrouillon(cle);
      remplacer('#/publication/' + id);
    });

    dessinerListe();
  }
}
