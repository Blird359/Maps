# Librairie d'interface

Tous les composants visibles de Plans libre viennent d'ici. Un écran (`src/ui/*.ts`) choisit un
composant et une variante ; il ne construit pas ses propres boutons ou listes et ne redéfinit pas
leur style.

```ts
import { actions, button, header, note, row } from './kit';
```

| Fichier | Rôle |
| --- | --- |
| `tokens.css` | Couleurs (clair, sombre, accents), espaces, arrondis, tailles de texte, cible tactile |
| `components.css` | Style des composants |
| `*.ts` | Fonctions qui construisent les éléments, exportées par `index.ts` |

Le catalogue (`npm run dev`, puis `/kit.html`) montre chaque composant en clair et en sombre.

## Composants

### Texte (`text.ts`)
| Fonction | Usage |
| --- | --- |
| `note(texte, { live, tone, strong })` | Explication ou état. `live` l'annonce aux lecteurs d'écran |
| `noteWith(...parties)` | Note contenant un lien |
| `paragraph(texte)` | Texte courant |
| `caption(texte, tone)` | Petit texte dans une ligne |
| `heading(texte)` | Titre d'une partie |
| `plural(n, un, plusieurs?)` | Accord : « 1 lieu », « 3 lieux » |

`tone` : `ok`, `warn` ou `danger`. La couleur ne doit jamais être la seule information.

### Actions (`button.ts`)
| Fonction | Usage |
| --- | --- |
| `button(libellé, action, options)` | Bouton |
| `linkButton(libellé, href, options)` | Lien qui a l'air d'un bouton (appel, SMS, site) |
| `fileButton(libellé, fichiers, options)` | Choisir un fichier ou prendre une photo |
| `iconButton(icône, description, action)` | Bouton sans texte |
| `actions([...boutons], { scroll })` | Boutons côte à côte, à largeur partagée |
| `chip(libellé, action, { pressed, lead })` | Filtre ou raccourci |
| `chips([...puces], { scroll, solid, floating })` | Groupe de puces |

Options d'un bouton : `variant` (`primary`, `secondary` par défaut, `danger`), `block`, `floating`
(posé sur la carte), `compact`, `icon`, `aria`, `disabled`.

### Listes (`list.ts`)
`row(début, titre, sousTitre, action, ...fin)`, `linkRow`, `infoRow`, `resultRow`, `step`.
Le début est le nom d'une icône ou un élément (`badge`, pastille de catégorie).

### Champs (`form.ts`)
`toggle`, `switchInput`, `segmented`, `textField`.

### Structure (`layout.ts`, `dialog.ts`)
`header(titre, { onClose, onBack, below })`, `title`, `tabs`, `dialog(titre, ...contenu)`.

### Données (`data.ts`)
`facts`, `metrics`, `badge`, `tileGrid`.

## Règles

1. **Une seule action principale** (`primary`) par panneau. Seule, elle prend `block`.
2. Les actions secondaires vont dans `actions()`. Une liste de choix ou de commandes avec des
   libellés longs est faite de `row()`, pas de boutons.
3. `danger` pour ce qui arrête ou efface.
4. Toute cible tactile fait au moins 44 px (`--touch`).
5. Couleurs, espaces et arrondis viennent des jetons. Exception : une couleur qui vient des données
   (ligne de bus, catégorie), passée à `badge()`.
6. Aucun `innerHTML` avec une donnée externe : tout texte passe par `textContent`.

## Ce qui reste propre à un écran

Les objets posés sur la carte (repères, étiquette d'un autre itinéraire, voiture), la recherche et
les onglets du bas, les champs départ et arrivée, la barre de guidage, les vignettes de fond de
carte. Leur style est dans `../../style.css`.

## Ajouter un composant

1. L'écrire dans le fichier de sa famille et son style dans `components.css`.
2. L'ajouter au catalogue (`catalogue.ts`) et à ce document.
3. Le tester dans `tests/kit.test.ts`. Ce test échoue aussi si un écran écrit à la main une classe
   réservée à la librairie.
