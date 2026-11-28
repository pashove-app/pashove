"use client";

import Link from "next/link";
import { ProductGrid } from "@/components/storefront/product-grid";
import { useWishlist } from "@/components/storefront/wishlist-provider";
import { Icon, icons } from "@/components/ui/primitives";
import { path } from "@/components/ui/types";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import type { StoreProduct } from "@/lib/storefront/products";

/**
 * Favoris du visiteur.
 *
 * Les identifiants vivent dans le navigateur ; le catalogue complet est rendu
 * par le serveur, puis filtré côté client. Aucun produit d'une autre boutique
 * ne peut apparaître.
 */
export function WishlistGrid({
  t,
  locale,
  slug,
  products,
  currency,
  localeTag,
}: {
  t: Dictionary;
  locale: Locale;
  slug: string;
  products: StoreProduct[];
  currency: string;
  localeTag: string;
}) {
  const { ids } = useWishlist();
  const selected = products.filter((product) => ids.includes(product.id));

  if (selected.length === 0) {
    return (
      <div className="mt-8 rounded-3xl border border-dashed border-border bg-surface/60 px-6 py-16 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-surface text-faint">
          <Icon path={icons.heart} className="h-6 w-6" strokeWidth={1.7} />
        </span>
        <p className="mt-4 text-[1rem] font-medium text-fg">
          {t.storefront.wishlistEmptyTitle}
        </p>
        <p className="mx-auto mt-1.5 max-w-sm text-[0.8125rem] leading-relaxed text-muted">
          {t.storefront.wishlistEmptyText}
        </p>
        <Link
          href={path(locale, `/store/${slug}/categories`)}
          className="mt-5 inline-flex h-10 items-center rounded-full bg-brand-500 px-5 text-[0.8125rem] font-semibold text-white"
        >
          {t.storefront.wishlistCta}
        </Link>
      </div>
    );
  }

  return (
    <ProductGrid
      t={t}
      locale={locale}
      slug={slug}
      products={selected}
      currency={currency}
      localeTag={localeTag}
      hideHeader
      className="mt-8"
    />
  );
}
