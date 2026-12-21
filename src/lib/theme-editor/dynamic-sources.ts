import type { DynamicOwner } from "@/lib/theme-editor/types";

/**
 * Sources dynamiques du thème.
 *
 * Un champ de section ou de bloc peut être connecté à une donnée réelle de la
 * boutique plutôt qu’à un texte figé : titre d’un produit, prix, description
 * d’une collection, méta-champ, nom de la boutique…
 *
 * Les valeurs résolues sont stockées dans `context.metafields[owner]` sous des
 * clés réservées préfixées par `@` (ex. `@title`, `@price`). Les méta-champs
 * réels gardent leur clé `namespace.key`, sans collision possible.
 */

export type DynamicAttributeOption = {
  value: string;
  label: string;
};

export const DYNAMIC_ATTRIBUTES: Record<DynamicOwner, DynamicAttributeOption[]> = {
  product: [
    { value: "title", label: "Titre du produit" },
    { value: "description", label: "Description" },
    { value: "price", label: "Prix" },
    { value: "compare_at_price", label: "Prix barré" },
    { value: "vendor", label: "Vendeur / boutique source" },
    { value: "product_type", label: "Type de produit" },
    { value: "image", label: "Image principale" },
    { value: "url", label: "Adresse du produit" },
    { value: "slug", label: "Identifiant d’URL" },
  ],
  collection: [
    { value: "title", label: "Nom de la collection" },
    { value: "description", label: "Description" },
    { value: "image", label: "Image de la collection" },
    { value: "url", label: "Adresse de la collection" },
    { value: "count", label: "Nombre de produits" },
  ],
  page: [
    { value: "title", label: "Titre de la page" },
    { value: "content", label: "Contenu de la page" },
    { value: "image", label: "Image de la page" },
    { value: "url", label: "Adresse de la page" },
  ],
  article: [
    { value: "title", label: "Titre de l’article" },
    { value: "excerpt", label: "Extrait" },
    { value: "content", label: "Contenu" },
    { value: "image", label: "Image de couverture" },
    { value: "author", label: "Auteur" },
    { value: "date", label: "Date de publication" },
    { value: "url", label: "Adresse de l’article" },
  ],
  shop: [
    { value: "name", label: "Nom de la boutique" },
    { value: "description", label: "Description de la boutique" },
    { value: "email", label: "E-mail de contact" },
    { value: "phone", label: "Téléphone" },
    { value: "currency", label: "Devise" },
    { value: "country", label: "Pays" },
    { value: "url", label: "Adresse de la boutique" },
  ],
};

export const DYNAMIC_OWNER_LABELS: Record<DynamicOwner, string> = {
  product: "Produit",
  collection: "Collection",
  page: "Page",
  article: "Article",
  shop: "Boutique",
};

export function builtinSourceKey(attribute: string): string {
  return `@${attribute}`;
}

export function metafieldSourceKey(namespace: string, key: string): string {
  return `${namespace}.${key}`;
}

function stringify(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return "";
  }
}

/**
 * Résout une source dynamique à partir des cartes de méta-données enrichies.
 * Retombe sur la valeur de repli si la donnée est absente ou vide.
 */
export function resolveDynamicSource(
  ref: {
    owner: DynamicOwner;
    attribute: string;
    fallback?: string;
  },
  metafields: Record<string, Record<string, unknown>> | undefined,
): string {
  const fallback = ref.fallback ?? "";
  const map = metafields?.[ref.owner];
  if (!map) return fallback;

  const key = ref.attribute.startsWith("metafield:")
    ? ref.attribute.slice("metafield:".length)
    : builtinSourceKey(ref.attribute);

  const value = map[key];
  if (value === null || value === undefined) return fallback;
  const text = stringify(value);
  return text === "" ? fallback : text;
}

export function attributeLabel(owner: DynamicOwner, attribute: string): string {
  if (attribute.startsWith("metafield:")) return `Méta-champ · ${attribute.slice(10)}`;
  return (
    DYNAMIC_ATTRIBUTES[owner].find((entry) => entry.value === attribute)?.label ??
    attribute
  );
}

/**
 * Construit les cartes de sources intégrées pour le moteur de rendu à partir
 * des données réelles du contexte (produit affiché, collection, page, article,
 * boutique). Appelée par `ThemeDocumentRenderer`, donc identique en aperçu et
 * sur la vitrine.
 */
export function buildBuiltinSourceMaps(input: {
  storeName?: string;
  description?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  currency?: string;
  country?: string;
  homePath?: string;
  product?: {
    name?: string;
    slug?: string;
    description?: string | null;
    priceLabel?: string;
    compareAtLabel?: string | null;
    product_type?: string;
    partner_store?: { name?: string } | null;
  } | null;
  productImages?: string[];
  collection?: {
    name?: string;
    slug?: string;
    description?: string | null;
    imageUrl?: string | null;
    products?: unknown[];
  } | null;
  page?: {
    title?: string;
    content?: string;
    imageUrl?: string | null;
    slug?: string;
  } | null;
  article?: {
    title?: string;
    content?: string;
    excerpt?: string | null;
    imageUrl?: string | null;
    author?: string | null;
    publishedAt?: string | null;
    slug?: string;
  } | null;
}): Record<DynamicOwner, Record<string, unknown>> {
  const home = input.homePath ?? "";
  const product = input.product;
  const collection = input.collection;
  const page = input.page;
  const article = input.article;

  return {
    shop: {
      "@name": input.storeName ?? "",
      "@description": input.description ?? "",
      "@email": input.contactEmail ?? "",
      "@phone": input.contactPhone ?? "",
      "@currency": input.currency ?? "",
      "@country": input.country ?? "",
      "@url": home,
    },
    product: product
      ? {
          "@title": product.name ?? "",
          "@description": product.description ?? "",
          "@price": product.priceLabel ?? "",
          "@compare_at_price": product.compareAtLabel ?? "",
          "@vendor": product.partner_store?.name ?? "",
          "@product_type": product.product_type ?? "",
          "@image": input.productImages?.[0] ?? "",
          "@url": `${home}/products/${product.slug ?? ""}`,
          "@slug": product.slug ?? "",
        }
      : {},
    collection: collection
      ? {
          "@title": collection.name ?? "",
          "@description": collection.description ?? "",
          "@image": collection.imageUrl ?? "",
          "@url": `${home}/collections/${collection.slug ?? ""}`,
          "@count": collection.products?.length ?? 0,
        }
      : {},
    page: page
      ? {
          "@title": page.title ?? "",
          "@content": page.content ?? "",
          "@image": page.imageUrl ?? "",
          "@url": `${home}/pages/${page.slug ?? ""}`,
        }
      : {},
    article: article
      ? {
          "@title": article.title ?? "",
          "@content": article.content ?? "",
          "@excerpt": article.excerpt ?? "",
          "@image": article.imageUrl ?? "",
          "@author": article.author ?? "",
          "@date": article.publishedAt ?? "",
          "@url": `${home}/blog/${article.slug ?? ""}`,
        }
      : {},
  };
}
