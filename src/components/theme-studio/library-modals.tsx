"use client";

import { useEffect, useMemo, useState } from "react";
import { Icon, icons, type IconKey } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import {
  blockTypesForSection,
  sectionsForTemplateType,
  templateLabel,
} from "@/lib/theme-editor/defaults";
import {
  BLOCK_SCHEMAS,
  SECTION_SCHEMAS,
  getBlockSchema,
  getSectionSchema,
} from "@/lib/theme-editor/schema";
import type {
  ThemeAppBlock,
  ThemeAssignment,
  ThemeDocument,
  ThemeTemplate,
  ThemeTemplateType,
} from "@/lib/theme-editor/types";
import { TEMPLATE_TYPES } from "@/lib/theme-editor/types";
import type {
  StudioPageOption,
  StudioPostOption,
} from "@/components/theme-studio/types";

const INPUT =
  "h-10 w-full rounded-xl border border-border bg-bg-soft px-3 text-[0.8rem] text-fg outline-none placeholder:text-faint focus:border-brand-500";

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  width = "max-w-2xl",
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  width?: string;
}) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-5">
      <button
        type="button"
        aria-label="Fermer"
        className="absolute inset-0 cursor-default"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          "relative z-10 flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-2xl border border-border bg-surface shadow-2xl sm:rounded-2xl",
          width,
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3.5">
          <div>
            <h2 className="text-[0.95rem] font-semibold text-fg">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-[0.72rem] text-subtle">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-subtle hover:bg-hairline hover:text-fg"
            onClick={onClose}
            aria-label="Fermer"
          >
            <Icon path={icons.close} className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

function categoryIcon(category: string): IconKey {
  switch (category) {
    case "header":
      return "menu";
    case "banner":
      return "image";
    case "content":
      return "text";
    case "commerce":
      return "tag";
    case "marketing":
      return "sparkle";
    case "footer":
      return "columns";
    case "advanced":
      return "code";
    default:
      return "layers";
  }
}

/* ------------------------------------------------------------------ *
 *  Ajouter une section
 * ------------------------------------------------------------------ */

export function AddSectionModal({
  area,
  template,
  market,
  marketLabel,
  appBlocks = [],
  onPick,
  onPickAppBlock,
  onClose,
}: {
  area: "header" | "footer" | "template";
  template?: ThemeTemplate;
  market?: string | null;
  marketLabel?: string;
  appBlocks?: ThemeAppBlock[];
  onPick: (type: string) => void;
  onPickAppBlock?: (block: ThemeAppBlock) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"sections" | "apps">("sections");
  const [query, setQuery] = useState("");

  const available = useMemo(() => {
    if (area === "header") {
      return SECTION_SCHEMAS.filter((schema) => schema.chrome === "header");
    }
    if (area === "footer") {
      return SECTION_SCHEMAS.filter((schema) => schema.chrome === "footer");
    }
    const allowed = sectionsForTemplateType(template?.type ?? "index");
    return allowed
      .map((type) => getSectionSchema(type))
      .filter((schema): schema is NonNullable<typeof schema> => Boolean(schema));
  }, [area, template?.type]);

  const needle = query.trim().toLowerCase();
  const filtered = available.filter(
    (schema) =>
      !needle ||
      schema.label.toLowerCase().includes(needle) ||
      schema.type.toLowerCase().includes(needle) ||
      (schema.description ?? "").toLowerCase().includes(needle),
  );
  const filteredApps = appBlocks.filter(
    (block) =>
      !needle ||
      block.name.toLowerCase().includes(needle) ||
      block.blockType.toLowerCase().includes(needle),
  );

  const grouped = new Map<string, typeof filtered>();
  for (const schema of filtered) {
    const list = grouped.get(schema.category) ?? [];
    list.push(schema);
    grouped.set(schema.category, list);
  }

  return (
    <Modal
      title="Ajouter une section"
      subtitle={
        market && market !== "all" && marketLabel
          ? `Ajout pour le marché ${marketLabel} uniquement`
          : area === "template" && template
            ? `${template.name} · ${available.length} sections disponibles`
            : area === "header"
              ? "En-tête commun à toutes les pages"
              : "Pied de page commun à toutes les pages"
      }
      onClose={onClose}
      width="max-w-3xl"
    >
      <div className="sticky top-0 z-10 grid gap-2 border-b border-border bg-surface px-4 py-3">
        <input
          autoFocus
          className={INPUT}
          placeholder="Rechercher une section…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="flex gap-1 rounded-xl bg-bg-soft p-1">
          <button
            type="button"
            className={cn(
              "h-8 flex-1 rounded-lg text-[0.72rem] font-semibold",
              tab === "sections" ? "bg-surface text-fg shadow-sm" : "text-subtle",
            )}
            onClick={() => setTab("sections")}
          >
            Sections <span className="text-faint">{available.length}</span>
          </button>
          <button
            type="button"
            className={cn(
              "h-8 flex-1 rounded-lg text-[0.72rem] font-semibold",
              tab === "apps" ? "bg-surface text-fg shadow-sm" : "text-subtle",
            )}
            onClick={() => setTab("apps")}
          >
            Applications <span className="text-faint">{appBlocks.length}</span>
          </button>
        </div>
      </div>

      {tab === "sections" ? (
        <div className="grid gap-4 p-4">
          {[...grouped.entries()].map(([category, schemas]) => (
            <div key={category}>
              <p className="mb-2 text-[0.62rem] font-bold uppercase tracking-[0.12em] text-faint">
                {category === "header"
                  ? "En-tête et navigation"
                  : category === "banner"
                    ? "Bannières et médias"
                    : category === "content"
                      ? "Contenu éditorial"
                      : category === "commerce"
                        ? "Commerce"
                        : category === "marketing"
                          ? "Conversion et marketing"
                          : category === "footer"
                            ? "Pied de page"
                            : category === "advanced"
                              ? "Avancé"
                              : category === "dynamic"
                                ? "Sections dynamiques"
                                : category}
              </p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {schemas.map((schema) => (
                  <button
                    key={schema.type}
                    type="button"
                    className="flex items-start gap-2.5 rounded-xl border border-border bg-bg-soft/60 px-3 py-2.5 text-left transition-colors hover:border-brand-500 hover:bg-brand-500/5"
                    onClick={() => onPick(schema.type)}
                  >
                    <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-500/10 text-brand-400">
                      <Icon
                        path={icons[categoryIcon(schema.category)]}
                        className="h-3.5 w-3.5"
                      />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[0.78rem] font-semibold text-fg">
                        {schema.label}
                      </span>
                      <span className="mt-0.5 block text-[0.66rem] leading-snug text-subtle">
                        {schema.description ??
                          (schema.blocks
                            ? `Avec blocs · ${schema.blocks.name}`
                            : "Section simple")}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-[0.78rem] text-faint">
              Aucune section ne correspond à cette recherche.
            </p>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-2 p-4">
          {filteredApps.map((block) => (
            <button
              key={block.id}
              type="button"
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-bg-soft/60 px-3 py-2.5 text-left hover:border-brand-500"
              onClick={() => onPickAppBlock?.(block)}
            >
              <span>
                <span className="block text-[0.78rem] font-semibold text-fg">{block.name}</span>
                <span className="text-[0.66rem] text-subtle">{block.blockType}</span>
              </span>
              <Icon path={icons.plus} className="h-4 w-4 text-subtle" />
            </button>
          ))}
          {filteredApps.length === 0 ? (
            <p className="py-8 text-center text-[0.78rem] text-faint">
              Aucun bloc d’application disponible. Ajoute une application dans le panneau
              Applications.
            </p>
          ) : null}
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 *  Ajouter un bloc
 * ------------------------------------------------------------------ */

export function AddBlockModal({
  sectionType,
  sectionName,
  onPick,
  onClose,
}: {
  sectionType: string;
  sectionName: string;
  onPick: (type: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const allowed = blockTypesForSection(sectionType)
    .map((type) => BLOCK_SCHEMAS[type] ?? getBlockSchema(type))
    .filter((schema): schema is NonNullable<typeof schema> => Boolean(schema));
  const needle = query.trim().toLowerCase();
  const filtered = allowed.filter(
    (schema) =>
      !needle ||
      schema.label.toLowerCase().includes(needle) ||
      schema.type.toLowerCase().includes(needle),
  );

  return (
    <Modal
      title="Ajouter un bloc"
      subtitle={sectionName}
      onClose={onClose}
      width="max-w-md"
    >
      <div className="border-b border-border px-4 py-3">
        <input
          autoFocus
          className={INPUT}
          placeholder="Rechercher un bloc…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <div className="grid gap-1 p-3">
        {filtered.map((schema) => (
          <button
            key={schema.type}
            type="button"
            className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left hover:bg-hairline"
            onClick={() => onPick(schema.type)}
          >
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-500/10 text-brand-400">
              <Icon path={icons.layers} className="h-3.5 w-3.5" />
            </span>
            <span>
              <span className="block text-[0.78rem] font-semibold text-fg">{schema.label}</span>
              {schema.limit ? (
                <span className="text-[0.64rem] text-faint">Limite : {schema.limit}</span>
              ) : null}
            </span>
          </button>
        ))}
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-[0.78rem] text-faint">
            {allowed.length === 0
              ? "Cette section n’accepte pas de blocs."
              : "Aucun bloc ne correspond à cette recherche."}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 *  Nouveau modèle
 * ------------------------------------------------------------------ */

export function NewTemplateModal({
  initialType,
  templates,
  onClose,
  onCreate,
}: {
  initialType: ThemeTemplateType;
  templates: ThemeTemplate[];
  onClose: () => void;
  onCreate: (input: { type: ThemeTemplateType; name: string; baseId: string }) => void;
}) {
  const [type, setType] = useState<ThemeTemplateType>(initialType);
  const bases = templates.filter((template) => template.type === type);
  const [baseId, setBaseId] = useState(bases[0]?.id ?? "");
  const [name, setName] = useState("");

  const changeType = (next: ThemeTemplateType) => {
    setType(next);
    setBaseId(templates.find((template) => template.type === next)?.id ?? "");
  };

  return (
    <Modal title="Créer un modèle" onClose={onClose} width="max-w-md">
      <div className="grid gap-3 p-4">
        <label className="grid gap-1">
          <span className="text-[0.7rem] font-semibold text-subtle">Type de page</span>
          <select
            className={INPUT}
            value={type}
            onChange={(event) => changeType(event.target.value as ThemeTemplateType)}
          >
            {TEMPLATE_TYPES.map((entry) => (
              <option key={entry} value={entry}>
                {templateLabel(entry)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="text-[0.7rem] font-semibold text-subtle">Nom du modèle</span>
          <input
            autoFocus
            className={INPUT}
            placeholder="Ex. Produits électroniques"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="grid gap-1">
          <span className="text-[0.7rem] font-semibold text-subtle">Basé sur</span>
          <select className={INPUT} value={baseId} onChange={(event) => setBaseId(event.target.value)}>
            {bases.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}
              </option>
            ))}
          </select>
        </label>
        <div className="mt-1 flex justify-end gap-2">
          <button
            type="button"
            className="h-9 rounded-lg border border-border px-3 text-[0.74rem] text-subtle hover:text-fg"
            onClick={onClose}
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={!name.trim() || !baseId}
            className="h-9 rounded-lg bg-brand-500 px-4 text-[0.74rem] font-semibold text-white hover:bg-brand-600 disabled:opacity-40"
            onClick={() => onCreate({ type, name: name.trim(), baseId })}
          >
            Créer le modèle
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 *  Affecter un modèle à une ressource
 * ------------------------------------------------------------------ */

export function AssignTemplateModal({
  template,
  assignments,
  products,
  collections,
  pages,
  posts,
  onClose,
  onAssign,
  onUnassign,
}: {
  template: ThemeTemplate;
  assignments: ThemeAssignment[];
  products: { id: string; name: string }[];
  collections: { id: string; name: string }[];
  pages: StudioPageOption[];
  posts: StudioPostOption[];
  onClose: () => void;
  onAssign: (resourceType: "product" | "collection" | "page" | "article", resourceId: string) => void;
  onUnassign: (resourceType: "product" | "collection" | "page" | "article", resourceId: string) => void;
}) {
  const resourceType =
    template.type === "product"
      ? "product"
      : template.type === "collection"
        ? "collection"
        : template.type === "page"
          ? "page"
          : template.type === "article"
            ? "article"
            : null;

  const options =
    resourceType === "product"
      ? products.map((entry) => ({ id: entry.id, label: entry.name }))
      : resourceType === "collection"
        ? collections.map((entry) => ({ id: entry.id, label: entry.name }))
        : resourceType === "page"
          ? pages.map((entry) => ({ id: entry.id, label: entry.title }))
          : resourceType === "article"
            ? posts.map((entry) => ({ id: entry.id, label: entry.title }))
            : [];

  const templateAssignments = assignments.filter(
    (assignment) => assignment.templateKey === template.id,
  );
  const assignedIds = new Set(
    templateAssignments
      .filter((assignment) => assignment.resourceType === resourceType)
      .map((assignment) => assignment.resourceId),
  );
  const [selected, setSelected] = useState("");

  return (
    <Modal
      title="Affecter ce modèle"
      subtitle={`${template.name} · ${templateLabel(template.type)}`}
      onClose={onClose}
      width="max-w-lg"
    >
      {!resourceType ? (
        <p className="p-5 text-[0.78rem] leading-relaxed text-subtle">
          Ce type de modèle s’applique automatiquement à toutes les pages correspondantes et ne
          s’affecte pas à une ressource individuelle.
        </p>
      ) : (
        <div className="grid gap-4 p-4">
          <div className="grid gap-1.5">
            <p className="text-[0.68rem] font-semibold text-subtle">Ressources actuelles</p>
            {templateAssignments.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-3 text-[0.74rem] text-faint">
                Ce modèle n’est affecté à aucune ressource pour l’instant.
              </p>
            ) : (
              <div className="grid gap-1">
                {templateAssignments.map((assignment) => {
                  const option = options.find((entry) => entry.id === assignment.resourceId);
                  return (
                    <div
                      key={`${assignment.resourceType}:${assignment.resourceId}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border px-2.5 py-1.5 text-[0.74rem]"
                    >
                      <span className="truncate text-fg">
                        {option?.label ?? assignment.resourceId}
                        <span className="ml-1.5 text-[0.62rem] text-faint">
                          {assignment.resourceType}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="text-[0.66rem] font-semibold text-red-400 hover:underline"
                        onClick={() => onUnassign(assignment.resourceType, assignment.resourceId)}
                      >
                        Retirer
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid gap-1.5">
            <p className="text-[0.68rem] font-semibold text-subtle">Affecter à…</p>
            <div className="flex gap-2">
              <select
                className={INPUT}
                value={selected}
                onChange={(event) => setSelected(event.target.value)}
              >
                <option value="">Choisir une ressource…</option>
                {options
                  .filter((option) => !assignedIds.has(option.id))
                  .map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                disabled={!selected}
                className="h-10 shrink-0 rounded-xl bg-brand-500 px-3.5 text-[0.74rem] font-semibold text-white hover:bg-brand-600 disabled:opacity-40"
                onClick={() => {
                  if (!selected) return;
                  onAssign(resourceType, selected);
                  setSelected("");
                }}
              >
                Affecter
              </button>
            </div>
            {options.length === 0 ? (
              <p className="text-[0.7rem] text-faint">
                Aucune ressource de ce type dans la boutique. Crée d’abord un élément.
              </p>
            ) : null}
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 *  Renommer / confirmer
 * ------------------------------------------------------------------ */

export function RenameModal({
  title,
  label,
  current,
  onClose,
  onSave,
}: {
  title: string;
  label: string;
  current: string;
  onClose: () => void;
  onSave: (value: string) => void;
}) {
  const [value, setValue] = useState(current);
  return (
    <Modal title={title} onClose={onClose} width="max-w-sm">
      <form
        className="grid gap-3 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (value.trim()) onSave(value.trim());
        }}
      >
        <label className="grid gap-1">
          <span className="text-[0.7rem] font-semibold text-subtle">{label}</span>
          <input
            autoFocus
            className={INPUT}
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        </label>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="h-9 rounded-lg border border-border px-3 text-[0.74rem] text-subtle"
            onClick={onClose}
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={!value.trim()}
            className="h-9 rounded-lg bg-brand-500 px-4 text-[0.74rem] font-semibold text-white disabled:opacity-40"
          >
            Enregistrer
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function ConfirmModal({
  title,
  body,
  confirmLabel,
  danger,
  onClose,
  onConfirm,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  danger?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal title={title} onClose={onClose} width="max-w-sm">
      <div className="grid gap-4 p-4">
        <p className="text-[0.78rem] leading-relaxed text-subtle">{body}</p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="h-9 rounded-lg border border-border px-3 text-[0.74rem] text-subtle"
            onClick={onClose}
          >
            Annuler
          </button>
          <button
            type="button"
            className={cn(
              "h-9 rounded-lg px-4 text-[0.74rem] font-semibold text-white",
              danger ? "bg-red-500 hover:bg-red-600" : "bg-brand-500 hover:bg-brand-600",
            )}
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function ShortcutsModal({ onClose }: { onClose: () => void }) {
  const rows: [string, string][] = [
    ["Annuler", "Ctrl / ⌘ + Z"],
    ["Rétablir", "Ctrl / ⌘ + Y"],
    ["Enregistrer", "Ctrl / ⌘ + S"],
    ["Afficher les raccourcis", "Ctrl / ⌘ + /"],
    ["Inspecteur", "Ctrl / ⌘ + Maj + I"],
    ["PASHOVE AI", "Ctrl / ⌘ + ."],
    ["Structure", "Ctrl / ⌘ + Maj + 1"],
    ["Paramètres du thème", "Ctrl / ⌘ + Maj + 2"],
    ["Applications", "Ctrl / ⌘ + Maj + 3"],
    ["Déplacer la section sélectionnée", "Maj + ↑ / ↓"],
    ["Fermer un panneau", "Échap"],
  ];
  return (
    <Modal title="Raccourcis clavier" onClose={onClose} width="max-w-md">
      <div className="grid gap-1 p-4">
        {rows.map(([label, keys]) => (
          <div
            key={label}
            className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-[0.76rem]"
          >
            <span className="text-subtle">{label}</span>
            <kbd className="rounded-md border border-border bg-bg-soft px-2 py-0.5 font-mono text-[0.66rem] text-fg">
              {keys}
            </kbd>
          </div>
        ))}
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 *  Historique des versions
 * ------------------------------------------------------------------ */

type VersionRow = {
  id: string;
  versionNumber: number;
  createdAt: string;
  authorName: string | null;
};

export function VersionsModal({
  themeId,
  onClose,
  onRestored,
}: {
  themeId: string;
  onClose: () => void;
  onRestored: (document: ThemeDocument) => void;
}) {
  const [versions, setVersions] = useState<VersionRow[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/themes/${themeId}/versions`)
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((payload: { data?: VersionRow[] }) => {
        if (!cancelled) setVersions(payload.data ?? []);
      })
      .catch(() => {
        if (!cancelled) setError("Impossible de charger l’historique.");
      });
    return () => {
      cancelled = true;
    };
  }, [themeId]);

  const restore = async (versionId: string) => {
    setBusy(versionId);
    setError(null);
    try {
      const response = await fetch(`/api/themes/${themeId}/versions/${versionId}/restore`, {
        method: "POST",
      });
      if (!response.ok) throw new Error("restore_failed");
      const payload = (await response.json()) as { data?: ThemeDocument };
      if (!payload.data) throw new Error("restore_failed");
      onRestored(payload.data);
    } catch {
      setError("Impossible de restaurer cette version.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal
      title="Historique des versions"
      subtitle="Restaurer remplace le brouillon. La version en ligne n’est pas modifiée."
      onClose={onClose}
      width="max-w-lg"
    >
      <div className="grid gap-2 p-4">
        {error ? (
          <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[0.72rem] text-red-400">
            {error}
          </p>
        ) : null}
        {versions === null ? (
          <p className="py-6 text-center text-[0.76rem] text-faint">Chargement…</p>
        ) : versions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-5 text-center text-[0.76rem] text-subtle">
            Aucune version. Chaque enregistrement explicite (Ctrl / ⌘ + S) crée une version.
          </p>
        ) : (
          versions.map((version) => (
            <div
              key={version.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2.5"
            >
              <div>
                <p className="text-[0.78rem] font-semibold text-fg">
                  Version {version.versionNumber}
                </p>
                <p className="text-[0.66rem] text-subtle">
                  {new Date(version.createdAt).toLocaleString("fr-FR")} ·{" "}
                  {version.authorName ?? "Membre"}
                </p>
              </div>
              <button
                type="button"
                disabled={busy === version.id}
                className="h-8 rounded-lg border border-border px-2.5 text-[0.68rem] font-medium text-fg hover:border-brand-500 disabled:opacity-40"
                onClick={() => void restore(version.id)}
              >
                {busy === version.id ? "Restauration…" : "Restaurer"}
              </button>
            </div>
          ))
        )}
      </div>
    </Modal>
  );
}
