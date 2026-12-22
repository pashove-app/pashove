"use client";

import { useMemo, useState } from "react";
import { Icon, icons, type IconKey } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { templateLabel } from "@/lib/theme-editor/defaults";
import type {
  ThemeAssignment,
  ThemeTemplate,
  ThemeTemplateType,
} from "@/lib/theme-editor/types";
import type { ThemeCollectionCard, ThemeProductCard } from "@/components/theme-renderer/context";
import type {
  PreviewResource,
  StudioPageOption,
  StudioPostOption,
} from "@/components/theme-studio/types";

type ResourceType = "product" | "collection" | "page" | "article";

type Category = {
  type: ThemeTemplateType;
  label: string;
  icon: IconKey;
  resource?: ResourceType;
  /** Plusieurs pages réelles de ce type (liste des pages, articles…). */
  resourceLabel?: string;
};

const CATEGORIES: Category[] = [
  { type: "index", label: "Page d’accueil", icon: "home" },
  { type: "product", label: "Produits", icon: "tag", resource: "product", resourceLabel: "Aperçu avec un produit" },
  { type: "collection", label: "Collections", icon: "layers", resource: "collection", resourceLabel: "Aperçu avec une collection" },
  { type: "list-collections", label: "Liste des collections", icon: "grid" },
  { type: "page", label: "Pages", icon: "file", resource: "page", resourceLabel: "Aperçu avec une page" },
  { type: "blog", label: "Blogs", icon: "text" },
  { type: "article", label: "Articles de blog", icon: "pencil", resource: "article", resourceLabel: "Aperçu avec un article" },
  { type: "cart", label: "Panier", icon: "cart" },
  { type: "search", label: "Recherche", icon: "search" },
  { type: "password", label: "Mot de passe", icon: "lock" },
  { type: "404", label: "Page 404", icon: "warning" },
];

export function PageSelector({
  templates,
  currentTemplateId,
  assignments,
  products,
  collections,
  pages,
  posts,
  resource,
  onSelectTemplate,
  onPreviewResource,
  onCreateTemplate,
  onOpenAssign,
  onRenameTemplate,
  onDuplicateTemplate,
  onDeleteTemplate,
  onEditResource,
  onClose,
}: {
  templates: ThemeTemplate[];
  currentTemplateId: string;
  assignments: ThemeAssignment[];
  products: ThemeProductCard[];
  collections: ThemeCollectionCard[];
  pages: StudioPageOption[];
  posts: StudioPostOption[];
  resource: PreviewResource;
  onSelectTemplate: (templateId: string) => void;
  onPreviewResource: (type: ResourceType, id: string) => void;
  onCreateTemplate: (type: ThemeTemplateType) => void;
  onOpenAssign: (templateId: string) => void;
  onRenameTemplate: (templateId: string) => void;
  onDuplicateTemplate: (templateId: string) => void;
  onDeleteTemplate: (templateId: string) => void;
  onEditResource?: (type: ResourceType, id: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<ThemeTemplateType | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);

  const needle = query.trim().toLowerCase();

  const resourcesFor = (type: ResourceType) => {
    if (type === "product") return products.map((entry) => ({ id: entry.id, label: entry.name, hint: entry.priceLabel }));
    if (type === "collection") return collections.map((entry) => ({ id: entry.id, label: entry.name, hint: `${entry.productCount} produit(s)` }));
    if (type === "page") return pages.map((entry) => ({ id: entry.id, label: entry.title, hint: entry.slug }));
    return posts.map((entry) => ({ id: entry.id, label: entry.title, hint: entry.publishedAt ?? "Brouillon" }));
  };

  const selectedResourceId =
    resource.productId && view === "product"
      ? resource.productId
      : resource.collectionId && view === "collection"
        ? resource.collectionId
        : resource.pageId && view === "page"
          ? resource.pageId
          : resource.articleId && view === "article"
            ? resource.articleId
            : null;

  const filteredTemplates = useMemo(
    () =>
      templates.filter((template) => {
        if (!needle) return true;
        return (
          template.name.toLowerCase().includes(needle) ||
          templateLabel(template.type).toLowerCase().includes(needle) ||
          template.type.toLowerCase().includes(needle)
        );
      }),
    [templates, needle],
  );

  const selectCategory = (category: Category) => {
    const list = templates.filter((template) => template.type === category.type);
    if (!category.resource && list.length <= 1) {
      if (list[0]) onSelectTemplate(list[0].id);
      onClose();
      return;
    }
    setView(category.type);
    setMenuFor(null);
  };

  const categoryForView = view ? CATEGORIES.find((entry) => entry.type === view) : null;

  return (
    <div className="flex max-h-[min(72vh,600px)] flex-col">
      <div className="border-b border-border p-2.5">
        <div className="relative">
          <Icon
            path={icons.search}
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint"
          />
          <input
            autoFocus
            className="h-9 w-full rounded-lg border border-border bg-bg-soft pl-8 pr-2.5 text-[0.78rem] text-fg outline-none placeholder:text-faint focus:border-brand-500"
            placeholder="Rechercher dans la boutique en ligne"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              if (event.target.value && view) setView(null);
            }}
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-1.5" onClick={() => menuFor && setMenuFor(null)}>
        {needle ? (
          <div className="grid gap-0.5">
            {filteredTemplates.map((template) => (
              <button
                key={template.id}
                type="button"
                className={cn(
                  "flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[0.78rem]",
                  template.id === currentTemplateId
                    ? "bg-brand-500/12 font-semibold text-fg"
                    : "text-subtle hover:bg-hairline hover:text-fg",
                )}
                onClick={() => {
                  onSelectTemplate(template.id);
                  onClose();
                }}
              >
                <Icon path={icons.file} className="h-3.5 w-3.5 text-faint" />
                <span className="min-w-0 flex-1 truncate">{template.name}</span>
                <span className="text-[0.62rem] text-faint">{templateLabel(template.type)}</span>
              </button>
            ))}
            {(["product", "collection", "page", "article"] as ResourceType[]).flatMap((type) =>
              resourcesFor(type)
                .filter(
                  (entry) =>
                    entry.label.toLowerCase().includes(needle) ||
                    entry.hint?.toLowerCase().includes(needle),
                )
                .slice(0, 6)
                .map((entry) => {
                  const category = CATEGORIES.find((c) => c.resource === type)!;
                  return (
                    <div key={`${type}:${entry.id}`} className="flex items-center gap-0.5">
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[0.78rem] text-subtle hover:bg-hairline hover:text-fg"
                        onClick={() => {
                          onPreviewResource(type, entry.id);
                          setView(type);
                          setQuery("");
                          onClose();
                        }}
                      >
                        <Icon path={icons[category.icon]} className="h-3.5 w-3.5 text-faint" />
                        <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                        <span className="text-[0.62rem] text-faint">{category.label}</span>
                      </button>
                      {onEditResource ? (
                        <button
                          type="button"
                          aria-label={`Modifier ${entry.label}`}
                          title="Modifier"
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-faint hover:bg-hairline hover:text-fg"
                          onClick={() => {
                            onEditResource(type, entry.id);
                            onClose();
                          }}
                        >
                          <Icon path={icons.pencil} className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  );
                }),
            )}
          </div>
        ) : view && categoryForView ? (
          <div className="grid gap-1">
            <button
              type="button"
              className="flex items-center gap-1.5 rounded-lg px-2 py-2 text-left text-[0.78rem] font-semibold text-fg hover:bg-hairline"
              onClick={() => {
                setView(null);
                setMenuFor(null);
              }}
            >
              <Icon path={icons.chevronLeft} className="h-3.5 w-3.5" />
              {categoryForView.label}
            </button>

            <p className="px-2 pt-1 text-[0.6rem] font-bold uppercase tracking-[0.12em] text-faint">
              Modèles
            </p>
            {templates
              .filter((template) => template.type === view)
              .map((template) => {
                const isDefault = templates.find((entry) => entry.type === view)?.id === template.id;
                const count = templates.filter((entry) => entry.type === view).length;
                const assignmentCount = assignments.filter(
                  (assignment) => assignment.templateKey === template.id,
                ).length;
                return (
                  <div key={template.id} className="relative flex items-center gap-1">
                    <button
                      type="button"
                      className={cn(
                        "flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[0.78rem]",
                        template.id === currentTemplateId
                          ? "bg-brand-500/12 font-semibold text-fg"
                          : "text-subtle hover:bg-hairline hover:text-fg",
                      )}
                      onClick={() => {
                        onSelectTemplate(template.id);
                        onClose();
                      }}
                    >
                      <Icon path={icons.file} className="h-3.5 w-3.5 shrink-0 text-faint" />
                      <span className="min-w-0 flex-1 truncate">{template.name}</span>
                      {isDefault ? (
                        <span className="rounded-full bg-hairline px-1.5 py-0.5 text-[0.58rem] font-medium text-subtle">
                          Par défaut
                        </span>
                      ) : (
                        <span className="rounded-full bg-brand-500/12 px-1.5 py-0.5 text-[0.58rem] font-medium text-brand-400">
                          Personnalisé
                        </span>
                      )}
                      {assignmentCount > 0 ? (
                        <span className="text-[0.6rem] text-faint">{assignmentCount} affecté(s)</span>
                      ) : null}
                    </button>
                    <button
                      type="button"
                      className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-faint hover:bg-hairline hover:text-fg"
                      aria-label={`Options du modèle ${template.name}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        setMenuFor(menuFor === template.id ? null : template.id);
                      }}
                    >
                      <Icon path={icons.more} className="h-3.5 w-3.5" />
                    </button>
                    {menuFor === template.id ? (
                      <div className="absolute right-0 top-8 z-30 w-48 rounded-xl border border-border bg-surface p-1 shadow-2xl">
                        {categoryForView.resource ? (
                          <button
                            type="button"
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[0.72rem] text-fg hover:bg-hairline"
                            onClick={() => {
                              setMenuFor(null);
                              onOpenAssign(template.id);
                            }}
                          >
                            <Icon path={icons.link} className="h-3.5 w-3.5 text-subtle" />
                            Affecter à une ressource
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[0.72rem] text-fg hover:bg-hairline"
                          onClick={() => {
                            setMenuFor(null);
                            onRenameTemplate(template.id);
                          }}
                        >
                          <Icon path={icons.pencil} className="h-3.5 w-3.5 text-subtle" />
                          Renommer
                        </button>
                        <button
                          type="button"
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[0.72rem] text-fg hover:bg-hairline"
                          onClick={() => {
                            setMenuFor(null);
                            onDuplicateTemplate(template.id);
                          }}
                        >
                          <Icon path={icons.copy} className="h-3.5 w-3.5 text-subtle" />
                          Dupliquer
                        </button>
                        <button
                          type="button"
                          disabled={!isDefault ? false : count <= 1}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[0.72rem] text-red-400 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                          onClick={() => {
                            setMenuFor(null);
                            onDeleteTemplate(template.id);
                          }}
                        >
                          <Icon path={icons.trash} className="h-3.5 w-3.5" />
                          Supprimer
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}

            <button
              type="button"
              className="mt-1 flex items-center gap-1.5 rounded-lg px-2 py-2 text-left text-[0.74rem] font-semibold text-brand-400 hover:bg-brand-500/10"
              onClick={() => onCreateTemplate(view)}
            >
              <Icon path={icons.plus} className="h-3.5 w-3.5" />
              Créer un modèle
            </button>

            {categoryForView.resource ? (
              <>
                <p className="mt-2 border-t border-border px-2 pt-3 text-[0.6rem] font-bold uppercase tracking-[0.12em] text-faint">
                  {categoryForView.resourceLabel}
                </p>
                {resourcesFor(categoryForView.resource)
                  .slice(0, 60)
                  .map((entry) => (
                    <div key={entry.id} className="flex items-center gap-0.5">
                      <button
                        type="button"
                        className={cn(
                          "flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[0.76rem]",
                          entry.id === selectedResourceId
                            ? "bg-brand-500/12 font-semibold text-fg"
                            : "text-subtle hover:bg-hairline hover:text-fg",
                        )}
                        onClick={() => {
                          onPreviewResource(categoryForView.resource!, entry.id);
                          onClose();
                        }}
                      >
                        <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                        {entry.hint ? (
                          <span className="shrink-0 text-[0.62rem] text-faint">{entry.hint}</span>
                        ) : null}
                        {entry.id === selectedResourceId ? (
                          <Icon path={icons.check} className="h-3.5 w-3.5 text-brand-400" />
                        ) : null}
                      </button>
                      {onEditResource ? (
                        <button
                          type="button"
                          aria-label={`Modifier ${entry.label}`}
                          title="Modifier"
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-faint hover:bg-hairline hover:text-fg"
                          onClick={() => {
                            onEditResource(categoryForView.resource!, entry.id);
                            onClose();
                          }}
                        >
                          <Icon path={icons.pencil} className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                {resourcesFor(categoryForView.resource).length === 0 ? (
                  <p className="px-2.5 py-2 text-[0.7rem] text-faint">
                    Aucune ressource réelle. L’aperçu utilise un contenu de démonstration.
                  </p>
                ) : null}
              </>
            ) : null}
          </div>
        ) : (
          <div className="grid gap-0.5">
            {CATEGORIES.map((category) => {
              const list = templates.filter((template) => template.type === category.type);
              const active = list.some((template) => template.id === currentTemplateId);
              const hasChildren = Boolean(category.resource) || list.length > 1;
              return (
                <button
                  key={category.type}
                  type="button"
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-left text-[0.8rem]",
                    active
                      ? "bg-brand-500/12 font-semibold text-fg"
                      : "text-subtle hover:bg-hairline hover:text-fg",
                  )}
                  onClick={() => selectCategory(category)}
                >
                  <Icon
                    path={icons[category.icon]}
                    className={cn("h-4 w-4 shrink-0", active ? "text-brand-400" : "text-faint")}
                  />
                  <span className="min-w-0 flex-1 truncate">{category.label}</span>
                  {list.length > 1 ? (
                    <span className="rounded-full bg-hairline px-1.5 py-0.5 text-[0.58rem] text-subtle">
                      {list.length}
                    </span>
                  ) : null}
                  {hasChildren ? (
                    <Icon path={icons.chevronRight} className="h-3.5 w-3.5 text-faint" />
                  ) : null}
                </button>
              );
            })}

            <button
              type="button"
              className="mt-1 flex items-center gap-1.5 border-t border-border px-2.5 pt-3 pb-1 text-left text-[0.74rem] font-semibold text-brand-400 hover:text-brand-300"
              onClick={() => {
                const current = templates.find((template) => template.id === currentTemplateId);
                onCreateTemplate(current?.type ?? "product");
              }}
            >
              <Icon path={icons.plus} className="h-3.5 w-3.5" />
              Créer un modèle
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
