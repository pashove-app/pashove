import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { editorContext, readJson } from "@/lib/theme-editor/api";
import { createClient } from "@/lib/supabase/server";
import { getProduct } from "@/lib/products/queries";
import { parsePrice, normalizeTags } from "@/lib/products/schema";
import { getCollection } from "@/lib/collections/queries";

export const dynamic = "force-dynamic";

const RESOURCE_TYPES = ["product", "collection", "page", "article"] as const;
type ResourceType = (typeof RESOURCE_TYPES)[number];

const productSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(5000).default(""),
  price: z.string().trim().min(1).max(20),
  compareAtPrice: z.string().trim().max(20).default(""),
  status: z.enum(["draft", "published"]),
  stock: z.string().trim().regex(/^\d{1,7}$/).optional(),
  tags: z.string().trim().max(300).optional(),
});

const collectionSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).default(""),
  status: z.enum(["draft", "published"]),
});

const pageSchema = z.object({
  title: z.string().trim().min(2).max(120),
  body: z.string().max(20000).default(""),
  status: z.enum(["draft", "published"]),
});

const articleSchema = z.object({
  title: z.string().trim().min(2).max(140),
  excerpt: z.string().trim().max(300).default(""),
  body: z.string().max(30000).default(""),
  status: z.enum(["draft", "published"]),
});

function isResourceType(value: string): value is ResourceType {
  return (RESOURCE_TYPES as readonly string[]).includes(value);
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; type: string; resourceId: string }> },
) {
  const context = await editorContext();
  if (!context) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { type, resourceId } = await params;
  if (!isResourceType(type)) {
    return NextResponse.json({ error: "invalid_type" }, { status: 422 });
  }

  const supabase = await createClient();

  if (type === "product") {
    const product = await getProduct(resourceId, context.storeId);
    if (!product) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({
      data: {
        id: product.id,
        type: "product",
        name: product.name,
        description: product.description ?? "",
        price: String(product.price_amount),
        compareAtPrice:
          product.compare_at_amount != null ? String(product.compare_at_amount) : "",
        status: product.status,
        productType: product.product_type,
        stock: product.stock_quantity != null ? String(product.stock_quantity) : "0",
        tags: product.tags.join(", "),
      },
    });
  }

  if (type === "collection") {
    const collection = await getCollection(resourceId, context.storeId);
    if (!collection) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({
      data: {
        id: collection.id,
        type: "collection",
        name: collection.name,
        description: collection.description ?? "",
        status: collection.is_published ? "published" : "draft",
      },
    });
  }

  if (type === "page") {
    const { data } = await supabase
      .from("store_custom_pages")
      .select("id, title, body, status")
      .eq("id", resourceId)
      .eq("store_id", context.storeId)
      .maybeSingle();
    if (!data) return NextResponse.json({ error: "not_found" }, { status: 404 });
    const row = data as { id: string; title: string; body: string; status: string };
    return NextResponse.json({
      data: {
        id: row.id,
        type: "page",
        title: row.title,
        body: row.body ?? "",
        status: row.status === "published" ? "published" : "draft",
      },
    });
  }

  const { data } = await supabase
    .from("store_blog_posts")
    .select("id, title, excerpt, body, status")
    .eq("id", resourceId)
    .eq("store_id", context.storeId)
    .maybeSingle();
  if (!data) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const row = data as {
    id: string;
    title: string;
    excerpt: string | null;
    body: string;
    status: string;
  };
  return NextResponse.json({
    data: {
      id: row.id,
      type: "article",
      title: row.title,
      excerpt: row.excerpt ?? "",
      body: row.body ?? "",
      status: row.status === "published" ? "published" : "draft",
    },
  });
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string; type: string; resourceId: string }> },
) {
  const context = await editorContext();
  if (!context) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { type, resourceId } = await params;
  if (!isResourceType(type)) {
    return NextResponse.json({ error: "invalid_type" }, { status: 422 });
  }

  const body = await readJson(request);
  const supabase = await createClient();

  if (type === "product") {
    const parsed = productSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_resource" }, { status: 422 });
    }
    const existing = await getProduct(resourceId, context.storeId);
    if (!existing) return NextResponse.json({ error: "not_found" }, { status: 404 });

    const price = parsePrice(parsed.data.price, context.currency);
    if (price === null) {
      return NextResponse.json(
        { error: "invalid_price", message: "Prix invalide." },
        { status: 422 },
      );
    }
    const compareAt = parsed.data.compareAtPrice
      ? parsePrice(parsed.data.compareAtPrice, context.currency)
      : null;
    if (parsed.data.compareAtPrice && compareAt === null) {
      return NextResponse.json(
        { error: "invalid_price", message: "Prix barré invalide." },
        { status: 422 },
      );
    }
    if (compareAt !== null && compareAt <= price) {
      return NextResponse.json(
        { error: "invalid_price", message: "Le prix barré doit être supérieur au prix." },
        { status: 422 },
      );
    }

    const typeParams =
      existing.product_type === "physical"
        ? {
            p_stock_quantity: Number(parsed.data.stock ?? existing.stock_quantity ?? 0),
            p_weight_grams: existing.weight_grams ?? 0,
            p_duration_minutes: null,
            p_service_location: null,
            p_digital_file_id: null,
            p_length_mm: existing.length_mm,
            p_width_mm: existing.width_mm,
            p_height_mm: existing.height_mm,
            p_shipping_countries: existing.shipping_countries,
          }
        : existing.product_type === "digital"
          ? {
              p_stock_quantity: null,
              p_weight_grams: null,
              p_duration_minutes: null,
              p_service_location: null,
              p_digital_file_id: existing.digital_file?.id ?? null,
              p_length_mm: null,
              p_width_mm: null,
              p_height_mm: null,
              p_shipping_countries: [],
            }
          : {
              p_stock_quantity: null,
              p_weight_grams: null,
              p_duration_minutes: existing.duration_minutes ?? 0,
              p_service_location: existing.service_location ?? "online",
              p_digital_file_id: null,
              p_length_mm: null,
              p_width_mm: null,
              p_height_mm: null,
              p_shipping_countries: [],
            };

    const { error } = await supabase.rpc("update_product", {
      p_product_id: existing.id,
      p_name: parsed.data.name,
      p_slug: existing.slug,
      p_description: parsed.data.description,
      p_price_amount: price,
      p_compare_at_amount: compareAt,
      p_status: parsed.data.status,
      p_tags:
        parsed.data.tags !== undefined ? normalizeTags(parsed.data.tags) : existing.tags,
      p_video_url: existing.video_url,
      p_image_ids: existing.images.map((image) => image.id),
      p_options: existing.options,
      p_variants: existing.variants.map((variant) => ({
        id: variant.id,
        option_values: variant.option_values,
        price_amount: variant.price_amount,
        stock_quantity: variant.stock_quantity,
        sku: variant.sku,
        barcode: variant.barcode,
        position: variant.position,
      })),
      p_description_media_id: existing.description_media_id,
      ...typeParams,
    });
    if (error) {
      return NextResponse.json(
        { error: "save_failed", message: "Impossible d’enregistrer le produit." },
        { status: 500 },
      );
    }
    revalidatePath("/", "layout");
    return NextResponse.json({ data: { updated: true } });
  }

  if (type === "collection") {
    const parsed = collectionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_resource" }, { status: 422 });
    }
    const existing = await getCollection(resourceId, context.storeId);
    if (!existing) return NextResponse.json({ error: "not_found" }, { status: 404 });
    const { error } = await supabase.rpc("save_collection", {
      p_collection_id: existing.id,
      p_store_id: context.storeId,
      p_name: parsed.data.name,
      p_slug: existing.slug,
      p_description: parsed.data.description,
      p_image_media_id: existing.image_media_id,
      p_is_published: parsed.data.status === "published",
      p_product_ids: existing.productIds,
    });
    if (error) {
      return NextResponse.json(
        { error: "save_failed", message: "Impossible d’enregistrer la collection." },
        { status: 500 },
      );
    }
    revalidatePath("/", "layout");
    return NextResponse.json({ data: { updated: true } });
  }

  if (type === "page") {
    const parsed = pageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_resource" }, { status: 422 });
    }
    const { data, error } = await supabase
      .from("store_custom_pages")
      .update({
        title: parsed.data.title,
        body: parsed.data.body,
        status: parsed.data.status,
        updated_at: new Date().toISOString(),
      })
      .eq("id", resourceId)
      .eq("store_id", context.storeId)
      .select("id")
      .maybeSingle();
    if (error || !data) {
      return NextResponse.json(
        { error: "save_failed", message: "Impossible d’enregistrer la page." },
        { status: 500 },
      );
    }
    revalidatePath("/", "layout");
    return NextResponse.json({ data: { updated: true } });
  }

  const parsed = articleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_resource" }, { status: 422 });
  }
  const { data: existing, error: readError } = await supabase
    .from("store_blog_posts")
    .select("id, slug, cover_key, published_at")
    .eq("id", resourceId)
    .eq("store_id", context.storeId)
    .maybeSingle();
  if (readError || !existing) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  const row = existing as {
    id: string;
    slug: string;
    cover_key: string | null;
    published_at: string | null;
  };
  const published = parsed.data.status === "published";
  const { error } = await supabase
    .from("store_blog_posts")
    .update({
      title: parsed.data.title,
      excerpt: parsed.data.excerpt || null,
      body: parsed.data.body,
      status: parsed.data.status,
      cover_key: row.cover_key,
      published_at: published
        ? row.published_at ?? new Date().toISOString()
        : row.published_at,
      updated_at: new Date().toISOString(),
    })
    .eq("id", row.id)
    .eq("store_id", context.storeId);
  if (error) {
    return NextResponse.json(
      { error: "save_failed", message: "Impossible d’enregistrer l’article." },
      { status: 500 },
    );
  }
  revalidatePath("/", "layout");
  return NextResponse.json({ data: { updated: true } });
}
