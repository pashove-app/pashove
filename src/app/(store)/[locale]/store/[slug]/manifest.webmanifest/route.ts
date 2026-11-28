import { NextResponse } from "next/server";
import { directionOf, type Locale } from "@/i18n/config";
import { loadStorefront } from "@/lib/storefront/queries";
import { getPublicThemeDocument } from "@/lib/theme-editor/queries";
import { activePalette } from "@/components/theme-renderer/style";

export const dynamic = "force-dynamic";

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
  const base = branded ? "" : `/${locale}/store/${store.slug}`;
  const home = branded ? "/" : base;
  const scope = branded ? "/" : `${base}/`;
  const document = await getPublicThemeDocument(store.slug);
  const palette = document ? activePalette(document.document.settings) : null;

  const themeColor = palette?.buttonBg || palette?.accent || "#2F5CFF";
  const backgroundColor = palette?.background || "#FFFFFF";
  const iconBase = branded
    ? ""
    : `/${locale}/store/${store.slug}`;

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
    start_url: branded ? "/?source=pwa" : `${base}/?source=pwa`,
    scope,
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait",
    background_color: backgroundColor,
    theme_color: themeColor,
    categories: ["shopping", "business"],
    prefer_related_applications: false,
    icons: branded
      ? [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          {
            src: "/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ]
      : [
          {
            src: `${iconBase}/icon/192`,
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: `${iconBase}/icon/512`,
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: `${iconBase}/icon/512?maskable=1`,
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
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
