import { NextResponse } from "next/server";
import { directionOf, type Locale } from "@/i18n/config";
import { loadStorefront } from "@/lib/storefront/queries";
import { getPublicThemeDocument } from "@/lib/theme-editor/queries";
import { activePalette } from "@/components/theme-renderer/style";

export const dynamic = "force-dynamic";

function platformOrigin(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "https://pashove.com").replace(/\/+$/, "");
}

/**
 * Manifeste PWA propre à une boutique.
 *
 * Il n'existe que si le marchand a activé l'application mobile. Le nom, les
 * couleurs et l'icône viennent de la boutique : l'app installée ressemble à la
 * marque, pas à Pashove.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ locale: string; slug: string }> },
) {
  const { locale, slug } = await params;
  const { status, store } = await loadStorefront(slug);

  if (status !== "active" || !store || !store.pwa_enabled) {
    return new NextResponse("Manifeste indisponible.", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  const branded = request.headers.get("x-pashove-branded") === "1";
  const home = branded ? "/" : `/${locale}/store/${store.slug}`;
  const scope = branded ? "/" : `/${locale}/store/${store.slug}/`;
  const document = await getPublicThemeDocument(store.slug);
  const palette = document ? activePalette(document.document.settings) : null;

  const themeColor = palette?.buttonBg || palette?.accent || "#2F5CFF";
  const backgroundColor = palette?.background || "#FFFFFF";
  const origin = platformOrigin();
  const iconBase = `${origin}/${locale}/store/${store.slug}/icon`;

  const description =
    store.hero_subtitle?.trim() ||
    store.description?.trim() ||
    `${store.name} — boutique en ligne sur Pashove.`;

  const manifest = {
    id: home,
    name: store.name,
    short_name: store.name.length > 18 ? store.name.slice(0, 18).trim() : store.name,
    description,
    lang: locale,
    dir: directionOf(locale as Locale),
    start_url: `${home}${home.includes("?") ? "&" : "?"}source=pwa`,
    scope,
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait",
    background_color: backgroundColor,
    theme_color: themeColor,
    categories: ["shopping", "business"],
    icons: [
      {
        src: `${iconBase}/192`,
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: `${iconBase}/512`,
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: `${iconBase}/512?maskable=1`,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/pwa/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json",
      "Cache-Control": "public, max-age=300, s-maxage=300",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
