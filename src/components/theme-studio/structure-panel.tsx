"use client";

import { Fragment, useRef, useState } from "react";
import { Icon, icons, type IconKey } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";

import { getBlockSchema, getSectionSchema } from "@/lib/theme-editor/schema";
import type {
  ThemeBlockInstance,
  ThemeDocument,
  ThemeSectionInstance,
  ThemeTemplate,
  ThemeTemplateType,
} from "@/lib/theme-editor/types";
import {
  findBlockInTree,
  findSection,
  getAreaSections,
  type SectionLocation,
  type StudioArea,
  type StudioSelection,
} from "@/lib/theme-studio/selection";
import {
  isBlockCompatible,
  maxBlocksForSection,
  maxChildrenForBlock,
  maxSectionsFor,
  sectionBlockBudget,
} from "@/lib/theme-studio/mutations";
import type { StudioClipboard } from "@/components/theme-studio/types";
import { PREVIEW_MARKETS, type PreviewMarket } from "@/lib/theme-editor/markets";

export type StructureActions = {
  toggleExpand: (sectionId: string) => void;
  selectSection: (location: SectionLocation) => void;
  selectBlock: (location: SectionLocation, blockId: string) => void;
  addSection: (area: StudioArea, templateId: string | undefined, afterId?: string | null) => void;
  addBlock: (
    location: SectionLocation,
    afterBlockId?: string | null,
    parentBlockId?: string | null,
  ) => void;
  moveSection: (location: SectionLocation, toIndex: number) => void;
  moveSectionBy: (location: SectionLocation, delta: number) => void;
  duplicateSection: (location: SectionLocation) => void;
  removeSection: (location: SectionLocation) => void;
  toggleSection: (location: SectionLocation) => void;
  copySection: (location: SectionLocation) => void;
  pasteSectionAfter: (location: SectionLocation) => void;
  openRenameSection: (location: SectionLocation) => void;
  resetSection: (location: SectionLocation) => void;
  moveBlock: (
    location: SectionLocation,
    blockId: string,
    toLocation: SectionLocation,
    index: number,
    toParentBlockId?: string | null,
  ) => void;
  moveBlockBy: (location: SectionLocation, blockId: string, delta: number) => void;
  duplicateBlock: (location: SectionLocation, blockId: string) => void;
  removeBlock: (location: SectionLocation, blockId: string) => void;
  toggleBlock: (location: SectionLocation, blockId: string) => void;
  copyBlock: (location: SectionLocation, blockId: string) => void;
  pasteBlockAfter: (location: SectionLocation, blockId: string) => void;
  openRenameBlock: (location: SectionLocation, blockId: string) => void;
};

type DragItem =
  | { kind: "section"; location: SectionLocation }
  | {
      kind: "block";
      location: SectionLocation;
      blockId: string;
      parentBlockId?: string | null;
    };

type DropTarget =
  | { kind: "section"; area: StudioArea; templateId?: string; sectionId: string; position: "before" | "after" }
  | {
      kind: "block";
      location: SectionLocation;
      blockId: string;
      position: "before" | "after";
      parentBlockId?: string | null;
    }
  | { kind: "block-children"; location: SectionLocation; parentBlockId: string }
  | { kind: "block-section"; location: SectionLocation };

type MenuItemDef = {
  label: string;
  icon?: IconKey;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
};

type MenuState = {
  id: string;
  top: number;
  right: number;
  items: MenuItemDef[];
} | null;

function sectionIcon(category: string): IconKey {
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
      return "settings";
    default:
      return "layers";
  }
}

function MenuItem({
  label,
  icon,
  danger,
  disabled,
  onSelect,
}: {
  label: string;
  icon?: IconKey;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      className={cn(
        "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[0.72rem] font-medium disabled:cursor-not-allowed disabled:opacity-40",
        danger ? "text-red-400 hover:bg-red-500/10" : "text-fg hover:bg-hairline",
      )}
      onClick={onSelect}
    >
      {icon ? <Icon path={icons[icon]} className="h-3.5 w-3.5 shrink-0 text-subtle" /> : null}
      {label}
    </button>
  );
}

function marketLabelFor(market: PreviewMarket): string {
  if (market === "all") return "tous les marchés";
  return PREVIEW_MARKETS.find((entry) => entry.id === market)?.label.split(" · ")[0] ?? market;
}

export function StructurePanel({
  document,
  template,
  selection,
  expanded,
  clipboard,
  market,
  actions,
}: {
  document: ThemeDocument;
  template: ThemeTemplate;
  selection: StudioSelection;
  expanded: Record<string, boolean>;
  clipboard: StudioClipboard;
  market: PreviewMarket;
  actions: StructureActions;
}) {
  const [menu, setMenu] = useState<MenuState>(null);
  const [drag, setDrag] = useState<{ item: DragItem; target: DropTarget | null } | null>(null);
  const dragRef = useRef<{ item: DragItem; target: DropTarget | null } | null>(null);

  const openMenu = (
    event: React.MouseEvent<HTMLButtonElement>,
    id: string,
    items: MenuItemDef[],
  ) => {
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    setMenu({
      id,
      top: Math.min(rect.bottom + 4, window.innerHeight - 280),
      right: Math.max(8, window.innerWidth - rect.right),
      items,
    });
  };

  const canDropInto = (
    section: ThemeSectionInstance,
    parentId: string | null,
    blockType: string,
    item: DragItem,
  ): boolean => {
    if (!blockType) return false;
    let allowed = false;
    let limit = 0;
    let count = 0;
    if (parentId) {
      const parentHit = findBlockInTree(section.blocks, parentId);
      if (!parentHit) return false;
      const parentSchema = getBlockSchema(parentHit.block.type);
      if (!parentSchema?.children) return false;
      allowed = parentSchema.children.allowed.includes(blockType);
      limit = parentSchema.children.limit;
      count = parentHit.block.children?.length ?? 0;
    } else {
      const sectionSchema = getSectionSchema(section.type);
      if (!sectionSchema?.blocks) return false;
      allowed = sectionSchema.blocks.allowed.includes(blockType);
      limit = maxBlocksForSection(section);
      count = section.blocks.length;
    }
    if (!allowed || !getBlockSchema(blockType)) return false;
    const itemSameSection =
      item.kind === "block" && findSection(document, item.location)?.id === section.id;
    const sameContainer = itemSameSection && (item.parentBlockId ?? null) === parentId;
    if (sameContainer) return true;
    if (count >= limit) return false;
    if (!itemSameSection && sectionBlockBudget(section) <= 0) return false;
    return true;
  };

  const dropTargetOf = (
    x: number,
    y: number,
    item: DragItem,
  ): DropTarget | null => {
    const element = window.document.elementFromPoint(x, y) as HTMLElement | null;
    if (!element) return null;

    if (item.kind === "section") {
      const row = element.closest("[data-structure-row='section']") as HTMLElement | null;
      if (!row) return null;
      const area = row.dataset.area as StudioArea;
      const templateId = row.dataset.templateId || undefined;
      const sectionId = row.dataset.sectionId ?? "";
      if (
        sectionId === item.location.sectionId ||
        area !== item.location.area ||
        (templateId ?? "") !== (item.location.templateId ?? "")
      ) {
        return null;
      }
      const rect = row.getBoundingClientRect();
      return {
        kind: "section",
        area,
        templateId,
        sectionId,
        position: y < rect.top + rect.height / 2 ? "before" : "after",
      };
    }

    const draggedBlock = findSection(document, item.location)
      ? findBlockInTree(findSection(document, item.location)!.blocks, item.blockId)?.block
      : undefined;
    const draggedType = draggedBlock?.type ?? "";

    const blockRow = element.closest("[data-structure-row='block']") as HTMLElement | null;
    if (blockRow) {
      const location: SectionLocation = {
        area: blockRow.dataset.area as StudioArea,
        templateId: blockRow.dataset.templateId || undefined,
        sectionId: blockRow.dataset.sectionId ?? "",
      };
      const blockId = blockRow.dataset.blockId ?? "";
      if (blockId === item.blockId) return null;
      const targetSection = findSection(document, location);
      if (!targetSection) return null;
      const parentId = blockRow.dataset.parentBlockId || null;
      const targetHit = findBlockInTree(targetSection.blocks, blockId);
      const targetSchema = targetHit ? getBlockSchema(targetHit.block.type) : null;
      const rect = blockRow.getBoundingClientRect();
      const middle =
        targetSchema?.children && y > rect.top + rect.height * 0.28 && y < rect.bottom - rect.height * 0.28;
      if (middle) {
        if (!canDropInto(targetSection, blockId, draggedType, item)) return null;
        return { kind: "block-children", location, parentBlockId: blockId };
      }
      if (!canDropInto(targetSection, parentId, draggedType, item)) return null;
      return {
        kind: "block",
        location,
        blockId,
        position: y < rect.top + rect.height / 2 ? "before" : "after",
        parentBlockId: parentId,
      };
    }

    const sectionRow = element.closest("[data-structure-row='section']") as HTMLElement | null;
    if (sectionRow) {
      const location: SectionLocation = {
        area: sectionRow.dataset.area as StudioArea,
        templateId: sectionRow.dataset.templateId || undefined,
        sectionId: sectionRow.dataset.sectionId ?? "",
      };
      if (!draggedBlock) return null;
      const section = findSection(document, location);
      if (!section) return null;
      if (!canDropInto(section, null, draggedType, item)) return null;
      return { kind: "block-section", location };
    }
    return null;
  };

  const applyDrop = (item: DragItem, target: DropTarget) => {
    if (item.kind === "section" && target.kind === "section") {
      const sections = getAreaSections(document, item.location.area, item.location.templateId);
      const without = sections.filter((section) => section.id !== item.location.sectionId);
      const targetIndex = without.findIndex((section) => section.id === target.sectionId);
      if (targetIndex < 0) return;
      const finalIndex = target.position === "before" ? targetIndex : targetIndex + 1;
      actions.moveSection(item.location, finalIndex);
      return;
    }
    if (item.kind !== "block") return;

    if (target.kind === "block") {
      const targetSection = findSection(document, target.location);
      if (!targetSection) return;
      const targetHit = findBlockInTree(targetSection.blocks, target.blockId);
      if (!targetHit) return;
      const targetParentId = target.parentBlockId ?? null;
      const sameContainer =
        target.location.sectionId === item.location.sectionId &&
        target.location.area === item.location.area &&
        (target.location.templateId ?? "") === (item.location.templateId ?? "") &&
        (item.parentBlockId ?? null) === targetParentId;
      const siblings = sameContainer
        ? targetHit.siblings.filter((block) => block.id !== item.blockId)
        : targetHit.siblings;
      const targetIndex = siblings.findIndex((block) => block.id === target.blockId);
      if (targetIndex < 0) return;
      const finalIndex =
        target.position === "before" ? targetIndex : targetIndex + 1;
      actions.moveBlock(
        item.location,
        item.blockId,
        target.location,
        finalIndex,
        targetParentId,
      );
      return;
    }

    if (target.kind === "block-children") {
      const targetSection = findSection(document, target.location);
      if (!targetSection) return;
      const parentHit = findBlockInTree(targetSection.blocks, target.parentBlockId);
      if (!parentHit) return;
      const children = parentHit.block.children ?? [];
      const sameContainer =
        target.location.sectionId === item.location.sectionId &&
        target.location.area === item.location.area &&
        (target.location.templateId ?? "") === (item.location.templateId ?? "") &&
        (item.parentBlockId ?? null) === target.parentBlockId;
      const finalIndex = sameContainer ? Math.max(0, children.length - 1) : children.length;
      actions.moveBlock(
        item.location,
        item.blockId,
        target.location,
        finalIndex,
        target.parentBlockId,
      );
      return;
    }

    if (target.kind === "block-section") {
      const targetSection = findSection(document, target.location);
      if (!targetSection) return;
      const sameContainer =
        target.location.sectionId === item.location.sectionId &&
        target.location.area === item.location.area &&
        (target.location.templateId ?? "") === (item.location.templateId ?? "") &&
        !item.parentBlockId;
      const finalIndex = sameContainer
        ? Math.max(0, targetSection.blocks.length - 1)
        : targetSection.blocks.length;
      actions.moveBlock(item.location, item.blockId, target.location, finalIndex, null);
    }
  };

  const beginDrag = (event: React.PointerEvent<HTMLElement>, item: DragItem) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    let started = false;

    const move = (ev: PointerEvent) => {
      if (!started && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 6) return;
      started = true;
      const target = dropTargetOf(ev.clientX, ev.clientY, item);
      dragRef.current = { item, target };
      setDrag({ item, target });
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };

    const onUp = () => {
      cleanup();
      const state = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (started && state?.target) applyDrop(state.item, state.target);
    };

    const onCancel = () => {
      cleanup();
      dragRef.current = null;
      setDrag(null);
    };

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };

  const isBlockDropTarget = (
    sectionId: string,
    blockId: string,
    parentBlockId?: string | null,
  ) => {
    if (!drag?.target) return null;
    if (
      drag.target.kind === "block" &&
      drag.target.blockId === blockId &&
      drag.target.location.sectionId === sectionId &&
      (drag.target.parentBlockId ?? null) === (parentBlockId ?? null)
    ) {
      return drag.target.position;
    }
    if (
      drag.target.kind === "block-children" &&
      drag.target.parentBlockId === blockId &&
      drag.target.location.sectionId === sectionId
    ) {
      return "into";
    }
    return null;
  };

  const isSectionDropTarget = (sectionId: string) => {
    if (!drag?.target) return null;
    if (drag.target.kind === "section" && drag.target.sectionId === sectionId) {
      return drag.target.position;
    }
    if (drag.target.kind === "block-section" && drag.target.location.sectionId === sectionId) {
      return "into";
    }
    return null;
  };

  const renderSection = (section: ThemeSectionInstance, location: SectionLocation) => {
    const schema = getSectionSchema(section.type);
    const hasBlocks = Boolean(schema?.blocks);
    const isExpanded = expanded[section.id] === true;
    const selected =
      selection &&
      selection.kind !== "template" &&
      selection.sectionId === section.id &&
      selection.area === location.area &&
      (selection.templateId ?? "") === (location.templateId ?? "");
    const sectionDrop = isSectionDropTarget(section.id);
    const maxBlocks = maxBlocksForSection(section);

    return (
      <div
        key={section.id}
        className={cn(
          "relative",
          sectionDrop === "before" && "border-t-2 border-brand-500",
          sectionDrop === "after" && "border-b-2 border-brand-500",
          sectionDrop === "into" && "rounded-lg bg-brand-500/10",
        )}
      >
        <div
          data-structure-row="section"
          data-section-id={section.id}
          data-area={location.area}
          data-template-id={location.templateId ?? ""}
          className={cn(
            "group flex h-9 cursor-pointer items-center gap-0.5 rounded-lg pr-1 transition-colors",
            selected ? "bg-brand-500/12 text-fg" : "text-subtle hover:bg-hairline hover:text-fg",
            !section.visible && "opacity-55",
          )}
          onClick={() => actions.selectSection(location)}
        >
          <span
            className="flex h-9 w-5 shrink-0 cursor-grab touch-none items-center justify-center text-faint opacity-50 transition-opacity hover:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
            title="Glisser pour réordonner"
            onPointerDown={(event) => beginDrag(event, { kind: "section", location })}
            onClick={(event) => event.stopPropagation()}
          >
            <Icon path={icons.grip} className="h-3.5 w-3.5" />
          </span>
          {hasBlocks ? (
            <button
              type="button"
              className="grid h-6 w-5 shrink-0 place-items-center rounded text-faint hover:text-fg"
              onClick={(event) => {
                event.stopPropagation();
                actions.toggleExpand(section.id);
              }}
              aria-label={isExpanded ? "Replier les blocs" : "Déplier les blocs"}
              aria-expanded={isExpanded}
            >
              <Icon
                path={icons.chevronRight}
                className={cn("h-3 w-3 transition-transform", isExpanded ? "rotate-90" : "")}
              />
            </button>
          ) : (
            <span className="w-5 shrink-0" />
          )}
          <span className="grid h-6 w-6 shrink-0 place-items-center text-subtle">
            <Icon
              path={icons[sectionIcon(schema?.category ?? "content")]}
              className="h-3.5 w-3.5"
            />
          </span>
          <span className="min-w-0 flex-1 truncate text-[0.74rem] font-medium">
            {section.name || schema?.label || section.type}
          </span>
          {typeof section.settings.market === "string" &&
          section.settings.market &&
          section.settings.market !== "all" ? (
            <span
              className="max-w-[3rem] shrink-0 truncate rounded-full bg-brand-500/15 px-1.5 py-0.5 text-[0.55rem] font-semibold uppercase text-brand-300"
              title={`Section réservée au marché ${marketLabelFor(section.settings.market as PreviewMarket)}`}
            >
              {section.settings.market}
            </span>
          ) : null}
          {!section.visible ? (
            <Icon path={icons.eyeOff} className="h-3 w-3 shrink-0 text-faint" />
          ) : null}
          <button
            type="button"
            className="grid h-6 w-6 shrink-0 place-items-center rounded text-faint hover:bg-hairline hover:text-fg lg:opacity-0 lg:group-hover:opacity-100"
            aria-label={`Menu de la section ${section.name}`}
            onClick={(event) =>
              openMenu(event, `section:${section.id}`, [
                {
                  label: "Renommer",
                  icon: "pencil",
                  onSelect: () => actions.openRenameSection(location),
                },
                {
                  label: "Monter",
                  icon: "arrowUp",
                  disabled: sectionIndex(location) === 0,
                  onSelect: () => actions.moveSectionBy(location, -1),
                },
                {
                  label: "Descendre",
                  icon: "chevronDown",
                  disabled: sectionIndex(location) === sectionCount(location) - 1,
                  onSelect: () => actions.moveSectionBy(location, 1),
                },
                {
                  label: "Dupliquer",
                  icon: "copy",
                  onSelect: () => actions.duplicateSection(location),
                },
                {
                  label: "Copier la section",
                  icon: "copy",
                  onSelect: () => actions.copySection(location),
                },
                {
                  label: "Coller après",
                  icon: "plus",
                  disabled: clipboard?.kind !== "section",
                  onSelect: () => actions.pasteSectionAfter(location),
                },
                {
                  label: section.visible ? "Masquer" : "Afficher",
                  icon: section.visible ? "eyeOff" : "eye",
                  onSelect: () => actions.toggleSection(location),
                },
                {
                  label: "Réinitialiser les réglages",
                  icon: "undo",
                  onSelect: () => actions.resetSection(location),
                },
                {
                  label: "Supprimer",
                  icon: "trash",
                  danger: true,
                  onSelect: () => actions.removeSection(location),
                },
              ])
            }
          >
            <Icon path={icons.more} className="h-3.5 w-3.5" />
          </button>
        </div>

        {hasBlocks && isExpanded ? (
          <div className="mb-1 ml-6 grid gap-0.5 border-l border-border pl-1.5">
            {section.blocks.map((block) => renderBlock(section, location, block, null))}
            <button
              type="button"
              disabled={
                section.blocks.length >= maxBlocks || sectionBlockBudget(section) <= 0
              }
              className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-left text-[0.7rem] font-semibold text-brand-400 hover:bg-brand-500/10 disabled:cursor-not-allowed disabled:opacity-40"
              onClick={() =>
                actions.addBlock(
                  location,
                  section.blocks[section.blocks.length - 1]?.id ?? null,
                  null,
                )
              }
            >
              <Icon path={icons.plus} className="h-3.5 w-3.5" />
              Ajouter un bloc
            </button>
          </div>
        ) : null}
      </div>
    );
  };

  const renderBlock = (
    section: ThemeSectionInstance,
    location: SectionLocation,
    block: ThemeBlockInstance,
    parentBlockId: string | null = null,
  ) => {
    const schema = getBlockSchema(block.type);
    const selected =
      selection?.kind === "block" &&
      selection.blockId === block.id &&
      selection.sectionId === section.id;
    const dropPos = isBlockDropTarget(section.id, block.id, parentBlockId);
    const hit = findBlockInTree(section.blocks, block.id);
    const index = hit?.index ?? 0;
    const siblingCount = hit?.siblings.length ?? 1;
    const childSchema = schema?.children;
    const children = block.children ?? [];
    const childExpanded = expanded[block.id] === true;
    const containerParentId = hit?.parentId ?? null;
    const parentSchemaForPaste = containerParentId
      ? getBlockSchema(
          findBlockInTree(section.blocks, containerParentId)?.block.type ?? "",
        )
      : null;
    const clipboardBlock = clipboard?.kind === "block" ? clipboard.block : null;
    const pasteAllowed = Boolean(
      clipboardBlock &&
        (containerParentId
          ? parentSchemaForPaste?.children?.allowed.includes(clipboardBlock.type)
          : isBlockCompatible(section.type, clipboardBlock.type)),
    );
    const maxChildren = childSchema ? maxChildrenForBlock(block) : 0;
    const budget = sectionBlockBudget(section);
    const label = block.name || schema?.label || block.type;

    return (
      <Fragment key={block.id}>
        <div
          data-structure-row="block"
          data-block-id={block.id}
          data-parent-block-id={parentBlockId ?? ""}
          data-section-id={section.id}
          data-area={location.area}
          data-template-id={location.templateId ?? ""}
          className={cn(
            "group relative flex h-8 cursor-pointer items-center gap-0.5 rounded-lg pr-1",
            selected ? "bg-brand-500/12 text-fg" : "text-subtle hover:bg-hairline hover:text-fg",
            !block.visible && "opacity-55",
            dropPos === "before" && "border-t-2 border-brand-500",
            dropPos === "after" && "border-b-2 border-brand-500",
            dropPos === "into" && "bg-brand-500/10 ring-1 ring-brand-500/60",
          )}
          onClick={() => actions.selectBlock(location, block.id)}
        >
          <span
            className="flex h-8 w-5 shrink-0 cursor-grab touch-none items-center justify-center text-faint opacity-50 hover:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"
            title="Glisser pour déplacer"
            onPointerDown={(event) =>
              beginDrag(event, {
                kind: "block",
                location,
                blockId: block.id,
                parentBlockId,
              })
            }
            onClick={(event) => event.stopPropagation()}
          >
            <Icon path={icons.grip} className="h-3 w-3" />
          </span>
          {childSchema ? (
            <button
              type="button"
              className="grid h-6 w-5 shrink-0 place-items-center rounded text-faint hover:text-fg"
              onClick={(event) => {
                event.stopPropagation();
                actions.toggleExpand(block.id);
              }}
              aria-label={
                childExpanded ? `Replier ${label}` : `Déplier ${label}`
              }
              aria-expanded={childExpanded}
            >
              <Icon
                path={icons.chevronRight}
                className={cn(
                  "h-3 w-3 transition-transform",
                  childExpanded ? "rotate-90" : "",
                )}
              />
            </button>
          ) : (
            <span className="w-5 shrink-0" />
          )}
          <span className="grid h-6 w-5 shrink-0 place-items-center text-faint">
            <Icon path={icons[childSchema ? "layers" : "text"]} className="h-3 w-3" />
          </span>
          <span className="min-w-0 flex-1 truncate text-[0.72rem]">{label}</span>
          {childSchema && children.length > 0 ? (
            <span className="shrink-0 rounded-full bg-hairline px-1.5 text-[0.58rem] text-faint">
              {children.length}
            </span>
          ) : null}
          {!block.visible ? (
            <Icon path={icons.eyeOff} className="h-3 w-3 shrink-0 text-faint" />
          ) : null}
          <button
            type="button"
            className="grid h-6 w-6 shrink-0 place-items-center rounded text-faint hover:bg-hairline hover:text-fg lg:opacity-0 lg:group-hover:opacity-100"
            aria-label={`Menu du bloc ${label}`}
            onClick={(event) =>
              openMenu(event, `block:${block.id}`, [
                {
                  label: "Renommer",
                  icon: "pencil",
                  onSelect: () => actions.openRenameBlock(location, block.id),
                },
                {
                  label: "Monter",
                  icon: "arrowUp",
                  disabled: index === 0,
                  onSelect: () => actions.moveBlockBy(location, block.id, -1),
                },
                {
                  label: "Descendre",
                  icon: "chevronDown",
                  disabled: index === siblingCount - 1,
                  onSelect: () => actions.moveBlockBy(location, block.id, 1),
                },
                {
                  label: "Dupliquer",
                  icon: "copy",
                  onSelect: () => actions.duplicateBlock(location, block.id),
                },
                {
                  label: "Copier le bloc",
                  icon: "copy",
                  onSelect: () => actions.copyBlock(location, block.id),
                },
                {
                  label: "Coller après",
                  icon: "plus",
                  disabled: !pasteAllowed,
                  onSelect: () => actions.pasteBlockAfter(location, block.id),
                },
                {
                  label: block.visible ? "Masquer" : "Afficher",
                  icon: block.visible ? "eyeOff" : "eye",
                  onSelect: () => actions.toggleBlock(location, block.id),
                },
                {
                  label: "Supprimer",
                  icon: "trash",
                  danger: true,
                  onSelect: () => actions.removeBlock(location, block.id),
                },
              ])
            }
          >
            <Icon path={icons.more} className="h-3.5 w-3.5" />
          </button>
        </div>

        {childSchema && childExpanded ? (
          <div className="mb-1 ml-4 grid gap-0.5 border-l border-border pl-1.5">
            {children.map((child) => renderBlock(section, location, child, block.id))}
            <button
              type="button"
              disabled={children.length >= maxChildren || budget <= 0}
              className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-left text-[0.7rem] font-semibold text-brand-400 hover:bg-brand-500/10 disabled:cursor-not-allowed disabled:opacity-40"
              onClick={() => actions.addBlock(location, null, block.id)}
            >
              <Icon path={icons.plus} className="h-3.5 w-3.5" />
              {childSchema.addLabel}
            </button>
          </div>
        ) : null}
      </Fragment>
    );
  };

  const sectionIndex = (location: SectionLocation) =>
    getAreaSections(document, location.area, location.templateId).findIndex(
      (section) => section.id === location.sectionId,
    );
  const sectionCount = (location: SectionLocation) =>
    getAreaSections(document, location.area, location.templateId).length;

  const headerLimit = maxSectionsFor("header");
  const footerLimit = maxSectionsFor("footer");
  const templateLimit = maxSectionsFor("template");

  const renderGroup = (area: StudioArea) => {
    const allSections = getAreaSections(
      document,
      area,
      area === "template" ? template.id : undefined,
    );
    const sections =
      market === "all"
        ? allSections
        : allSections.filter((section) => {
            const value = section.settings.market;
            return !value || value === "all" || value === market;
          });
    const limit = area === "header" ? headerLimit : area === "footer" ? footerLimit : templateLimit;
    const full = allSections.length >= limit;
    const label = area === "header" ? "En-tête" : area === "footer" ? "Pied de page" : "Modèle";
    const templateId = area === "template" ? template.id : undefined;
    const marketLabel = marketLabelFor(market);

    return (
      <div className="grid gap-0.5 border-t border-border px-2 py-3 first:border-t-0">
        <div className="flex items-center justify-between px-1 pb-1">
          <p className="text-[0.62rem] font-bold uppercase tracking-[0.12em] text-faint">
            {label}
          </p>
          <span className="text-[0.6rem] text-faint">
            {allSections.length}/{limit}
          </span>
        </div>
        {sections.map((section) =>
          renderSection(section, { area, templateId, sectionId: section.id }),
        )}
        <button
          type="button"
          disabled={full}
          className="mt-1 flex h-8 items-center gap-1.5 rounded-lg px-2 text-left text-[0.72rem] font-semibold text-brand-400 hover:bg-brand-500/10 disabled:cursor-not-allowed disabled:opacity-40"
          onClick={() => actions.addSection(area, templateId, null)}
          title={full ? `Limite de ${limit} sections atteinte` : undefined}
        >
          <Icon path={icons.plus} className="h-3.5 w-3.5" />
          {market === "all"
            ? "Ajouter une section"
            : `Ajouter une section pour ${marketLabel}`}
        </button>
      </div>
    );
  };

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <div className="border-b border-border px-3 py-3">
        <p className="text-[0.62rem] font-medium uppercase tracking-[0.12em] text-faint">
          Page
        </p>
        <h2 className="mt-0.5 truncate text-[0.95rem] font-semibold text-fg">
          {template.name}
        </h2>
        <p className="mt-0.5 text-[0.66rem] text-subtle">
          {templateLabelFor(template.type)} · {document.templates.filter((entry) => entry.type === template.type).length} modèle(s)
        </p>
      </div>

      <div className="flex-1 overflow-y-auto" onClick={() => menu && setMenu(null)}>
        {renderGroup("header")}
        {renderGroup("template")}
        {renderGroup("footer")}
      </div>

      {menu ? (
        <>
          <button
            type="button"
            aria-label="Fermer le menu"
            className="fixed inset-0 z-[70] cursor-default"
            onClick={() => setMenu(null)}
          />
          <div
            className="fixed z-[80] w-52 overflow-y-auto rounded-xl border border-border bg-surface p-1 shadow-2xl"
            style={{ top: menu.top, right: menu.right, maxHeight: "calc(100vh - 16px)" }}
            role="menu"
          >
            {menu.items.map((item) => (
              <MenuItem
                key={item.label}
                label={item.label}
                icon={item.icon}
                danger={item.danger}
                disabled={item.disabled}
                onSelect={() => {
                  setMenu(null);
                  item.onSelect();
                }}
              />
            ))}
          </div>
        </>
      ) : null}

      {drag ? (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-[90] -translate-x-1/2 rounded-full bg-ink-900/90 px-3 py-1.5 text-[0.68rem] font-medium text-white shadow-lg">
          {drag.target ? "Relâche pour déposer" : "Déplace vers une position valide"}
        </div>
      ) : null}
    </div>
  );
}

function templateLabelFor(type: ThemeTemplateType): string {
  const labels: Record<ThemeTemplateType, string> = {
    index: "Page d’accueil",
    product: "Produit",
    collection: "Collection",
    "list-collections": "Liste des collections",
    page: "Page",
    blog: "Blog",
    article: "Article de blog",
    search: "Recherche",
    cart: "Panier",
    "404": "Page 404",
    password: "Mot de passe",
  };
  return labels[type];
}
