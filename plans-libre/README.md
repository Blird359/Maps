# Plans libre

PWA de cartes en français, pensée d'abord pour l'iPhone : recherche par catégorie, fiches avec
avis libres, itinéraires et guidage avec voiture 3D, cartes hors ligne, photos aériennes IGN
(France et Espagne), points GPX/KML/CSV. Aucun compte, aucun pistage.

## Démarrer

Node 22 ou plus récent.

```sh
npm ci
npm run dev        # http://localhost:5173
npm test           # tests unitaires
npm run build      # vérification des types + version de production dans dist/
npm run e2e        # parcours navigateur (après build ; Chrome requis, CHROME=/chemin si besoin)
```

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
| [Overpass API](https://overpass-api.de) | Base de démonstration publique ; données OpenStreetMap (ODbL) | Requête limitée à 60 m autour des fiches consultées (description, site web, téléphone, horaires) ; héberger la sienne pour un usage soutenu. Aussi utilisé pour la recherche par catégorie |
| [Wikimedia Commons](https://commons.wikimedia.org) | Photos libre de droits (CC) de l'API Wikimedia | Recherche par nom du lieu ; auteur et licence affichés avec chaque photo, lien vers la page du fichier |
| [Mangrove](https://mangrove.reviews) | Avis libres (CC BY 4.0) | Lecture seule, sans compte ; format de l'API non vérifié sur le serveur réel |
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

## Cache et cartes hors ligne

Les tuiles consultées sont gardées 7 jours au plus. « Hors ligne » permet de dessiner un
rectangle et de télécharger les tuiles de cette zone (niveaux 0 à 14) : 3 000 tuiles,
50 Mo et 4 requêtes simultanées au maximum, limites fixées par les
[conditions d'OpenFreeMap](https://openfreemap.org/tos/). Le calcul d'itinéraire hors
ligne est une option séparée. Le relief et les photos aériennes ne sont pas inclus.

## Vie privée

Points, dossiers, historique et réglages restent dans le navigateur. Les fournisseurs reçoivent
ce qui est nécessaire à leur service (et l'adresse IP) : tuiles affichées, texte cherché avec le
centre de la vue arrondi, zone visible pour une recherche par catégorie (Overpass), départ et
arrivée d'un itinéraire, position et nom d'un lieu consulté (Overpass, Wikimedia Commons,
Mangrove). Chacun de ces enrichissements se coupe dans Réglages → Confidentialité. Google et
Tripadvisor ne reçoivent rien tant qu'on ne touche pas leur lien. Leurs notes ne sont pas
affichées dans l'application. Pour Google, seul le composant Places UI Kit est autorisé sur
une carte autre que la sienne (clé d'API et compte de facturation nécessaires) ; il n'est
pas intégré.

## Utilisation

- Barre de recherche et catégories en haut ; panneau du bas à trois hauteurs, glissable.
- Appui long (ou clic droit) : placer un repère. Toucher un lieu : sa fiche.
- Bouton position : suivi, puis suivi orienté selon le cap.
- Onglet « Hors ligne » → « Sélectionner une zone » → dessiner le rectangle → Télécharger.

## Limites connues

- Les tests utilisent des **tuiles et réponses simulées**, dans Chrome. Rien n'a été testé
  avec les vrais serveurs, ni sur Safari ou un appareil réel.
- Vibrations : Android, et iPhone jusqu'à iOS 26.4 (Apple a fermé le contournement ensuite).
- Guidage : la voix utilise celle du navigateur ; il s'arrête si l'écran est verrouillé.
- Horaires : seules les écritures OpenStreetMap courantes sont interprétées.
- Emprises France/Espagne simplifiées pour les photos aériennes.
- Routage hors connexion simplifié : sens unique basique, pas de restrictions ni d'évitements.

## Licence

AGPL-3.0-or-later (voir `LICENSE`).
