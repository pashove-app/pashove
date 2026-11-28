"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/components/storefront/cart-provider";
import { useWishlist } from "@/components/storefront/wishlist-provider";
import { Icon, icons } from "@/components/ui/primitives";
import type { Locale } from "@/i18n/config";
import { cn } from "@/lib/cn";
import { path } from "@/components/ui/types";

export type TabBarColors = {
  background: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  border: string;
};

/**
 * Barre de navigation mobile, façon application.
 *
 * Cinq destinations, un badge de panier et de favoris, les couleurs de la
 * boutique. Elle disparaît sur le checkout pour ne pas gêner le paiement.
 */
export function MobileTabBar({
  slug,
  locale,
  labels,
  colors,
}: {
  slug: string;
  locale: Locale;
  labels: {
    home: string;
    search: string;
    cart: string;
    account: string;
    wishlist: string;
  };
  colors: TabBarColors;
}) {
  const pathname = usePathname();
  const { count: cartCount, setOpen } = useCart();
  const { count: wishlistCount } = useWishlist();

  if (pathname.includes("/checkout")) return null;

  const homePath = path(locale, `/store/${slug}`);
  const tailOf = (href: string) =>
    href.replace(/^\/[a-z]{2}\/store\/[^/]+/, "") || "/";
  const isActive = (href: string) => {
    const tail = tailOf(href);
    if (pathname === href || pathname.startsWith(`${href}/`)) return true;
    if (tail === "/") return pathname === "/";
    return pathname === tail || pathname.startsWith(`${tail}/`);
  };
  const items = [
    { key: "home", href: homePath, label: labels.home, icon: icons.home, badge: 0 },
    {
      key: "search",
      href: path(locale, `/store/${slug}/search`),
      label: labels.search,
      icon: icons.search,
      badge: 0,
    },
    {
      key: "cart",
      href: path(locale, `/store/${slug}/cart`),
      label: labels.cart,
      icon: icons.bag,
      badge: cartCount,
    },
    {
      key: "account",
      href: path(locale, `/store/${slug}/account`),
      label: labels.account,
      icon: icons.user,
      badge: 0,
    },
    {
      key: "wishlist",
      href: path(locale, `/store/${slug}/wishlist`),
      label: labels.wishlist,
      icon: icons.heart,
      badge: wishlistCount,
    },
  ];

  return (
    <nav
      aria-label={labels.home}
      className="fixed inset-x-0 bottom-0 z-[65] md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-3 mb-3">
        <div
          className="flex items-center justify-between gap-1 rounded-[26px] border px-2 py-2 shadow-[0_12px_40px_-16px_rgb(0_0_0/0.45)] backdrop-blur-xl"
          style={{
            background: colors.background,
            borderColor: colors.border,
            color: colors.text,
          }}
        >
          {items.map((item) => {
            const active = isActive(item.href);

            if (item.key === "cart") {
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setOpen(true)}
                  aria-label={item.label}
                  className={cn(
                    "relative flex h-11 items-center justify-center gap-1.5 rounded-full transition-colors",
                    active ? "px-3.5" : "w-11",
                  )}
                  style={
                    active
                      ? { background: `color-mix(in srgb, ${colors.accent} 16%, transparent)`, color: colors.accent }
                      : { color: colors.muted }
                  }
                >
                  <Icon path={item.icon} className="h-[19px] w-[19px]" strokeWidth={1.9} />
                  {active ? <span className="text-[0.66rem] font-semibold">{item.label}</span> : null}
                  {item.badge > 0 ? (
                    <span
                      className="absolute right-1 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[0.55rem] font-bold"
                      style={{ background: colors.accent, color: colors.accentText }}
                    >
                      {item.badge > 9 ? "9+" : item.badge}
                    </span>
                  ) : null}
                </button>
              );
            }

            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-11 items-center justify-center gap-1.5 rounded-full transition-colors",
                  active ? "px-3.5" : "w-11",
                )}
                style={
                  active
                    ? { background: `color-mix(in srgb, ${colors.accent} 16%, transparent)`, color: colors.accent }
                    : { color: colors.muted }
                }
              >
                <Icon path={item.icon} className="h-[19px] w-[19px]" strokeWidth={1.9} />
                {active ? <span className="text-[0.66rem] font-semibold">{item.label}</span> : null}
                {item.badge > 0 ? (
                  <span
                    className="absolute right-1 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[0.55rem] font-bold"
                    style={{ background: colors.accent, color: colors.accentText }}
                  >
                    {item.badge > 9 ? "9+" : item.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
