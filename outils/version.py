# À lancer avant chaque publication : python3 outils/version.py
# Écrit version.json : la liste des fichiers de l'appli et une empreinte de leur contenu.
# Si un seul fichier change, l'empreinte change, et les téléphones se mettent à jour.
import hashlib
import json
from pathlib import Path

racine = Path(__file__).resolve().parent.parent
fichiers = ['index.html', 'style.css', 'manifest.webmanifest', 'sw.js']
fichiers += sorted(f'js/{f.name}' for f in (racine / 'js').glob('*.js'))

empreinte = hashlib.sha256()
for f in fichiers:
    empreinte.update(f.encode() + b'\0' + (racine / f).read_bytes())

contenu = {'version': empreinte.hexdigest()[:12], 'fichiers': ['./'] + fichiers}
(racine / 'version.json').write_text(json.dumps(contenu, indent=2) + '\n')
print('version', contenu['version'])
