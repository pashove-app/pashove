import type {
  ThemeCollectionCard,
  ThemeProductCard,
  ThemeRenderContext,
} from "@/components/theme-renderer/context";
import type { PricedStoreProduct } from "@/lib/storefront/products";
import { formatMoney } from "@/lib/money";
import { paymentMethodsForCountry } from "@/lib/theme-editor/render-context";
import { previewMarketConfig, type PreviewMarket } from "@/lib/theme-editor/markets";
import type { ThemeTemplateType } from "@/lib/theme-editor/types";
import type {
  PreviewResource,
  StudioMetafield,
  StudioPageOption,
  StudioPostOption,
  StudioProductPreview,
} from "@/components/theme-studio/types";

export function metafieldsFor(
  metafields: StudioMetafield[],
  owner: StudioMetafield["owner"],
  ownerId: string,
): Record<string, unknown> {
  return Object.fromEntries(
    metafields
      .filter((entry) => entry.owner === owner && entry.ownerId === ownerId)
      .map((entry) => [
        `${entry.namespace}.${entry.key}`,
        entry.value !== undefined ? entry.value : entry.label,
      ]),
  );
}

function adjustProduct(
  product: PricedStoreProduct,
  price: (amount: number) => string,
): PricedStoreProduct {
  return {
    ...product,
    priceLabel: price(product.price_amount),
    compareAtLabel:
      product.compare_at_amount && product.compare_at_amount > product.price_amount
        ? price(product.compare_at_amount)
        : null,
    variants: product.variants.map((variant) => ({
      ...variant,
      priceLabel: price(variant.price_amount),
      compareAtLabel:
        product.compare_at_amount && product.compare_at_amount > variant.price_amount
          ? price(product.compare_at_amount)
          : null,
    })),
  };
}

function adjustCard(
  product: ThemeProductCard,
  price: (amount: number) => string,
): ThemeProductCard {
  return {
    ...product,
    priceLabel:
      typeof product.priceAmount === "number" ? price(product.priceAmount) : product.priceLabel,
    compareAtLabel:
      typeof product.compareAtAmount === "number"
        ? product.compareAtAmount > (product.priceAmount ?? 0)
          ? price(product.compareAtAmount)
          : null
        : product.compareAtLabel,
  };
}

/**
 * Construit le contexte de rendu de l'aperçu : marché (devise, taux d'aperçu,
 * moyens de paiement), ressource réelle du modèle (produit, collection, page,
 * article), méta-champs et applications activées.
 *
 * Les taux de marché servent uniquement à l'aperçu : aucune transaction ne
 * passe par ces montants.
 */
export function buildStudioPreviewContext(input: {
  base: ThemeRenderContext;
  templateType: ThemeTemplateType;
  market: PreviewMarket;
  resource: PreviewResource;
  productPreviews: StudioProductPreview[];
  collections: ThemeCollectionCard[];
  pages: StudioPageOption[];
  posts: StudioPostOption[];
  metafields: StudioMetafield[];
  appEmbeds: { appId: string; name: string; settings: Record<string, unknown> }[];
}): ThemeRenderContext {
  const { base } = input;
  let ctx: ThemeRenderContext = {
    ...base,
    appEmbeds: input.appEmbeds,
    metafields: { ...(base.metafields ?? {}) },
  };

  const postCards = input.posts.map((post) => ({
    id: post.id,
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    imageUrl: post.imageUrl,
    publishedAt: post.publishedAt,
    author: post.author,
  }));

  if (input.templateType === "product") {
    const selected =
      input.productPreviews.find((entry) => entry.id === input.resource.productId) ??
      input.productPreviews[0];
    if (selected) {
      ctx.product = selected.product;
      ctx.productImages = selected.images;
      ctx.metafields = {
        ...ctx.metafields,
        product: {
          ...selected.metafields,
          ...metafieldsFor(input.metafields, "product", selected.id),
        },
      };
    }
  }

  if (input.templateType === "collection") {
    const collection =
      input.collections.find((entry) => entry.id === input.resource.collectionId) ??
      input.collections[0];
    if (collection) {
      ctx.collection = {
        name: collection.name,
        slug: collection.slug,
        description: collection.description,
        imageUrl: collection.imageUrl,
        products: ctx.products,
      };
      ctx.metafields = {
        ...ctx.metafields,
        collection: metafieldsFor(input.metafields, "collection", collection.id),
      };
    }
  }

  if (input.templateType === "page" || input.templateType === "list-collections") {
    const page =
      input.pages.find((entry) => entry.id === input.resource.pageId) ?? input.pages[0];
    ctx.page = page
      ? {
          title: page.title,
          content: page.content,
          slug: page.slug,
          imageUrl: null,
        }
      : {
          title: "À propos de la boutique",
          content:
            "Bienvenue ! Cette page est un aperçu de ton modèle. Le contenu réel viendra de la page choisie dans la boutique.",
        };
    if (page) {
      ctx.metafields = {
        ...ctx.metafields,
        page: metafieldsFor(input.metafields, "page", page.id),
      };
    }
  }

  if (input.templateType === "blog") {
    ctx.posts = postCards;
  }

  if (input.templateType === "article") {
    ctx.posts = postCards;
    const post =
      input.posts.find((entry) => entry.id === input.resource.articleId) ?? input.posts[0];
    if (post) {
      ctx.article = {
        title: post.title,
        content: post.content,
        slug: post.slug,
        excerpt: post.excerpt,
        imageUrl: post.imageUrl,
        publishedAt: post.publishedAt,
        author: post.author,
      };
      ctx.metafields = {
        ...ctx.metafields,
        article: metafieldsFor(input.metafields, "article", post.id),
      };
    } else {
      ctx.article = {
        title: "Le premier article de ton journal",
        content:
          "Un aperçu de la mise en page de tes articles : titre, extrait, image et date.",
        imageUrl: base.bannerUrl ?? null,
        author: base.storeName,
        publishedAt: "Aujourd’hui",
      };
    }
  }

  if (input.templateType === "search") {
    ctx.search = {
      query: "nouveauté",
      results: ctx.products.slice(0, 8),
      emptyText: "Aucun produit ne correspond à cette recherche.",
    };
  }

  // Marché : devise, pays, moyens de paiement et prix d'aperçu.
  const market = previewMarketConfig(input.market);
  if (market) {
    const price = (amount: number) =>
      formatMoney(Math.round(amount * market.rate), market.currency, base.localeTag);
    ctx = {
      ...ctx,
      currency: market.currency,
      country: market.country,
      paymentMethods: paymentMethodsForCountry(market.country, base.codEnabled),
      products: ctx.products.map((product) => adjustCard(product, price)),
    };
    if (ctx.product) {
      ctx.product = adjustProduct(ctx.product, price);
    }
    if (ctx.collection) {
      ctx.collection = { ...ctx.collection, products: ctx.products };
    }
    if (ctx.search) {
      ctx.search = { ...ctx.search, results: ctx.products.slice(0, 8) };
    }
  }

  if (input.templateType === "cart") {
    const lines = ctx.products.slice(0, 2).map((product) => ({
      id: product.id,
      name: product.name,
      quantity: 1,
      priceLabel: product.priceLabel,
      imageUrl: product.imageUrl,
    }));
    const subtotal = ctx.products
      .slice(0, 2)
      .reduce((sum, product) => sum + (product.priceAmount ?? 0), 0);
    const rate = market?.rate ?? 1;
    ctx.cart = {
      lines,
      subtotalLabel: formatMoney(
        Math.round(subtotal * rate),
        ctx.currency,
        base.localeTag,
      ),
      count: lines.length,
    };
  }

  return ctx;
}
