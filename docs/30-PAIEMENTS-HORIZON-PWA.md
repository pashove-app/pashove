# PASHOVE — Paiements, thème Horizon, PWA et chat (27 novembre 2026)

> Lot « mission critique » : diagnostic paiements, conversion du thème Shopify
> Horizon, application mobile par boutique et interrupteur de chat.

---

## 1. Paiements — ce qui a été vérifié et corrigé

### Clés et passerelle

| Contrôle | Résultat |
|---|---|
| `SASPAY_API_KEY` (live) | présente, longueur 51, préfixe `sk_live_` |
| `GET /merchant-balances/` | **200**, 27 portefeuilles, 10 en XOF/XAF (BJ, CI, SN, ML, BF, TG, NE, CM, GA, CG) |
| `GET /networks/` | **200**, 90 réseaux |
| `GET /pricing/my-rates/` | **200**, 65 grilles payin, dont 30 en XOF/XAF |
| `SASPAY_WEBHOOK_SECRET` | présente |
| Webhook déclaré | `https://pashove.com/api/payments/webhook/saspay` (LIVE, actif) |

La clé est valide et l'API répond. Le problème n'est ni une clé expirée ni un
chemin d'API erroné.

### Cause exacte des échecs (relevée chez SasPay)

27 transactions, **0 succès**. Les trois dernières (27/11/2026, abonnement
Black Shop) échouent en moins d'une seconde :

- tentative 1 : `Refusé par l'opérateur.` (FAILED)
- tentative 2 : `Ce réseau n'est pas disponible pour ce compte.` (SKIPPED)
- tentative 3 : `Ce réseau n'est pas disponible pour ce compte.` (SKIPPED)

Historique : du 12 au 14 novembre, SasPay acceptait encore le routage (une
tentative `SUCCESS`, c'est-à-dire un push envoyé au téléphone), puis la
transaction restait `PENDING` faute de validation client. À partir du
18 novembre, **plus aucune tentative n'aboutit** : l'opérateur refuse et le
compte marchand n'a plus de route disponible.

Conclusion : le blocage est **côté compte SasPay / routage opérateur** pour le
marchand `5603334c-1cd1-4b5d-bb51-2ee192a8ea46` (Pashove), pas dans le code
Pashove. Les réseaux ML (Orange, Moov, Mobi Cash) sont annoncés
`payin.available = true` dans les tarifs, mais le compte n'a pas de passerelle
active pour les exécuter.

### Correctifs livrés côté Pashove

1. **Motif réel remonté au client** : refus opérateur, réseau indisponible,
   solde insuffisant, numéro invalide, OTP, conflit, timeout, devise. Fini le
   « Le paiement n'a pas abouti » sans explication.
2. **Raison conservée en base** : `payments.failure_code` et
   `payments.failure_message` (migration `20261127120000`).
3. **Carte « Santé SasPay »** dans `/platform-admin/payment-providers` :
   transactions récentes, motif de la dernière tentative, compteurs
   réussis/échoués/en attente, réseaux XOF/XAF, portefeuilles.
4. **Navigation de secours** : les erreurs de routage et de compte sont
   désormais distinguées pour l'assistance.

### Action externe restante

À envoyer au support SasPay :

> Le compte marchand `5603334c-1cd1-4b5d-bb51-2ee192a8ea46` reçoit
> `Refusé par l'opérateur` puis `Ce réseau n'est pas disponible pour ce compte`
> sur Orange Money Mali, Moov Mali et Mobi Cash Mali. Les tarifs
> `/pricing/my-rates/` annoncent pourtant `payin.available = true`.
> Merci de vérifier l'activation des passerelles payin pour ce compte au Mali
> et le float/gateway associé.

---

## 2. Thème par défaut Pashove Horizon

Le thème Shopify **Horizon** a été traduit dans le modèle natif Pashove
(sections JSON, blocs, réglages) et adapté aux couleurs Pashove.

| Élément Horizon | Section Pashove |
|---|---|
| `hero` (deux médias, texte et bouton superposés) | **`hero`** (nouvelle) |
| `marquee` | **`marquee`** (nouveau) |
| `divider` | **`divider`** (nouveau) |
| `product-list` | `featured-collection` / `product-grid` |
| `media-with-content` | `image-with-text` |
| `collection-list` / `collection-links` | `collection-list` |
| `featured-product` | `featured-product` |
| `featured-blog-posts` | `blog-grid` |
| `layered-slideshow` / `carousel` | `slideshow` |
| `header` / `header-announcements` | `announcement-bar` + `header` |
| `footer` / `footer-utilities` | `footer-*` |

Caractéristiques du preset :

- palette **Pashove** : fond blanc `#FFFFFF`, texte `#0B1220`, bleu `#2F5CFF` ;
- typographie **Inter**, titres 56 px, corps 15 px ;
- rayons discrets (cartes 6 px, médias 10 px), boutons arrondis ;
- accueil : hero éditorial, ruban défilant, nouveautés (4 colonnes / 2 mobile),
  image + texte, arguments, avis, newsletter ;
- visuels éditoriaux embarqués dans `public/home/horizon-*.jpg` (aucune
  dépendance externe).

**Publication automatique** : `seedDefaultTheme()` crée et publie le thème dès
qu'une boutique est créée (onboarding ou boutique supplémentaire). Une boutique
neuve n'attend plus l'ouverture de l'éditeur.

L'éditeur expose les nouvelles sections dans sa bibliothèque et dans la
structure, avec aperçu mobile/desktop identique au rendu public.

---

## 3. Application mobile (PWA) par boutique

Réglage : **Paramètres → Boutique → Expérience client → Activer l'application
mobile** (`stores.pwa_enabled`).

Quand l'option est active :

- `/{locale}/store/{slug}/manifest.webmanifest` — nom, description, couleur du
  thème publié, `display: standalone`, `start_url` et `scope` de la boutique ;
- `/{locale}/store/{slug}/icon/192|512` — icône PNG générée avec les initiales
  et la couleur de la marque (`next/og`), variante maskable ;
- `/{locale}/store/{slug}/sw.js` — service worker limité à la boutique, cache
  des pages vitrine, exclusion du panier, du checkout et du compte ;
- bannière « Installer {boutique} » : `beforeinstallprompt` sur Android/Chrome,
  consigne « Partager → Sur l'écran d'accueil » sur iOS, refus mémorisé 30 jours ;
- métadonnées iOS (`appleWebApp`) et `themeColor` issus du thème.

Sur un domaine marqué (`slug.pashove.com` ou domaine personnalisé), le proxy
sert `/manifest.webmanifest` et `/sw.js` à la racine pour que l'application
installée reste dans le périmètre du domaine. Sur `pashove.com`, les mêmes
fichiers vivent sous `/{locale}/store/{slug}/`.

Les données sont identiques : produits, commandes et clients viennent de la
même base ; seule la présentation passe en plein écran.

---

## 4. Chat avec les clients

Réglage : **Paramètres → Boutique → Expérience client → Chat avec les
clients** (`stores.chat_enabled`, actif par défaut).

Désactivé, la bulle `StorefrontChat` n'est plus montée sur aucune page de la
vitrine. Les conversations existantes restent dans l'espace marchand.

---

## 5. Migration

`supabase/migrations/20261127120000_store_chat_pwa_payment_diag.sql`

```sql
alter table public.stores
  add column if not exists chat_enabled boolean not null default true,
  add column if not exists pwa_enabled boolean not null default false;

alter table public.payments
  add column if not exists failure_code text,
  add column if not exists failure_message text;
```

Appliquée en production le 27/11/2026 (version
`20261127120000`, nom `store_chat_pwa_payment_diag`).
