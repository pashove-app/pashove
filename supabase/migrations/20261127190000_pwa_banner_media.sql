-- PASHOVE — Apparence de la bannière d'installation PWA et vidéo de fond.
-- Migration additive : colonnes de réglages marchand + type média vidéo.

alter table public.stores
  add column if not exists pwa_banner_style text not null default 'card',
  add column if not exists pwa_banner_color text,
  add column if not exists pwa_banner_media_id uuid
    references public.media_assets(id) on delete set null,
  add column if not exists pwa_banner_video_media_id uuid
    references public.media_assets(id) on delete set null;

alter table public.stores
  drop constraint if exists stores_pwa_banner_style_check;

alter table public.stores
  add constraint stores_pwa_banner_style_check
  check (pwa_banner_style in ('topbar', 'card', 'overlay'));

comment on column public.stores.pwa_banner_style is
  'Style de la bannière d''installation : topbar, card ou overlay.';
comment on column public.stores.pwa_banner_color is
  'Fond personnalisé de la bannière. Vide = couleur du thème.';
comment on column public.stores.pwa_banner_media_id is
  'Image de fond de la bannière d''installation.';
comment on column public.stores.pwa_banner_video_media_id is
  'Vidéo de fond en boucle de la bannière d''installation.';

-- Types de médias : la vidéo PWA rejoint les images publiques. On aligne
-- aussi chat_attachment, qui manquait au contrainte historique.
alter table public.media_assets
  drop constraint if exists media_assets_kind_check;

alter table public.media_assets
  add constraint media_assets_kind_check
  check (
    kind = any (
      array[
        'logo',
        'banner',
        'product',
        'digital_file',
        'kyc_document',
        'chat_attachment',
        'pwa_video'
      ]
    )
  );
