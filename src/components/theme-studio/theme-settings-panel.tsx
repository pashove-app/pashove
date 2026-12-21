"use client";

import { useEffect, useState } from "react";
import { Icon, icons } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { STYLE_PRESETS } from "@/lib/theme-editor/defaults";
import { FONT_OPTIONS } from "@/lib/theme-editor/schema";
import type {
  FieldSchema,
  ThemePalette,
  ThemeSettings,
} from "@/lib/theme-editor/types";
import { FieldControl } from "@/components/theme-studio/field-control";
import type { StudioFieldContext } from "@/components/theme-studio/types";

const SECTION = "rounded-xl border border-border bg-bg-soft/40";

const PALETTE_ROLES: { key: keyof ThemePalette; label: string }[] = [
  { key: "background", label: "Arrière-plan" },
  { key: "text", label: "Texte principal" },
  { key: "muted", label: "Texte secondaire" },
  { key: "accent", label: "Accent" },
  { key: "buttonBg", label: "Bouton — fond" },
  { key: "buttonText", label: "Bouton — texte" },
  { key: "border", label: "Bordures" },
  { key: "badgePromo", label: "Badge promo" },
  { key: "badgeSoldOut", label: "Badge épuisé" },
  { key: "badgeNew", label: "Badge nouveau" },
];

const TRANSLATION_GROUPS: { label: string; keys: [string, string][] }[] = [
  {
    label: "Navigation",
    keys: [
      ["navHome", "Accueil"],
      ["navProducts", "Produits"],
      ["navCollections", "Collections"],
      ["navAbout", "À propos"],
      ["navContact", "Contact"],
    ],
  },
  {
    label: "Produits",
    keys: [
      ["addToCart", "Ajouter au panier"],
      ["viewCart", "Voir le panier"],
      ["searchTitle", "Rechercher"],
    ],
  },
  {
    label: "Panier",
    keys: [
      ["emptyCart", "Ton panier est vide"],
      ["freeShipping", "Livraison offerte"],
    ],
  },
  {
    label: "Newsletter",
    keys: [
      ["newsletterPlaceholder", "ton@email.com"],
      ["newsletterButton", "S’inscrire"],
    ],
  },
  {
    label: "Pied de page",
    keys: [["footerRights", "Tous droits réservés"]],
  },
];

const FONT_FIELD = (key: "headingFont" | "bodyFont", label: string): FieldSchema => ({
  key,
  label,
  type: "font_picker",
  tab: "typography",
  options: FONT_OPTIONS,
  defaultValue: "sans",
});

function field(
  key: string,
  label: string,
  type: FieldSchema["type"],
  extra: Partial<FieldSchema> = {},
): FieldSchema {
  return {
    key,
    label,
    type,
    tab: "content",
    defaultValue: "",
    ...extra,
  };
}

function Accordion({
  id,
  title,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  open: boolean;
  onToggle: (id: string) => void;
  children: React.ReactNode;
}) {
  return (
    <section className={SECTION} data-theme-category={id} id={`theme-cat-${id}`}>
      <button
        type="button"
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
        aria-expanded={open}
        onClick={() => onToggle(id)}
      >
        <span className="text-[0.76rem] font-semibold text-fg">{title}</span>
        <Icon
          path={icons.chevronDown}
          className={cn("h-3.5 w-3.5 text-faint transition-transform", open ? "rotate-180" : "")}
        />
      </button>
      {open ? <div className="grid gap-3 border-t border-border px-3 py-3">{children}</div> : null}
    </section>
  );
}

function PalettePreview({ palette }: { palette: ThemePalette }) {
  return (
    <div
      className="grid h-full w-full place-items-center rounded-lg border border-black/5"
      style={{ background: palette.background, color: palette.text }}
    >
      <div className="flex flex-col items-center gap-1.5">
        <span className="text-[1.05rem] font-semibold leading-none" style={{ fontFamily: "serif" }}>
          Aa
        </span>
        <span className="flex gap-1">
          <span
            className="h-2 w-5 rounded-full"
            style={{ background: palette.buttonBg }}
          />
          <span
            className="h-2 w-5 rounded-full border"
            style={{ borderColor: palette.border, background: palette.accent }}
          />
        </span>
      </div>
    </div>
  );
}

export function ThemeSettingsPanel({
  settings,
  context,
  onChange,
  onAddPalette,
  onUpdatePalette,
  onDuplicatePalette,
  onRemovePalette,
  onApplyPreset,
  focusCategory,
}: {
  settings: ThemeSettings;
  context: StudioFieldContext;
  onChange: (patch: Partial<ThemeSettings>, key?: string) => void;
  onAddPalette: () => void;
  onUpdatePalette: (paletteId: string, patch: Partial<ThemePalette>) => void;
  onDuplicatePalette: (paletteId: string) => void;
  onRemovePalette: (paletteId: string) => void;
  onApplyPreset: (presetId: ThemeSettings["stylePreset"]) => void;
  focusCategory?: string | null;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({ colors: true });
  const [editingPaletteId, setEditingPaletteId] = useState<string>(
    settings.activePaletteId || settings.palettes[0]?.id || "",
  );
  const [query, setQuery] = useState("");
  const [translationsOpen, setTranslationsOpen] = useState(false);

  useEffect(() => {
    if (!focusCategory) return;
    const category = focusCategory;
    const timer = window.setTimeout(() => {
      setOpen((current) => ({ ...current, [category]: true }));
      if (category === "translations") setTranslationsOpen(true);
      const target = window.document.getElementById(
        category === "translations" ? "theme-cat-translations" : `theme-cat-${category}`,
      );
      target?.scrollIntoView({ block: "start", behavior: "smooth" });
    }, 30);
    return () => window.clearTimeout(timer);
  }, [focusCategory]);

  const toggle = (id: string) => setOpen((current) => ({ ...current, [id]: !current[id] }));
  const editing =
    settings.palettes.find((palette) => palette.id === editingPaletteId) ??
    settings.palettes[0];

  const local = (
    key: keyof ThemeSettings,
    label: string,
    type: FieldSchema["type"],
    extra: Partial<FieldSchema> = {},
  ) => (
    <FieldControl
      key={String(key)}
      field={field(key, label, type, extra)}
      value={settings[key] as never}
      context={context}
      onChange={(value) => onChange({ [key]: value } as Partial<ThemeSettings>, String(key))}
    />
  );

  const term = query.trim().toLowerCase();
  const maxPalettes = 21;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-border px-3 py-3">
        <p className="text-[0.64rem] font-medium uppercase tracking-[0.12em] text-faint">
          Paramètres du thème
        </p>
        <h2 className="mt-0.5 text-[0.95rem] font-semibold text-fg">Apparence de la boutique</h2>
        <p className="mt-1 text-[0.68rem] leading-relaxed text-subtle">
          Ces réglages s’appliquent à toutes les pages qui ne les remplacent pas.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="grid gap-2 p-3">
          <Accordion id="logo" title="Logo et identité" open={open.logo === true} onToggle={toggle}>
            {local("logoUrl", "Logo", "image")}
            {local("logoAlt", "Texte alternatif du logo", "text")}
            {local("logoWidth", "Largeur du logo", "range", { min: 16, max: 200, defaultValue: 40, unit: "px" })}
            {local("mobileLogoUrl", "Logo mobile", "image")}
            {local(
              "logoPosition",
              "Position du logo",
              "select",
              {
                options: [
                  { value: "left", label: "Gauche" },
                  { value: "center", label: "Centre" },
                ],
                defaultValue: "left",
              },
            )}
            {local("faviconUrl", "Favicon", "image", {
              help: "Image carrée, lisible en petit (32×32 recommandé).",
            })}
          </Accordion>

          <Accordion id="colors" title="Couleurs" open={open.colors === true} onToggle={toggle}>
            <p className="text-[0.68rem] leading-relaxed text-subtle">
              Les schémas de couleurs s’appliquent à la boutique et peuvent être choisis section par section.
            </p>
            <div className="grid grid-cols-3 gap-2">
              {settings.palettes.map((palette, index) => {
                const active = settings.activePaletteId === palette.id;
                const selected = editing?.id === palette.id;
                return (
                  <button
                    key={palette.id}
                    type="button"
                    className={cn(
                      "group grid gap-1 rounded-xl p-0.5 text-left",
                      selected ? "ring-2 ring-brand-500" : "hover:ring-1 hover:ring-border-strong",
                    )}
                    onClick={() => setEditingPaletteId(palette.id)}
                    aria-label={`Modifier ${palette.name}`}
                  >
                    <div className="relative aspect-square w-full overflow-hidden rounded-lg">
                      <PalettePreview palette={palette} />
                      {active ? (
                        <span className="absolute right-1 top-1 grid h-4 w-4 place-items-center rounded-full bg-brand-500 text-white">
                          <Icon path={icons.check} className="h-2.5 w-2.5" />
                        </span>
                      ) : null}
                    </div>
                    <span className="truncate px-0.5 text-[0.6rem] text-subtle">
                      {palette.name || `Schéma ${index + 1}`}
                    </span>
                  </button>
                );
              })}
              {settings.palettes.length < maxPalettes ? (
                <button
                  type="button"
                  className="grid aspect-square place-items-center rounded-xl border border-dashed border-border text-subtle hover:border-brand-500 hover:text-fg"
                  onClick={onAddPalette}
                  aria-label="Ajouter un schéma"
                >
                  <Icon path={icons.plus} className="h-4 w-4" />
                </button>
              ) : null}
            </div>

            {editing ? (
              <div className="grid gap-2 rounded-xl border border-border bg-surface p-3">
                <div className="flex items-center gap-2">
                  <input
                    className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1 py-1 text-[0.8rem] font-semibold text-fg outline-none hover:border-border focus:border-brand-500"
                    value={editing.name}
                    aria-label="Nom du schéma"
                    onChange={(event) => onUpdatePalette(editing.id, { name: event.target.value })}
                  />
                  {settings.activePaletteId === editing.id ? (
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[0.6rem] font-semibold text-emerald-400">
                      Actif
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="rounded-full bg-brand-500 px-2.5 py-1 text-[0.62rem] font-semibold text-white hover:bg-brand-600"
                      onClick={() =>
                        onChange({ activePaletteId: editing.id }, "activePaletteId")
                      }
                    >
                      Utiliser
                    </button>
                  )}
                </div>
                <div className="grid gap-1.5">
                  {PALETTE_ROLES.map((role) => {
                    const value = editing[role.key] as string;
                    return (
                      <div key={String(role.key)} className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label={role.label}
                          className="h-7 w-8 shrink-0 cursor-pointer rounded-md border border-border bg-bg-soft p-0.5"
                          value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : "#000000"}
                          onChange={(event) =>
                            onUpdatePalette(editing.id, {
                              [role.key]: event.target.value.toUpperCase(),
                            } as Partial<ThemePalette>)
                          }
                        />
                        <span className="w-24 shrink-0 truncate text-[0.66rem] text-subtle">
                          {role.label}
                        </span>
                        <input
                          className="h-7 min-w-0 flex-1 rounded-md border border-border bg-bg-soft px-1.5 font-mono text-[0.64rem] uppercase text-fg outline-none focus:border-brand-500"
                          value={value}
                          onChange={(event) =>
                            onUpdatePalette(editing.id, {
                              [role.key]: event.target.value.toUpperCase(),
                            } as Partial<ThemePalette>)
                          }
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    className="h-8 flex-1 rounded-lg border border-border text-[0.68rem] font-medium text-subtle hover:border-border-strong hover:text-fg"
                    onClick={() => onDuplicatePalette(editing.id)}
                  >
                    Dupliquer
                  </button>
                  <button
                    type="button"
                    disabled={settings.palettes.length <= 1}
                    className="h-8 flex-1 rounded-lg border border-red-500/25 text-[0.68rem] font-medium text-red-400 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                    onClick={() => onRemovePalette(editing.id)}
                  >
                    Supprimer
                  </button>
                </div>
              </div>
            ) : null}
          </Accordion>

          <Accordion id="typography" title="Typographie" open={open.typography === true} onToggle={toggle}>
            <FieldControl
              field={FONT_FIELD("headingFont", "Police des titres")}
              value={settings.headingFont}
              context={context}
              onChange={(value) => onChange({ headingFont: String(value) }, "headingFont")}
            />
            <FieldControl
              field={FONT_FIELD("bodyFont", "Police du corps")}
              value={settings.bodyFont}
              context={context}
              onChange={(value) => onChange({ bodyFont: String(value) }, "bodyFont")}
            />
            {local("baseFontSize", "Taille du texte", "range", { min: 13, max: 20, defaultValue: 16, unit: "px" })}
            {local("typeScale", "Échelle des titres", "range", { min: 0.9, max: 1.5, step: 0.05, defaultValue: 1.15 })}
            {local("headingWeight", "Graisse des titres", "select", {
              defaultValue: "600",
              options: [
                { value: "400", label: "400 — Normal" },
                { value: "500", label: "500 — Moyen" },
                { value: "600", label: "600 — Semi-gras" },
                { value: "700", label: "700 — Gras" },
                { value: "800", label: "800 — Très gras" },
                { value: "900", label: "900 — Noir" },
              ],
            })}
            {local("lineHeight", "Hauteur de ligne", "range", { min: 1.2, max: 2, step: 0.05, defaultValue: 1.55 })}
            {local("letterSpacing", "Espacement des lettres", "range", { min: -1, max: 2, step: 0.1, defaultValue: 0, unit: "px" })}
          </Accordion>

          <Accordion id="layout" title="Mise en page" open={open.layout === true} onToggle={toggle}>
            {local("pageWidth", "Largeur de la page", "select", {
              defaultValue: "1400",
              options: [
                { value: "1200", label: "1 200 px" },
                { value: "1400", label: "1 400 px" },
                { value: "1600", label: "1 600 px" },
                { value: "full", label: "Pleine largeur" },
              ],
            })}
            {local("contentWidth", "Largeur du contenu", "select", {
              defaultValue: "normal",
              options: [
                { value: "narrow", label: "Étroit" },
                { value: "normal", label: "Normal" },
                { value: "wide", label: "Large" },
              ],
            })}
            {local("sectionSpacing", "Espace entre sections", "range", { min: 0, max: 120, defaultValue: 64, unit: "px" })}
            {local("gridGapX", "Espacement horizontal des grilles", "range", { min: 0, max: 48, defaultValue: 20, unit: "px" })}
            {local("gridGapY", "Espacement vertical des grilles", "range", { min: 0, max: 48, defaultValue: 28, unit: "px" })}
            {local("pageMargin", "Marges de page", "range", { min: 0, max: 48, defaultValue: 20, unit: "px" })}
            {local("mobileTabBar", "Barre de navigation mobile", "toggle")}
            <p className="text-[0.66rem] leading-relaxed text-faint">
              Affiche en bas de l’écran mobile les raccourcis Accueil, Recherche, Panier, Compte et
              Favoris.
            </p>
          </Accordion>

          <Accordion id="animations" title="Animations" open={open.animations === true} onToggle={toggle}>
            {local("revealOnScroll", "Révéler les sections au défilement", "toggle")}
            {local("revealAnimation", "Animation d’apparition", "select", {
              defaultValue: "fade",
              options: [
                { value: "fade", label: "Fondu" },
                { value: "slide", label: "Glissement" },
                { value: "zoom", label: "Zoom" },
              ],
            })}
            {local("cardHover", "Effet au survol des cartes", "select", {
              defaultValue: "elevate",
              options: [
                { value: "elevate", label: "Élévation" },
                { value: "tilt", label: "3D" },
                { value: "none", label: "Aucun" },
              ],
            })}
            {local("hoverLift", "Élévation verticale", "range", { min: 0, max: 16, defaultValue: 4, unit: "px" })}
            {local("hoverPerspective", "Profondeur 3D", "range", { min: 100, max: 2000, step: 50, defaultValue: 600, unit: "px" })}
            {local("buttonHover", "Effet des boutons", "select", {
              defaultValue: "scale",
              options: [
                { value: "scale", label: "Agrandir" },
                { value: "shadow", label: "Ombre" },
                { value: "none", label: "Aucun" },
              ],
            })}
          </Accordion>

          <Accordion id="visual" title="Éléments visuels" open={open.visual === true} onToggle={toggle}>
            <p className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-faint">
              Cartes de produits
            </p>
            <FieldControl
              field={field("productCardRadius", "Coins arrondis", "range", {
                min: 0,
                max: 40,
                defaultValue: 16,
                unit: "px",
              })}
              value={settings.productCard.radius}
              context={context}
              onChange={(value) =>
                onChange(
                  { productCard: { ...settings.productCard, radius: Number(value) } },
                  "productCard.radius",
                )
              }
            />
            {(["border", "shadow", "showPrice", "showVendor", "showBadge"] as const).map((key) => (
              <FieldControl
                key={key}
                field={{
                  key,
                  label:
                    key === "border"
                      ? "Bordure"
                      : key === "shadow"
                        ? "Ombre"
                        : key === "showPrice"
                          ? "Afficher le prix"
                          : key === "showVendor"
                            ? "Afficher le fournisseur"
                            : "Afficher le badge",
                  type: "toggle",
                  tab: "content",
                  defaultValue: key !== "showVendor" && key !== "shadow",
                }}
                value={settings.productCard[key]}
                context={context}
                onChange={(value) =>
                  onChange(
                    { productCard: { ...settings.productCard, [key]: value === true } },
                    `productCard.${key}`,
                  )
                }
              />
            ))}
            <FieldControl
              field={field("productCardImageRatio", "Format d’image", "select", {
                defaultValue: "portrait",
                options: [
                  { value: "square", label: "Carré" },
                  { value: "portrait", label: "Portrait" },
                  { value: "landscape", label: "Paysage" },
                  { value: "adapt", label: "Adapté à l’image" },
                ],
              })}
              value={settings.productCard.imageRatio}
              context={context}
              onChange={(value) =>
                onChange(
                  {
                    productCard: {
                      ...settings.productCard,
                      imageRatio: value as ThemeSettings["productCard"]["imageRatio"],
                    },
                  },
                  "productCard.imageRatio",
                )
              }
            />
            {local("collectionCardRadius", "Collections — coins", "range", { min: 0, max: 40, defaultValue: 16, unit: "px" })}
            {local("collectionCardShowCount", "Afficher le nombre de produits", "toggle")}
            {local("articleCardRadius", "Articles — coins", "range", { min: 0, max: 40, defaultValue: 16, unit: "px" })}
            {local("articleCardShowExcerpt", "Afficher l’extrait des articles", "toggle")}
            {local("articleCardShowDate", "Afficher la date des articles", "toggle")}
            {local("mediaRadius", "Médias — coins", "range", { min: 0, max: 48, defaultValue: 20, unit: "px" })}
            {local("mediaBorder", "Médias — bordure", "toggle")}
            {local("mediaShadow", "Médias — ombre", "toggle")}
            {local("menuStyle", "Menu de navigation", "select", {
              defaultValue: "dropdown",
              options: [
                { value: "dropdown", label: "Déroulant" },
                { value: "drawer", label: "Tiroir" },
                { value: "modal", label: "Fenêtre modale" },
              ],
            })}
            {local("badgePosition", "Position des badges", "select", {
              defaultValue: "top-left",
              options: [
                { value: "top-left", label: "En haut à gauche" },
                { value: "top-right", label: "En haut à droite" },
              ],
            })}
          </Accordion>

          <Accordion id="social" title="Réseaux sociaux" open={open.social === true} onToggle={toggle}>
            {(
              [
                ["socialInstagram", "Instagram"],
                ["socialFacebook", "Facebook"],
                ["socialTiktok", "TikTok"],
                ["socialYoutube", "YouTube"],
                ["socialPinterest", "Pinterest"],
                ["socialX", "X / Twitter"],
                ["socialLinkedin", "LinkedIn"],
                ["socialWhatsapp", "WhatsApp"],
              ] as const
            ).map(([key, label]) =>
              local(key, label, "url", { placeholder: "https://…" }),
            )}
          </Accordion>

          <Accordion id="search" title="Comportement de la recherche" open={open.search === true} onToggle={toggle}>
            {local("searchSuggestions", "Suggestions de recherche", "toggle")}
            {local("searchShowVendor", "Afficher le fournisseur", "toggle")}
            {local("searchShowPrice", "Afficher le prix", "toggle")}
            {local("searchSuggestionCount", "Nombre de suggestions", "range", { min: 3, max: 10, defaultValue: 5 })}
          </Accordion>

          <Accordion id="currency" title="Format de devise" open={open.currency === true} onToggle={toggle}>
            {local("currencyShowCode", "Afficher le code de devise", "toggle")}
            {local("currencySymbolPosition", "Position du symbole", "select", {
              defaultValue: "after",
              options: [
                { value: "before", label: "Avant le montant" },
                { value: "after", label: "Après le montant" },
              ],
            })}
            {local("currencyThousands", "Séparateur de milliers", "select", {
              defaultValue: "space",
              options: [
                { value: "space", label: "Espace" },
                { value: "comma", label: "Virgule" },
                { value: "dot", label: "Point" },
              ],
            })}
          </Accordion>

          <Accordion id="cart" title="Panier" open={open.cart === true} onToggle={toggle}>
            {local("cartType", "Type de panier", "select", {
              defaultValue: "drawer",
              options: [
                { value: "drawer", label: "Tiroir coulissant" },
                { value: "page", label: "Page panier" },
                { value: "popup", label: "Notification pop-up" },
              ],
            })}
            {local("cartShowVendor", "Afficher le fournisseur", "toggle")}
            {local("cartNote", "Autoriser les notes de commande", "toggle")}
            {local("cartEmptyCollectionId", "Collection proposée quand le panier est vide", "collection")}
            {local("cartBgColor", "Fond du tiroir", "color")}
            {local("cartTextColor", "Texte du tiroir", "color")}
            {local("cartButtonColor", "Bouton du tiroir", "color")}
          </Accordion>

          <Accordion id="style" title="Style du thème" open={open.style === true} onToggle={toggle}>
            <p className="text-[0.68rem] leading-relaxed text-subtle">
              Un style remplace les réglages de couleurs et de typographie.
            </p>
            {Object.entries(STYLE_PRESETS).map(([id, preset]) => (
              <button
                key={id}
                type="button"
                className={cn(
                  "rounded-xl border p-3 text-left",
                  settings.stylePreset === id
                    ? "border-brand-500 bg-brand-500/10"
                    : "border-border bg-surface hover:border-border-strong",
                )}
                onClick={() => {
                  if (settings.stylePreset === id) return;
                  onApplyPreset(id as ThemeSettings["stylePreset"]);
                }}
              >
                <span className="block text-[0.78rem] font-semibold text-fg">{preset.label}</span>
                <span className="mt-0.5 block text-[0.66rem] leading-relaxed text-subtle">
                  {preset.description}
                </span>
              </button>
            ))}
          </Accordion>

          <Accordion id="custom-css" title="CSS personnalisé" open={open["custom-css"] === true} onToggle={toggle}>
            <FieldControl
              field={field("customCss", "CSS personnalisé", "css", {
                help: "Ce code est injecté dans toutes les pages de la vitrine, hors paiement.",
              })}
              value={settings.customCss}
              context={context}
              onChange={(value) => onChange({ customCss: String(value) }, "customCss")}
            />
          </Accordion>

          <section className={SECTION} id="theme-cat-translations">
            <button
              type="button"
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
              aria-expanded={translationsOpen}
              onClick={() => setTranslationsOpen((value) => !value)}
            >
              <span className="text-[0.76rem] font-semibold text-fg">Contenu du thème par défaut</span>
              <Icon
                path={icons.chevronDown}
                className={cn(
                  "h-3.5 w-3.5 text-faint transition-transform",
                  translationsOpen ? "rotate-180" : "",
                )}
              />
            </button>
            {translationsOpen ? (
              <div className="grid gap-3 border-t border-border px-3 py-3">
                <input
                  className="h-9 w-full rounded-lg border border-border bg-bg-soft px-2.5 text-[0.76rem] text-fg outline-none focus:border-brand-500"
                  placeholder="Rechercher un texte…"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                {TRANSLATION_GROUPS.map((group) => {
                  const keys = group.keys.filter(
                    ([key, fallback]) =>
                      !term ||
                      key.toLowerCase().includes(term) ||
                      fallback.toLowerCase().includes(term),
                  );
                  if (keys.length === 0) return null;
                  return (
                    <div key={group.label} className="grid gap-1.5">
                      <p className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-faint">
                        {group.label}
                      </p>
                      {keys.map(([key, fallback]) => (
                        <div key={key} className="grid gap-1">
                          <label className="text-[0.68rem] font-semibold text-subtle">{fallback}</label>
                          <input
                            className="h-9 w-full rounded-lg border border-border bg-bg-soft px-2.5 text-[0.76rem] text-fg outline-none focus:border-brand-500"
                            value={settings.translations[key] ?? ""}
                            placeholder={fallback}
                            onChange={(event) =>
                              onChange(
                                {
                                  translations: {
                                    ...settings.translations,
                                    [key]: event.target.value,
                                  },
                                },
                                `translations.${key}`,
                              )
                            }
                          />
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}
