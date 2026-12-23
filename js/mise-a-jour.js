// Le téléphone garde les fichiers de l'appli en mémoire pendant 10 minutes.
// Ce petit script demande au site s'il y a une nouvelle version, sans passer par
// cette mémoire. Si oui, il reprend tous les fichiers et recharge l'appli.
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

  async function verifier(auDemarrage) {
    if (enCours || document.hidden) return;
    enCours = true;
    try {
      const reponse = await fetch('version.json?' + Date.now(), { cache: 'no-store' });
      if (!reponse.ok) return;
      const { version, fichiers } = await reponse.json();
      if (localStorage.getItem('version') === version) return;
      const reprises = await Promise.all(fichiers.map((f) => fetch(f, { cache: 'reload' })));
      if (reprises.some((r) => !r.ok)) return; // publication pas finie : on réessaiera
      if (!auDemarrage && quelquunEcrit()) return; // ne pas couper quelqu'un qui écrit
      localStorage.setItem('version', version);
      location.reload();
    } catch (erreur) {
      console.warn('mise à jour', erreur && erreur.message); // pas de réseau : tant pis
    } finally {
      enCours = false;
    }
  }

  verifier(true);
  document.addEventListener('visibilitychange', function () { verifier(false); });
})();
