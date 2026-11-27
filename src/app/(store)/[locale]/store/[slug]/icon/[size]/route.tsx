import { ImageResponse } from "next/og";
import { loadStorefront } from "@/lib/storefront/queries";
import { getPublicThemeDocument } from "@/lib/theme-editor/queries";
import { activePalette } from "@/components/theme-renderer/style";

export const dynamic = "force-dynamic";

function initialsOf(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);
  const value = parts.map((part) => part[0]?.toUpperCase() ?? "").join("");
  return value || "P";
}

/**
 * Icône PWA de la boutique, générée à la volée.
 *
 * Aucun fichier à téléverser : les initiales, la couleur de la marque et le
 * contraste viennent du thème publié. Les tailles 180/192/512 couvrent iOS,
 * Android et le masque adaptatif.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ locale: string; slug: string; size: string }> },
) {
  const { slug, size } = await params;
  const { status, store } = await loadStorefront(slug);

  if (status !== "active" || !store || !store.pwa_enabled) {
    return new Response("Icône indisponible.", { status: 404 });
  }

  const requested = Number(size);
  const px = requested === 512 ? 512 : requested === 180 ? 180 : 192;
  const maskable = new URL(request.url).searchParams.get("maskable") === "1";

  const document = await getPublicThemeDocument(store.slug);
  const palette = document ? activePalette(document.document.settings) : null;
  const background = palette?.buttonBg || palette?.accent || "#2F5CFF";
  const foreground = palette?.buttonText || "#FFFFFF";
  const initials = initialsOf(store.name);
  const padding = maskable ? Math.round(px * 0.18) : Math.round(px * 0.08);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background,
          color: foreground,
          padding,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: "100%",
            height: "100%",
            borderRadius: maskable ? 0 : px * 0.22,
            fontSize: px * 0.38,
            fontWeight: 800,
            letterSpacing: "-0.04em",
            fontFamily: "sans-serif",
          }}
        >
          {initials}
        </div>
      </div>
    ),
    {
      width: px,
      height: px,
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=3600",
        "Access-Control-Allow-Origin": "*",
      },
    },
  );
}
