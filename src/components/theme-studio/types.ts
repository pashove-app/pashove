import type {
  ThemeCollectionCard,
  ThemeProductCard,
  ThemeRenderContext,
} from "@/components/theme-renderer/context";
import type { PricedStoreProduct } from "@/lib/storefront/products";
import type { Locale } from "@/i18n/config";
import type {
  DynamicOwner,
  ThemeAppBlock,
  ThemeAppEmbed,
  ThemeAssignment,
  ThemeDocument,
  ThemeSettings,
} from "@/lib/theme-editor/types";

export type StudioDevice = "desktop" | "tablet" | "mobile";

export type StudioPanel = "structure" | "settings" | "theme" | "apps" | "code" | "ai";

export type PreviewResource = {
  productId?: string;
  collectionId?: string;
  pageId?: string;
  articleId?: string;
};

export type StudioMetafield = {
  id?: string;
  owner: DynamicOwner;
  ownerId: string;
  namespace: string;
  key: string;
  label: string;
  value?: unknown;
};

export type StudioPageOption = {
  id: string;
  title: string;
  slug: string;
  content: string;
};

export type StudioPostOption = {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  imageUrl: string | null;
  publishedAt: string | null;
  author: string | null;
};

export type StudioProductPreview = {
  id: string;
  product: PricedStoreProduct;
  images: string[];
  metafields: Record<string, unknown>;
};

export type StudioFieldContext = {
  storeId: string;
  storeSlug: string;
  products: ThemeProductCard[];
  collections: ThemeCollectionCard[];
  pages: StudioPageOption[];
  posts: StudioPostOption[];
  metafields: StudioMetafield[];
  settings: ThemeSettings;
  onCreateMetafield?: (input: {
    ownerType: DynamicOwner;
    ownerId: string;
    key: string;
    value: string;
  }) => Promise<StudioMetafield | null>;
};

export type StudioProps = {
  themeId: string;
  themeName: string;
  themeStatus: "draft" | "published";
  themeActive: boolean;
  initialDocument: ThemeDocument;
  locale: Locale;
  store: {
    id: string;
    name: string;
    slug: string;
    currency: string;
    country: string;
    codEnabled: boolean;
  };
  renderContext: ThemeRenderContext;
  products: ThemeProductCard[];
  collections: ThemeCollectionCard[];
  productPreviews: StudioProductPreview[];
  pages: StudioPageOption[];
  posts: StudioPostOption[];
  metafields: StudioMetafield[];
  appEmbeds: ThemeAppEmbed[];
  appBlocks: ThemeAppBlock[];
  assignments: ThemeAssignment[];
};

export type StudioClipboard =
  | { kind: "section"; section: import("@/lib/theme-editor/types").ThemeSectionInstance }
  | { kind: "block"; block: import("@/lib/theme-editor/types").ThemeBlockInstance }
  | null;

export type StudioModal =
  | { kind: "add-section"; area: "header" | "footer" | "template"; templateId?: string; afterId?: string | null; market?: string | null }
  | { kind: "add-block"; area: "header" | "footer" | "template"; templateId?: string; sectionId: string; afterBlockId?: string | null; parentBlockId?: string | null }
  | { kind: "new-template"; type: import("@/lib/theme-editor/types").ThemeTemplateType }
  | { kind: "assign-template"; templateId: string }
  | { kind: "rename-section"; location: import("@/lib/theme-studio/selection").SectionLocation; current: string }
  | { kind: "rename-block"; location: import("@/lib/theme-studio/selection").SectionLocation; blockId: string; current: string }
  | { kind: "rename-template"; templateId: string; current: string }
  | { kind: "rename-theme"; current: string }
  | { kind: "versions" }
  | { kind: "shortcuts" }
  | { kind: "help" }
  | { kind: "preview-link"; url: string }
  | { kind: "confirm"; title: string; body: string; confirmLabel: string; danger?: boolean; onConfirm: () => void };

export type { ThemeAppBlock, ThemeAppEmbed, ThemeAssignment };
