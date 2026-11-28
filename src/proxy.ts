import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/i18n/config";
import { courierIntent } from "@/lib/auth/redirects";
import { classifyHost, normalizeHost } from "@/lib/domains/hosts";
import { resolveCustomDomain } from "@/lib/domains/lookup";
import { refreshSession } from "@/lib/supabase/session";

/** Fichiers servis tels quels (images, polices, robots.txt…). */
const HAS_EXTENSION = /\.[^/]+$/;

/**
 * Manifeste et service worker d'une boutique : sur un domaine marqué, ils
 * doivent être servis à la racine (`/manifest.webmanifest`, `/sw.js`) pour que
 * l'application installée reste dans le périmètre du domaine. Le proxy les
 * réécrit vers la route interne de la boutique.
 */
const BRANDED_PWA_ASSET = new Map<string, string>([
  ["/manifest.webmanifest", "/manifest.webmanifest"],
  ["/sw.js", "/sw.js"],
  ["/icon-192.png", "/icon/192"],
  ["/icon-512.png", "/icon/512"],
  ["/icon-maskable-512.png", "/icon/512?maskable=1"],
  ["/apple-touch-icon.png", "/icon/180"],
]);

const LOCALE_COOKIE = "pashove_locale";

function negotiate(request: NextRequest): Locale {
  const fromCookie = request.cookies.get(LOCALE_COOKIE)?.value;
  if (isLocale(fromCookie)) return fromCookie;

  const header = request.headers.get("accept-language") ?? "";
  for (const entry of header.split(",")) {
    const code = entry.split(";")[0]?.trim().toLowerCase().slice(0, 2);
    if (isLocale(code)) return code;
  }

  return DEFAULT_LOCALE;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/api") ||
    pathname.startsWith("/_next") ||
    (HAS_EXTENSION.test(pathname) && !BRANDED_PWA_ASSET.has(pathname))
  ) {
    return NextResponse.next();
  }

  const first = pathname.split("/")[1] ?? "";

  // Attribution d'affiliation : cookie de 30 jours, validé au checkout.
  const rawRef = request.nextUrl.searchParams.get("ref");
  const affiliateRef =
    rawRef && /^[A-Za-z0-9]{6,16}$/.test(rawRef) ? rawRef.toUpperCase() : null;

  const withRef = (response: NextResponse) => {
    if (affiliateRef) {
      response.cookies.set("pashove_ref", affiliateRef, {
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
        sameSite: "lax",
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
      });
    }
    return response;
  };

  // L'administration plateforme vit hors du préfixe de langue : elle est
  // interne, en français, et doit rester accessible à /platform-admin.
  if (pathname === "/platform-admin" || pathname.startsWith("/platform-admin/")) {
    return withRef(await refreshSession(request, NextResponse.next()));
  }

  // Pages légales publiques de la plateforme, hors préfixe de langue.
  if (pathname === "/legal" || pathname.startsWith("/legal/")) {
    return withRef(NextResponse.next());
  }

  /* ------------------------------------------------------------------ *
   *  Domaines des boutiques
   *
   *  `slug.pashove.com` et un domaine personnalisé vérifié servent la même
   *  vitrine, mais à la racine du domaine. En interne, Next continue de
   *  travailler sous `/{locale}/store/{slug}` : le proxy réécrit, et les liens
   *  internes sont nettoyés côté client (BrandedLinks).
   * ------------------------------------------------------------------ */

  const host = normalizeHost(request.headers.get("host"));
  const hostKind = classifyHost(host);

  const resolvedSlug =
    hostKind.kind === "subdomain"
      ? hostKind.slug
      : hostKind.kind === "custom"
        ? await resolveCustomDomain(hostKind.domain)
        : null;

  if (hostKind.kind === "custom" && !resolvedSlug) {
    return new NextResponse("Boutique introuvable.", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const branded = resolvedSlug ? { slug: resolvedSlug } : null;

  // Sur le domaine plateforme, ces deux fichiers n'ont pas de sens à la racine :
  // seules les boutiques marquées les servent. `/sw.js` reste le service worker
  // de l'espace livreur ; `/manifest.webmanifest` n'existe pas et doit 404 au
  // lieu d'être capté par la route `[locale]`.
  if (!branded && BRANDED_PWA_ASSET.has(pathname)) {
    // `/sw.js` reste le service worker de l'espace livreur sur la plateforme.
    if (pathname === "/sw.js") return NextResponse.next();
    return new NextResponse("Introuvable.", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  if (branded) {
    const prefix = pathname.split("/")[1] ?? "";

    // Une URL interne complète (favori, lien e-mail, redirection serveur) est
    // ramenée à l'URL propre du domaine.
    if (isLocale(prefix)) {
      const afterLocale = pathname.slice(prefix.length + 1);
      const storeBase = `/store/${branded.slug}`;
      const isStore =
        afterLocale === storeBase || afterLocale.startsWith(`${storeBase}/`);
      const isTrack =
        afterLocale === "/track" || afterLocale.startsWith("/track/");

      const clean = isStore
        ? afterLocale.slice(storeBase.length) || "/"
        : isTrack
          ? afterLocale
          : "/";

      const url = request.nextUrl.clone();
      // `nextUrl` peut garder l'hôte de connexion (localhost, déploiement) :
      // la redirection doit rester sur le domaine visité.
      const rawHost = request.headers.get("host");
      if (rawHost) url.host = rawHost;
      url.pathname = clean;

      const response = NextResponse.redirect(url, 308);
      response.cookies.set(LOCALE_COOKIE, prefix, {
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
        sameSite: "lax",
      });
      return withRef(response);
    }

    const locale = negotiate(request);
    const headers = new Headers(request.headers);
    headers.set("x-pashove-locale", locale);

    const url = request.nextUrl.clone();

    // Le suivi est une page de la plateforme : il garde son URL `/track/…`
    // même sur un domaine marqué, sans passer par la vitrine.
    if (pathname === "/track" || pathname.startsWith("/track/")) {
      url.pathname = `/${locale}${pathname}`;

      const response = NextResponse.rewrite(url, { request: { headers } });
      response.cookies.set(LOCALE_COOKIE, locale, {
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
        sameSite: "lax",
      });

      return withRef(await refreshSession(request, response));
    }

    headers.set("x-pashove-branded", "1");
    headers.set("x-pashove-store-slug", branded.slug);

    const pwaTarget = BRANDED_PWA_ASSET.get(pathname);
    if (pwaTarget) {
      const [targetPath, targetQuery] = pwaTarget.split("?");
      url.pathname = `/${locale}/store/${branded.slug}${targetPath}`;
      if (targetQuery) url.search = `?${targetQuery}`;
    } else {
      url.pathname = `/${locale}/store/${branded.slug}${
        pathname === "/" ? "" : pathname
      }`;
    }

    const response = NextResponse.rewrite(url, { request: { headers } });
    response.cookies.set(LOCALE_COOKIE, locale, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });

    return withRef(await refreshSession(request, response));
  }

  // Route déjà préfixée par une langue : on l'annonce au layout racine, et on
  // laisse Supabase renouveler la session dans la foulée.
  if (isLocale(first)) {
    const headers = new Headers(request.headers);
    headers.set("x-pashove-locale", first);

    // Espace partenaire : sans cookie de session, on renvoie vers la connexion
    // partenaire. Le contrôle du rôle (delivery_partners) est fait par le
    // layout serveur, qui a accès à la base.
    const afterLocale = pathname.slice(first.length + 1);
    const isPartnerArea =
      afterLocale === "/partner/delivery" ||
      afterLocale.startsWith("/partner/delivery/");

    if (isPartnerArea) {
      const hasSession = request.cookies
        .getAll()
        .some((cookie) => /-auth-token(?:\.\d+)?$/.test(cookie.name));

      if (!hasSession) {
        const url = request.nextUrl.clone();
        url.pathname = `/${first}/partner/login`;
        return withRef(NextResponse.redirect(url));
      }
    }

    // L'inscription et la connexion livreur masquent le volet marchand. Le
    // layout d'authentification lit cet en-tête ; sans lui, il faudrait
    // convertir tout le volet en composant client.
    const isAuthScreen =
      pathname === `/${first}/auth/register` ||
      pathname === `/${first}/auth/login` ||
      pathname === `/${first}/auth/verify-email`;

    if (
      isAuthScreen &&
      courierIntent({
        redirect: request.nextUrl.searchParams.get("redirect") ?? undefined,
        role: request.nextUrl.searchParams.get("role") ?? undefined,
      })
    ) {
      headers.set("x-pashove-courier", "1");
    }

    const response = NextResponse.next({ request: { headers } });
    response.cookies.set(LOCALE_COOKIE, first, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });

    // Seul endroit d'où l'on peut réécrire les cookies de session : un Server
    // Component en est incapable. Sans ce passage, la session expire sans se
    // renouveler.
    return withRef(await refreshSession(request, response));
  }

  // Sinon on redirige vers la langue négociée.
  const locale = negotiate(request);
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  return withRef(NextResponse.redirect(url));
}

export const config = {
  // Les deux fichiers PWA sont ajoutés explicitement : le matcher général
  // ignore tout ce qui ressemble à un fichier (`.webmanifest`, `.js`), or ce
  // sont justement les URL que Chrome demande sur un domaine marqué.
  matcher: [
    "/((?!api|_next|.*\\.[^/]+$).*)",
    "/manifest.webmanifest",
    "/sw.js",
    "/icon-192.png",
    "/icon-512.png",
    "/icon-maskable-512.png",
    "/apple-touch-icon.png",
  ],
};
