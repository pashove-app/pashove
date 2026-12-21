import { NextResponse } from "next/server";
import { editorContext, jsonError } from "@/lib/theme-editor/api";
import { createTheme, saveThemeDraft } from "@/lib/theme-editor/mutations";
import { convertShopifyThemeArchive } from "@/lib/theme-editor/shopify-import";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export async function POST(request: Request) {
  const context = await editorContext();
  if (!context) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "invalid_form", message: "Formulaire d’import invalide." }, { status: 400 });
  }

  const file = form.get("file");
  const rawName = form.get("name");
  const name = typeof rawName === "string" && rawName.trim()
    ? rawName.trim().slice(0, 80)
    : (file instanceof File ? file.name.replace(/\\.zip$/i, "").slice(0, 70) : "Thème Shopify importé");

  if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".zip")) {
    return NextResponse.json({ error: "invalid_file", message: "Choisis une archive .zip exportée depuis Shopify." }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: "file_too_large", message: "Le fichier doit peser entre 1 octet et 25 Mo." }, { status: 413 });
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const converted = convertShopifyThemeArchive(buffer);
    const created = await createTheme(context.storeId, name, "horizon");
    if (!created.ok) return jsonError(created);

    const saved = await saveThemeDraft(context.storeId, created.data.id, converted.document, true);
    if (!saved.ok) {
      return NextResponse.json({
        error: "import_save_failed",
        message: "Le thème a été créé, mais son contenu converti n’a pas pu être enregistré. Il reste disponible comme brouillon vide.",
        themeId: created.data.id,
      }, { status: 500 });
    }

    return NextResponse.json({
      data: {
        id: created.data.id,
        name: created.data.name,
        report: converted.report,
      },
    }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Import Shopify impossible.";
    return NextResponse.json({ error: "shopify_import_failed", message }, { status: 422 });
  }
}
