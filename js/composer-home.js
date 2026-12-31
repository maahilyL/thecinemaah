// L'écran où l'administratrice compose Home : elle ajoute des blocs, les déplace, les enlève,
// choisit leur forme, regarde le résultat, puis publie. D'ici là, les autres gardent la Home d'avant.
// Les blocs eux-mêmes sont décrits dans accueil.js.

import { composerAccueil, laUne, lesChoisis, publicationsDuFil } from './memoire.js';
import { t, momentLisible } from './textes.js';
import { sur, selonLangue, introuvable } from './commun.js';
import { homeActuelle, apercuHome } from './accueil.js';
import { contenus } from './une.js';
import { chargerPseudos, nomDe, LOT } from './publications.js';
import { lireBrouillonDeBlocs, mediasDe } from './blocs.js';
import { nomDuMedia } from './medias.js';
import { choisirTitre, choisirEpisode } from './publier.js';
import { ouvrirPlein, pilule } from './fenetre.js';
import { immobile } from './passage.js';
import { remplacer } from './navigation.js';
import { ouvrirBrouillon, noterBrouillon, finirBrouillon } from './brouillons.js';

const CLE = 'home';
const FORMES = [['grand', 'formeGrand', 3], ['deux', 'formeDeux', 4], ['carrousel', 'formeCarrousel', 3], ['liste', 'formeListe', 3]];
// « plusieurs » : on peut en mettre autant qu'on veut. Les autres montrent toujours la même chose.
const SORTES = {
  une: { nom: 'aLaUne', vide: () => ({ type: 'une', forme: 'grand' }) },
  selection: { nom: 'blocSelection', plusieurs: true, vide: () => ({ type: 'selection', forme: 'carrousel', choix: [] }) },
  watchlist: { nom: 'watchlist', vide: () => ({ type: 'watchlist', forme: 'liste' }) },
  texte: { nom: 'blocTexte', plusieurs: true, vide: () => ({ type: 'texte', texte: '' }) },
  posts: { nom: 'derniersPosts', vide: () => ({ type: 'posts' }) },
  bienvenue: { nom: 'blocBienvenue', vide: () => ({ type: 'bienvenue' }) }
};

// Les blocs où elle choisit ce qu'il y a dedans.
const aChoisir = (b) => b.type === 'selection' || b.type === 'une';
const rempli = (b) => (b.type === 'texte' ? b.texte.trim() : b.type === 'selection' ? b.choix.length : true);
const outils = { chargerPseudos, nomDe };

function element(html) {
  const modele = document.createElement('template');
  modele.innerHTML = html.trim();
  return modele.content.firstElementChild;
}

export async function ecranComposerHome(page) {
  if (!page.admin) return introuvable(page);
  const [publiee, garde] = await Promise.all([homeActuelle(), ouvrirBrouillon(CLE)]);
  const brouillon = lireBrouillonDeBlocs(garde);
  const etat = { blocs: (brouillon?.blocs || structuredClone(publiee)).filter((b) => SORTES[b.type]) };
  if (!page.montrer(`
    <div class="composition-home">
      <div id="blocs-home"></div>
      <h2 class="sous-titre">${t('ajouterBloc')}</h2>
      <p class="sortes">${Object.entries(SORTES).map(([type, { nom }]) =>
        `<button type="button" class="secondaire" data-sorte="${type}">${t(nom)}</button>`).join('')}</p>
      <p class="message" role="status"></p>
      <button type="button" class="voir-home">${t('voirApercu')}</button>
      <button type="button" class="lien abandonner" ${brouillon ? '' : 'hidden'}>${t('revenirHomePubliee')}</button>
      <button type="button" class="envoyer-home" data-action-fenetre>${t('publier')}</button>
    </div>`)) return;

  const zone = document.querySelector('.composition-home');
  const liste = zone.querySelector('#blocs-home');
  const message = zone.querySelector('.message');
  const abandonner = zone.querySelector('.abandonner');
  const envoyer = document.querySelector('.envoyer-home');
  const cadres = new Map(); // bloc → son cadre à l'écran
  let compteur = 0;

  const noter = () => {
    message.textContent = '';
    abandonner.hidden = false;
    noterBrouillon(CLE, JSON.stringify(etat));
  };

  // Dans l'ordre. Les cadres qui changent de place y glissent.
  function dessinerListe() {
    const places = new Map([...liste.children].map((c) => [c, c.getBoundingClientRect().top]));
    liste.replaceChildren(...etat.blocs.map((b) => {
      if (!cadres.has(b)) cadres.set(b, cadreDe(b));
      return cadres.get(b);
    }));
    etat.blocs.forEach((b, i) => {
      cadres.get(b).querySelector('[data-monter]').disabled = i === 0;
      cadres.get(b).querySelector('[data-descendre]').disabled = i === etat.blocs.length - 1;
    });
    for (const b of zone.querySelectorAll('[data-sorte]')) {
      b.disabled = !SORTES[b.dataset.sorte].plusieurs && etat.blocs.some((x) => x.type === b.dataset.sorte);
    }
    if (immobile()) return;
    for (const c of liste.children) {
      const ecart = places.has(c) ? places.get(c) - c.getBoundingClientRect().top : 0;
      if (ecart) c.animate({ transform: [`translateY(${ecart}px)`, 'none'] }, { duration: 320, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
    }
  }

  function cadreDe(bloc) {
    const nom = t(SORTES[bloc.type].nom);
    const numero = ++compteur;
    const cadre = element(`
      <section class="edition" aria-label="${nom}">
        <header class="edition-haut"><h2>${nom}</h2>
          <button type="button" class="petit" data-monter aria-label="${t('monter')} : ${nom}">↑</button>
          <button type="button" class="petit" data-descendre aria-label="${t('descendre')} : ${nom}">↓</button>
          <button type="button" class="petit" data-retirer aria-label="${t('retirer')} : ${nom}">×</button>
        </header>
        ${bloc.type === 'bienvenue' ? '' : `<div class="formulaire">
          <input type="text" class="titre-bloc" maxlength="200" autocomplete="off"
            aria-label="${t('titreFacultatif')}" placeholder="${t('titreFacultatif')}">
          ${bloc.type === 'texte' ? `<textarea id="texte-home-${numero}" rows="4" maxlength="5000"
            aria-label="${t('tonTexte')}" placeholder="${t('tonTexte')}"></textarea>` : ''}
          ${aChoisir(bloc) ? '<ul class="liste choisis"></ul>' : ''}
          ${bloc.type === 'posts' ? `<label class="reglage"><input type="checkbox" role="switch" class="avec-waatchlist"
            ${bloc.sans_waatchlist ? '' : 'checked'}><span>${t('avecLaWaatchlist')}</span></label>` : ''}
        </div>`}
        ${aChoisir(bloc) ? `<p class="sortes">
          <button type="button" class="lien" data-fiche>${t('ajouterUneFiche')}</button>
          <button type="button" class="lien" data-post>${t('ajouterUnPost')}</button></p>` : ''}
        ${bloc.forme ? `<div class="formes" role="group" aria-label="${t('forme')}">${FORMES.map(([cle, texte, n]) =>
          `<button type="button" class="forme" data-forme="${cle}" aria-pressed="${cle === bloc.forme}">
            <span class="forme-dessin forme-${cle}" aria-hidden="true">${'<i></i>'.repeat(n)}</span>${t(texte)}</button>`).join('')}</div>` : ''}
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
      // Seulement s'il contient quelque chose qu'elle a écrit ou choisi.
      if (['texte', 'selection'].includes(bloc.type) && rempli(bloc) && !confirm(t('confirmerRetraitBloc'))) return;
      etat.blocs.splice(etat.blocs.indexOf(bloc), 1);
      cadres.delete(bloc);
      noter();
      dessinerListe();
    });

    const titre = cadre.querySelector('.titre-bloc');
    if (titre) {
      titre.value = bloc.titre || '';
      titre.addEventListener('input', () => { bloc.titre = titre.value; noter(); });
    }
    cadre.querySelector('.avec-waatchlist')?.addEventListener('change', (e) => {
      if (e.target.checked) delete bloc.sans_waatchlist;
      else bloc.sans_waatchlist = true;
      noter();
    });
    const texte = cadre.querySelector('textarea');
    if (texte) {
      const grandir = () => { texte.style.height = 'auto'; texte.style.height = `${texte.scrollHeight + 2}px`; };
      texte.value = bloc.texte;
      texte.addEventListener('input', () => { bloc.texte = texte.value; grandir(); noter(); });
      requestAnimationFrame(grandir);
    }
    cadre.querySelector('.formes')?.addEventListener('click', (e) => {
      const forme = e.target.closest('[data-forme]')?.dataset.forme;
      if (!forme || forme === bloc.forme) return;
      bloc.forme = forme;
      cadre.querySelectorAll('[data-forme]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.forme === forme));
      noter();
    });
    if (aChoisir(bloc)) brancherChoix(bloc, cadre);
    return cadre;
  }

  // --- Une sélection : des fiches, des épisodes, des posts. À la une : des fiches entières et des posts ---

  function brancherChoix(bloc, cadre) {
    const enUne = bloc.type === 'une';
    const choisis = cadre.querySelector('.choisis');
    // À la une, on part de ce qui y est déjà ; le bloc n'en retient rien tant qu'elle n'y touche pas.
    let choix = bloc.choix || [];
    const change = () => { bloc.choix = choix; noter(); };
    const lus = new Map(); // « oeuvre/3 » → ce qu'il y a derrière, et ce qu'on en montre

    async function lire(cles) {
      const trouves = await lesChoisis(cles);
      const vues = await contenus(trouves, outils);
      trouves.forEach((u, i) => lus.set(u.cle, { ...u, vue: vues[i] }));
    }

    function dessiner() {
      const visibles = choix.filter((cle) => lus.has(cle));
      choisis.replaceChildren(...visibles.map((cle, i) => {
        const { vue, oeuvres, episode } = lus.get(cle);
        const nom = vue.titre || vue.texte || vue.dessus || '';
        const serie = !enUne && oeuvres?.categorie === 'series' ? oeuvres : null;
        const ligne = element(`<li class="ligne-tmdb choix-home">
          ${vue.image ? `<img src="${sur(vue.image)}" alt="">` : '<span class="sans-affiche"></span>'}
          <span class="ligne-texte"><strong>${sur(serie ? selonLangue(serie, 'titre') : nom)}</strong>
            ${vue.dessous ? `<span class="discret">${vue.dessous}</span>` : ''}</span>
          <span class="ordre">
            <button type="button" class="petit" data-pas="-1" ${i === 0 ? 'disabled' : ''} aria-label="${t('monter')} : ${sur(nom)}">↑</button>
            <button type="button" class="petit" data-pas="1" ${i === visibles.length - 1 ? 'disabled' : ''} aria-label="${t('descendre')} : ${sur(nom)}">↓</button>
            <button type="button" class="petit" data-retirer aria-label="${t('retirer')} : ${sur(nom)}">×</button>
          </span>
          ${serie ? pilule('episode', episode ? `${t('saison')} ${episode.saison}, ${t('episode').toLowerCase()} ${episode.numero}` : t('touteLaSerie')) : ''}</li>`);
        ligne.querySelectorAll('[data-pas]').forEach((b) => b.addEventListener('click', () => {
          const voisin = visibles[i + Number(b.dataset.pas)];
          const [ici, la] = [choix.indexOf(cle), choix.indexOf(voisin)];
          [choix[ici], choix[la]] = [voisin, cle];
          change();
          dessiner();
        }));
        ligne.querySelector('[data-retirer]').addEventListener('click', () => {
          choix.splice(choix.indexOf(cle), 1);
          change();
          dessiner();
        });
        ligne.querySelector('[data-pilule]')?.addEventListener('click', (e) => {
          choisirEpisode(e.currentTarget, serie, episode, (choisi) =>
            mettre(choisi ? 'episode/' + choisi.id : 'oeuvre/' + serie.id, cle));
        });
        return ligne;
      }));
    }

    // Ajoute un choix, ou le met à la place de « ancien ».
    async function mettre(cle, ancien) {
      if (cle === ancien) return;
      try {
        await pret;
        if (choix.includes(cle)) { message.textContent = t(enUne ? 'dejaALaUne' : 'dejaDansSelection'); return; }
        await lire([cle]);
        if (!lus.has(cle)) throw new Error('introuvable');
      } catch (erreur) {
        console.warn('sélection', erreur && erreur.message);
        message.textContent = t('petitProbleme');
        return;
      }
      const ou = ancien ? choix.indexOf(ancien) : -1;
      if (ou >= 0) choix[ou] = cle;
      // À la une, le dernier ajouté passe en premier, comme avec « Mettre à la une ».
      else if (enUne) choix.unshift(cle);
      else choix.push(cle);
      change();
      dessiner();
    }

    cadre.querySelector('[data-fiche]').addEventListener('click', () =>
      choisirTitre(page, 'choisirTitre', (fiche) => mettre('oeuvre/' + fiche.id)));
    cadre.querySelector('[data-post]').addEventListener('click', () =>
      choisirPost((id) => mettre('publication/' + id)));

    async function commencer() {
      if (enUne && !bloc.choix) {
        choix = (await laUne()).filter((u) => u.oeuvres || u.publications)
          .map((u) => (u.oeuvres ? 'oeuvre/' + u.oeuvres.id : 'publication/' + u.publications.id));
      }
      if (!choix.length) return;
      await lire(choix);
      // Ce qui a été supprimé depuis n'y est plus.
      choix = choix.filter((cle) => lus.has(cle));
      if (bloc.choix) bloc.choix = choix;
      dessiner();
    }
    const pret = commencer();
    pret.catch((erreur) => {
      console.warn('choix', erreur && erreur.message);
      message.textContent = t('petitProbleme');
    });
  }

  // --- Ajouter, regarder, publier ---

  zone.querySelector('#blocs-home + .sous-titre + .sortes').addEventListener('click', (e) => {
    const sorte = e.target.closest('[data-sorte]')?.dataset.sorte;
    if (!sorte) return;
    const bloc = SORTES[sorte].vide();
    etat.blocs.push(bloc);
    noter();
    dessinerListe();
    cadres.get(bloc).scrollIntoView({ block: 'center', behavior: immobile() ? 'auto' : 'smooth' });
  });

  // Sans les blocs vides.
  const aMontrer = () => etat.blocs.filter(rempli).map((b) => {
    const { titre, ...reste } = b;
    return titre?.trim() ? { ...reste, titre: titre.trim() } : reste;
  });

  zone.querySelector('.voir-home').addEventListener('click', async () => {
    const blocs = aMontrer();
    if (!blocs.length) { message.textContent = t('auMoinsUnBloc'); return; }
    const volet = ouvrirPlein(t('apercuHome'), `<div class="ecran-fil"><p class="explication">${t('chargement')}</p></div>`);
    // On regarde seulement : rien ne s'ouvre et rien ne change en touchant.
    volet.zone.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); }, true);
    try { await apercuHome(volet.zone.firstElementChild, blocs, page.admin); } catch (erreur) {
      console.warn('aperçu', erreur && erreur.message);
      volet.zone.innerHTML = `<p class="explication">${t('petitProbleme')}</p>`;
    }
  });

  abandonner.addEventListener('click', () => {
    if (!confirm(t('confirmerAbandon'))) return;
    finirBrouillon(CLE);
    etat.blocs = structuredClone(publiee).filter((b) => SORTES[b.type]);
    cadres.clear();
    message.textContent = '';
    abandonner.hidden = true;
    dessinerListe();
  });

  envoyer.addEventListener('click', async () => {
    const blocs = aMontrer();
    if (!blocs.length) { message.textContent = t('auMoinsUnBloc'); message.scrollIntoView({ block: 'center' }); return; }
    envoyer.disabled = true;
    message.textContent = '';
    try {
      // Ce qui est à la une est rangé à part : le même que celui des boutons « Mettre à la une ».
      const aLaUne = blocs.find((b) => b.type === 'une')?.choix || null;
      await composerAccueil(blocs.map(({ choix, ...b }) => (b.type === 'une' || !choix ? b : { ...b, choix })), aLaUne);
      finirBrouillon(CLE);
      if (zone.isConnected) remplacer('#/fil');
    } catch (erreur) {
      console.warn('home', erreur && erreur.message);
      message.textContent = t('petitProbleme');
      message.scrollIntoView({ block: 'center' });
      envoyer.disabled = false;
    }
  });

  dessinerListe();
}

// Les derniers posts, l'un sous l'autre : on en touche un. Un post privé n'y est pas.
function choisirPost(choisi) {
  const { zone, fermer } = ouvrirPlein(t('choisirPost'), `<p class="explication">${t('chargement')}</p>`);
  zone.addEventListener('click', (e) => {
    const id = Number(e.target.closest('[data-choisi]')?.dataset.choisi);
    if (!id) return;
    fermer();
    choisi(id);
  });
  async function ajouter(avant) {
    const lot = await publicationsDuFil(LOT, avant, { tout: true });
    const posts = lot.filter((p) => !p.prive);
    await chargerPseudos(posts.map((p) => p.auteur));
    if (!zone.isConnected) return;
    if (avant) zone.querySelector('.plus-anciennes')?.remove();
    else zone.innerHTML = posts.length ? '<ul class="liste"></ul>' : `<p class="explication">${t('filVide')}</p>`;
    zone.querySelector('ul')?.insertAdjacentHTML('beforeend', posts.map((p) => {
      const ou = p.blocs ? t('watchlist') : !p.oeuvres ? t(p.choix ? 'sondage' : 'chitChat') : selonLangue(p.oeuvres, 'titre')
        + (p.episodes ? ` · ${t('saison')} ${p.episodes.saison}, ${t('episode').toLowerCase()} ${p.episodes.numero}` : '');
      const texte = p.titre || p.texte || p.blocs?.find((b) => b.texte)?.texte || nomDuMedia(mediasDe(p));
      return `<li><button type="button" class="ligne-choix un-post" data-choisi="${p.id}">
        <span class="discret">${sur(ou)}</span><strong>${nomDe(p.auteur)}</strong>
        ${texte ? `<span class="un-post-texte">${sur(texte)}</span>` : ''}
        <span class="discret">${momentLisible(p.creee_le)}</span></button></li>`;
    }).join(''));
    if (lot.length < LOT) return;
    zone.insertAdjacentHTML('beforeend', `<button type="button" class="lien plus-anciennes">${t('plusAnciennes')}</button>`);
    const suite = zone.querySelector('.plus-anciennes');
    suite.addEventListener('click', () => {
      suite.disabled = true;
      ajouter(lot.at(-1)).catch((erreur) => { console.warn('posts', erreur && erreur.message); suite.disabled = false; });
    });
  }
  ajouter().catch((erreur) => {
    console.warn('posts', erreur && erreur.message);
    if (zone.isConnected) zone.innerHTML = `<p class="explication">${t('petitProbleme')}</p>`;
  });
}
