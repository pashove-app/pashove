import { ImageResponse } from "next/og";
import sharp from "sharp";
import { loadStorefront } from "@/lib/storefront/queries";
import { getPublicThemeDocument } from "@/lib/theme-editor/queries";
import { activePalette } from "@/components/theme-renderer/style";
import { publicUrl } from "@/lib/r2/media";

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

async function imageDataUri(url: string, size: number): Promise<string | null> {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(4500),
      cache: "no-store",
    });
    if (!response.ok) return null;
    const type = response.headers.get("content-type") ?? "image/png";
    if (!type.startsWith("image/")) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length === 0 || bytes.length > 4_000_000) return null;

    // Le logo peut être en WebP, AVIF ou JPEG : on le normalise en PNG avant
    // de le composer, ce que l'image response accepte partout.
    const png = await sharp(bytes)
      .resize(size, size, { fit: "inside", withoutEnlargement: false })
      .png()
      .toBuffer();

    return `data:image/png;base64,${png.toString("base64")}`;
  } catch {
    return null;
  }
}

/**
 * Icône PWA de la boutique, générée à la volée.
 *
 * Le logo du marchand est repris s'il existe (composé sur la couleur de la
 * marque), sinon les initiales. Les tailles 180/192/512 couvrent iOS, Android
 * et le masque adaptatif.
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

  const logoSource =
    (store.logo ? publicUrl(store.logo.object_key) : "") ||
    document?.document.settings.logoUrl ||
    "";
  const logo = logoSource ? await imageDataUri(logoSource, Math.round(px * 0.72)) : null;

  const padding = maskable ? Math.round(px * 0.18) : Math.round(px * 0.1);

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
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logo}
            alt=""
            style={{
              maxWidth: "100%",
              maxHeight: "100%",
              objectFit: "contain",
            }}
          />
        ) : (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: "100%",
              height: "100%",
              fontSize: px * 0.38,
              fontWeight: 800,
              letterSpacing: "-0.04em",
              fontFamily: "sans-serif",
            }}
          >
            {initials}
          </div>
        )}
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
