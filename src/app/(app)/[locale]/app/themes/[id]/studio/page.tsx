import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { resolveLocale } from "@/i18n/config";
import { publicUrl } from "@/lib/r2/media";
import { listProducts, type Product } from "@/lib/products/queries";
import { listCollections } from "@/lib/collections/queries";
import { listNavItems } from "@/lib/storefront/navigation";
import { currentMembership } from "@/lib/stores/queries";
import { createClient } from "@/lib/supabase/server";
import { getPublicPaymentMethods, loadEditorData } from "@/lib/theme-editor/queries";
import {
  buildStoreRenderContext,
  toPricedProduct,
} from "@/lib/theme-editor/render-context";
import { listAllPosts } from "@/lib/storefront/blog";
import { listCustomPages } from "@/lib/storefront/custom-pages";
import { ThemeStudio } from "@/components/theme-studio/theme-studio";
import type {
  StudioMetafield,
  StudioPostOption,
  StudioProductPreview,
} from "@/components/theme-studio/types";
import type { StoreProduct } from "@/lib/storefront/products";
import type { PublicCollection } from "@/lib/storefront/collections";

export const metadata: Metadata = { robots: { index: false, follow: false } };

const MAX_PREVIEWS = 40;

function toStoreProduct(product: Product): StoreProduct {
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    description: product.description,
    price_amount: product.price_amount,
    compare_at_amount: product.compare_at_amount,
    product_type: product.product_type,
    stock_quantity: product.stock_quantity,
    duration_minutes: product.duration_minutes,
    tags: product.tags,
    shipping_countries: product.shipping_countries,
    options: product.options,
    description_image: product.description_image,
    images: product.images.map((image) => ({ object_key: image.object_key })),
    variants: product.variants.map((variant) => ({
      id: variant.id,
      option_values: variant.option_values,
      sku: variant.sku,
      price_amount: variant.price_amount,
      stock_quantity: variant.stock_quantity,
      position: variant.position,
    })),
    partner_source_store_id: null,
    partner_store: null,
  };
}

function metafieldLabel(value: unknown, key: string): string {
  if (typeof value === "string") return value.slice(0, 80);
  if (value == null) return key;
  try {
    return JSON.stringify(value).slice(0, 80);
  } catch {
    return key;
  }
}

export default async function ThemeStudioPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale: raw, id } = await params;
  const locale = resolveLocale(raw);

  const membership = await currentMembership();
  if (!membership) redirect(`/${locale}/onboarding/store`);

  const store = membership.store;
  const supabase = await createClient();

  const [
    editorData,
    products,
    collections,
    nav,
    metafieldsResult,
    paymentMethods,
    pages,
    posts,
  ] = await Promise.all([
    loadEditorData(store.id),
    listProducts(store.id),
    listCollections(store.id),
    listNavItems(store.id),
    supabase
      .from("metafields")
      .select("id, owner_type, owner_id, namespace, key, value, type")
      .eq("store_id", store.id)
      .order("key", { ascending: true }),
    getPublicPaymentMethods(store),
    listCustomPages(store.id),
    listAllPosts(store.id),
  ]);

  const theme = editorData.themes.find((entry) => entry.id === id);
  if (!theme) notFound();

  const productEntries = products.map((product) => {
    const storeProduct = toStoreProduct(product);
    return {
      product: storeProduct,
      priced: toPricedProduct(storeProduct, store, locale),
    };
  });
  const storeProducts = productEntries.map((entry) => entry.product);

  const publicCollections: PublicCollection[] = collections.map((collection) => ({
    id: collection.id,
    name: collection.name,
    slug: collection.slug,
    description: collection.description,
    image_key: collection.image?.object_key ?? null,
    product_count: collection.product_count,
  }));

  const metafields: StudioMetafield[] = (
    (metafieldsResult.data ?? []) as {
      id: string;
      owner_type: StudioMetafield["owner"];
      owner_id: string;
      namespace: string;
      key: string;
      value: unknown;
      type: string;
    }[]
  ).map((row) => ({
    id: row.id,
    owner: row.owner_type,
    ownerId: row.owner_id,
    namespace: row.namespace,
    key: row.key,
    label: metafieldLabel(row.value, row.key),
    value: row.value,
  }));

  const appEmbeds = editorData.appEmbeds
    .filter((embed) => embed.enabled)
    .map((embed) => ({ appId: embed.appId, name: embed.name, settings: embed.settings }));

  const renderContext = buildStoreRenderContext({
    store,
    locale,
    nav: nav.filter((item) => item.visible),
    products: storeProducts,
    collections: publicCollections,
    metafields: {
      shop: Object.fromEntries(
        metafields
          .filter((entry) => entry.owner === "shop")
          .map((entry) => [`${entry.namespace}.${entry.key}`, entry.value]),
      ),
    },
    appEmbeds,
    paymentMethods,
  });

  const first = productEntries[0];
  if (first) {
    renderContext.product = first.priced;
    const images = first.product.images.map((image) => publicUrl(image.object_key));
    if (images.length === 0 && first.product.description_image) {
      images.push(publicUrl(first.product.description_image.object_key));
    }
    renderContext.productImages = images;
    renderContext.metafields = {
      ...renderContext.metafields,
      product: Object.fromEntries(
        metafields
          .filter((entry) => entry.owner === "product" && entry.ownerId === first.product.id)
          .map((entry) => [`${entry.namespace}.${entry.key}`, entry.value]),
      ),
    };
  }

  if (publicCollections[0]) {
    const collection = publicCollections[0];
    renderContext.collection = {
      name: collection.name,
      slug: collection.slug,
      description: collection.description,
      imageUrl: collection.image_key ? publicUrl(collection.image_key) : null,
      products: renderContext.products,
    };
  }

  const productPreviews: StudioProductPreview[] = productEntries
    .slice(0, MAX_PREVIEWS)
    .map(({ product, priced }) => {
      const images = product.images.map((image) => publicUrl(image.object_key));
      if (images.length === 0 && product.description_image) {
        images.push(publicUrl(product.description_image.object_key));
      }
      return {
        id: product.id,
        product: priced,
        images,
        metafields: Object.fromEntries(
          metafields
            .filter((entry) => entry.owner === "product" && entry.ownerId === product.id)
            .map((entry) => [`${entry.namespace}.${entry.key}`, entry.value]),
        ),
      };
    });

  const pageOptions = pages.slice(0, MAX_PREVIEWS).map((page) => ({
    id: page.id,
    title: page.title,
    slug: page.slug,
    content: page.body.slice(0, 8000),
  }));

  const postOptions: StudioPostOption[] = posts.slice(0, MAX_PREVIEWS).map((post) => ({
    id: post.id,
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    content: post.body.slice(0, 8000),
    imageUrl: post.cover_key
      ? post.cover_key.startsWith("http")
        ? post.cover_key
        : publicUrl(post.cover_key)
      : null,
    publishedAt: post.published_at
      ? new Date(post.published_at).toLocaleDateString("fr-FR")
      : null,
    author: store.name,
  }));

  return (
    <ThemeStudio
      themeId={theme.id}
      themeName={theme.name}
      themeStatus={theme.status}
      themeActive={theme.isActive}
      initialDocument={theme.draft}
      locale={locale}
      store={{
        id: store.id,
        name: store.name,
        slug: store.slug,
        currency: store.currency,
        country: store.country,
        codEnabled: store.cod_enabled,
      }}
      renderContext={renderContext}
      products={renderContext.products}
      collections={renderContext.collections}
      productPreviews={productPreviews}
      pages={pageOptions}
      posts={postOptions}
      metafields={metafields}
      appEmbeds={editorData.appEmbeds}
      appBlocks={editorData.appBlocks}
      assignments={editorData.assignments}
    />
  );
}
