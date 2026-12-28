# À lancer avant chaque publication : python3 outils/version.py
# Écrit version.json : la liste des fichiers de l'appli et une empreinte de leur contenu.
# Si un seul fichier change, l'empreinte change, et les téléphones se mettent à jour.
import hashlib
import json
from pathlib import Path

racine = Path(__file__).resolve().parent.parent
fichiers = ['index.html', 'style.css', 'manifest.webmanifest', 'sw.js']
fichiers += sorted(f'js/{f.name}' for f in (racine / 'js').glob('*.js'))

# index.html annonce tous les fichiers d'un coup : le téléphone les prend ensemble, au lieu de
# les découvrir l'un après l'autre.
page = racine / 'index.html'
debut, fin = '  <!-- les fichiers à prendre tout de suite, écrits par outils/version.py -->\n', '  <!-- fin -->\n'
avant, reste = page.read_text().split(debut)
apres = reste.split(fin)[1]
liens = ''.join(f'  <link rel="modulepreload" href="{f}">\n' for f in fichiers
                if f.startswith('js/') and f != 'js/mise-a-jour.js')
page.write_text(avant + debut + liens + fin + apres)

empreinte = hashlib.sha256()
for f in fichiers:
    empreinte.update(f.encode() + b'\0' + (racine / f).read_bytes())

contenu = {'version': empreinte.hexdigest()[:12], 'fichiers': ['./'] + fichiers}
(racine / 'version.json').write_text(json.dumps(contenu, indent=2) + '\n')
print('version', contenu['version'])
