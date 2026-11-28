import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { MotionConfig } from "motion/react";
import { BrandedLinks } from "@/components/storefront/branded-links";
import { CartProvider } from "@/components/storefront/cart-provider";
import { WishlistProvider } from "@/components/storefront/wishlist-provider";
import { activePalette } from "@/components/theme-renderer/style";
import { LOCALE_META, isLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { normalizeHost } from "@/lib/domains/hosts";
import { readCart } from "@/lib/storefront/cart";
import { loadStorefront } from "@/lib/storefront/queries";
import { getPublicThemeDocument } from "@/lib/theme-editor/queries";

function platformOrigin(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "https://pashove.com").replace(/\/+$/, "");
}

/**
 * Sur un domaine marqué, les URLs canoniques et les images Open Graph doivent
 * pointer vers ce domaine, pas vers pashove.com. Si la boutique a activé son
 * application mobile, on déclare aussi son manifeste et son icône iOS.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale: raw, slug } = await params;
  const locale = isLocale(raw) ? raw : "fr";
  const requestHeaders = await headers();
  const branded = requestHeaders.get("x-pashove-branded") === "1";

  const metadata: Metadata = {};
  if (branded) {
    const host = normalizeHost(requestHeaders.get("host"));
    if (host) metadata.metadataBase = new URL(`https://${host}`);
  }

  const { status, store } = await loadStorefront(slug);
  if (status !== "active" || !store || !store.pwa_enabled) return metadata;

  const manifest = branded
    ? "/manifest.webmanifest"
    : `/${locale}/store/${store.slug}/manifest.webmanifest`;

  return {
    ...metadata,
    manifest,
    applicationName: store.name,
    appleWebApp: {
      capable: true,
      title: store.name,
      statusBarStyle: "default",
    },
    icons: {
      apple: branded
        ? "/apple-touch-icon.png"
        : `${platformOrigin()}/${locale}/store/${store.slug}/icon/180`,
    },
  };
}

/** Couleur de la barre système : le fond réel du thème publié. */
export async function generateViewport({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Viewport> {
  const { slug } = await params;
  const document = await getPublicThemeDocument(slug);
  const palette = document ? activePalette(document.document.settings) : null;

  return {
    themeColor: palette?.background ?? "#FFFFFF",
  };
}

/**
 * Enveloppe client commune à toutes les pages d'une boutique : le panier,
 * son tiroir et le compteur de l'en-tête restent montés entre les pages.
 */
export default async function StoreLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: raw, slug } = await params;

  if (!isLocale(raw)) return children;

  const { status, store } = await loadStorefront(slug);
  const [t, storedCart] = await Promise.all([
    getDictionary(raw),
    status === "active"
      ? readCart(LOCALE_META[raw].tag)
      : Promise.resolve(null),
  ]);

  // Un panier d'une autre boutique ne doit jamais s'afficher ici.
  const cart =
    storedCart && store && storedCart.storeId === store.id
      ? storedCart
      : null;

  const mediaBase = (process.env.R2_PUBLIC_URL ?? "").replace(/\/+$/, "");
  const branded = (await headers()).get("x-pashove-branded") === "1";

  return (
    <MotionConfig reducedMotion="user">
      {branded ? <BrandedLinks locale={raw} slug={slug} /> : null}
      <WishlistProvider storeId={store?.id ?? slug}>
        <CartProvider
          slug={slug}
          locale={raw}
          initialCart={cart}
          mediaBase={mediaBase}
          localeTag={LOCALE_META[raw].tag}
          labels={t.storefront}
        >
          {children}
        </CartProvider>
      </WishlistProvider>
    </MotionConfig>
  );
}
