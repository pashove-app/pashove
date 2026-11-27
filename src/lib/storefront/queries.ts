import { cache } from "react";
import { createPublicClient, isPublicSupabaseConfigured } from "@/lib/supabase/public";

/** Ce que la vitrine a le droit de montrer d'une boutique. */
export type PublicStore = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  hero_title: string | null;
  hero_subtitle: string | null;
  logo: { object_key: string } | null;
  banner: { object_key: string } | null;
  contact_email: string | null;
  contact_phone: string | null;
  country: string;
  currency: string;
  category: string | null;
  shipping_flat_amount: number;
  cod_enabled: boolean;
  gift_enabled: boolean;
  delivery_mode: "self" | "pashove";
  chat_enabled: boolean;
  pwa_enabled: boolean;
};

export type StorefrontStatus = "active" | "suspended" | "missing";

const COLUMNS = [
  "id, name, slug, description, hero_title, hero_subtitle",
  "logo:media_assets!logo_media_id(object_key)",
  "banner:media_assets!banner_media_id(object_key)",
  "contact_email, contact_phone, country, currency, category",
  "shipping_flat_amount, cod_enabled, gift_enabled, delivery_mode",
  "chat_enabled, pwa_enabled",
].join(", ");

/** Normalise un segment d'URL avant de le comparer : les slugs sont minuscules. */
function normalize(slug: string): string {
  return slug.trim().toLowerCase();
}

async function readStatus(slug: string): Promise<StorefrontStatus> {
  const supabase = createPublicClient();

  const { data, error } = await supabase.rpc("storefront_status", {
    p_slug: normalize(slug),
  });

  if (error) return "missing";
  return (data as StorefrontStatus | null) ?? "missing";
}

async function readStore(slug: string): Promise<PublicStore | null> {
  const supabase = createPublicClient();

  // Aucun filtre sur `status` ici : la politique RLS ne rend que les boutiques
  // ouvertes, et c'est la base qui décide, pas la requête.
  const primary = await supabase
    .from("stores")
    .select(COLUMNS)
    .eq("slug", normalize(slug))
    .maybeSingle();

  let data = primary.data;

  // Déploiement avant la migration : on relit sans les colonnes les plus
  // récentes plutôt que de rendre la vitrine introuvable.
  if (primary.error) {
    const legacy = await supabase
      .from("stores")
      .select(
        COLUMNS.replace(", chat_enabled, pwa_enabled", "").replace(
          ", delivery_mode",
          "",
        ),
      )
      .eq("slug", normalize(slug))
      .maybeSingle();
    data = legacy.data;
  }

  if (!data) return null;

  return {
    ...(data as unknown as PublicStore),
    delivery_mode:
      (data as { delivery_mode?: unknown }).delivery_mode === "pashove"
        ? "pashove"
        : "self",
    chat_enabled: (data as { chat_enabled?: unknown }).chat_enabled !== false,
    pwa_enabled: (data as { pwa_enabled?: unknown }).pwa_enabled === true,
  };
}

/**
 * Charge l'état public d'une vitrine.
 *
 * `cache` déduplique l'appel entre `generateMetadata` et la page, qui sont
 * rendus dans la même passe.
 */
export const loadStorefront = cache(
  async (
    slug: string,
  ): Promise<{ status: StorefrontStatus; store: PublicStore | null }> => {
    if (!isPublicSupabaseConfigured()) {
      return { status: "missing", store: null };
    }

    const status = await readStatus(slug);
    if (status !== "active") return { status, store: null };

    const store = await readStore(slug);
    return store ? { status, store } : { status: "missing", store: null };
  },
);
