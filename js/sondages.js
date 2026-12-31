// Les sondages : un post de l'administratrice avec des réponses à choisir. On en touche une pour voter,
// et on peut changer d'avis tant qu'il n'est pas fermé.
// C'est la base qui décide de ce que chacun reçoit : les nombres seulement après avoir voté (ou une fois
// fermé), et qui a voté quoi pour l'administratrice seulement.

import { resultatsSondages, voter, fermerSondage } from './memoire.js';
import { t, combien } from './textes.js';
import { sur } from './commun.js';
import { ouvrirPlein } from './fenetre.js';

let moi = null;
export function reglerSondages(membre) { moi = membre; }

// L'administratrice voit qui a voté : il faut un pseudo. L'écran qui le demande vient de publications.js.
let demanderPseudo = null;
export function pseudoAvantDeVoter(formulaire) { demanderPseudo = formulaire; }

const connus = new Map(); // numéro → { choix, ferme, r } ; r : { ferme, mien, nombres, votants }
export function oublierSondages() { connus.clear(); }
const enRoute = new Set();

export const LE_MOINS = 2;
export const LE_PLUS = 10;

const votes = (n) => (n ? combien(n, 'vote') : t('vote-aucun'));

function dedans(id) {
  const { choix, ferme, r } = connus.get(id);
  const clos = r ? r.ferme : ferme;
  const total = r?.nombres ? r.nombres.reduce((a, b) => a + b, 0) : null;
  const reponses = choix.map((texte, i) => {
    const n = r?.nombres?.[i];
    const noms = (r?.votants || []).filter((v) => v.choix === i + 1).map((v) => v.pseudo);
    return `<li><button type="button" class="reponse" data-vote="${i + 1}" aria-pressed="${r?.mien === i + 1}" ${clos ? 'disabled' : ''}>
      <span class="reponse-part" style="width:${total ? Math.round((n / total) * 100) : 0}%"></span>
      <span class="reponse-rond"></span>
      <span class="reponse-texte">${sur(texte)}</span>
      ${total === null ? '' : `<span class="reponse-nombre">${votes(n)}</span>`}</button>
      ${noms.length ? `<p class="discret votants">${sur(noms.join(', '))}</p>` : ''}</li>`;
  }).join('');
  const pied = [clos ? t('sondageFerme') : r && !r.nombres ? t('voterPourVoir') : '',
    moi?.role === 'administratrice' ? `<button type="button" class="lien" data-fermer-sondage="${!clos}">${t(clos ? 'rouvrirSondage' : 'fermerSondage')}</button>` : '']
    .filter(Boolean).join(' · ');
  return `<ul>${reponses}</ul><p class="discret pied-de-sondage">${pied}</p>`;
}

// Sous la question. Rien pour un post qui n'est pas un sondage.
export function blocSondage(p) {
  if (!p.choix) return '';
  connus.set(p.id, { ...connus.get(p.id), choix: p.choix, ferme: Boolean(p.sondage_ferme_le) });
  return `<div class="sondage" data-sondage="${p.id}">${dedans(p.id)}</div>`;
}

// Redessine un sondage là où il est à l'écran. Les barres partent d'où elles étaient.
function redessiner(id) {
  document.querySelectorAll(`[data-sondage="${id}"]`).forEach((zone) => {
    const barres = () => [...zone.querySelectorAll('.reponse-part')];
    const avant = barres().map((b) => b.style.width);
    const touchee = zone.contains(document.activeElement) ? document.activeElement.dataset.vote : null;
    const html = dedans(id);
    if (zone.dataset.html === html) return;
    zone.dataset.html = html;
    zone.innerHTML = html;
    if (touchee) zone.querySelector(`[data-vote="${touchee}"]`)?.focus({ preventScroll: true });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    barres().forEach((b, i) => {
      if (b.style.width !== avant[i]) b.animate([{ width: avant[i] }, { width: b.style.width }], { duration: 450, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
    });
  });
}

function recevoir(r) {
  const connu = connus.get(r.publication_id);
  if (!connu || enRoute.has(r.publication_id)) return; // un vote est en train de partir : sa réponse suit
  connu.r = { ferme: r.ferme, mien: r.mien, nombres: r.nombres, votants: r.votants };
  redessiner(r.publication_id);
}

// Les votes de ces posts. On peut lire et voter sans les attendre.
export async function chargerSondages(posts) {
  const ids = posts.filter((p) => p.choix).map((p) => p.id);
  if (!ids.length) return;
  try {
    for (const p of posts) if (p.choix && !connus.has(p.id)) connus.set(p.id, { choix: p.choix, ferme: Boolean(p.sondage_ferme_le) });
    (await resultatsSondages(ids)).forEach(recevoir);
  } catch (erreur) { console.warn('sondages', erreur && erreur.message); }
}

// Ceux qui sont à l'écran, pour les garder à jour.
export const rafraichirSondages = (zone) => chargerSondages(
  [...new Set([...zone.querySelectorAll('[data-sondage]')].map((e) => Number(e.dataset.sondage)))]
    .filter((id) => connus.has(id)).map((id) => ({ id, choix: connus.get(id).choix })));

async function envoyerVote(id, lequel) {
  if (enRoute.has(id)) return;
  const connu = connus.get(id);
  const avant = connu.r;
  if (avant?.mien === lequel) return;
  enRoute.add(id);
  // La réponse s'allume sous le doigt ; les nombres viennent de la base.
  connu.r = { ferme: false, nombres: null, votants: null, ...avant, mien: lequel };
  redessiner(id);
  let recu = null;
  try { recu = await voter(id, lequel); } catch (erreur) {
    console.warn('voter', erreur && erreur.message);
    connu.r = avant;
    redessiner(id);
    alert(t('petitProbleme'));
  }
  enRoute.delete(id);
  if (recu) recevoir(recu);
}

async function fermer(id, oui) {
  if (enRoute.has(id)) return;
  enRoute.add(id);
  const connu = connus.get(id);
  const avant = connu.r;
  connu.r = { mien: null, nombres: null, votants: null, ...avant, ferme: oui };
  redessiner(id);
  try { await fermerSondage(id, oui); connu.ferme = oui; } catch (erreur) {
    console.warn('fermer', erreur && erreur.message);
    connu.r = avant;
    redessiner(id);
    alert(t('petitProbleme'));
  }
  enRoute.delete(id);
}

document.addEventListener('click', (e) => {
  const zone = e.target.closest?.('[data-sondage]');
  if (!zone) return;
  const id = Number(zone.dataset.sondage);
  const lien = e.target.closest('[data-fermer-sondage]');
  if (lien) { fermer(id, lien.dataset.fermerSondage === 'true'); return; }
  const reponse = e.target.closest('[data-vote]');
  if (!reponse) return;
  const lequel = Number(reponse.dataset.vote);
  if (moi.pseudo) { envoyerVote(id, lequel); return; }
  const volet = ouvrirPlein(t('tonPseudo'), '<div></div>');
  demanderPseudo(volet.zone.firstElementChild, moi, () => { volet.fermer(); envoyerVote(id, lequel); });
});

// --- Écrire les réponses ---

const uneReponse = (valeur, i, nombre) => `<li>
  <input type="text" maxlength="200" autocomplete="off" enterkeyhint="next" value="${sur(valeur)}"
    placeholder="${t('reponseNumero').replace('{n}', i + 1)}" aria-label="${t('reponseNumero').replace('{n}', i + 1)}">
  ${nombre > LE_MOINS ? `<button type="button" data-retirer="${i}" aria-label="${t('retirerReponse')} ${i + 1}">×</button>` : ''}</li>`;

// « reponses » : la liste, tenue à jour ici. « change » : à chaque lettre.
export function brancherReponses(zone, reponses, change) {
  while (reponses.length < LE_MOINS) reponses.push('');
  const champs = () => [...zone.querySelectorAll('input')];
  function dessiner() {
    zone.innerHTML = `<ul>${reponses.map((r, i) => uneReponse(r, i, reponses.length)).join('')}</ul>
      ${reponses.length < LE_PLUS ? `<button type="button" class="lien" data-ajouter>${t('ajouterReponse')}</button>` : ''}`;
  }
  const ajouter = () => { reponses.push(''); dessiner(); champs().at(-1).focus(); change(); };
  zone.addEventListener('input', (e) => { reponses[champs().indexOf(e.target)] = e.target.value; change(); });
  zone.addEventListener('click', (e) => {
    if (e.target.closest('[data-ajouter]')) ajouter();
    const retirer = e.target.closest('[data-retirer]');
    if (retirer) { reponses.splice(Number(retirer.dataset.retirer), 1); dessiner(); change(); }
  });
  // « Suivant » sur le clavier passe à la réponse d'après, au lieu d'envoyer.
  zone.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches('input')) return;
    e.preventDefault();
    const suivant = champs()[champs().indexOf(e.target) + 1];
    if (suivant) suivant.focus();
    else if (e.target.value.trim() && reponses.length < LE_PLUS) ajouter();
  });
  dessiner();
}

// Prêtes à partir : sans les vides. Null s'il en manque, ou si deux sont pareilles.
export function reponsesPretes(reponses) {
  const pleines = reponses.map((r) => r.trim()).filter(Boolean);
  return pleines.length >= LE_MOINS && new Set(pleines).size === pleines.length ? pleines : null;
}
