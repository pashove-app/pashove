-- PASHOVE — Réglages vitrine (chat, application mobile) et diagnostic paiement.
-- Migration additive uniquement : aucun impact sur les données existantes.

alter table public.stores
  add column if not exists chat_enabled boolean not null default true,
  add column if not exists pwa_enabled boolean not null default false;

comment on column public.stores.chat_enabled is
  'Affiche la bulle de messagerie sur la vitrine.';
comment on column public.stores.pwa_enabled is
  'Autorise l''installation de la boutique comme application mobile (PWA).';

alter table public.payments
  add column if not exists failure_code text,
  add column if not exists failure_message text;

comment on column public.payments.failure_code is
  'Code normalisé du refus PSP (ex. operator_refused, network_unavailable).';
comment on column public.payments.failure_message is
  'Message brut du PSP, affiché dans la console d''administration.';
