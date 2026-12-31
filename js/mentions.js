// Les mentions : « @Léa » dans un post ou un commentaire. Taper @ propose les pseudos.
// La base note elle-même qui est mentionné ; ici, on aide à écrire et on montre.

import { lesPseudos } from './memoire.js';
import { t } from './textes.js';
import { sur } from './commun.js';

const PAS_UNE_LETTRE = '[^\\p{L}\\p{N}_]';
let motif = null;

// Les pseudos connus, les plus longs d'abord : « @Léa Maria » n'est pas « @Léa ».
export function connaitrePseudos(noms) {
  const choix = [...noms].sort((a, b) => b.length - a.length)
    .map((nom) => sur(nom).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'));
  motif = choix.length ? new RegExp(`(^|${PAS_UNE_LETTRE})@(${choix.join('|')})(?![\\p{L}\\p{N}_])`, 'giu') : null;
}

export const LIENS = /https?:\/\/[^\s<>]+/gi;

const enGras = (texte) => {
  const html = sur(texte);
  return motif && html.includes('@') ? html.replace(motif, '$1<strong>@$2</strong>') : html;
};

// Le texte, prêt à afficher : les mentions en gras, et les liens qu'on peut toucher.
// « sansLiens » : à l'intérieur d'un lien, il ne peut pas y en avoir d'autres.
export function avecMentions(texte, sansLiens) {
  if (sansLiens || !/https?:/i.test(texte)) return enGras(texte);
  let html = '';
  let fin = 0;
  for (const m of texte.matchAll(LIENS)) {
    const lien = m[0].replace(/[.,;:!?…»”"')\]]+$/, '');
    html += enGras(texte.slice(fin, m.index)) + `<a class="lien-texte" href="${sur(lien)}" target="_blank" rel="noopener noreferrer">${sur(lien.replace(/^https?:\/\/(www\.)?/i, ''))}</a>`;
    fin = m.index + lien.length;
  }
  return html + enGras(texte.slice(fin));
}

const simple = (nom) => nom.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const DEBUT = new RegExp(`(?:^|${PAS_UNE_LETTRE})@([^@\\n]{0,30})$`, 'u');

// « moi » : une fonction qui donne mon numéro, ou rien quand personne d'autre ne lira le texte.
// « dessus » : les noms au-dessus du champ, quand le menu du bas ou le clavier les cacherait dessous.
export function brancherMentions(champ, moi, dessus = false) {
  const liste = document.createElement('div');
  liste.className = 'mentions';
  liste.setAttribute('aria-label', t('lesMentions'));
  liste.setAttribute('role', 'group');
  liste.hidden = true;
  if (dessus) champ.before(liste); else champ.after(liste);

  async function proposer() {
    const id = moi();
    const debut = id && champ.value.slice(0, champ.selectionStart).match(DEBUT);
    if (!debut) { liste.hidden = true; return; }
    let gens;
    try { gens = await lesPseudos(); } catch (erreur) {
      console.warn('mentions', erreur && erreur.message);
      return;
    }
    // Pendant l'attente, la personne a pu continuer à taper.
    const cherche = champ.value.slice(0, champ.selectionStart).match(DEBUT);
    const trouves = cherche ? gens.filter((p) => p.id !== id && simple(p.pseudo).startsWith(simple(cherche[1]))) : [];
    liste.innerHTML = trouves.map((p) => `<button type="button" data-pseudo="${sur(p.pseudo)}">@${sur(p.pseudo)}</button>`).join('');
    liste.hidden = !trouves.length;
    if (trouves.length) liste.scrollIntoView({ block: 'nearest' });
  }

  champ.addEventListener('input', proposer);
  champ.addEventListener('click', proposer);
  liste.addEventListener('pointerdown', (e) => e.preventDefault()); // le clavier reste ouvert
  liste.addEventListener('mousedown', (e) => e.preventDefault());
  liste.addEventListener('click', (e) => {
    const bouton = e.target.closest('[data-pseudo]');
    const cherche = champ.value.slice(0, champ.selectionStart).match(DEBUT);
    if (!bouton || !cherche) return;
    const fin = champ.selectionStart;
    champ.setRangeText(`@${bouton.dataset.pseudo} `, fin - cherche[1].length - 1, fin, 'end');
    liste.hidden = true;
    champ.focus();
    champ.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
