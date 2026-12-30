// Les fichiers de l'appli sont gardés sur le téléphone, pour qu'elle s'ouvre sans attendre (voir sw.js).
// Ce petit script demande au site s'il y a une nouvelle version, sans passer par cette mémoire.
// Si oui, il reprend tous les fichiers, les range ensemble, et recharge l'appli.
//
// Il ne dépend d'aucun autre fichier : il marche même si le reste est bloqué.
// version.json est refait à chaque publication par outils/version.py.
(function () {
  var enCours = false;

  function quelquunEcrit() {
    if (document.querySelector('.apercus img')) return true;
    return Array.prototype.some.call(document.querySelectorAll('textarea, input:not([type=checkbox])'),
      function (champ) { return champ.value; });
  }

  // L'empreinte de ces fichiers, calculée comme dans outils/version.py. Juste après une publication,
  // le site peut encore donner un ancien fichier au milieu des nouveaux : on ne garde pas ce mélange.
  async function empreinte(noms, contenus) {
    const texte = new TextEncoder();
    const morceaux = noms.flatMap(function (nom, i) { return [texte.encode(nom + '\0'), new Uint8Array(contenus[i])]; });
    const tout = new Uint8Array(await new Blob(morceaux).arrayBuffer());
    const resultat = new Uint8Array(await crypto.subtle.digest('SHA-256', tout));
    return Array.from(resultat, function (o) { return o.toString(16).padStart(2, '0'); }).join('').slice(0, 12);
  }

  async function verifier(auDemarrage) {
    if (enCours || document.hidden || !window.caches || !crypto.subtle) return;
    enCours = true;
    try {
      const reponse = await fetch('version.json?' + Date.now(), { cache: 'no-store' });
      if (!reponse.ok) return;
      const { version, fichiers } = await reponse.json();
      const boite = 'appli-' + version;
      const nouvelle = localStorage.getItem('version') !== version;
      const complete = nouvelle ? false : await (await caches.open(boite)).match('./');
      if (complete) return;

      const noms = fichiers.filter(function (f) { return f !== './'; });
      const reprises = await Promise.all(noms.map(function (f) { return fetch(f, { cache: 'reload' }); }));
      if (reprises.some(function (r) { return !r.ok; })) return; // publication pas finie : on réessaiera
      const contenus = await Promise.all(reprises.map(function (r) { return r.arrayBuffer(); }));
      if (await empreinte(noms, contenus) !== version) return;
      if (nouvelle && !auDemarrage && quelquunEcrit()) return; // ne pas couper quelqu'un qui écrit

      const ranger = await caches.open(boite);
      const poser = function (nom, i) {
        return ranger.put(nom, new Response(contenus[i], { headers: { 'Content-Type': reprises[i].headers.get('Content-Type') } }));
      };
      await Promise.all(noms.map(poser));
      await poser('./', noms.indexOf('index.html')); // en dernier : il dit que la boîte est complète
      const anciennes = (await caches.keys()).filter(function (c) { return c !== boite && /^(appli-|outils$)/.test(c); });
      await Promise.all(anciennes.map(function (c) { return caches.delete(c); }));
      localStorage.setItem('version', version);
      if (nouvelle) location.reload();
    } catch (erreur) {
      console.warn('mise à jour', erreur && erreur.message); // pas de réseau : tant pis
    } finally {
      enCours = false;
    }
  }

  verifier(true);
  document.addEventListener('visibilitychange', function () { verifier(false); });
})();
