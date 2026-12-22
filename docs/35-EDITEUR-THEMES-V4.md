# PASHOVE — Éditeur de thèmes V4 « Studio »

> 21 décembre 2026 — nouvelle génération de l’éditeur de thèmes, inspirée des
> éditeurs professionnels (Shopify Theme Editor / Theme Settings / Code Editor).
>
> **Règle de migration** : le nouvel éditeur est construit **à côté** de
> l’ancien (`/app/themes/[id]/editor`). L’ancien n’est supprimé qu’après
> validation complète des 52 points du cahier des charges.

## Architecture

```
THÈME (document JSON publié/brouillon)
  ├─ theme settings (schémas de couleurs, typo, mise en page, CSS…)
  ├─ header[]  (sections globales)
  ├─ footer[]  (sections globales)
  └─ templates[]  (modèles de pages)
       └─ sections[]  (schéma → champs + blocs autorisés)
            └─ blocks[]  (schéma → champs)
```

Le **document JSON** reste l’unique source de vérité. Le serveur le valide via
`normalizeDocument` avant de l’enregistrer (RPC `theme_save_draft`), puis la
publication copie le brouillon vers le document public. La vitrine ne lit que
le document publié.

### Moteur V4 (`src/lib/theme-studio/`)

| Module | Rôle |
| --- | --- |
| `selection.ts` | Sélection (section / bloc / modèle), localisation dans le document |
| `mutations.ts` | Opérations pures : ajouter, déplacer, dupliquer, supprimer, masquer, renommer, copier/coller, blocs entre sections compatibles, modèles, schémas de couleurs |
| `history.ts` | Pile annuler/rétablir avec fusion des frappes clavier (coalescence) |
| `conditions.ts` | Champs conditionnels (`visibleIf`) |
| `sources.ts` | Sources dynamiques : attributs produit/collection/page/article/boutique + méta-champs |
| `theme-check.ts` | Contrôle qualité du thème (erreurs/avertissements) |
| `ai.ts` | Clients des actions IA (texte, bloc, section, suggestions) |

### Interface V4 (`src/components/theme-studio/`)

- **Barre supérieure** : retour, nom du thème + statut (Brouillon / En ligne),
  menu du thème (renommer, dupliquer, historique, réinitialiser, raccourcis),
  marché (recherche), sélecteur de page (recherche, catégories, modèles,
  ressources réelles), inspecteur, ordinateur/tablette/mobile, annuler,
  rétablir, aperçu, enregistrer, publier.
- **Rail latéral** : Structure, Paramètres du thème, Applications intégrées,
  Code, PASHOVE AI.
- **Panneau latéral** : arborescence En-tête / Modèle / Pied de page, blocs
  imbriqués visuellement, menus d’actions, glisser-déposer souris + tactile,
  ajout de section (bibliothèque avec recherche et catégories), ajout de bloc
  (filtré par compatibilité).
- **Panneau de réglages** : moteur piloté par schéma (tous les types de champs,
  champs conditionnels, sources dynamiques, sélecteurs de ressources).
- **Aperçu** : rendu réel (même moteur que la vitrine), sélection directe,
  inspecteur, cadre d’appareil, marchés, ressources réelles.
- **Téléphone** : aperçu plein écran + tiroirs (structure, réglages, pages,
  menu).

## Phases

| Phase | Contenu | Statut |
| --- | --- | --- |
| 1 | Moteur V4 (sélection, mutations, historique, conditions, sources) + tests | ✅ |
| 2 | Coquille de l’éditeur : barre supérieure, rail, panneau latéral, aperçu live, annuler/rétablir, enregistrer/publier, raccourcis | ✅ |
| 3 | Structure : sections/blocs, menus, glisser-déposer, copier/coller, bibliothèque, limites | ✅ |
| 4 | Réglages : moteur de champs par schéma, champs conditionnels, sources dynamiques, ressources | ✅ |
| 5 | Paramètres du thème : schémas de couleurs, typographie, mise en page, animations, éléments visuels, réseaux, recherche, devise, panier, CSS, styles, traductions | ✅ |
| 6 | Pages & modèles : sélecteur de pages avec recherche, création/renommage/suppression de modèles, affectation aux ressources, aperçu d’une ressource réelle, marchés | ✅ |
| 7 | Applications : app embeds (activation) et app blocks | ✅ |
| 8 | Inspecteur visuel : survol, sélection, insertion de section, navigation parent/enfant, synchronisation structure ↔ aperçu | ✅ |
| 9 | IA PASHOVE : génération de texte, de bloc, de section, suggestions de design (DeepSeek, clé serveur) | ✅ |
| 10 | Code : JSON du thème, CSS personnalisé, contrôle qualité, export | ✅ |
| 11 | Nettoyage : suppression de l’ancien éditeur et de ses composants | ⏳ après validation |

> Mise à jour 21/12 : les points 1 à 10 sont complétés par l’étape 2 ci-dessous
> (blocs imbriqués, marchés, édition des ressources, fichiers du thème, IA
> « modifier »).

### Détail de ce qui est livré

- **Coquille** : barre supérieure complète (menu du thème, marché avec recherche,
  sélecteur de pages avec recherche/catégories/ressources, inspecteur, appareils,
  annuler/rétablir, aperçu, enregistrer, publier), rail latéral (Structure,
  Paramètres du thème, Applications, Code, PASHOVE AI), panneau latéral
  repliable, aperçu réel, tiroirs mobiles (Modifier / Page / Terminé, menu ⋮).
- **Structure** : groupes En-tête / Modèle / Pied de page, chevrons, menus
  d’actions complets (renommer, monter, descendre, dupliquer, copier, coller,
  masquer/afficher, réinitialiser, supprimer), glisser-déposer pointeur (souris
  et tactile) dans la structure avec indicateur de dépôt, blocs déplaçables
  entre sections compatibles, limites 25 sections / 8 en-tête et pied / 1 250
  blocs / limites par section, bibliothèque de sections avec recherche,
  catégories et onglet Applications, bibliothèque de blocs filtrée par
  compatibilité.
- **Réglages** : moteur piloté par schéma, tous les types de champs du cahier
  des charges (text, textarea, number, checkbox/toggle, radio, range, select,
  color, color_background, color_scheme, font_picker, image, video, video_url,
  richtext, inline_richtext, text_alignment, product, collection, page, article,
  html/liquid/css, url, icon, heading, info/paragraph), champs conditionnels
  `visibleIf` (hauteur personnalisée, dégradé, opacité, bordure, ombre,
  animations, délai du pop-up), sélecteur de sources dynamiques (attributs
  produit/collection/page/article/boutique + méta-champs + création de
  méta-champ), valeurs de repli.
- **Paramètres du thème** : logo/favicon, schémas de couleurs (jusqu’à 21,
  aperçu « Aa », édition, duplication, suppression avec remplacement des
  références), typographie, mise en page, animations, éléments visuels,
  réseaux sociaux, recherche, devise, panier, CSS personnalisé, styles
  prédéfinis, contenu du thème par défaut.
- **Pages et modèles** : sélecteur de pages à deux niveaux, création (nom, type,
  base), renommage, duplication, suppression (garde au moins un modèle par
  type), affectation/retrait sur produits, collections, pages et articles,
  aperçu avec une ressource réelle (produit, collection, page, article) et
  contexte réel (prix, images, méta-champs).
- **Marchés** : sélecteur avec recherche, aperçu en devise/pays/moyens de
  paiement du marché (taux réservés à l’aperçu).
- **Applications** : activation/désactivation des app embeds, ajout d’un embed,
  ajout d’un app block à la page courante.
- **Inspecteur** : sélection directe section/bloc, contour de sélection, badge
  nommé, add section « + » entre sections, synchronisation structure ↔ aperçu,
  parent/enfant (bloc → section), liens neutralisés quand l’inspecteur est
  désactivé.
- **Historique** : annuler/rétablir avec fusion des frappes, raccourcis
  clavier, historique des versions avec restauration, sauvegarde automatique
  toutes les 30 s, garde-fou avant fermeture, enregistrer = version, publier
  avec confirmation.
- **PASHOVE AI** : génération de texte sur le champ sélectionné, génération de
  blocs compatibles avec la section, génération de section compatible avec le
  modèle, suggestions de design ; validation serveur stricte (types autorisés,
  champs du schéma uniquement) ; message explicite si la clé `DEEPSEEK_API_KEY`
  est absente. Rien n’est appliqué sans validation.
- **Code** : document JSON éditable avec validation avant application, CSS
  global, contrôle qualité du thème (erreurs/avertissements/infos cliquables),
  export JSON.

## Étape 2 — fonctionnalités avancées (21/12/2026)

- **Blocs imbriqués** : nouveau bloc `group` (jusqu’à 8 niveaux, 8 enfants par
  groupe) et nouveaux blocs primitifs `heading`, `text`, `button`, `image` ;
  nouvelle section « Blocs libres » (`blocks`). Normalisation récursive bornée
  (profondeur 8, 1 250 blocs par modèle, 40 par section), arborescence
  imbriquée dans la structure avec chevrons, ajout d’enfants, menus et
  glisser-déposer (dépôt dans un groupe ou entre frères), liste des contenus
  dans le panneau de réglages du groupe, rendu récursif dans l’aperçu et la
  vitrine. Tests moteur + rendu SSR dédiés.
- **Personnalisations par marché** : le marché sélectionné pilote la création
  de sections (« Ajouter une section pour le Ghana »), les sections sont
  filtrées par marché dans la structure, l’aperçu et la **vitrine** (le marché
  de la vitrine est déduit du pays de la boutique, sinon International). Les
  sections communes restent visibles partout ; chaque section marché porte un
  badge dans la structure.
- **Édition des ressources dans l’éditeur** : crayon sur chaque produit,
  collection, page et article dans le sélecteur de pages ; l’édition
  (nom, description, prix, prix barré, stock, statut, étiquettes / titre,
  contenu Markdown, extrait) passe par
  `/api/themes/[id]/resources/[type]/[resourceId]`, s’applique à la vraie
  ressource et rafraîchit l’aperçu.
- **Code Editor avancé** : onglet **Fichiers** (table `theme_assets`) avec
  création, édition, suppression et types CSS / JS / HTML / Liquid / JSON /
  texte ; API `/api/themes/[id]/assets`. Le rendu Liquid n’est toujours pas
  exécuté côté vitrine (choix de sécurité).
- **IA** : nouvelle action serveur `modify` (modification d’une section par
  instruction libre, validation stricte des champs et types), bouton
  « Adapter cette section pour mobile » (instruction guidée), bouton
  « Réinitialiser » sur les propositions.

## Reste à faire avant de supprimer l’ancien éditeur

1. **Validation manuelle / E2E** avec un compte de test sur le parcours Studio
   (les tests E2E sont réécrits mais n’ont pas pu être exécutés ici faute de
   compte de test).
2. **Suppression de l’ancien éditeur** : `src/components/theme-editor`,
   route `/app/themes/[id]/editor`, `src/components/theme/theme-editor.tsx` et
   tests associés, une fois la validation faite.
3. **Mise à jour de sécurité Next.js 16.4.2** recommandée par le CLI (non
   exécutée : commande externe refusée par la politique d’exécution).
