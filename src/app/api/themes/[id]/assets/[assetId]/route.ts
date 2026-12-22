import { NextResponse } from "next/server";
import { editorContext } from "@/lib/theme-editor/api";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; assetId: string }> },
) {
  const context = await editorContext();
  if (!context) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id, assetId } = await params;

  const supabase = await createClient();
  const { data: theme } = await supabase
    .from("themes")
    .select("id")
    .eq("id", id)
    .eq("store_id", context.storeId)
    .maybeSingle();
  if (!theme) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const { error } = await supabase
    .from("theme_assets")
    .delete()
    .eq("id", assetId)
    .eq("theme_id", id);
  if (error) return NextResponse.json({ error: "delete_failed" }, { status: 500 });
  return NextResponse.json({ data: { deleted: true } });
}
