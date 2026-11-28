import { NextResponse } from "next/server";
import { publicUrl } from "@/lib/r2/media";
import { currentStore } from "@/lib/stores/queries";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type MediaRow = {
  id: string;
  object_key: string;
  content_type: string | null;
  width: number | null;
  height: number | null;
  created_at: string;
};

/**
 * Bibliothèque média de la boutique.
 *
 * Elle alimente le sélecteur d'images et de vidéos de l'éditeur : le marchand
 * choisit un visuel déjà envoyé au lieu de coller une URL.
 */
export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const store = await currentStore();
  if (!store) {
    return NextResponse.json({ error: "no_store" }, { status: 403 });
  }

  const type = new URL(request.url).searchParams.get("type") === "video"
    ? "video"
    : "image";

  const { data, error } = await supabase
    .from("media_assets")
    .select("id, object_key, content_type, width, height, created_at")
    .eq("store_id", store.id)
    .in("kind", type === "video" ? ["pwa_video"] : ["logo", "banner", "product"])
    .order("created_at", { ascending: false })
    .limit(60);

  if (error) {
    return NextResponse.json({ error: "list_failed" }, { status: 500 });
  }

  return NextResponse.json({
    items: ((data ?? []) as MediaRow[]).map((row) => ({
      id: row.id,
      url: publicUrl(row.object_key),
      type,
      contentType: row.content_type,
      width: row.width,
      height: row.height,
      createdAt: row.created_at,
    })),
  });
}
