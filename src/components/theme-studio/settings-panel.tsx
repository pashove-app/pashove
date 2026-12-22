"use client";

import { useMemo, useState } from "react";
import { Icon, icons } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import { getBlockSchema, getSectionSchema } from "@/lib/theme-editor/schema";
import type {
  FieldSchema,
  FieldTab,
  SettingValue,
  ThemeBlockInstance,
  ThemeSectionInstance,
} from "@/lib/theme-editor/types";
import { isFieldVisible } from "@/lib/theme-studio/conditions";
import { FieldControl } from "@/components/theme-studio/field-control";
import type { StudioFieldContext } from "@/components/theme-studio/types";

const TAB_ORDER: { id: FieldTab; label: string }[] = [
  { id: "content", label: "Contenu" },
  { id: "media", label: "Médias" },
  { id: "layout", label: "Disposition" },
  { id: "typography", label: "Typographie" },
  { id: "colors", label: "Couleurs" },
  { id: "spacing", label: "Espacement" },
  { id: "borders", label: "Bordures" },
  { id: "effects", label: "Animations et effets" },
  { id: "visibility", label: "Visibilité" },
  { id: "advanced", label: "Avancé" },
];

function groupFieldsByTab(
  fields: FieldSchema[],
  settings: Record<string, SettingValue>,
): { id: FieldTab; label: string; fields: FieldSchema[] }[] {
  const visible = fields.filter((field) => isFieldVisible(field, settings));
  return TAB_ORDER.map((tab) => ({
    ...tab,
    fields: visible.filter((field) => field.tab === tab.id),
  })).filter((group) => group.fields.length > 0);
}

function PanelHeader({
  title,
  subtitle,
  onBack,
  onRename,
  hidden,
  onToggleHidden,
  onDuplicate,
  onDelete,
  icon,
}: {
  title: string;
  subtitle: string;
  onBack: () => void;
  onRename: (name: string) => void;
  hidden: boolean;
  onToggleHidden: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  icon: React.ReactNode;
}) {
  const [draft, setDraft] = useState(title);

  const commit = () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== title) onRename(trimmed);
    else setDraft(title);
  };

  return (
    <div className="border-b border-border px-3 pb-3 pt-3">
      <button
        type="button"
        className="flex items-center gap-1 text-[0.7rem] font-medium text-subtle hover:text-fg"
        onClick={onBack}
      >
        <Icon path={icons.chevronLeft} className="h-3.5 w-3.5" />
        Retour à la structure
      </button>
      <p className="mt-2 truncate text-[0.64rem] font-medium uppercase tracking-[0.12em] text-faint">
        {subtitle}
      </p>
      <div className="mt-1 flex items-center gap-2">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-500/12 text-brand-400">
          {icon}
        </span>
        <input
          className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1 py-1 text-[0.9rem] font-semibold text-fg outline-none hover:border-border focus:border-brand-500"
          value={draft}
          aria-label="Nom de l’élément"
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commit();
              (event.target as HTMLInputElement).blur();
            }
          }}
        />
      </div>
      <div className="mt-2 flex gap-1.5">
        <button
          type="button"
          className="flex h-8 items-center gap-1.5 rounded-lg border border-border px-2 text-[0.68rem] font-medium text-subtle hover:border-border-strong hover:text-fg"
          onClick={onToggleHidden}
          aria-label={hidden ? "Afficher" : "Masquer"}
        >
          <Icon path={hidden ? icons.eyeOff : icons.eye} className="h-3.5 w-3.5" />
          {hidden ? "Masqué" : "Visible"}
        </button>
        <button
          type="button"
          className="flex h-8 items-center gap-1.5 rounded-lg border border-border px-2 text-[0.68rem] font-medium text-subtle hover:border-border-strong hover:text-fg"
          onClick={onDuplicate}
        >
          <Icon path={icons.copy} className="h-3.5 w-3.5" />
          Dupliquer
        </button>
        <button
          type="button"
          className="flex h-8 items-center gap-1.5 rounded-lg border border-red-500/25 px-2 text-[0.68rem] font-medium text-red-400 hover:bg-red-500/10"
          onClick={onDelete}
          aria-label="Supprimer"
        >
          <Icon path={icons.trash} className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function ElementSettingsPanel({
  kind,
  section,
  block,
  templateName,
  context,
  onBack,
  onSelectSection,
  onSelectBlock,
  onChangeSectionSetting,
  onChangeBlockSetting,
  onRename,
  onDuplicate,
  onToggleHidden,
  onDelete,
  onResetSection,
  onAddBlock,
  canAddBlock,
  onAddChildBlock,
  canAddChildBlock,
}: {
  kind: "section" | "block";
  section: ThemeSectionInstance;
  block?: ThemeBlockInstance;
  templateName: string;
  context: StudioFieldContext;
  onBack: () => void;
  onSelectSection: () => void;
  onSelectBlock: (blockId: string) => void;
  onChangeSectionSetting: (key: string, value: SettingValue) => void;
  onChangeBlockSetting: (key: string, value: SettingValue) => void;
  onRename: (name: string) => void;
  onDuplicate: () => void;
  onToggleHidden: () => void;
  onDelete: () => void;
  onResetSection: () => void;
  onAddBlock: () => void;
  canAddBlock: boolean;
  onAddChildBlock?: () => void;
  canAddChildBlock?: boolean;
}) {
  const target = kind === "block" && block ? block : section;
  const schema =
    kind === "block" && block
      ? getBlockSchema(block.type)
      : getSectionSchema(section.type);
  const sectionSchema = getSectionSchema(section.type);
  const blockSchema = block ? getBlockSchema(block.type) : undefined;
  const groups = useMemo(
    () => groupFieldsByTab(schema?.fields ?? [], target.settings),
    [schema, target.settings],
  );
  const [open, setOpen] = useState<Record<string, boolean>>(() => {
    const first = groups[0]?.id;
    return first ? { [first]: true } : {};
  });

  const change = (key: string, value: SettingValue) => {
    if (kind === "block" && block) onChangeBlockSetting(key, value);
    else onChangeSectionSetting(key, value);
  };

  const title =
    kind === "block" && block
      ? block.name || schema?.label || block.type
      : section.name || sectionSchema?.label || section.type;
  const subtitle =
    kind === "block" && block
      ? `${templateName} · ${section.name} · ${schema?.label ?? block.type}`
      : `${templateName} · ${kind === "section" ? "Section" : "Bloc"}`;

  const blockCount = section.blocks.length;
  const blockLimit = sectionSchema?.blocks?.limit ?? 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        key={`${kind}:${target.id}`}
        className="flex-1 overflow-y-auto"
      >
        <PanelHeader
          title={title}
          subtitle={subtitle}
          onBack={onBack}
          onRename={onRename}
          hidden={target.visible === false}
          onToggleHidden={onToggleHidden}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
          icon={
            <Icon
              path={kind === "block" ? icons.layers : icons.sliders}
              className="h-3.5 w-3.5"
            />
          }
        />

        {kind === "block" ? (
          <button
            type="button"
            className="flex w-full items-center gap-1.5 border-b border-border px-3 py-2 text-left text-[0.7rem] font-medium text-brand-400 hover:bg-hairline"
            onClick={onSelectSection}
          >
            <Icon path={icons.chevronLeft} className="h-3.5 w-3.5" />
            Régler la section « {section.name} »
          </button>
        ) : null}

        <div className="grid gap-4 p-3">
          {groups.map((group) => {
            const expanded = open[group.id] !== false;
            return (
              <section key={group.id} className="rounded-xl border border-border bg-bg-soft/40">
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
                  onClick={() =>
                    setOpen((current) => ({ ...current, [group.id]: !expanded }))
                  }
                  aria-expanded={expanded}
                >
                  <span className="text-[0.74rem] font-semibold text-fg">{group.label}</span>
                  <Icon
                    path={icons.chevronDown}
                    className={cn(
                      "h-3.5 w-3.5 text-faint transition-transform",
                      expanded ? "rotate-180" : "",
                    )}
                  />
                </button>
                {expanded ? (
                  <div className="grid gap-3 border-t border-border px-3 py-3">
                    {group.fields.map((field) => (
                      <FieldControl
                        key={field.key}
                        field={field}
                        value={target.settings[field.key]}
                        context={context}
                        onChange={(value) => change(field.key, value)}
                      />
                    ))}
                  </div>
                ) : null}
              </section>
            );
          })}

          {groups.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-4 text-center text-[0.72rem] text-faint">
              Aucun réglage pour cet élément.
            </p>
          ) : null}

          {kind === "section" && sectionSchema?.blocks ? (
            <section className="rounded-xl border border-border p-3">
              <div className="flex items-center justify-between">
                <p className="text-[0.74rem] font-semibold text-fg">
                  Blocs{" "}
                  <span className="font-normal text-faint">
                    ({blockCount}/{blockLimit})
                  </span>
                </p>
                <button
                  type="button"
                  disabled={!canAddBlock}
                  onClick={onAddBlock}
                  className="flex h-7 items-center gap-1 rounded-lg border border-border px-2 text-[0.66rem] font-semibold text-fg hover:border-brand-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Icon path={icons.plus} className="h-3 w-3" /> Ajouter
                </button>
              </div>
              {section.blocks.length > 0 ? (
                <div className="mt-2 grid gap-1">
                  {section.blocks.map((entry) => {
                    const entrySchema = getBlockSchema(entry.type);
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-left text-[0.7rem]",
                          entry.visible
                            ? "border-border text-fg hover:border-brand-500"
                            : "border-dashed border-border text-faint",
                        )}
                        onClick={() => onSelectBlock(entry.id)}
                      >
                        <span className="truncate">
                          {entry.name || entrySchema?.label || entry.type}
                        </span>
                        {!entry.visible ? (
                          <Icon path={icons.eyeOff} className="h-3 w-3 shrink-0" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </section>
          ) : null}

          {kind === "block" && block && blockSchema?.children ? (
            <section className="rounded-xl border border-border p-3">
              <div className="flex items-center justify-between">
                <p className="text-[0.74rem] font-semibold text-fg">
                  Contenus{" "}
                  <span className="font-normal text-faint">
                    ({(block.children ?? []).length}/{blockSchema.children.limit})
                  </span>
                </p>
                <button
                  type="button"
                  disabled={!canAddChildBlock}
                  onClick={onAddChildBlock}
                  className="flex h-7 items-center gap-1 rounded-lg border border-border px-2 text-[0.66rem] font-semibold text-fg hover:border-brand-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Icon path={icons.plus} className="h-3 w-3" /> Ajouter
                </button>
              </div>
              {(block.children ?? []).length > 0 ? (
                <div className="mt-2 grid gap-1">
                  {(block.children ?? []).map((child) => {
                    const childSchema = getBlockSchema(child.type);
                    return (
                      <button
                        key={child.id}
                        type="button"
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-left text-[0.7rem]",
                          child.visible
                            ? "border-border text-fg hover:border-brand-500"
                            : "border-dashed border-border text-faint",
                        )}
                        onClick={() => onSelectBlock(child.id)}
                      >
                        <span className="truncate">
                          {child.name || childSchema?.label || child.type}
                        </span>
                        {!child.visible ? (
                          <Icon path={icons.eyeOff} className="h-3 w-3 shrink-0" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-2 text-[0.68rem] text-faint">
                  Ce groupe est vide. Ajoute un titre, un texte, un bouton, une image ou un
                  sous-groupe.
                </p>
              )}
            </section>
          ) : null}

          {kind === "section" ? (
            <button
              type="button"
              className="h-9 rounded-lg border border-border text-[0.7rem] font-medium text-subtle hover:border-red-500/30 hover:text-red-400"
              onClick={onResetSection}
            >
              Réinitialiser les réglages de cette section
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
