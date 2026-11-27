import { createClient } from "@/lib/supabase/server";
import { createThemeDocument } from "@/lib/theme-editor/defaults";

/**
 * Installe et publie le thème par défaut sur une boutique neuve.
 *
 * Sans cela, une boutique resterait sur l'ancienne vitrine jusqu'à ce que le
 * marchand ouvre l'éditeur. Le thème Pashove Horizon est créé une seule fois ;
 * si la boutique a déjà un thème, on ne touche à rien.
 */
export async function seedDefaultTheme(
  storeId: string,
  storeName: string,
): Promise<void> {
  try {
    const supabase = await createClient();

    const { data: existing, error: readError } = await supabase
      .from("themes")
      .select("id")
      .eq("store_id", storeId)
      .limit(1)
      .maybeSingle();

    if (readError || existing) return;

    const document = createThemeDocument("horizon");
    const { data: created, error: createError } = await supabase.rpc("theme_create", {
      p_store_id: storeId,
      p_name: `${storeName.trim() || "Pashove"} · Pashove Horizon`,
      p_document: document,
    });

    if (createError || !created || typeof created !== "object") return;

    const themeId = (created as { id?: unknown }).id;
    if (typeof themeId !== "string") return;

    const { error: publishError } = await supabase.rpc("theme_publish", {
      p_store_id: storeId,
      p_theme_id: themeId,
    });

    if (publishError) {
      console.error("[theme] seed publish failed", publishError.message);
    }
  } catch (error) {
    // Un thème par défaut manquant ne doit jamais empêcher la création de la
    // boutique : le marchand pourra le créer depuis la bibliothèque.
    console.error(
      "[theme] seed failed",
      error instanceof Error ? error.message : error,
    );
  }
}
