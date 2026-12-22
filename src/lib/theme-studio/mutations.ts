import { cloneTemplate, makeId, newTemplate } from "@/lib/theme-editor/defaults";
import {
  MAX_BLOCKS_PER_SECTION,
  MAX_BLOCKS_PER_TEMPLATE,
  MAX_BLOCK_DEPTH,
  MAX_SECTIONS_PER_TEMPLATE,
  MAX_TEMPLATES,
  countBlockTree,
} from "@/lib/theme-editor/normalize";
import { STYLE_PRESETS, type ThemePresetId } from "@/lib/theme-editor/defaults";
import { DEFAULT_PALETTES, getBlockSchema, getSectionSchema } from "@/lib/theme-editor/schema";
import type {
  SettingValue,
  ThemeBlockInstance,
  ThemeDocument,
  ThemePalette,
  ThemeSectionInstance,
  ThemeSettings,
  ThemeTemplate,
  ThemeTemplateType,
} from "@/lib/theme-editor/types";
import { TEMPLATE_TYPES } from "@/lib/theme-editor/types";
import {
  findBlockInTree,
  findSection,
  findTemplate,
  getAreaSections,
  locateSection,
  setAreaSections,
  type SectionLocation,
  type StudioArea,
} from "@/lib/theme-studio/selection";

export const MAX_CHROME_SECTIONS = 8;

/* ------------------------------------------------------------------ *
 *  Clonage
 * ------------------------------------------------------------------ */

export function cloneBlockCopy(block: ThemeBlockInstance): ThemeBlockInstance {
  return {
    ...block,
    id: makeId("block"),
    settings: { ...block.settings },
    ...(block.children ? { children: block.children.map(cloneBlockCopy) } : {}),
  };
}

export function cloneSectionCopy(
  section: ThemeSectionInstance,
  suffix = " (copie)",
): ThemeSectionInstance {
  return {
    ...section,
    id: makeId("section"),
    name: `${section.name}${suffix}`.slice(0, 80),
    settings: { ...section.settings },
    blocks: section.blocks.map(cloneBlockCopy),
  };
}

export function cloneTemplateCopy(template: ThemeTemplate): ThemeTemplate {
  return cloneTemplate(template, `${template.name} (copie)`);
}

/* ------------------------------------------------------------------ *
 *  Sections
 * ------------------------------------------------------------------ */

export function maxSectionsFor(area: StudioArea): number {
  return area === "template" ? MAX_SECTIONS_PER_TEMPLATE : MAX_CHROME_SECTIONS;
}

export function replaceSection(
  document: ThemeDocument,
  location: SectionLocation,
  update: (section: ThemeSectionInstance) => ThemeSectionInstance,
): ThemeDocument {
  const sections = getAreaSections(document, location.area, location.templateId);
  let changed = false;
  const next = sections.map((section) => {
    if (section.id !== location.sectionId) return section;
    const updated = update(section);
    if (updated !== section) changed = true;
    return updated;
  });
  if (!changed) return document;
  return setAreaSections(document, location.area, location.templateId, next);
}

export function updateSectionSettings(
  document: ThemeDocument,
  location: SectionLocation,
  patch: Record<string, SettingValue>,
): ThemeDocument {
  return replaceSection(document, location, (section) => ({
    ...section,
    settings: { ...section.settings, ...patch },
  }));
}

export function renameSection(
  document: ThemeDocument,
  location: SectionLocation,
  name: string,
): ThemeDocument {
  const trimmed = name.trim().slice(0, 80);
  return replaceSection(document, location, (section) => ({
    ...section,
    name: trimmed || section.name,
  }));
}

export function setSectionVisible(
  document: ThemeDocument,
  location: SectionLocation,
  visible: boolean,
): ThemeDocument {
  return replaceSection(document, location, (section) => ({ ...section, visible }));
}

export function removeSection(
  document: ThemeDocument,
  location: SectionLocation,
): ThemeDocument {
  const sections = getAreaSections(document, location.area, location.templateId);
  if (!sections.some((section) => section.id === location.sectionId)) return document;
  return setAreaSections(
    document,
    location.area,
    location.templateId,
    sections.filter((section) => section.id !== location.sectionId),
  );
}

export function insertSection(
  document: ThemeDocument,
  target: {
    area: StudioArea;
    templateId?: string;
    afterId?: string | null;
    index?: number;
  },
  section: ThemeSectionInstance,
): { document: ThemeDocument; inserted: boolean } {
  const sections = getAreaSections(document, target.area, target.templateId);
  if (sections.length >= maxSectionsFor(target.area)) {
    return { document, inserted: false };
  }
  if (target.area === "template") {
    const template = findTemplate(document, target.templateId ?? "");
    if (!template) return { document, inserted: false };
    if (template.type === "index" && sections.length >= MAX_SECTIONS_PER_TEMPLATE) {
      return { document, inserted: false };
    }
  }

  let index = sections.length;
  if (typeof target.index === "number") {
    index = Math.max(0, Math.min(sections.length, target.index));
  } else if (target.afterId) {
    const found = sections.findIndex((entry) => entry.id === target.afterId);
    if (found >= 0) index = found + 1;
  }

  const next = [...sections.slice(0, index), section, ...sections.slice(index)];
  return {
    document: setAreaSections(document, target.area, target.templateId, next),
    inserted: true,
  };
}

export function duplicateSection(
  document: ThemeDocument,
  location: SectionLocation,
): { document: ThemeDocument; section: ThemeSectionInstance | null } {
  const sections = getAreaSections(document, location.area, location.templateId);
  const index = sections.findIndex((section) => section.id === location.sectionId);
  if (index < 0) return { document, section: null };

  const copy = cloneSectionCopy(sections[index]);
  const { document: next, inserted } = insertSection(
    document,
    {
      area: location.area,
      templateId: location.templateId,
      index: index + 1,
    },
    copy,
  );
  return inserted ? { document: next, section: copy } : { document, section: null };
}

export function moveSection(
  document: ThemeDocument,
  location: SectionLocation,
  toIndex: number,
): ThemeDocument {
  const sections = getAreaSections(document, location.area, location.templateId);
  const from = sections.findIndex((section) => section.id === location.sectionId);
  if (from < 0) return document;
  const target = Math.max(0, Math.min(sections.length - 1, toIndex));
  if (target === from) return document;

  const next = [...sections];
  const [item] = next.splice(from, 1);
  next.splice(target, 0, item);
  return setAreaSections(document, location.area, location.templateId, next);
}

export function moveSectionBy(
  document: ThemeDocument,
  location: SectionLocation,
  delta: number,
): ThemeDocument {
  const sections = getAreaSections(document, location.area, location.templateId);
  const index = sections.findIndex((section) => section.id === location.sectionId);
  if (index < 0) return document;
  return moveSection(document, location, index + delta);
}

export function clearSectionOverrides(
  document: ThemeDocument,
  location: SectionLocation,
  keep: string[] = ["paletteId", "showDesktop", "showTablet", "showMobile"],
): ThemeDocument {
  const schema = getSectionSchema(
    findSection(document, location)?.type ?? "",
  );
  if (!schema) return document;
  return replaceSection(document, location, (section) => {
    const defaults = Object.fromEntries(
      schema.fields
        .filter((field) => field.defaultValue !== undefined)
        .map((field) => [field.key, field.defaultValue as SettingValue]),
    );
    const preserved = Object.fromEntries(
      keep.map((key) => [key, section.settings[key]]).filter(([, value]) => value !== undefined),
    );
    return { ...section, settings: { ...defaults, ...preserved } };
  });
}

/* ------------------------------------------------------------------ *
 *  Blocs (y compris blocs imbriqués)
 * ------------------------------------------------------------------ */

export function maxBlocksForSection(section: ThemeSectionInstance): number {
  const schema = getSectionSchema(section.type);
  const limit = schema?.blocks?.limit ?? 0;
  return Math.min(limit || MAX_BLOCKS_PER_SECTION, MAX_BLOCKS_PER_SECTION);
}

export function maxChildrenForBlock(block: ThemeBlockInstance): number {
  const schema = getBlockSchema(block.type);
  return schema?.children?.limit ?? 0;
}

export function isBlockCompatible(sectionType: string, blockType: string): boolean {
  const schema = getSectionSchema(sectionType);
  if (!schema?.blocks) return false;
  return schema.blocks.allowed.includes(blockType) && Boolean(getBlockSchema(blockType));
}

export function isBlockCompatibleWithParent(
  parentBlockType: string,
  blockType: string,
): boolean {
  const schema = getBlockSchema(parentBlockType);
  if (!schema?.children) return false;
  return schema.children.allowed.includes(blockType) && Boolean(getBlockSchema(blockType));
}

export function sectionBlockBudget(section: ThemeSectionInstance): number {
  return Math.max(0, MAX_BLOCKS_PER_SECTION - countBlockTree(section.blocks));
}

function mapBlockTree(
  blocks: ThemeBlockInstance[],
  fn: (block: ThemeBlockInstance) => ThemeBlockInstance,
): ThemeBlockInstance[] {
  return blocks.map((block) => {
    const mapped = fn(block);
    if (mapped.children?.length) {
      return { ...mapped, children: mapBlockTree(mapped.children, fn) };
    }
    return mapped;
  });
}

function removeFromTree(
  blocks: ThemeBlockInstance[],
  blockId: string,
): { blocks: ThemeBlockInstance[]; removed: ThemeBlockInstance | null } {
  const index = blocks.findIndex((block) => block.id === blockId);
  if (index >= 0) {
    return {
      blocks: blocks.filter((_, position) => position !== index),
      removed: blocks[index],
    };
  }
  for (let position = 0; position < blocks.length; position += 1) {
    const block = blocks[position];
    if (!block.children?.length) continue;
    const nested = removeFromTree(block.children, blockId);
    if (nested.removed) {
      const next = [...blocks];
      next[position] = { ...block, children: nested.blocks };
      return { blocks: next, removed: nested.removed };
    }
  }
  return { blocks, removed: null };
}

/** Remplace la liste d'enfants d'un bloc (ou la liste racine si `parentId` est nul). */
function withContainerList(
  blocks: ThemeBlockInstance[],
  parentId: string | null | undefined,
  updater: (list: ThemeBlockInstance[]) => ThemeBlockInstance[],
): { blocks: ThemeBlockInstance[]; found: boolean } {
  if (!parentId) return { blocks: updater(blocks), found: true };
  for (let position = 0; position < blocks.length; position += 1) {
    const block = blocks[position];
    if (block.id === parentId) {
      const next = [...blocks];
      next[position] = { ...block, children: updater(block.children ?? []) };
      return { blocks: next, found: true };
    }
    if (block.children?.length) {
      const nested = withContainerList(block.children, parentId, updater);
      if (nested.found) {
        const next = [...blocks];
        next[position] = { ...block, children: nested.blocks };
        return { blocks: next, found: true };
      }
    }
  }
  return { blocks, found: false };
}

function blockSubtreeHeight(block: ThemeBlockInstance): number {
  if (!block.children?.length) return 1;
  return 1 + Math.max(...block.children.map(blockSubtreeHeight));
}

function blockContainsId(block: ThemeBlockInstance, id: string): boolean {
  if (block.id === id) return true;
  return (block.children ?? []).some((child) => blockContainsId(child, id));
}

type ContainerRules = {
  allowed: string[];
  limit: number;
  count: number;
  /** Profondeur du parent (0 = racine). */
  depth: number;
};

function containerRules(
  section: ThemeSectionInstance,
  parentId: string | null,
): ContainerRules | null {
  if (!parentId) {
    const schema = getSectionSchema(section.type);
    if (!schema?.blocks) return null;
    return {
      allowed: schema.blocks.allowed,
      limit: maxBlocksForSection(section),
      count: section.blocks.length,
      depth: 0,
    };
  }
  const hit = findBlockInTree(section.blocks, parentId);
  if (!hit) return null;
  const schema = getBlockSchema(hit.block.type);
  if (!schema?.children) return null;
  return {
    allowed: schema.children.allowed,
    limit: schema.children.limit,
    count: hit.block.children?.length ?? 0,
    depth: hit.depth,
  };
}

export function updateBlockSettings(
  document: ThemeDocument,
  location: SectionLocation,
  blockId: string,
  patch: Record<string, SettingValue>,
): ThemeDocument {
  return replaceSection(document, location, (section) => ({
    ...section,
    blocks: mapBlockTree(section.blocks, (block) =>
      block.id === blockId
        ? { ...block, settings: { ...block.settings, ...patch } }
        : block,
    ),
  }));
}

export function renameBlock(
  document: ThemeDocument,
  location: SectionLocation,
  blockId: string,
  name: string,
): ThemeDocument {
  const trimmed = name.trim().slice(0, 80);
  return replaceSection(document, location, (section) => ({
    ...section,
    blocks: mapBlockTree(section.blocks, (block) =>
      block.id === blockId ? { ...block, name: trimmed || undefined } : block,
    ),
  }));
}

export function setBlockVisible(
  document: ThemeDocument,
  location: SectionLocation,
  blockId: string,
  visible: boolean,
): ThemeDocument {
  return replaceSection(document, location, (section) => ({
    ...section,
    blocks: mapBlockTree(section.blocks, (block) =>
      block.id === blockId ? { ...block, visible } : block,
    ),
  }));
}

export function removeBlock(
  document: ThemeDocument,
  location: SectionLocation,
  blockId: string,
): ThemeDocument {
  return replaceSection(document, location, (section) => {
    const result = removeFromTree(section.blocks, blockId);
    if (!result.removed) return section;
    return { ...section, blocks: result.blocks };
  });
}

export function insertBlock(
  document: ThemeDocument,
  location: SectionLocation,
  block: ThemeBlockInstance,
  options: {
    afterBlockId?: string | null;
    index?: number;
    parentBlockId?: string | null;
  } = {},
): { document: ThemeDocument; inserted: boolean } {
  const section = findSection(document, location);
  if (!section) return { document, inserted: false };

  const afterHit = options.afterBlockId
    ? findBlockInTree(section.blocks, options.afterBlockId)
    : null;
  const parentId =
    options.parentBlockId !== undefined
      ? options.parentBlockId
      : afterHit?.parentId ?? null;

  const rules = containerRules(section, parentId);
  if (!rules) return { document, inserted: false };
  if (!rules.allowed.includes(block.type) || !getBlockSchema(block.type)) {
    return { document, inserted: false };
  }
  if (rules.count >= rules.limit) return { document, inserted: false };
  if (countBlockTree(section.blocks) >= MAX_BLOCKS_PER_SECTION) {
    return { document, inserted: false };
  }
  const depth = rules.depth + blockSubtreeHeight(block);
  if (depth > MAX_BLOCK_DEPTH) return { document, inserted: false };

  const applyInsert = (list: ThemeBlockInstance[]) => {
    let index = list.length;
    if (typeof options.index === "number") {
      index = Math.max(0, Math.min(list.length, options.index));
    } else if (afterHit && (afterHit.parentId ?? null) === (parentId ?? null)) {
      index = afterHit.index + 1;
    }
    return [...list.slice(0, index), block, ...list.slice(index)];
  };

  const result = withContainerList(section.blocks, parentId, applyInsert);
  if (!result.found) return { document, inserted: false };
  return {
    document: replaceSection(document, location, (entry) => ({
      ...entry,
      blocks: result.blocks,
    })),
    inserted: true,
  };
}

export function duplicateBlock(
  document: ThemeDocument,
  location: SectionLocation,
  blockId: string,
): { document: ThemeDocument; block: ThemeBlockInstance | null } {
  const section = findSection(document, location);
  if (!section) return { document, block: null };
  const hit = findBlockInTree(section.blocks, blockId);
  if (!hit) return { document, block: null };

  const copy = cloneBlockCopy(hit.block);
  const { document: next, inserted } = insertBlock(document, location, copy, {
    afterBlockId: blockId,
    parentBlockId: hit.parentId ?? null,
  });
  return inserted ? { document: next, block: copy } : { document, block: null };
}

export function moveBlock(
  document: ThemeDocument,
  from: { location: SectionLocation; blockId: string },
  to: { location: SectionLocation; index: number; parentBlockId?: string | null },
): ThemeDocument {
  const source = findSection(document, from.location);
  const target = findSection(document, to.location);
  if (!source || !target) return document;

  const hit = findBlockInTree(source.blocks, from.blockId);
  if (!hit) return document;
  const block = hit.block;
  const fromParentId = hit.parentId ?? null;
  const toParentId = to.parentBlockId ?? null;

  const sameSection =
    from.location.sectionId === to.location.sectionId &&
    from.location.area === to.location.area &&
    (from.location.templateId ?? "") === (to.location.templateId ?? "");
  const sameContainer = sameSection && fromParentId === toParentId;

  if (sameContainer) {
    if (toParentId && blockContainsId(block, toParentId)) return document;
    const result = withContainerList(source.blocks, toParentId, (list) => {
      const fromIndex = list.findIndex((entry) => entry.id === block.id);
      if (fromIndex < 0) return list;
      const targetIndex = Math.max(0, Math.min(list.length - 1, to.index));
      if (targetIndex === fromIndex) return list;
      const next = [...list];
      const [item] = next.splice(fromIndex, 1);
      next.splice(targetIndex, 0, item);
      return next;
    });
    if (result.blocks === source.blocks) return document;
    return replaceSection(document, from.location, (section) => ({
      ...section,
      blocks: result.blocks,
    }));
  }

  if (toParentId && blockContainsId(block, toParentId)) return document;

  const rules = containerRules(target, toParentId);
  if (!rules) return document;
  if (!rules.allowed.includes(block.type)) return document;
  if (rules.count >= rules.limit) return document;
  if (!sameSection && countBlockTree(target.blocks) >= MAX_BLOCKS_PER_SECTION) {
    return document;
  }
  if (rules.depth + blockSubtreeHeight(block) > MAX_BLOCK_DEPTH) return document;

  // Retire le bloc de sa section d'origine, puis l'insère à la fin ou à l'index demandé.
  const without = replaceSection(document, from.location, (section) => ({
    ...section,
    blocks: removeFromTree(section.blocks, from.blockId).blocks,
  }));

  const targetSection = findSection(without, to.location);
  if (!targetSection) return document;
  const targetRules = containerRules(targetSection, toParentId);
  if (!targetRules) return document;

  const applyInsert = (list: ThemeBlockInstance[]) => {
    const index = Math.max(0, Math.min(list.length, to.index));
    return [...list.slice(0, index), block, ...list.slice(index)];
  };
  const result = withContainerList(targetSection.blocks, toParentId, applyInsert);
  if (!result.found) return document;

  return replaceSection(without, to.location, (section) => ({
    ...section,
    blocks: result.blocks,
  }));
}

export function moveBlockBy(
  document: ThemeDocument,
  location: SectionLocation,
  blockId: string,
  delta: number,
): ThemeDocument {
  const section = findSection(document, location);
  if (!section) return document;
  const hit = findBlockInTree(section.blocks, blockId);
  if (!hit) return document;
  const siblings = hit.siblings;
  return moveBlock(
    document,
    { location, blockId },
    {
      location,
      index: Math.max(0, Math.min(siblings.length - 1, hit.index + delta)),
      parentBlockId: hit.parentId ?? null,
    },
  );
}

/* ------------------------------------------------------------------ *
 *  Paramètres du thème
 * ------------------------------------------------------------------ */

export function updateThemeSettings(
  document: ThemeDocument,
  patch: Partial<ThemeSettings>,
): ThemeDocument {
  return { ...document, settings: { ...document.settings, ...patch } };
}

export function addPalette(
  document: ThemeDocument,
  base?: Partial<ThemePalette>,
): { document: ThemeDocument; palette: ThemePalette } {
  const palettes = document.settings.palettes;
  const source = palettes.find((entry) => entry.id === document.settings.activePaletteId) ??
    palettes[0] ??
    DEFAULT_PALETTES[0];
  const palette: ThemePalette = {
    ...source,
    ...base,
    id: `palette-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    name: base?.name ?? `Schéma ${Math.min(21, palettes.length + 1)}`,
  };
  const next = [...palettes, palette].slice(0, 21);
  return {
    document: updateThemeSettings(document, { palettes: next }),
    palette,
  };
}

export function updatePalette(
  document: ThemeDocument,
  paletteId: string,
  patch: Partial<ThemePalette>,
): ThemeDocument {
  return updateThemeSettings(document, {
    palettes: document.settings.palettes.map((palette) =>
      palette.id === paletteId ? { ...palette, ...patch, id: palette.id } : palette,
    ),
  });
}

export function duplicatePalette(
  document: ThemeDocument,
  paletteId: string,
): { document: ThemeDocument; palette: ThemePalette | null } {
  const source = document.settings.palettes.find((palette) => palette.id === paletteId);
  if (!source || document.settings.palettes.length >= 21) {
    return { document, palette: null };
  }
  return addPalette(document, { ...source, name: `${source.name} (copie)` });
}

/** Supprime un schéma et remplace ses références par le schéma de repli. */
export function removePalette(
  document: ThemeDocument,
  paletteId: string,
): ThemeDocument {
  const palettes = document.settings.palettes;
  if (palettes.length <= 1) return document;
  const fallback = palettes.find((palette) => palette.id !== paletteId)?.id ?? "";
  const nextPalettes = palettes.filter((palette) => palette.id !== paletteId);

  const scrub = (sections: ThemeSectionInstance[]) =>
    sections.map((section) => ({
      ...section,
      settings:
        section.settings.paletteId === paletteId
          ? { ...section.settings, paletteId: fallback }
          : section.settings,
    }));

  return {
    ...document,
    header: scrub(document.header),
    footer: scrub(document.footer),
    templates: document.templates.map((template) => ({
      ...template,
      sections: scrub(template.sections),
    })),
    settings: {
      ...document.settings,
      palettes: nextPalettes,
      activePaletteId:
        document.settings.activePaletteId === paletteId
          ? fallback
          : document.settings.activePaletteId,
    },
  };
}

export function applyStylePreset(
  document: ThemeDocument,
  presetId: ThemeSettings["stylePreset"],
): ThemeDocument {
  const preset = STYLE_PRESETS[presetId];
  if (!preset) return document;
  return updateThemeSettings(document, {
    ...preset.settings,
    stylePreset: presetId,
  });
}

/* ------------------------------------------------------------------ *
 *  Modèles de pages
 * ------------------------------------------------------------------ */

export function canAddTemplate(document: ThemeDocument): boolean {
  return document.templates.length < MAX_TEMPLATES;
}

export function addTemplate(
  document: ThemeDocument,
  input: { type: ThemeTemplateType; name: string; baseId?: string | null },
): { document: ThemeDocument; template: ThemeTemplate | null } {
  if (!canAddTemplate(document) || !TEMPLATE_TYPES.includes(input.type)) {
    return { document, template: null };
  }
  const base = input.baseId
    ? findTemplate(document, input.baseId)
    : document.templates.find((template) => template.type === input.type);
  const created = base
    ? newTemplate(input.type, input.name, base)
    : newTemplate(input.type, input.name);
  created.type = input.type;
  return {
    document: { ...document, templates: [...document.templates, created] },
    template: created,
  };
}

export function renameTemplate(
  document: ThemeDocument,
  templateId: string,
  name: string,
): ThemeDocument {
  const trimmed = name.trim().slice(0, 80);
  if (!trimmed) return document;
  return {
    ...document,
    templates: document.templates.map((template) =>
      template.id === templateId ? { ...template, name: trimmed } : template,
    ),
  };
}

export function removeTemplate(
  document: ThemeDocument,
  templateId: string,
): ThemeDocument {
  const template = findTemplate(document, templateId);
  if (!template) return document;
  const siblings = document.templates.filter((entry) => entry.type === template.type);
  // On garde toujours au moins un modèle par type de page.
  if (siblings.length <= 1) return document;
  return {
    ...document,
    templates: document.templates.filter((entry) => entry.id !== templateId),
  };
}

export function duplicateTemplate(
  document: ThemeDocument,
  templateId: string,
): { document: ThemeDocument; template: ThemeTemplate | null } {
  if (!canAddTemplate(document)) return { document, template: null };
  const template = findTemplate(document, templateId);
  if (!template) return { document, template: null };
  const copy = cloneTemplateCopy(template);
  return {
    document: { ...document, templates: [...document.templates, copy] },
    template: copy,
  };
}

export function templateBlockCount(template: ThemeTemplate): number {
  return template.sections.reduce((sum, section) => sum + countBlockTree(section.blocks), 0);
}

export function documentBlockCount(document: ThemeDocument): number {
  return document.templates.reduce(
    (sum, template) => sum + templateBlockCount(template),
    0,
  ) + document.header.reduce((sum, section) => sum + countBlockTree(section.blocks), 0)
    + document.footer.reduce((sum, section) => sum + countBlockTree(section.blocks), 0);
}

export function blockBudgetLeft(document: ThemeDocument): number {
  return Math.max(0, MAX_BLOCKS_PER_TEMPLATE - documentBlockCount(document));
}

/** Ajoute un modèle au document avec un identifiant et un nom libres. */
export function createBlankTemplate(
  document: ThemeDocument,
  type: ThemeTemplateType,
  name: string,
): { document: ThemeDocument; template: ThemeTemplate | null } {
  return addTemplate(document, { type, name });
}

/* ------------------------------------------------------------------ *
 *  Localisation d'une sélection après suppression
 * ------------------------------------------------------------------ */

export function fallbackSelectionAfterRemoval(
  document: ThemeDocument,
  removed: SectionLocation | null,
): StudioSelectionAfterRemoval {
  if (!removed) return null;
  const sections = getAreaSections(document, removed.area, removed.templateId);
  if (sections.length > 0) {
    return {
      kind: "section",
      area: removed.area,
      templateId: removed.templateId,
      sectionId: sections[0].id,
    };
  }
  if (removed.area === "template" && removed.templateId) {
    return { kind: "template", templateId: removed.templateId };
  }
  return null;
}

type StudioSelectionAfterRemoval =
  | { kind: "section"; area: StudioArea; templateId?: string; sectionId: string }
  | { kind: "template"; templateId: string }
  | null;

export { locateSection };
export type { SectionLocation, StudioArea };
export type { ThemePresetId };
