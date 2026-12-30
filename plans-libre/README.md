# Plans libre

PWA de cartes en français, pensée d'abord pour l'iPhone : recherche par catégorie, fiches avec
avis libres, itinéraires et guidage avec voiture 3D, cartes hors ligne, photos satellite et aériennes, points GPX/KML/CSV, randonnée, filtres précis et outils du quotidien.
Aucun compte obligatoire, aucun pistage.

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
| [Plan IGN](https://cartes.gouv.fr/) | Données publiques IGN | Le SCAN 25 (carte de rando française) demande une clé : non utilisé |
| [Carte raster IGN Espagne (MTN)](https://www.ign.es) | CC BY 4.0 | Attribution sur la carte |
| [Wikidata Query Service](https://query.wikidata.org) | Données CC0 | Monuments de la zone affichée ; service public partagé, limites de débit |
| [Wikipédia](https://fr.wikipedia.org) | Texte CC BY-SA 4.0 ; photos sous la licence de chaque fichier | Résumé et photos à la demande, auteur et licence affichés. Les pastilles des monuments viennent de Wikimedia Commons, crédits dans la fiche (au toucher) |
| [EOX Sentinel-2 cloudless 2024](https://s2maps.eu) | CC BY-NC-SA 4.0 | Mosaïque mondiale, 10 m par pixel. **Usage non commercial** ; la version 2016 (CC BY 4.0) est libre de cette condition. Attribution sur la carte |
| [swisstopo SWISSIMAGE](https://www.swisstopo.admin.ch/en/conditions-geodata) | Libre, source à citer | Suisse ; usage raisonnable |
| [USGS The National Map](https://basemap.nationalmap.gov) | Domaine public | États-Unis |

Non intégrés : **acceslibre** (l'API exige une clé, à demander sur
acceslibre.beta.gouv.fr ; format et accès navigateur non vérifiés), la **carte d'accessibilité
de Tenerife** (datos.tenerife.es, CC BY ; champs et accès navigateur non vérifiés) et
**refuges.info**.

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
ligne est une option séparée. Une zone inclut le relief Mapterhorn (dans les 50 Mo) et les
sentiers balisés. Les photos satellite et aériennes et les cartes IGN ne sont pas incluses.

## Vie privée

Points, dossiers, historique et réglages restent dans le navigateur. Les fournisseurs reçoivent
ce qui est nécessaire à leur service (et l'adresse IP) : tuiles affichées, texte cherché avec le
centre de la vue arrondi, zone visible pour une recherche par catégorie (Overpass), départ et
arrivée d'un itinéraire, position et nom d'un lieu consulté (Overpass, Wikimedia Commons,
Mangrove). Chacun de ces enrichissements se coupe dans Réglages → Confidentialité. Google et
Tripadvisor ne reçoivent rien tant qu'on ne touche pas leur lien. Leurs notes ne sont pas
affichées dans l'application.

**Ajouts** : noms des régions et départements (zone affichée → Overpass, zoom 4,5 à 10) et grands
monuments (zone affichée → Wikidata, photos → Wikimedia Commons), coupés dans Réglages →
Confidentialité ; fiches → Wikipédia et Wikidata, au toucher ; recherche de sentiers (zone affichée → Overpass, à l'ouverture de « Randonnée ») ; photos
satellite et aériennes, en mode Satellite seulement (zone affichée → EOX, IGN, swisstopo ou USGS) ;
limitations de vitesse pendant un trajet en voiture (tracé à venir → serveur d'itinéraires) ; cartes
IGN, seulement si activées ; arrêts sur le trajet, eau et refuges (tracé ou position → Overpass, à la
demande) ; en mode Transports, zone affichée → Overpass (lignes) et Transitous (arrêts et horaires). Les recherches et les limitations se coupent dans Réglages → Confidentialité ; les images se
coupent en quittant le mode Satellite. Boucles et profil d'altitude utilisent le serveur d'itinéraires et le relief
déjà cités. Place de la voiture et photo, carnet de trajets et listes
restent sur l'appareil. Pour Google, seul le composant Places UI Kit est autorisé sur
une carte autre que la sienne (clé d'API et compte de facturation nécessaires) ; il n'est
pas intégré.

## Utilisation

- Barre de recherche et catégories en haut ; panneau du bas à trois hauteurs, glissable.
- Appui long (ou clic droit) : placer un repère. Toucher un lieu : sa fiche.
- Bouton position : suivi, puis suivi orienté selon le cap.
- Onglet « Hors ligne » → « Sélectionner une zone » → dessiner le rectangle → Télécharger.

## Fonds de carte et gestes

Le bouton des couches propose **Explorer**, **Satellite**, **Transports** (trains, métro, tramway,
gares, arrêts, puis lignes de bus de près) et **Manuel** pour tout régler. Les lignes prennent la
couleur renseignée dans OpenStreetMap, qui n'est pas forcément la couleur officielle du réseau.
En mode Satellite, une mosaïque mondiale couvre toute la Terre ; des photos détaillées la recouvrent en
France, en Espagne, en Suisse et aux États-Unis. Ailleurs, à partir du zoom 14 elle s'efface et la carte
normale reprend. En dézoomant, la Terre est un globe. Sous le zoom 13, la voiture 3D laisse place à un
point. Gestes : deux doigts vers le haut pour la 3D, tirer un panneau ou une fenêtre vers le bas pour
fermer ; la liste complète est dans Réglages → Gestes.

Vu du monde, seules les frontières des pays se voient. En approchant d'un pays viennent ses régions
(zoom 4,5), puis ses départements ou provinces (zoom 7) : toucher un nom ouvre son numéro, ses
habitants, le résumé Wikipédia et quelques photos. Les grandes routes arrivent d'abord, les petites
rues de près. En ville (à partir du zoom 11,5), les grands monuments apparaissent en photo ronde.

## Pendant un trajet

La position suit le tracé (virages et ronds-points sans à-coups) et le zoom s'adapte à la vitesse et à la
prochaine manœuvre ; un zoom fait à la main le suspend 15 secondes. Les autres itinéraires restent en
gris avec leur écart en minutes : toucher pour changer, tant que l'embranchement n'est pas dépassé.
« Voir tout le trajet » montre la suite, « Recentrer » revient à la navigation. La limitation de vitesse
vient d'OpenStreetMap ; « ? » quand elle est inconnue. Les panneaux routiers font foi.

## Temps estimé, hors connexion, transports, boucles et sorties

- **Temps** : le temps restant suit la durée de chaque tronçon. Pendant le guidage, l'application compare
  le temps réel au temps prévu et ajuste les trajets suivants (longues pauses exclues, gardé sur l'appareil,
  effaçable dans Réglages → Navigation). Sans trajet observé, 10 % de marge en voiture ; pas de trafic en direct.
- **Hors connexion** : A* sur les routes de la zone téléchargée (« Inclure les itinéraires », coché par défaut) :
  sens uniques, accès interdits, limitations, feux, noms de rue, ronds-points, arrêts, variantes et recalcul.
  Les interdictions de tourner d'OpenStreetMap ne sont pas lues, et la recherche d'adresse demande une connexion.
  Les zones déjà téléchargées sont à refaire pour profiter des feux.
- **Transports** : lignes et couleurs d'OpenStreetMap ; arrêts et passages de
  [Transitous](https://transitous.org/sources/) (usage non commercial, projet libre exigé, contact attendu sur le
  site qui héberge l'application, via l'en-tête Referer). La couverture dépend des réseaux qui publient leurs horaires.
  `VITE_TRANSITOUS_URL` change de serveur.
- **Boucles** : Randonnée → « Boucles » → toucher la carte pour le départ → distance. Jusqu'à quatre propositions.
- **Sortie** : « Suivre » un sentier, ou « Sortie libre » : temps en mouvement, allure, montée, temps au kilomètre,
  grand écran, sens inverse ; « Terminer » enregistre dans le carnet.
- **Guidage** : toucher la barre du bas (ou la tirer vers le haut) pour envoyer l'heure d'arrivée et le reste.

## À essayer

- **Randonnée** : puce « Randonnée » (les sentiers proches s'affichent) → un sentier → « Suivre ».
  Activer « Pentes raides » en montagne. Télécharger la zone, puis passer en mode avion.
- **Filtres** : « Restaurants » → « Chiens » ou « Végétarien ».
- **Trajet** : démarrer, toucher un itinéraire gris, puis « Voir tout le trajet ».
- **Satellite** : reculer au-dessus du Sahara, puis s'approcher.
- **Voiture** : « Ma voiture » → note et photo. Sous terre : appui long → « Voiture ici ».
- **Itinéraire** : avertissement de fermeture, « Arrêt », « Partager l'heure », profil à pied ou à vélo.
- **Autour de moi** : fontaines, toilettes, bancs, défibrillateurs, bornes, refuges.
- **Listes** : « Enregistrer » → « À essayer » ou « Déjà fait ».
- **Carnet** : dans le panneau Randonnée.
- **Soleil et ombres** : bouton des couches, « Manuel » → « Soleil et ombres » et le curseur d'heure (zoomer sur une rue).

## Limites connues

- Écran verrouillé : une PWA ne reçoit plus la position (suivi et carnet). L'écran reste allumé,
  avec un affichage sombre et économe pendant le suivi. Vibrations absentes sur Safari récent.
- Les ombres sont indicatives : bâtiments seuls (enveloppe simplifiée), ni arbres ni relief,
  hauteurs parfois supposées par la carte, date du jour.
- La durée d'un détour marquée « estimation » est calculée à vol d'oiseau.
- L'arrêt sur le trajet demande une connexion.
- Images satellite, swisstopo, USGS et limitations de vitesse : jamais essayées sur les vrais serveurs.
- Les tests utilisent des **tuiles et réponses simulées**, dans Chrome. Rien n'a été testé
  avec les vrais serveurs, ni sur Safari ou un appareil réel.
- Vibrations : Android, et iPhone jusqu'à iOS 26.4 (Apple a fermé le contournement ensuite).
- Guidage : la voix utilise celle du navigateur ; il s'arrête si l'écran est verrouillé.
- Horaires : seules les écritures OpenStreetMap courantes sont interprétées.
- Emprises des pays simplifiées pour les photos aériennes (une seule source nationale à la fois).
- Routage hors connexion : pas d'interdictions de tourner.
- Transitous et le routage hors connexion n'ont pas été essayés avec de vraies données.

## Licence

AGPL-3.0-or-later (voir `LICENSE`).
