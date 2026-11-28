# PASHOVE — PWA, bannières et navigation mobile (28 novembre 2026)

> Correctifs du lot : installation PWA réelle, logo de boutique, sous-domaine
> demo, sélecteur média, bannière de vitrine, trois styles de bannière
> d’installation et barre de navigation mobile.

---

## 1. Installation PWA

### Causes corrigées

1. `start_url` sortait du scope (`/fr/store/demo?source=pwa` hors de
   `/fr/store/demo/`). Il est désormais `…/?source=pwa`, dans le scope.
2. Sur un domaine marqué, les icônes pointaient vers `pashove.com` (cross-origin).
   Elles sont maintenant servies à la racine du domaine (`/icon-192.png`,
   `/icon-512.png`, `/icon-maskable-512.png`, `/apple-touch-icon.png`) et
   réécrites par le proxy vers la route interne de la boutique.
3. L’icône ignorait le logo du marchand. Elle compose désormais le logo réel
   (normalisé en PNG par `sharp` : WebP, AVIF, JPEG, PNG), avec les initiales
   en repli.

### Vérifications production

| Contrôle | Résultat |
|---|---|
| `https://demo.pashove.com/` | 200 — vitrine Pashove Démo |
| `https://black-shop.pashove.com/` | 200 |
| Manifeste marqué | 200, `start_url: "/?source=pwa"`, `scope: "/"` |
| Icônes 192/512 | 200, PNG |
| `Page.getInstallabilityErrors` (Chrome) | `[]` |
| Service worker | actif, scope `https://black-shop.pashove.com/` |
| `/fr/store/black-shop/wishlist` | 200 |

### Sous-domaine demo

`demo` était dans `RESERVED_SUBDOMAINS`, donc `demo.pashove.com` était classé
comme plateforme. Il a été retiré : le sous-domaine résout maintenant la
boutique `demo`. Le domaine générique `*.pashove.com` était déjà configuré
sur Vercel.

---

## 2. Styles de bannière d’installation

Réglages : **Paramètres → Boutique → Bannière d’installation**.

- **Barre haute** : logo, nom, texte, bouton, fermeture.
- **Carte basse** : carte flottante au-dessus de la barre mobile.
- **Plein écran** : fond plein écran, voile sombre, carte de commande.

Fond :

- couleur unie (ou couleur du thème si vide) ;
- image de fond (5 Mo) ;
- vidéo MP4/WebM en boucle (20 Mo), prioritaire sur l’image.

Nouvelles colonnes : `pwa_banner_style`, `pwa_banner_color`,
`pwa_banner_media_id`, `pwa_banner_video_media_id`.
Nouveau type média public : `pwa_video`.

---

## 3. Barre de navigation mobile

Cinq destinations : Accueil, Recherche, Panier (ouverture du tiroir + badge),
Compte, Favoris (badge). La barre prend les couleurs de la palette publiée,
s’étend sur l’onglet actif, est masquée sur ordinateur et sur le checkout.

Activation : **Éditeur → Thème → Mise en page → Barre de navigation mobile**
(`mobileTabBar` dans le document de thème, actif par défaut). Elle apparaît
aussi dans l’aperçu mobile de l’éditeur.

La page `/store/{slug}/wishlist` a été ajoutée ; les favoris restent stockés
dans le navigateur, par boutique.

---

## 4. Médias

- Nouveau `MediaPicker` dans l’éditeur : bibliothèque de la boutique + envoi
  direct, aperçu, remplacement, suppression. Plus aucun champ URL pour les
  images et vidéos.
- Les photos HEIC/HEIF des iPhone sont converties avant l’envoi (JPEG/WebP),
  les images sont redimensionnées à 2400 px maximum.
- L’envoi direct vers R2 via URL présignée a été vérifié depuis l’origine
  `pashove.com` (CORS OK).
- La bannière enregistrée dans **Paramètres → Boutique** est désormais
  prioritaire dans le `hero` et la `image-banner` des thèmes publiés.

---

## 5. Migration

`supabase/migrations/20261127190000_pwa_banner_media.sql`

```sql
alter table public.stores
  add column if not exists pwa_banner_style text not null default 'card',
  add column if not exists pwa_banner_color text,
  add column if not exists pwa_banner_media_id uuid
    references public.media_assets(id) on delete set null,
  add column if not exists pwa_banner_video_media_id uuid
    references public.media_assets(id) on delete set null;

alter table public.media_assets
  add constraint media_assets_kind_check check (
    kind = any (array['logo','banner','product','digital_file',
      'kyc_document','chat_attachment','pwa_video'])
  );
```

Appliquée en production le 28/11/2026 (version `20261127190000`,
nom `pwa_banner_media`).

---

## 6. Vérifications

- TypeScript : aucune erreur.
- ESLint : 0 erreur.
- Jest : 31/31 (dont hôtes et barre mobile).
- Node : 24/24.
- Build Next.js compilé ; déploiement Vercel READY.
- Rapport illustré : `docs/rapports/2026-11-28-pwa-medias-navigation.html`.
