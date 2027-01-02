# BlirdMap — refonte de la web app (carnet de reprise)

> **Si tu reprends ce travail (humain ou IA) : lis ce fichier en entier, puis prends la première case vide.**
> Coche ce que tu finis, note ce que tu découvres dans le « Journal », et pousse code + ce fichier ensemble,
> à chaque petit pas. Branche : `BlirdMap`. Ne jamais pousser sur `main` sans l'accord du propriétaire.

## La demande (du propriétaire)
- Trouver tous les défauts, tester, déboguer, pousser à chaque amélioration, tout documenter ici.
- **Refonte complète** de la web app : nouvelle interface partie de zéro, et un « framework » maison pour simplifier la suite.
- Intuitive, pensée pour l'iPhone d'abord.
- Le fond de carte plaît **de loin**. De près, surtout en mode Transports : trop de points, des doublons (stations).
- Les éléments cliquables Wikipédia doivent être **fusionnés** avec ceux d'OpenStreetMap (ex. « Paris » violet + « Paris » blanc).

## Règles du projet
Sans compte ni pistage, gratuit, sans scraping, aucune information inventée. Interface en français. Licence AGPL-3.0.

## Démarrer
```sh
cd plans-libre && npm ci        # Node >= 22
npm test && npm run build
npm run e2e                     # Chrome requis (CHROME=/chemin), fournisseurs SIMULÉS
```
Point de départ mesuré (2026-12-30) : 134 tests unitaires OK, build OK.

**Limite importante** : dans l'environnement de Claude, les serveurs réels (OpenFreeMap, Overpass, Photon,
Wikidata…) sont inaccessibles. Tout est testé avec `scripts/mocks.mjs`. Le rendu réel reste à vérifier sur appareil.

## Défauts trouvés à la lecture du code
| # | Défaut | Cause | Où | État |
|---|--------|-------|----|------|
| D1 | Deux « Paris » (violet et blanc) | la couche `admin-names` (Overpass) redit le nom déjà écrit par les couches `place-*` du fond | `src/admin.ts`, `src/map-style.ts` | ☑ simulé |
| D2 | Monument en double : pastille photo Wikidata + icône du lieu OSM | deux sources sans rapprochement | `src/monuments.ts`, `src/poi-layer.ts` | ☑ simulé |
| D3 | Stations en double en mode Transports | `transit-stations` (fond), `poi`, arrêts Transitous affichés ensemble ; fusion par nom exact seulement | `src/map.ts`, `src/ui/transit.ts`, `src/transit/times.ts` | ☑ simulé |
| D4 | Trop de points de près | icônes dès z14, points gris « autres » dès z17, sorties de métro en chevauchement forcé | `src/poi-layer.ts`, `src/ui/transit.ts` | ☑ simulé |
| D5 | Interface dispersée, difficile à faire évoluer | DOM manipulé à la main partout, ids globaux, état éparpillé, `main.ts` câble tout | `src/ui/*`, `src/main.ts`, `index.html` | ☐ |

## Architecture visée
```
plans-libre/src/
  fw/         framework maison (signaux, éléments réactifs, composants, écrans, feuille) — ne connaît pas la carte
  app/        nouvelle application : main, coquille, une « feature » par dossier/fichier
  map/        fond de carte, couches, règles anti-doublons et de densité
  (reste)     logique métier existante et testée (itinéraires, hors ligne, rando, transports…), réutilisée
```
Principe : on **reconstruit l'interface** à côté (`next.html`) pour que l'ancienne reste utilisable,
puis on bascule `index.html` quand tout est couvert, et on supprime `src/ui/`.
La logique métier testée est gardée ; seule l'interface repart de zéro.

---

## Le framework (`src/fw/`) en 30 secondes
- `signal.ts` : `signal`, `effect`, `computed`, `createScope` (tout ce qui est créé dedans est détruit avec lui).
- `dom.ts` : `el('p', { class: () => … }, () => valeur())` — une fonction = tenu à jour. Jamais d'`innerHTML`.
- `life.ts` : `abortSignal`, `timeout`, `listen(carte, …)`, `debounce`, nettoyés à la fermeture de l'écran.
- `router.ts` : écrans empilés liés au bouton retour ; la vue est reconstruite à chaque affichage,
  l'état durable se garde dans la fermeture extérieure.

## Check-list 1 — TESTS
- [x] T0 Lancer tests et build existants
- [x] T1 Lancer l'e2e existant, noter les échecs
- [ ] T2 Captures « avant » (accueil, transports, ville dézoomée)
- [x] T3 Tests unitaires du framework
- [x] T4 Tests de fusion des lieux (D1, D2)
- [x] T5 Tests de fusion des stations (D3)
- [x] T6 Tests de densité (D4)
- [x] T7 e2e de la nouvelle interface : recherche, fiche, enregistrer
- [x] T8 e2e : itinéraire + guidage
- [x] T9 e2e : hors ligne, randonnée, transports, réglages
- [ ] T10 Petit écran (320 px), paysage, ordinateur, thème sombre
- [ ] T11 Accessibilité : noms des boutons, cibles >= 44 px, clavier, pas d'injection HTML
- [ ] T12 **Sur vrai iPhone, avec vrais serveurs** (propriétaire)

## Check-list 2 — CODE
- [x] C1 `fw/` : signaux + éléments réactifs + composants avec nettoyage automatique
- [x] C2 `fw/` : pile d'écrans (`fw/router.ts`) et feuille à crans (`fw/sheet.ts`)
- [x] C3 `map/` : un seul « Paris » — toucher le nom du fond ouvre la fiche Wikipédia (D1)
- [x] C4 `map/` : monuments fusionnés avec les lieux OSM (D2)
- [x] C5 `map/` : une station = un point (D3)
- [x] C6 `map/` : densité maîtrisée selon le zoom et le mode (D4)
- [x] C7 Nouvelle coquille : recherche, actions, style neuf (clair/sombre)
- [x] C8 Fonctions : recherche, catégories, résultats, fiche lieu
- [x] C9 Fonctions : itinéraire et guidage
- [x] C10 Fonctions : enregistrés, voiture, réglages, calques
- [x] C11 Fonctions : hors ligne, randonnée, transports, position
- [x] C12 Bascule `index.html`, suppression de l'ancienne interface, README + CI

## Check-list 3 — DÉBOGAGE
- [ ] B1 Erreurs console et promesses non gérées (tous les parcours)
- [ ] B2 Fuites : écouteurs carte et minuteries retirés à la fermeture d'un écran
- [ ] B3 Courses : réponses réseau en retard après changement d'écran
- [ ] B4 Hors connexion et serveurs en panne : message clair, pas de blocage
- [ ] B5 Changement de style (clair/sombre) : couches replacées une seule fois
- [ ] B6 Relecture indépendante du diff complet

## Journal
- 2026-12-30 — Lecture du code, branche créée, cette check-list écrite. Prochaine étape : T1/T2 puis C1.
- 2026-12-30 — e2e existant : 18/18 OK. `fw/` écrit (6 tests). Prochaine étape : C3 à C6 (anti-doublons).
- 2026-12-30 — D1 à D4 corrigés (`src/map-rules/`), déjà actifs dans l'interface actuelle. 147 tests + 18 e2e OK. « ☑ simulé » = à confirmer avec les vraies tuiles (voir T12). Prochaine étape : C7 (nouvelle coquille `src/app/`, page `next.html`).
- 2026-12-30 — C2, C7, C8 et T7 : nouvelle interface dans `src/app/`, page `next.html` (l'ancienne reste sur `index.html`). 148 tests + 22 e2e OK (fournisseurs simulés). Corrigé au passage : le service worker aurait servi `index.html` à la place de `next.html` ; le routeur gardait une entrée par écran affiché. Icônes, retour tactile, historique, enregistrement et marges de carte sont sortis de `src/ui/` pour être partagés.
  Pas encore dans `next.html` : itinéraire (C9), enregistrés, voiture, réglages, calques (C10), hors ligne, rando, transports (C11). La fiche n'a donc pas de bouton « Itinéraire ».
  Prochaine étape : C9. Restent aussi T2 (captures « avant ») et T12 (vrai iPhone).
- 2026-12-31 — Deux sessions avaient travaillé en parallèle : on garde la coquille poussée (8ed6f6d) et on y branche les écrans restants via `app/nav.ts` (`go({ name, view: () => ({ title, body, top, bottom, overlay, page }) })`). Branchés : itinéraire, guidage, enregistrés, voiture, réglages, calques, menu, hors ligne, rando, boucles, sortie, carnet, sécurité. 148 tests + e2e existants OK, mais **ces écrans n'ont pas encore de parcours e2e** (C9–C11 restent ouverts). Manque aussi : transports (lignes, passages, sorties) dans `next.html`, et « soleil et ombres » à vérifier. Prochaine étape : T8, T9, puis porter `ui/transit.ts`. **Avant de commencer : `git pull` (il peut y avoir une autre session).**
- 2026-12-31 — Parcours e2e ajoutés (itinéraire/guidage, hors ligne, rando/suivi, menu/réglages/calques/enregistrés/voiture). Corrigés d'après les captures : « Terminer » hors écran, grand écran recouvert par le panneau, mots coupés dans le menu, marges des fenêtres. Reste : porter les transports (`ui/transit.ts`) dans `next.html` (C11, fin de T9), « soleil et ombres » et boucles non testés, T10, T11, B1–B6, puis C12.
- 2026-12-31 — Transports portés dans `next.html` (`app/transit.ts`). 148 tests + 27 parcours e2e OK (fournisseurs simulés). Prochaine étape : B6 (relecture indépendante + inventaire de ce que l'ancienne interface fait et pas la nouvelle), B1–B5, T10, T11, puis C12 (bascule) seulement quand l'inventaire est vide.
- 2026-12-31 — Inventaire ancien/nouveau (fait à la main, rapide) : couches de rando jamais initialisées, pas d'« Itinéraire » sur les fiches ville/monument, toucher la carte nue ne masquait plus les boutons. Les trois sont corrigés. B6 reste ouvert : la relecture indépendante a été coupée par une limite d'usage avant de rendre quoi que ce soit. À vérifier aussi avant C12 : liens partagés (`#zoom/lat/lon`), bannières PWA, clavier, boucles, soleil et ombres.
- 2026-12-31 — **Bascule faite, à la demande du propriétaire** : `index.html` = nouvelle interface, `old.html` = ancienne (lien dans Réglages), `next.html` redirige. 28 parcours e2e et 148 tests OK (fournisseurs simulés). Restent ouverts : B1–B6 (débogage et relecture indépendante), T10–T12 (accessibilité, clavier, essai sur vrai iPhone), puis suppression de `src/ui/`, `src/main.ts`, `old.html` quand le propriétaire confirme que tout va bien.

- 2026-12-31 (soir) — Retour du propriétaire après la bascule : « c'est bizarre ». Trouvé et corrigé : **point de position invisible** (styles `.me*` restés dans `src/style.css`, que la nouvelle interface n'importe pas) ; **bandeau d'itinéraire absent** (départ, arrivée, voiture/pied/vélo : `app/nav.ts` jetait `top` pour les écrans à feuille) ; bouton « Recentrer » et actions du carnet sans style ; boutons d'action coupés au bord ; heure d'arrivée écrasée pendant le guidage ; cases à cocher brutes ; sources de la carte toujours dépliées (repliées après 6 s). Le parcours e2e « itinéraire » vérifie désormais le bandeau et le point. **Leçon pour la suite : un parcours qui passe ne prouve pas que l'écran est complet ; regarder les captures et les comparer à l'ancienne interface (B6 toujours ouvert).**
- 2027-01-01 — Débogage de la nouvelle interface (B1, B2, B4 en partie) par un parcours de stress avec fournisseurs simulés. Corrigé : **fenêtre (menu, options du trajet) qui restait après « retour »** et bloquait l'écran ; **paysage et ordinateur : le bandeau d'itinéraire recouvrait « Démarrer »** ; pannes réseau affichées en anglais (« Failed to fetch », voir `errorText` dans `src/dom.ts`) ; barre de guidage sur 320 px. Pas de fuite d'écouteurs ni de marqueurs après trois tours d'écrans. Nouveau parcours e2e « retour avec fenêtre ouverte, paysage, serveurs en panne » ; 148 tests et 29 parcours OK. **Reste : B6 (comparaison complète avec l'ancienne interface, relecture indépendante), B3, B5, T10–T12 (accessibilité, vrai iPhone).**
- 2027-01-01 — **Nouveau visuel « A · Pouce »**, choisi par le propriétaire parmi trois maquettes (l'interface précédente ressemblait trop à Google Maps). Accueil : panneau sombre en bas (« Où on va ? », raccourcis Maison/Travail, cinq envies, recherche), plus de barre en haut ; accent citron ; titres en Space Grotesk ; fenêtres qui montent du bas ; « lignes ici » en haut à gauche. Les raccourcis affichent la distance à vol d'oiseau, pas une durée : calculer la durée enverrait la position au serveur d'itinéraire sans action de l'utilisateur. Styles dans le bloc « Style A » à la fin de `src/app/style.css`. 148 tests + 29 parcours OK (fournisseurs simulés), pas essayé sur un vrai iPhone. Le partage de position en direct / manhunt a été évoqué puis **écarté par le propriétaire : ne pas le faire**.
- 2027-01-02 — **Organisation revue pour la communication** (retour du propriétaire : « tout est dans des menus de menus ») : recherche en haut (avec Réglages), une rangée d'envies (Domicile, Travail, catégories), quatre onglets (Carte, Rando, Enregistrés, Urgence), plus de menu ; Voiture et Cartes hors ligne dans Enregistrés ; bouton Itinéraire seulement à l'accueil ; bouton 3D retiré (reste dans Type de carte). Icônes Phosphor (MIT) dans `src/icons.ts` et `src/categories.ts`. Règle à garder : **une fonction, un seul chemin**. Une bande sombre en haut apparaît sur les captures pleine page de Playwright, pas sur les captures découpées : à vérifier sur un vrai iPhone.

- 2027-01-02 : branche `epingles-3d` : lieux enregistrés et repères en épingles en relief (`src/pins.ts`), groupes en épingle numérotée, position en bille avec halo, au-dessus des photos de monuments. 148 tests et 29 parcours OK (fournisseurs simulés).
