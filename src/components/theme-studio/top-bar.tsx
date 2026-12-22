"use client";

import { useState } from "react";
import { Icon, icons, type IconKey } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { PREVIEW_MARKETS, type PreviewMarket } from "@/lib/theme-editor/markets";
import type { ThemeAssignment, ThemeTemplate, ThemeTemplateType } from "@/lib/theme-editor/types";
import type { ThemeCollectionCard, ThemeProductCard } from "@/components/theme-renderer/context";
import { PageSelector } from "@/components/theme-studio/page-selector";
import type {
  PreviewResource,
  StudioDevice,
  StudioPageOption,
  StudioPostOption,
} from "@/components/theme-studio/types";

export type ThemeMenuAction =
  | "rename"
  | "code"
  | "translations"
  | "preview"
  | "share-preview"
  | "versions"
  | "shortcuts"
  | "guide"
  | "download"
  | "duplicate"
  | "reset";

type OpenMenu = "theme" | "market" | "page" | null;

export function TopBar({
  themeName,
  themeStatus,
  themeActive,
  dirty,
  saveState,
  canUndo,
  canRedo,
  device,
  inspect,
  isMobile,
  templates,
  currentTemplate,
  assignments,
  products,
  collections,
  pages,
  posts,
  resource,
  market,
  onDevice,
  onToggleInspect,
  onMarket,
  onBack,
  onSelectTemplate,
  onPreviewResource,
  onCreateTemplate,
  onOpenAssign,
  onRenameTemplate,
  onDuplicateTemplate,
  onDeleteTemplate,
  onEditResource,
  onUndo,
  onRedo,
  onSave,
  onPublish,
  onThemeAction,
  onOpenAI,
  onToggleMobileMenu,
}: {
  themeName: string;
  themeStatus: "draft" | "published";
  themeActive: boolean;
  dirty: boolean;
  saveState: "idle" | "saving" | "saved" | "error";
  canUndo: boolean;
  canRedo: boolean;
  device: StudioDevice;
  inspect: boolean;
  isMobile: boolean;
  templates: ThemeTemplate[];
  currentTemplate: ThemeTemplate;
  assignments: ThemeAssignment[];
  products: ThemeProductCard[];
  collections: ThemeCollectionCard[];
  pages: StudioPageOption[];
  posts: StudioPostOption[];
  resource: PreviewResource;
  market: PreviewMarket;
  onDevice: (device: StudioDevice) => void;
  onToggleInspect: () => void;
  onMarket: (market: PreviewMarket) => void;
  onBack: () => void;
  onSelectTemplate: (templateId: string) => void;
  onPreviewResource: (type: "product" | "collection" | "page" | "article", id: string) => void;
  onCreateTemplate: (type: ThemeTemplateType) => void;
  onOpenAssign: (templateId: string) => void;
  onRenameTemplate: (templateId: string) => void;
  onDuplicateTemplate: (templateId: string) => void;
  onDeleteTemplate: (templateId: string) => void;
  onEditResource?: (type: "product" | "collection" | "page" | "article", id: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onSave: () => void;
  onPublish: () => void;
  onThemeAction: (action: ThemeMenuAction) => void;
  onOpenAI: () => void;
  onToggleMobileMenu: () => void;
}) {
  const [open, setOpen] = useState<OpenMenu>(null);
  const [marketQuery, setMarketQuery] = useState("");

  const marketLabel =
    market === "all"
      ? "Boutique par défaut"
      : PREVIEW_MARKETS.find((entry) => entry.id === market)?.label.split(" · ")[0] ?? "Marché";

  const close = () => setOpen(null);

  const themeItems: { action: ThemeMenuAction; label: string; icon: IconKey }[] = [
    { action: "rename", label: "Renommer le thème", icon: "pencil" },
    { action: "code", label: "Modifier le code", icon: "code" },
    { action: "translations", label: "Contenu du thème par défaut", icon: "text" },
    { action: "preview", label: "Aperçu dans un nouvel onglet", icon: "external" },
    { action: "share-preview", label: "Partager un aperçu", icon: "link" },
    { action: "versions", label: "Historique des versions", icon: "clock" },
    { action: "shortcuts", label: "Raccourcis clavier", icon: "sliders" },
    { action: "guide", label: "Guide de l’éditeur", icon: "file" },
    { action: "download", label: "Télécharger le thème (JSON)", icon: "download" },
    { action: "duplicate", label: "Dupliquer le thème", icon: "copy" },
    { action: "reset", label: "Réinitialiser le thème", icon: "undo" },
  ];

  if (isMobile) {
    return (
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-2">
        <button
          type="button"
          aria-label="Retour aux thèmes"
          className="grid h-9 w-9 place-items-center rounded-lg text-subtle hover:bg-hairline hover:text-fg"
          onClick={onBack}
        >
          <Icon path={icons.chevronLeft} className="h-4 w-4" />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-[0.8rem] font-semibold text-fg">{currentTemplate.name}</p>
          <p className="text-[0.6rem] text-faint">
            {themeName} · {dirty ? "Modifications non enregistrées" : themeActive ? "En ligne" : "Brouillon"}
          </p>
        </div>
        <button
          type="button"
          className="h-8 rounded-lg border border-border px-2.5 text-[0.68rem] font-semibold text-fg"
          disabled={saveState === "saving"}
          onClick={onSave}
        >
          {saveState === "saving" ? "…" : "Enregistrer"}
        </button>
        <button
          type="button"
          aria-label="Menu de l’éditeur"
          className="grid h-9 w-9 place-items-center rounded-lg text-subtle hover:bg-hairline hover:text-fg"
          onClick={onToggleMobileMenu}
        >
          <Icon path={icons.more} className="h-4 w-4" />
        </button>
      </header>
    );
  }

  return (
    <header className="relative z-40 flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-2">
      {/* Gauche */}
      <div className="flex min-w-0 items-center gap-1">
        <button
          type="button"
          aria-label="Retour aux thèmes"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-subtle hover:bg-hairline hover:text-fg"
          onClick={onBack}
          title="Retour aux thèmes"
        >
          <Icon path={icons.chevronLeft} className="h-4 w-4" />
        </button>
        <div className="relative">
          <button
            type="button"
            className="flex h-9 min-w-0 items-center gap-1.5 rounded-lg px-2 text-left hover:bg-hairline"
            aria-expanded={open === "theme"}
            onClick={() => setOpen(open === "theme" ? null : "theme")}
          >
            <span className="max-w-[180px] truncate text-[0.8rem] font-semibold text-fg">
              {themeName}
            </span>
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-[0.58rem] font-semibold",
                themeActive
                  ? "bg-emerald-500/15 text-emerald-400"
                  : themeStatus === "published"
                    ? "bg-brand-500/15 text-brand-300"
                    : "bg-amber-500/15 text-amber-300",
              )}
            >
              {themeActive ? "En ligne" : themeStatus === "published" ? "Publié" : "Brouillon"}
            </span>
            <Icon path={icons.chevronDown} className="h-3 w-3 shrink-0 text-faint" />
          </button>
          {open === "theme" ? (
            <ThemeDropdown
              items={themeItems}
              onPick={(action) => {
                close();
                onThemeAction(action);
              }}
              onClose={close}
            />
          ) : null}
        </div>
      </div>

      {/* Centre */}
      <div className="flex min-w-0 items-center gap-1">
        <div className="relative">
          <button
            type="button"
            className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[0.76rem] font-medium text-subtle hover:bg-hairline hover:text-fg"
            aria-expanded={open === "market"}
            onClick={() => {
              setMarketQuery("");
              setOpen(open === "market" ? null : "market");
            }}
          >
            <Icon path={icons.globe} className="h-3.5 w-3.5" />
            <span className="max-w-[140px] truncate">{marketLabel}</span>
            <Icon path={icons.chevronDown} className="h-3 w-3 text-faint" />
          </button>
          {open === "market" ? (
            <>
              <button
                type="button"
                aria-label="Fermer"
                className="fixed inset-0 z-[60] cursor-default"
                onClick={close}
              />
              <div className="absolute left-0 top-[calc(100%+6px)] z-[70] w-72 rounded-2xl border border-border bg-surface p-2 shadow-2xl">
                <input
                  autoFocus
                  className="mb-1 h-9 w-full rounded-lg border border-border bg-bg-soft px-2.5 text-[0.76rem] text-fg outline-none placeholder:text-faint focus:border-brand-500"
                  placeholder="Rechercher un marché"
                  value={marketQuery}
                  onChange={(event) => setMarketQuery(event.target.value)}
                />
                <MarketOption
                  active={market === "all"}
                  label="Boutique par défaut"
                  icon="store"
                  onClick={() => {
                    onMarket("all");
                    close();
                  }}
                />
                <p className="mt-2 px-2 pb-1 text-[0.6rem] font-bold uppercase tracking-[0.12em] text-faint">
                  Marchés personnalisables
                </p>
                {PREVIEW_MARKETS.filter((entry) => entry.id !== "all")
                  .filter(
                    (entry) =>
                      !marketQuery.trim() ||
                      entry.label.toLowerCase().includes(marketQuery.trim().toLowerCase()),
                  )
                  .map((entry) => (
                    <MarketOption
                      key={entry.id}
                      active={market === entry.id}
                      label={entry.label}
                      icon="globe"
                      onClick={() => {
                        onMarket(entry.id);
                        close();
                      }}
                    />
                  ))}
              </div>
            </>
          ) : null}
        </div>

        <div className="relative">
          <button
            type="button"
            className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[0.76rem] font-medium text-subtle hover:bg-hairline hover:text-fg"
            aria-expanded={open === "page"}
            onClick={() => setOpen(open === "page" ? null : "page")}
          >
            <Icon path={icons.home} className="h-3.5 w-3.5" />
            <span className="max-w-[160px] truncate">{currentTemplate.name}</span>
            <Icon path={icons.chevronDown} className="h-3 w-3 text-faint" />
          </button>
          {open === "page" ? (
            <>
              <button
                type="button"
                aria-label="Fermer"
                className="fixed inset-0 z-[60] cursor-default"
                onClick={close}
              />
              <div className="absolute left-0 top-[calc(100%+6px)] z-[70] w-[380px] max-w-[calc(100vw-16px)] overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
                <PageSelector
                  templates={templates}
                  currentTemplateId={currentTemplate.id}
                  assignments={assignments}
                  products={products}
                  collections={collections}
                  pages={pages}
                  posts={posts}
                  resource={resource}
                  onSelectTemplate={onSelectTemplate}
                  onPreviewResource={onPreviewResource}
                  onCreateTemplate={onCreateTemplate}
                  onOpenAssign={(templateId) => {
                    close();
                    onOpenAssign(templateId);
                  }}
                  onRenameTemplate={(templateId) => {
                    close();
                    onRenameTemplate(templateId);
                  }}
                  onDuplicateTemplate={(templateId) => {
                    close();
                    onDuplicateTemplate(templateId);
                  }}
                  onDeleteTemplate={onDeleteTemplate}
                  onEditResource={onEditResource}
                  onClose={close}
                />
              </div>
            </>
          ) : null}
        </div>
      </div>

      {/* Droite */}
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          aria-label="PASHOVE AI"
          title="PASHOVE AI (Ctrl / ⌘ + .)"
          className="grid h-9 w-9 place-items-center rounded-lg text-subtle hover:bg-hairline hover:text-fg"
          onClick={onOpenAI}
        >
          <Icon path={icons.sparkle} className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Inspecteur"
          aria-pressed={inspect}
          title="Inspecteur (Ctrl / ⌘ + Maj + I)"
          className={cn(
            "grid h-9 w-9 place-items-center rounded-lg",
            inspect ? "bg-brand-500/15 text-brand-300" : "text-subtle hover:bg-hairline hover:text-fg",
          )}
          onClick={onToggleInspect}
        >
          <Icon path={icons.sliders} className="h-4 w-4" />
        </button>
        <div className="hidden items-center rounded-lg bg-bg-soft p-0.5 sm:flex">
          {(
            [
              ["desktop", "monitor", "Ordinateur"],
              ["tablet", "tablet", "Tablette"],
              ["mobile", "phone", "Mobile"],
            ] as const
          ).map(([key, icon, label]) => (
            <button
              key={key}
              type="button"
              aria-label={label}
              title={label}
              aria-pressed={device === key}
              className={cn(
                "grid h-8 w-8 place-items-center rounded-md",
                device === key ? "bg-surface text-fg shadow-sm" : "text-subtle hover:text-fg",
              )}
              onClick={() => onDevice(key)}
            >
              <Icon path={icons[icon]} className="h-3.5 w-3.5" />
            </button>
          ))}
        </div>
        <span className="mx-0.5 hidden h-5 w-px bg-border sm:block" />
        <button
          type="button"
          aria-label="Annuler"
          title="Annuler (Ctrl / ⌘ + Z)"
          disabled={!canUndo}
          className="grid h-9 w-9 place-items-center rounded-lg text-subtle hover:bg-hairline hover:text-fg disabled:opacity-30"
          onClick={onUndo}
        >
          <Icon path={icons.undo} className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Rétablir"
          title="Rétablir (Ctrl / ⌘ + Y)"
          disabled={!canRedo}
          className="grid h-9 w-9 place-items-center rounded-lg text-subtle hover:bg-hairline hover:text-fg disabled:opacity-30"
          onClick={onRedo}
        >
          <Icon path={icons.redo} className="h-4 w-4" />
        </button>
        <button
          type="button"
          className="hidden h-9 items-center gap-1.5 rounded-lg px-2.5 text-[0.74rem] font-medium text-subtle hover:bg-hairline hover:text-fg xl:flex"
          onClick={() => onThemeAction("preview")}
          title="Aperçu dans un nouvel onglet"
        >
          <Icon path={icons.external} className="h-3.5 w-3.5" />
          Aperçu
        </button>
        <button
          type="button"
          disabled={saveState === "saving"}
          className={cn(
            "flex h-9 items-center gap-1.5 rounded-lg px-3 text-[0.74rem] font-semibold disabled:opacity-60",
            dirty
              ? "bg-brand-500 text-white hover:bg-brand-600"
              : "border border-border text-fg hover:border-border-strong",
          )}
          onClick={onSave}
          title="Enregistrer (Ctrl / ⌘ + S)"
        >
          {saveState === "saving"
            ? "Enregistrement…"
            : saveState === "saved" && !dirty
              ? "Enregistré"
              : "Enregistrer"}
        </button>
        <button
          type="button"
          className="hidden h-9 items-center rounded-lg border border-border px-3 text-[0.74rem] font-semibold text-fg hover:border-brand-500 md:flex"
          onClick={onPublish}
        >
          {themeActive ? "Mettre en ligne" : "Publier"}
        </button>
      </div>
    </header>
  );
}

function ThemeDropdown({
  items,
  onPick,
  onClose,
}: {
  items: { action: ThemeMenuAction; label: string; icon: IconKey }[];
  onPick: (action: ThemeMenuAction) => void;
  onClose: () => void;
}) {
  return (
    <>
      <button
        type="button"
        aria-label="Fermer le menu du thème"
        className="fixed inset-0 z-[60] cursor-default"
        onClick={onClose}
      />
      <div className="absolute left-0 top-[calc(100%+6px)] z-[70] w-64 rounded-2xl border border-border bg-surface p-1.5 shadow-2xl">
        {items.map((item) => (
          <button
            key={item.action}
            type="button"
            className={cn(
              "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[0.74rem]",
              item.action === "reset"
                ? "text-red-400 hover:bg-red-500/10"
                : "text-fg hover:bg-hairline",
            )}
            onClick={() => onPick(item.action)}
          >
            <Icon path={icons[item.icon]} className="h-3.5 w-3.5 shrink-0 text-subtle" />
            {item.label}
          </button>
        ))}
      </div>
    </>
  );
}

function MarketOption({
  active,
  label,
  icon,
  onClick,
}: {
  active: boolean;
  label: string;
  icon: IconKey;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={cn(
        "flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[0.76rem]",
        active ? "bg-hairline font-semibold text-fg" : "text-subtle hover:bg-hairline hover:text-fg",
      )}
      onClick={onClick}
    >
      <Icon path={icons[icon]} className="h-3.5 w-3.5 text-faint" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {active ? <Icon path={icons.check} className="h-3.5 w-3.5 text-fg" /> : null}
    </button>
  );
}
