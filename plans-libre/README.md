# Plans libre

PWA de cartes en français, pensée d'abord pour l'iPhone : carte 3D, couches IGN
(France et Espagne, Canaries comprises), points GPX/KML/CSV, recherche,
itinéraires et guidage à l'écran. Aucun compte, aucun pistage.

## Démarrer

Node 22 ou plus récent.

```sh
npm ci
npm run dev              # http://localhost:5173
npm test                 # tests unitaires
npm run test:coverage    # tests avec rapport de couverture
npm run test:watch       # tests en mode watch
npm run lint             # vérifie le code avec ESLint
npm run lint:fix         # corrige automatiquement les erreurs ESLint
npm run format           # formate le code avec Prettier
npm run format:check     # vérifie le formatage
npm run typecheck        # vérification des types TypeScript
npm run build            # build de production dans dist/
npm run e2e              # parcours navigateur (après build ; Chrome requis, CHROME=/chemin si besoin)
```

## Nouvelles fonctionnalités

### Sauvegarde et restauration
Exporter/importer tous vos dossiers et zones de carte dans un fichier JSON :
- **Exporter** : génère un fichier `plans-libre-backup-AAAA-MM-JJ.json`
- **Importer** : restaure les dossiers et zones depuis une sauvegarde

### Partage de localisation
Partagez votre position via :
- Lien OpenStreetMap avec les coordonnées
- URI `geo:` pour les applications de cartes natives
- Copie dans le presse-papiers

### Internationalisation (i18n)
L'application supporte maintenant :
- 🇫🇷 Français (défaut)
- 🇬🇧 English

La langue est détectée automatiquement depuis le navigateur, modifiable dans les paramètres.

### Accessibilité (a11y)
Améliorations d'accessibilité :
- Support `prefers-reduced-motion` (réduction des animations)
- Support `prefers-contrast` (contraste élevé)
- Annonces pour lecteurs d'écran via `aria-live`
- Focus visible amélioré
- Navigation clavier complète dans les modales

## Déployer en HTTPS (obligatoire)

La géolocalisation, la boussole, le maintien de l'écran et le service worker ne
fonctionnent qu'en HTTPS (`localhost` excepté). `dist/` est un site statique ;
les chemins sont relatifs, il peut donc vivre dans un sous-dossier.

**Cloudflare Pages / Netlify** (le plus simple) : relier le dépôt, commande
`npm run build`, dossier publié `dist`, variable `NODE_VERSION=22`. HTTPS automatique.

**GitHub Pages** : Settings → Pages → Source « GitHub Actions ». Le workflow
`.github/workflows/pages.yml` fourni construit et publie à chaque poussée sur `main`.

**Son propre serveur** (Caddy gère le certificat tout seul ; il faut un nom de domaine) :

```
cartes.exemple.fr {
  root * /srv/plans/dist
  file_server
  @frais path / /index.html /sw.js /manifest.webmanifest
  header @frais Cache-Control "no-cache"
}
```

`sw.js` ne doit pas être mis en cache longtemps, sinon les mises à jour n'arrivent pas.

**Essayer sur un iPhone depuis son ordinateur** : un tunnel HTTPS
(`cloudflared tunnel --url http://localhost:4173` après `npm run preview`).
Il faudra peut-être autoriser le nom d'hôte du tunnel dans `preview.allowedHosts`.

## Configuration

Copier `.env.example` en `.env.local` avant le build.

| Variable | Rôle |
| --- | --- |
| `VITE_VALHALLA_URL` | Serveur d'itinéraires par défaut (modifiable aussi dans l'application) |
| `VITE_PHOTON_URL` | Serveur de recherche |
| `VITE_OVERPASS_URL` | API Overpass pour les infos complémentaires des fiches lieux |

## Sources et conditions

Vérifiées en décembre 2026 ; à relire avant une mise en ligne publique.

| Service | Licence / conditions | À savoir |
| --- | --- | --- |
| [OpenFreeMap](https://openfreemap.org/tos/) | Gratuit, sans garantie ; données OpenStreetMap (ODbL) | **Il faut avoir 18 ans ou plus pour intégrer le service public dans un site ou une appli** |
| [Mapterhorn](https://mapterhorn.com/attribution) | Données ouvertes variées | Aucune limite d'usage publiée trouvée |
| [Géoplateforme IGN](https://cartes.gouv.fr/) | Données publiques IGN | Limites exactes des tuiles WMTS non retrouvées : à confirmer |
| [IGN Espagne / PNOA](https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf) | CC-BY 4.0 | Attribution obligatoire sur la carte |
| [Photon (komoot)](https://github.com/komoot/photon) | Serveur de démonstration | Usage raisonnable, sinon blocage ; héberger le sien pour du trafic |
| [Overpass API](https://overpass-api.de) | Base de démonstration publique ; données OpenStreetMap (ODbL) | Requête limitée à 60 m autour des fiches consultées (description, site web, téléphone, horaires) ; héberger la sienne pour un usage soutenu. Pas de notes ni avis : absents d'OpenStreetMap |
| [Wikimedia Commons](https://commons.wikimedia.org) | Photos libre de droits (CC) de l'API Wikimedia | Recherche par nom du lieu ; auteur et licence affichés avec chaque photo, lien vers la page du fichier |
| [Valhalla FOSSGIS](https://github.com/valhalla/valhalla) | Serveur de démonstration | Tests seulement, environ 1 requête/s ; la page de conditions FOSSGIS n'a pas pu être lue |

Pour un site public fréquenté, héberger Valhalla et Photon soi-même.

Bibliothèques : MapLibre GL JS (BSD-3), @tmcw/togeojson (BSD-2), Papa Parse (MIT),
idb (ISC), @mapbox/polyline (BSD-3), Turf (MIT), Workbox / vite-plugin-pwa (MIT).

Le marqueur de guidage utilise le modèle `sedan.glb` du **Kenney Car Kit**, créé par
Kenney (https://www.kenney.nl), sous licence CC0 1.0. La texture est embarquée dans
le modèle et le fichier est également disponible hors connexion. Voir
`public/models/car/README.md` et `public/models/car/LICENSE.txt`.
[cartes](https://github.com/cartesapp/cartes) et
[open-cairn](https://github.com/Plonk42/open-cairn) (AGPL) ont été consultés ;
aucun code n'en a été copié.

## Cache

Seules les tuiles réellement consultées sont gardées, 7 jours au plus, sans préchargement :
800 (OpenFreeMap), 150 (relief), 600 (IGN France), 600 (PNOA). La limite est en nombre
d'entrées, pas en octets ; le cache est vidé si le quota du navigateur est atteint.
Les zones téléchargées pour le routage hors connexion sont stockées dans IndexedDB
(stockage « zones ») et supprimables dans Fonds et couches.

## Vie privée

Points, dossiers et réglages restent dans le navigateur. Les fournisseurs reçoivent ce qui
est nécessaire à leur service (et l'adresse IP) : tuiles de la zone affichée, texte cherché
avec le centre de la vue arrondi, départ et arrivée d'un itinéraire, coordonnées des fiches
lieux consultées pour leur enrichissement via Overpass et leur nom envoyé à Wikimedia Commons
pour la recherche de photos, emprise des zones téléchargées pour le routage hors connexion.

Effacer les données du site dans le navigateur efface aussi les points : exporter de temps
en temps. Sur iPhone, l'appli installée et Safari ont chacun leur propre stockage.

## Utilisation

- Appui long (ou clic droit) sur la carte : point libre, à enregistrer ou à rejoindre.
- Toucher un point enregistré, un tracé ou un lieu de la carte (magasin, restaurant…) : sa fiche,
  avec itinéraire, départ d'ici et enregistrement dans un dossier.
- « Partir d'ici » : aperçu d'un itinéraire depuis un autre point que sa position.
- Bouton position : suivi, puis suivi orienté selon le cap.
- Hors connexion : « Télécharger la zone affichée » dans Fonds et couches (routes OSM
  via Overpass, stockées sur l'appareil), puis cochez « Itinéraire hors connexion »
  dans l'itinéraire — automatique si vous êtes hors ligne. En voiture, un marqueur
  voiture 3D suit le cap pendant le guidage.

## Limites connues

- Les tests utilisent des **tuiles et réponses simulées**, dans Chrome. Rien n'a été testé
  avec les vrais serveurs, ni sur Safari ou un appareil réel.
- Guidage à l'écran uniquement : pas de voix, et il s'arrête si l'écran est verrouillé.
- Emprises France/Espagne simplifiées : près des frontières, l'activation est approximative.
- Routage hors connexion simplifié : sens unique basique, pas de restrictions de
  circulation ni d'évitements, consignes approximatives ; zones limitées à 10 000 routes.

## Licence

AGPL-3.0-or-later (voir `LICENSE`).
