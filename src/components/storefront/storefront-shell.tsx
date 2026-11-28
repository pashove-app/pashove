import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Container } from "@/components/storefront/container";
import { StoreMonogram } from "@/components/storefront/store-monogram";
import { path } from "@/components/ui/types";
import { LOCALE_META, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/get-dictionary";
import { formatMoney } from "@/lib/money";
import { publicUrl } from "@/lib/r2/media";
import type { PublicStore } from "@/lib/storefront/queries";
import { AffiliateClickTracker } from "@/components/affiliates/click-tracker";
import { StorefrontChat } from "@/components/messages/chat-widget";
import { StoreInstallPrompt } from "@/components/storefront/install-prompt";
import { MobileTabBar } from "@/components/storefront/mobile-tab-bar";
import { activePalette } from "@/components/theme-renderer/style";
import { getPublicThemeDocument } from "@/lib/theme-editor/queries";
import { getPublicStoreTheme } from "@/lib/theme/queries";
import { isLight } from "@/lib/theme/color";
import { cn } from "@/lib/cn";
import { themeStyle } from "@/lib/theme/style";
import { ThemeScope } from "@/components/theme/theme-scope";
import { POLICY_PAGES, policyUrlSlug, type PolicySlug } from "@/lib/policies/pages";
import { listPublishedPolicySlugs } from "@/lib/policies/queries";

/** Coquille de la vitrine : fond du thème, contenu, pied de page complet. */
export async function StorefrontShell({
  store,
  locale,
  t,
  children,
  hideFooter = false,
}: {
  store: PublicStore;
  locale: Locale;
  t: Dictionary;
  children: ReactNode;
  /** Un thème publié dessine son propre pied de page. */
  hideFooter?: boolean;
}) {
  const [policySlugs, theme, themeDocument] = await Promise.all([
    listPublishedPolicySlugs(store.id),
    getPublicStoreTheme(store.slug),
    getPublicThemeDocument(store.slug),
  ]);

  const style = themeStyle(theme);
  const palette = themeDocument
    ? activePalette(themeDocument.document.settings)
    : null;
  const tabBarEnabled =
    themeDocument?.document.settings.mobileTabBar !== false;
  const barColors = palette
    ? {
        background: palette.background,
        text: palette.text,
        muted: palette.muted,
        accent: palette.buttonBg,
        accentText: palette.buttonText,
        border: palette.border,
      }
    : {
        background: theme.surfaceColor,
        text: theme.foregroundColor,
        muted: theme.foregroundColor,
        accent: theme.accentColor,
        accentText: isLight(theme.accentColor) ? "#071226" : "#FFFFFF",
        border: theme.foregroundColor,
      };

  return (
    <div
      className={cn(
        "flex min-h-dvh flex-col bg-bg",
        tabBarEnabled &&
          "pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-0",
      )}
      style={style}
    >
      <ThemeScope style={style} />
      <AffiliateClickTracker />
      <div className="flex-1">{children}</div>
      {hideFooter ? null : (
        <StorefrontFooter
          store={store}
          locale={locale}
          t={t}
          policySlugs={policySlugs}
        />
      )}
      {store.chat_enabled ? (
        <StorefrontChat
          slug={store.slug}
          locale={locale}
          labels={t.messages}
          localeTag={LOCALE_META[locale].tag}
          lifted={tabBarEnabled}
        />
      ) : null}
      {store.pwa_enabled ? (
        <StoreInstallPrompt
          slug={store.slug}
          locale={locale}
          storeName={store.name}
          style={store.pwa_banner_style}
          backgroundColor={store.pwa_banner_color}
          backgroundImage={
            store.pwa_banner ? publicUrl(store.pwa_banner.object_key) : null
          }
          backgroundVideo={
            store.pwa_banner_video
              ? publicUrl(store.pwa_banner_video.object_key)
              : null
          }
          brandColor={palette?.buttonBg ?? theme.accentColor}
          logoUrl={
            store.logo
              ? publicUrl(store.logo.object_key)
              : themeDocument?.document.settings.logoUrl || null
          }
          raised={tabBarEnabled}
          labels={{
            title: t.storefront.appInstallTitle,
            text: t.storefront.appInstallText,
            button: t.storefront.appInstallButton,
            iosText: t.storefront.appInstallIos,
            androidText: t.storefront.appInstallAndroid,
            close: t.storefront.appInstallClose,
          }}
        />
      ) : null}
      {tabBarEnabled ? (
        <MobileTabBar
          slug={store.slug}
          locale={locale}
          colors={barColors}
          labels={{
            home: t.storefront.tabHome,
            search: t.storefront.tabSearch,
            cart: t.storefront.tabCart,
            account: t.storefront.tabAccount,
            wishlist: t.storefront.tabWishlist,
          }}
        />
      ) : null}
    </div>
  );
}

function StorefrontFooter({
  store,
  locale,
  t,
  policySlugs,
}: {
  store: PublicStore;
  locale: Locale;
  t: Dictionary;
  policySlugs: PolicySlug[];
}) {
  const labels = t.storefront;
  const home = path(locale, `/store/${store.slug}`);
  const price = formatMoney(
    store.shipping_flat_amount,
    store.currency,
    LOCALE_META[locale].tag,
  );

  return (
    <footer id="contact" className="mt-20 border-t border-border bg-surface/50 scroll-mt-24">
      <Container className="py-12 sm:py-16">
        <div
          className={
            policySlugs.length > 0
              ? "grid gap-10 lg:grid-cols-[1.4fr_1fr_1fr_1fr]"
              : "grid gap-10 lg:grid-cols-[1.4fr_1fr_1fr]"
          }
        >
          <div className="max-w-sm">
            <Link href={home} className="flex items-center gap-2.5">
              {store.logo ? (
                <Image
                  src={publicUrl(store.logo.object_key)}
                  alt=""
                  width={40}
                  height={40}
                  className="h-10 w-10 rounded-xl border border-border-soft object-cover"
                />
              ) : (
                <StoreMonogram name={store.name} size="sm" />
              )}
              <span className="truncate text-[1.0625rem] font-medium tracking-[-0.03em] text-fg">
                {store.name}
              </span>
            </Link>

            {store.hero_subtitle || store.description ? (
              <p className="mt-4 line-clamp-3 text-[0.8125rem] leading-relaxed text-subtle">
                {store.hero_subtitle ?? store.description}
              </p>
            ) : null}
          </div>

          <nav>
            <p className="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-faint">
              {labels.footerShop}
            </p>
            <div className="mt-4 flex flex-col gap-2.5">
              <Link href={home} className="text-[0.8125rem] text-subtle transition-colors hover:text-fg">
                {labels.navHome}
              </Link>
              <Link href={`${home}#products`} className="text-[0.8125rem] text-subtle transition-colors hover:text-fg">
                {labels.navNew}
              </Link>
              <Link href={path(locale, `/store/${store.slug}/categories`)} className="text-[0.8125rem] text-subtle transition-colors hover:text-fg">
                {labels.navCategories}
              </Link>
              <Link href={path(locale, `/store/${store.slug}/services`)} className="text-[0.8125rem] text-subtle transition-colors hover:text-fg">
                {labels.navServices}
              </Link>
              <Link href={path(locale, `/store/${store.slug}/cart`)} className="text-[0.8125rem] text-subtle transition-colors hover:text-fg">
                {labels.viewCart}
              </Link>
            </div>
          </nav>

          {policySlugs.length > 0 ? (
            <nav>
              <p className="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-faint">
                {t.policies.footerTitle}
              </p>
              <div className="mt-4 flex flex-col gap-2.5">
                {POLICY_PAGES.filter((page) =>
                  policySlugs.includes(page.slug),
                ).map((page) => (
                  <Link
                    key={page.slug}
                    href={path(
                      locale,
                      `/store/${store.slug}/pages/${policyUrlSlug(page.slug)}`,
                    )}
                    className="text-[0.8125rem] text-subtle transition-colors hover:text-fg"
                  >
                    {t.policies[page.slug]}
                  </Link>
                ))}
              </div>
            </nav>
          ) : null}

          <div>
            <p className="text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-faint">
              {labels.footerHelp}
            </p>
            <div className="mt-4 flex flex-col gap-2.5 text-[0.8125rem] text-subtle">
              <Link href={path(locale, `/store/${store.slug}/order-status`)} className="transition-colors hover:text-fg">
                {labels.navOrderStatus}
              </Link>
              <Link href={path(locale, `/store/${store.slug}/faq`)} className="transition-colors hover:text-fg">
                {labels.navFaq}
              </Link>
              <Link href={path(locale, `/store/${store.slug}/about`)} className="transition-colors hover:text-fg">
                {labels.navAbout}
              </Link>
              <Link href={path(locale, `/store/${store.slug}/blog`)} className="transition-colors hover:text-fg">
                {labels.navBlog}
              </Link>
              {store.contact_email ? (
                <a href={`mailto:${store.contact_email}`} dir="ltr" className="truncate transition-colors hover:text-fg">
                  {store.contact_email}
                </a>
              ) : null}
              {store.contact_phone ? (
                <a href={`tel:${store.contact_phone}`} dir="ltr" className="truncate transition-colors hover:text-fg">
                  {store.contact_phone}
                </a>
              ) : null}
              <p>
                {store.shipping_flat_amount === 0
                  ? labels.freeShipping
                  : `${labels.shipping} : ${price}`}
              </p>
              {store.cod_enabled ? <p>{labels.codInfo}</p> : null}
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-border pt-6 text-[0.6875rem] text-faint sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {store.name} · {labels.footerRights}
          </p>
          <Link href="https://pashove.com" className="transition-colors hover:text-muted">
            {labels.poweredBy}
          </Link>
        </div>
      </Container>
    </footer>
  );
}
