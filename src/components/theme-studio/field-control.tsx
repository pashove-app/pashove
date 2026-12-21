"use client";

import { useMemo, useRef, useState } from "react";
import { MediaPicker } from "@/components/media/media-picker";
import { Icon, icons } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { FONT_OPTIONS } from "@/lib/theme-editor/schema";
import type { DynamicOwner, FieldSchema, SettingValue } from "@/lib/theme-editor/types";
import {
  buildSourceGroups,
  dynamicValueFallback,
  dynamicValueLabel,
  isMetafieldValue,
  isSourceValue,
  type DynamicSourceOption,
} from "@/lib/theme-studio/sources";
import type { StudioFieldContext } from "@/components/theme-studio/types";

const INPUT =
  "h-9 w-full rounded-lg border border-border bg-bg-soft px-2.5 text-[0.78rem] text-fg outline-none transition-colors placeholder:text-faint focus:border-brand-500";

const DYNAMIC_TYPES = new Set<FieldSchema["type"]>([
  "text",
  "textarea",
  "url",
  "icon",
  "richtext",
  "inline_richtext",
  "image",
  "image_picker",
]);

function ownerResourceId(owner: DynamicOwner, context: StudioFieldContext): string {
  switch (owner) {
    case "product":
      return context.products[0]?.id ?? context.storeId;
    case "collection":
      return context.collections[0]?.id ?? context.storeId;
    case "page":
      return context.pages[0]?.id ?? context.storeId;
    case "article":
      return context.posts[0]?.id ?? context.storeId;
    default:
      return context.storeId;
  }
}

function LinkPicker({
  value,
  onChange,
  context,
}: {
  value: string;
  onChange: (value: string) => void;
  context: StudioFieldContext;
}) {
  return (
    <select
      className={INPUT}
      value=""
      aria-label="Choisir une page"
      onChange={(event) => {
        if (event.target.value) onChange(event.target.value);
      }}
    >
      <option value="">Choisir une page…</option>
      <option value="/">Accueil</option>
      <option value="/products">Produits</option>
      <option value="/collections">Collections</option>
      <option value="/about">À propos</option>
      <option value="/faq">FAQ</option>
      <option value="/contact">Contact</option>
      <option value="/cart">Panier</option>
      <option value="/blog">Blog</option>
      {context.collections.map((collection) => (
        <option key={collection.id} value={`/collections/${collection.slug}`}>
          Collection · {collection.name}
        </option>
      ))}
      {context.products.slice(0, 60).map((product) => (
        <option key={product.id} value={`/products/${product.slug}`}>
          Produit · {product.name}
        </option>
      ))}
      {context.pages.map((page) => (
        <option key={page.id} value={`/pages/${page.slug}`}>
          Page · {page.title}
        </option>
      ))}
      {context.posts.map((post) => (
        <option key={post.id} value={`/blog/${post.slug}`}>
          Article · {post.title}
        </option>
      ))}
      {value && !value.startsWith("/") ? null : null}
    </select>
  );
}

function DynamicSourcePicker({
  field,
  currentText,
  context,
  onPick,
  onClose,
}: {
  field: FieldSchema;
  currentText: string;
  context: StudioFieldContext;
  onPick: (value: SettingValue) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [owner, setOwner] = useState<DynamicOwner>("product");
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);

  const groups = useMemo(() => buildSourceGroups(context.metafields), [context.metafields]);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return groups
      .map((group) => ({
        ...group,
        options: group.options.filter(
          (option) =>
            !needle ||
            option.label.toLowerCase().includes(needle) ||
            option.attribute.toLowerCase().includes(needle),
        ),
      }))
      .filter((group) => group.options.length > 0);
  }, [groups, query]);

  const pick = (option: DynamicSourceOption) => {
    if (option.kind === "metafield") {
      const [namespace, metaKey] = option.attribute
        .replace(/^metafield:/, "")
        .split(".");
      onPick({
        $metafield: {
          owner: option.owner,
          namespace: namespace || "custom",
          key: metaKey || "",
          fallback: currentText,
        },
      });
    } else {
      onPick({
        $source: {
          owner: option.owner,
          attribute: option.attribute,
          fallback: currentText,
        },
      });
    }
    onClose();
  };

  const create = async () => {
    if (!context.onCreateMetafield) return;
    const cleanKey = key.trim().toLowerCase().replace(/[^a-z0-9_]/g, "_");
    if (!cleanKey) return;
    setBusy(true);
    const created = await context.onCreateMetafield({
      ownerType: owner,
      ownerId: ownerResourceId(owner, context),
      key: cleanKey,
      value,
    });
    setBusy(false);
    if (created) {
      pick({
        owner: created.owner,
        attribute: `metafield:${created.namespace}.${created.key}`,
        label: "",
        kind: "metafield",
      });
    }
  };

  return (
    <>
      <button
        type="button"
        aria-label="Fermer le sélecteur de sources"
        className="fixed inset-0 z-40 cursor-default"
        onClick={onClose}
      />
      <div
        className="absolute right-0 top-7 z-50 w-[19rem] rounded-2xl border border-border bg-surface p-3 shadow-2xl"
        role="dialog"
        aria-label={`Sources dynamiques pour ${field.label}`}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-[0.7rem] font-semibold text-fg">Sources dynamiques</p>
          <button
            type="button"
            className="grid h-6 w-6 place-items-center rounded-md text-subtle hover:bg-hairline hover:text-fg"
            onClick={onClose}
            aria-label="Fermer"
          >
            <Icon path={icons.close} className="h-3.5 w-3.5" />
          </button>
        </div>
        <input
          autoFocus
          className={cn(INPUT, "mt-2")}
          placeholder="Rechercher une source…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />

        {query.trim() ? (
          <div className="mt-2 max-h-56 overflow-auto">
            {filtered.map((group) => (
              <div key={group.owner} className="mb-2">
                <p className="px-1 pb-1 text-[0.6rem] font-semibold uppercase tracking-[0.1em] text-faint">
                  {group.label}
                </p>
                {group.options.map((option) => (
                  <button
                    key={`${option.owner}:${option.attribute}`}
                    type="button"
                    onClick={() => pick(option)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[0.74rem] text-fg hover:bg-brand-500/10"
                  >
                    <Icon
                      path={option.kind === "metafield" ? icons.link : icons.bolt}
                      className="h-3.5 w-3.5 shrink-0 text-brand-400"
                    />
                    <span className="truncate">{option.label}</span>
                  </button>
                ))}
              </div>
            ))}
            {filtered.length === 0 ? (
              <p className="px-2 py-4 text-center text-[0.72rem] text-faint">Aucune source trouvée.</p>
            ) : null}
          </div>
        ) : (
          <div className="mt-2 max-h-60 overflow-auto">
            {groups.map((group) => (
              <details key={group.owner} className="group mb-1" open={group.owner === "product"}>
                <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg px-2 py-1.5 text-[0.72rem] font-semibold text-subtle hover:bg-hairline">
                  {group.label}
                  <span className="text-[0.6rem] text-faint">{group.options.length}</span>
                </summary>
                <div className="pb-1">
                  {group.options.map((option) => (
                    <button
                      key={`${option.owner}:${option.attribute}`}
                      type="button"
                      onClick={() => pick(option)}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[0.74rem] text-fg hover:bg-brand-500/10"
                    >
                      <Icon
                        path={option.kind === "metafield" ? icons.link : icons.bolt}
                        className="h-3.5 w-3.5 shrink-0 text-brand-400"
                      />
                      <span className="truncate">{option.label}</span>
                    </button>
                  ))}
                </div>
              </details>
            ))}
          </div>
        )}

        <div className="mt-2 border-t border-border pt-2">
          {creating ? (
            <div className="grid gap-2">
              <select
                className={INPUT}
                value={owner}
                onChange={(event) => setOwner(event.target.value as DynamicOwner)}
              >
                <option value="product">Produit</option>
                <option value="collection">Collection</option>
                <option value="page">Page</option>
                <option value="article">Article</option>
                <option value="shop">Boutique</option>
              </select>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  className={INPUT}
                  placeholder="clé"
                  value={key}
                  onChange={(event) => setKey(event.target.value)}
                />
                <input
                  className={INPUT}
                  placeholder="valeur"
                  value={value}
                  onChange={(event) => setValue(event.target.value)}
                />
              </div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={busy || !key.trim()}
                  className="h-8 flex-1 rounded-lg bg-brand-500 text-[0.7rem] font-semibold text-white disabled:opacity-50"
                  onClick={() => void create()}
                >
                  {busy ? "Création…" : "Créer et connecter"}
                </button>
                <button
                  type="button"
                  className="h-8 rounded-lg border border-border px-2.5 text-[0.7rem] text-subtle"
                  onClick={() => setCreating(false)}
                >
                  Annuler
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[0.72rem] font-medium text-brand-400 hover:bg-brand-500/10"
              onClick={() => setCreating(true)}
            >
              <Icon path={icons.plus} className="h-3.5 w-3.5" /> Créer un méta-champ
            </button>
          )}
        </div>
      </div>
    </>
  );
}

function RangeControl({
  field,
  value,
  onChange,
}: {
  field: FieldSchema;
  value: number;
  onChange: (value: number) => void;
}) {
  const min = field.min ?? 0;
  const max = field.max ?? 100;
  const step = field.step ?? 1;
  return (
    <div className="flex items-center gap-2">
      <input
        type="range"
        className="h-1.5 min-w-0 flex-1 accent-brand-500"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <input
        type="number"
        className="h-8 w-16 rounded-lg border border-border bg-bg-soft px-2 text-right text-[0.72rem] text-fg outline-none focus:border-brand-500"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {field.unit ? <span className="w-6 text-[0.65rem] text-faint">{field.unit}</span> : null}
    </div>
  );
}

function RichTextControl({
  value,
  onChange,
  inline,
}: {
  value: string;
  onChange: (value: string) => void;
  inline?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const wrap = (before: string, after: string) => {
    const element = ref.current;
    if (!element) {
      onChange(`${before}${value}${after}`);
      return;
    }
    const start = element.selectionStart ?? value.length;
    const end = element.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || "texte";
    const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;
    onChange(next);
    requestAnimationFrame(() => {
      element.focus();
      element.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };
  return (
    <div className="grid gap-1">
      <div className="flex gap-1">
        {[
          ["Gras", "**", "**"],
          ["Italique", "*", "*"],
        ].map(([label, before, after]) => (
          <button
            key={label}
            type="button"
            className="h-7 rounded-md border border-border px-2 text-[0.65rem] text-subtle hover:border-brand-500 hover:text-fg"
            onClick={() => wrap(before, after)}
          >
            {label}
          </button>
        ))}
        {!inline ? (
          <button
            type="button"
            className="h-7 rounded-md border border-border px-2 text-[0.65rem] text-subtle hover:border-brand-500 hover:text-fg"
            onClick={() => onChange(`${value}${value ? "\n" : ""}## Titre`)}
          >
            Titre
          </button>
        ) : null}
      </div>
      {inline ? (
        <input
          className={INPUT}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <textarea
          ref={ref}
          className={cn(INPUT, "h-auto min-h-20 py-2 leading-relaxed")}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </div>
  );
}

export function FieldControl({
  field,
  value,
  context,
  onChange,
  compact = false,
}: {
  field: FieldSchema;
  value: SettingValue | undefined;
  context: StudioFieldContext;
  onChange: (value: SettingValue) => void;
  compact?: boolean;
}) {
  const [sourceOpen, setSourceOpen] = useState(false);
  const alignment: "left" | "center" | "right" =
    value === "center" || value === "right" ? value : "left";

  if (field.type === "heading") {
    return (
      <p className="mt-4 border-b border-border pb-1.5 text-[0.62rem] font-bold uppercase tracking-[0.14em] text-faint first:mt-0">
        {field.label}
      </p>
    );
  }

  if (field.type === "info" || field.type === "paragraph") {
    return (
      <p className="text-[0.72rem] leading-relaxed text-subtle">{field.help ?? field.label}</p>
    );
  }

  const dynamic = isMetafieldValue(value) || isSourceValue(value);
  const fallback = dynamic ? dynamicValueFallback(value) : "";
  const stringValue = dynamic
    ? fallback
    : typeof value === "string"
      ? value
      : typeof value === "number"
        ? String(value)
        : value === null || value === undefined
          ? typeof field.defaultValue === "string"
            ? field.defaultValue
            : ""
          : "";
  const numberValue =
    typeof value === "number"
      ? value
      : typeof field.defaultValue === "number"
        ? field.defaultValue
        : field.min ?? 0;
  const booleanValue = value === true;
  const canDynamic = DYNAMIC_TYPES.has(field.type);
  const isLink =
    /link$/i.test(field.key) &&
    !/image|poster/i.test(field.key) &&
    (field.type === "text" || field.type === "url");

  const emitString = (next: string) => {
    if (dynamic) {
      if (isMetafieldValue(value)) {
        onChange({ $metafield: { ...value.$metafield, fallback: next } });
      } else if (isSourceValue(value)) {
        onChange({ $source: { ...value.$source, fallback: next } });
      }
      return;
    }
    onChange(next);
  };

  const label = (
    <div className="flex items-center justify-between gap-2">
      <label className="text-[0.7rem] font-semibold text-subtle">{field.label}</label>
      {canDynamic && !dynamic && (field.type === "text" || field.type === "textarea" || field.type === "url" || field.type === "richtext" || field.type === "inline_richtext" || field.type === "image" || field.type === "image_picker") ? (
        <button
          type="button"
          className="flex items-center gap-1 rounded-md px-1 py-0.5 text-[0.62rem] font-semibold text-brand-400 hover:bg-brand-500/10"
          onClick={() => setSourceOpen((open) => !open)}
          title="Connecter une source dynamique"
        >
          <Icon path={icons.bolt} className="h-3 w-3" /> Source
        </button>
      ) : null}
      {dynamic ? (
        <button
          type="button"
          className="flex items-center gap-1 rounded-md px-1 py-0.5 text-[0.62rem] font-semibold text-emerald-400 hover:bg-emerald-500/10"
          onClick={() => onChange(field.defaultValue ?? "")}
          title="Déconnecter la source"
        >
          <Icon path={icons.link} className="h-3 w-3" /> Déconnecter
        </button>
      ) : null}
    </div>
  );

  return (
    <div className={cn("grid gap-1.5", compact && "gap-1")} data-field-key={field.key}>
      {label}

      {sourceOpen ? (
        <DynamicSourcePicker
          field={field}
          currentText={stringValue}
          context={context}
          onPick={onChange}
          onClose={() => setSourceOpen(false)}
        />
      ) : null}

      {dynamic ? (
        <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-2 text-[0.68rem] leading-snug text-emerald-300">
          <Icon path={icons.bolt} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div>
            <p className="font-semibold">{dynamicValueLabel(value as never)}</p>
            <p className="mt-0.5 text-emerald-300/75">
              Le texte ci-dessous sert de repli si la donnée est vide.
            </p>
          </div>
        </div>
      ) : null}

      {field.type === "text" || field.type === "url" || field.type === "icon" || field.type === "video_url" ? (
        <>
          <input
            className={INPUT}
            value={stringValue}
            placeholder={field.placeholder}
            onChange={(event) => emitString(event.target.value)}
          />
          {isLink ? <LinkPicker value={stringValue} onChange={emitString} context={context} /> : null}
        </>
      ) : null}

      {field.type === "textarea" ? (
        <textarea
          className={cn(INPUT, "h-auto min-h-20 py-2 leading-relaxed")}
          value={stringValue}
          placeholder={field.placeholder}
          onChange={(event) => emitString(event.target.value)}
        />
      ) : null}

      {field.type === "richtext" || field.type === "inline_richtext" ? (
        <RichTextControl
          value={stringValue}
          onChange={emitString}
          inline={field.type === "inline_richtext"}
        />
      ) : null}

      {field.type === "css" || field.type === "html" || field.type === "liquid" ? (
        <textarea
          spellCheck={false}
          className={cn(
            INPUT,
            "h-auto min-h-28 resize-y py-2 font-mono text-[0.72rem] leading-relaxed",
          )}
          value={stringValue}
          placeholder={field.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : null}

      {field.type === "number" ? (
        <input
          type="number"
          className={INPUT}
          value={numberValue}
          min={field.min}
          max={field.max}
          step={field.step}
          onChange={(event) => onChange(Number(event.target.value))}
        />
      ) : null}

      {field.type === "range" ? (
        <RangeControl field={field} value={numberValue} onChange={onChange} />
      ) : null}

      {field.type === "toggle" || field.type === "checkbox" ? (
        <button
          type="button"
          role="switch"
          aria-checked={booleanValue}
          aria-label={field.label}
          className={cn(
            "flex h-9 w-full items-center justify-between rounded-lg border px-3 text-[0.72rem] font-medium transition-colors",
            booleanValue
              ? "border-brand-500 bg-brand-500/10 text-fg"
              : "border-border bg-bg-soft text-subtle",
          )}
          onClick={() => onChange(!booleanValue)}
        >
          <span>{booleanValue ? "Activé" : "Désactivé"}</span>
          <span
            className={cn(
              "relative h-5 w-9 rounded-full transition-colors",
              booleanValue ? "bg-brand-500" : "bg-border",
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all",
                booleanValue ? "left-4" : "left-0.5",
              )}
            />
          </span>
        </button>
      ) : null}

      {field.type === "select" && field.key !== "headingFont" && field.key !== "bodyFont" ? (
        <select
          className={INPUT}
          value={stringValue}
          onChange={(event) => emitString(event.target.value)}
        >
          {field.options?.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : null}

      {(field.type === "select" ||
        field.type === "font_picker") &&
      (field.key === "headingFont" || field.key === "bodyFont" || field.type === "font_picker") ? (
        <select
          className={INPUT}
          value={stringValue || "sans"}
          onChange={(event) => emitString(event.target.value)}
        >
          {(field.options ?? FONT_OPTIONS).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : null}

      {field.type === "radio" ? (
        <div className="grid gap-1">
          {field.options?.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={stringValue === option.value}
              className={cn(
                "flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[0.74rem]",
                stringValue === option.value
                  ? "border-brand-500 bg-brand-500/10 text-fg"
                  : "border-border bg-bg-soft text-subtle hover:border-border-strong",
              )}
              onClick={() => emitString(option.value)}
            >
              <span
                className={cn(
                  "grid h-3.5 w-3.5 place-items-center rounded-full border",
                  stringValue === option.value ? "border-brand-500" : "border-border-strong",
                )}
              >
                {stringValue === option.value ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                ) : null}
              </span>
              {option.label}
            </button>
          ))}
        </div>
      ) : null}

      {field.type === "text_alignment" ? (
        <div className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-bg-soft p-1">
          {(["left", "center", "right"] as const).map((entry) => (
            <button
              key={entry}
              type="button"
              aria-pressed={alignment === entry}
              title={entry === "left" ? "Gauche" : entry === "center" ? "Centre" : "Droite"}
              className={cn(
                "flex h-7 items-center justify-center rounded-md text-[0.68rem] font-semibold",
                alignment === entry ? "bg-brand-500 text-white" : "text-subtle hover:text-fg",
              )}
              onClick={() => emitString(entry)}
            >
              {entry === "left" ? "Gauche" : entry === "center" ? "Centre" : "Droite"}
            </button>
          ))}
        </div>
      ) : null}

      {field.type === "palette" ||
      field.type === "color_scheme" ||
      field.type === "color_palette" ? (
        <select
          className={INPUT}
          value={stringValue}
          onChange={(event) => emitString(event.target.value)}
        >
          <option value="">Schéma de couleurs du thème</option>
          {context.settings.palettes.map((palette) => (
            <option key={palette.id} value={palette.id}>
              {palette.name}
            </option>
          ))}
        </select>
      ) : null}

      {field.type === "color" || field.type === "color_background" ? (
        <div className="flex items-center gap-2">
          <input
            type="color"
            aria-label={field.label}
            className="h-9 w-10 shrink-0 cursor-pointer rounded-lg border border-border bg-bg-soft p-1"
            value={/^#[0-9a-fA-F]{6}$/.test(stringValue) ? stringValue : "#000000"}
            onChange={(event) => emitString(event.target.value.toUpperCase())}
          />
          <input
            className={INPUT}
            value={stringValue}
            placeholder="Vide = schéma du thème"
            onChange={(event) => emitString(event.target.value)}
          />
        </div>
      ) : null}

      {field.type === "image" || field.type === "image_picker" ? (
        <MediaPicker
          kind="image"
          label={field.label}
          value={stringValue}
          onChange={emitString}
        />
      ) : null}

      {field.type === "video" ? (
        <MediaPicker kind="video" label={field.label} value={stringValue} onChange={emitString} />
      ) : null}

      {field.type === "product" || field.type === "product_list" ? (
        <select
          className={INPUT}
          value={stringValue}
          onChange={(event) => emitString(event.target.value)}
        >
          <option value="">Produit automatique / premier produit</option>
          {context.products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name}
            </option>
          ))}
        </select>
      ) : null}

      {field.type === "collection" || field.type === "collection_list" ? (
        <select
          className={INPUT}
          value={stringValue}
          onChange={(event) => emitString(event.target.value)}
        >
          <option value="">Première collection / tous les produits</option>
          {context.collections.map((collection) => (
            <option key={collection.id} value={collection.id}>
              {collection.name}
            </option>
          ))}
        </select>
      ) : null}

      {field.type === "page" ? (
        <select className={INPUT} value={stringValue} onChange={(event) => emitString(event.target.value)}>
          <option value="">Page d’exemple</option>
          {context.pages.map((page) => (
            <option key={page.id} value={page.id}>
              {page.title}
            </option>
          ))}
        </select>
      ) : null}

      {field.type === "article" || field.type === "article_list" ? (
        <select className={INPUT} value={stringValue} onChange={(event) => emitString(event.target.value)}>
          <option value="">Article d’exemple</option>
          {context.posts.map((post) => (
            <option key={post.id} value={post.id}>
              {post.title}
            </option>
          ))}
        </select>
      ) : null}

      {field.type === "link_list" ? (
        <input
          className={INPUT}
          value={stringValue}
          placeholder="Nom du menu"
          onChange={(event) => emitString(event.target.value)}
        />
      ) : null}

      {field.type === "metafield" ? (
        <p className="text-[0.7rem] text-faint">
          Utilise le bouton « Source » d’un champ texte pour connecter un méta-champ.
        </p>
      ) : null}

      {field.help ? (
        <p className="text-[0.66rem] leading-relaxed text-faint">{field.help}</p>
      ) : null}
    </div>
  );
}
