import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Container } from "@/components/storefront/container";
import { StorefrontClosed } from "@/components/storefront/storefront-closed";
import { StorefrontHeader } from "@/components/storefront/storefront-header";
import { StorefrontShell } from "@/components/storefront/storefront-shell";
import { WishlistGrid } from "@/components/storefront/wishlist-grid";
import { BackLink } from "@/components/ui/back-link";
import { path } from "@/components/ui/types";
import { LOCALE_META, isLocale, resolveLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/get-dictionary";
import { listStoreProducts } from "@/lib/storefront/products";
import { loadStorefront } from "@/lib/storefront/queries";

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale: raw, slug } = await params;
  if (!isLocale(raw)) return {};
  const locale = resolveLocale(raw);
  const { store } = await loadStorefront(slug);
  if (!store) return {};
  const t = await getDictionary(locale);

  return {
    title: `${t.storefront.wishlistTitle} · ${store.name}`,
    robots: { index: false, follow: false },
  };
}

export default async function WishlistPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale: raw, slug } = await params;
  if (!isLocale(raw)) notFound();
  const locale = resolveLocale(raw);

  const { status, store } = await loadStorefront(slug);
  if (status === "missing") notFound();
  const t = await getDictionary(locale);
  if (status === "suspended") return <StorefrontClosed t={t} />;
  if (!store) notFound();

  const products = await listStoreProducts(store.id);

  return (
    <StorefrontShell store={store} locale={locale} t={t}>
      <StorefrontHeader store={store} locale={locale} t={t} />
      <main>
        <Container className="py-10 sm:py-14">
          <BackLink href={path(locale, `/store/${slug}`)} label={t.storefront.navHome} />
          <div className="mt-5 max-w-2xl">
            <h1 className="text-[1.875rem] font-medium tracking-[-0.035em] text-fg sm:text-[2.5rem]">
              {t.storefront.wishlistTitle}
            </h1>
          </div>
          <WishlistGrid
            t={t}
            locale={locale}
            slug={slug}
            products={products}
            currency={store.currency}
            localeTag={LOCALE_META[locale].tag}
          />
        </Container>
      </main>
    </StorefrontShell>
  );
}
