import { NextResponse } from "next/server";
import { z } from "zod";
import { editorContext, readJson } from "@/lib/theme-editor/api";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const assetSchema = z.object({
  filename: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/, "invalid_filename")
    .refine((value) => !value.includes("..") && !value.startsWith("/"), "invalid_filename"),
  content: z.string().max(120_000).default(""),
  contentType: z
    .enum(["text/css", "text/javascript", "text/html", "text/plain", "application/json", "application/liquid"])
    .default("text/plain"),
});

async function assertTheme(themeId: string, storeId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("themes")
    .select("id")
    .eq("id", themeId)
    .eq("store_id", storeId)
    .maybeSingle();
  return Boolean(data);
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await editorContext();
  if (!context) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!(await assertTheme(id, context.storeId))) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("theme_assets")
    .select("id, filename, content, content_type, size, created_at")
    .eq("theme_id", id)
    .order("filename", { ascending: true });
  if (error) return NextResponse.json({ error: "query_failed" }, { status: 500 });

  return NextResponse.json({
    data: (data ?? []).map((row) => {
      const entry = row as {
        id: string;
        filename: string;
        content: string;
        content_type: string;
        size: number;
        created_at: string;
      };
      return {
        id: entry.id,
        filename: entry.filename,
        content: entry.content,
        contentType: entry.content_type,
        size: entry.size,
        createdAt: entry.created_at,
      };
    }),
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await editorContext();
  if (!context) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!(await assertTheme(id, context.storeId))) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const parsed = assetSchema.safeParse(await readJson(request));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_asset", message: "Nom de fichier ou contenu invalide." },
      { status: 422 },
    );
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("theme_assets")
    .select("id")
    .eq("theme_id", id)
    .eq("filename", parsed.data.filename)
    .maybeSingle();

  const payload = {
    theme_id: id,
    filename: parsed.data.filename,
    content: parsed.data.content,
    content_type: parsed.data.contentType,
    size: parsed.data.content.length,
  };

  const { data, error } = existing
    ? await supabase
        .from("theme_assets")
        .update(payload)
        .eq("id", (existing as { id: string }).id)
        .select("id, filename, content, content_type, size, created_at")
        .maybeSingle()
    : await supabase
        .from("theme_assets")
        .insert(payload)
        .select("id, filename, content, content_type, size, created_at")
        .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ error: "save_failed" }, { status: 500 });
  }
  const entry = data as {
    id: string;
    filename: string;
    content: string;
    content_type: string;
    size: number;
    created_at: string;
  };
  return NextResponse.json(
    {
      data: {
        id: entry.id,
        filename: entry.filename,
        content: entry.content,
        contentType: entry.content_type,
        size: entry.size,
        createdAt: entry.created_at,
      },
    },
    { status: existing ? 200 : 201 },
  );
}
