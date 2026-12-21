import { cloneTemplate, makeId, newTemplate } from "@/lib/theme-editor/defaults";
import {
  MAX_BLOCKS_PER_SECTION,
  MAX_BLOCKS_PER_TEMPLATE,
  MAX_SECTIONS_PER_TEMPLATE,
  MAX_TEMPLATES,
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
 *  Blocs
 * ------------------------------------------------------------------ */

export function maxBlocksForSection(section: ThemeSectionInstance): number {
  const schema = getSectionSchema(section.type);
  const limit = schema?.blocks?.limit ?? 0;
  return Math.min(limit || MAX_BLOCKS_PER_SECTION, MAX_BLOCKS_PER_SECTION);
}

export function isBlockCompatible(sectionType: string, blockType: string): boolean {
  const schema = getSectionSchema(sectionType);
  if (!schema?.blocks) return false;
  return schema.blocks.allowed.includes(blockType) && Boolean(getBlockSchema(blockType));
}

export function updateBlockSettings(
  document: ThemeDocument,
  location: SectionLocation,
  blockId: string,
  patch: Record<string, SettingValue>,
): ThemeDocument {
  return replaceSection(document, location, (section) => ({
    ...section,
    blocks: section.blocks.map((block) =>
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
    blocks: section.blocks.map((block) =>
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
    blocks: section.blocks.map((block) =>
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
    if (!section.blocks.some((block) => block.id === blockId)) return section;
    return { ...section, blocks: section.blocks.filter((block) => block.id !== blockId) };
  });
}

export function insertBlock(
  document: ThemeDocument,
  location: SectionLocation,
  block: ThemeBlockInstance,
  options: { afterBlockId?: string | null; index?: number } = {},
): { document: ThemeDocument; inserted: boolean } {
  const section = findSection(document, location);
  if (!section) return { document, inserted: false };
  if (!isBlockCompatible(section.type, block.type)) {
    return { document, inserted: false };
  }
  if (section.blocks.length >= maxBlocksForSection(section)) {
    return { document, inserted: false };
  }

  let index = section.blocks.length;
  if (typeof options.index === "number") {
    index = Math.max(0, Math.min(section.blocks.length, options.index));
  } else if (options.afterBlockId) {
    const found = section.blocks.findIndex((entry) => entry.id === options.afterBlockId);
    if (found >= 0) index = found + 1;
  }

  const next = [
    ...section.blocks.slice(0, index),
    block,
    ...section.blocks.slice(index),
  ];
  return {
    document: replaceSection(document, location, (entry) => ({ ...entry, blocks: next })),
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
  const index = section.blocks.findIndex((block) => block.id === blockId);
  if (index < 0) return { document, block: null };

  const copy = cloneBlockCopy(section.blocks[index]);
  const { document: next, inserted } = insertBlock(document, location, copy, {
    index: index + 1,
  });
  return inserted ? { document: next, block: copy } : { document, block: null };
}

export function moveBlock(
  document: ThemeDocument,
  from: { location: SectionLocation; blockId: string },
  to: { location: SectionLocation; index: number },
): ThemeDocument {
  const source = findSection(document, from.location);
  const target = findSection(document, to.location);
  if (!source || !target) return document;

  const fromIndex = source.blocks.findIndex((block) => block.id === from.blockId);
  if (fromIndex < 0) return document;
  const block = source.blocks[fromIndex];

  const sameSection =
    from.location.sectionId === to.location.sectionId &&
    from.location.area === to.location.area &&
    from.location.templateId === to.location.templateId;

  if (sameSection) {
    const targetIndex = Math.max(0, Math.min(source.blocks.length - 1, to.index));
    if (targetIndex === fromIndex) return document;
    const blocks = [...source.blocks];
    const [item] = blocks.splice(fromIndex, 1);
    blocks.splice(targetIndex, 0, item);
    return replaceSection(document, from.location, (section) => ({ ...section, blocks }));
  }

  if (!isBlockCompatible(target.type, block.type)) return document;
  if (target.blocks.length >= maxBlocksForSection(target)) return document;

  const withoutBlock = replaceSection(document, from.location, (section) => ({
    ...section,
    blocks: section.blocks.filter((entry) => entry.id !== from.blockId),
  }));
  const index = Math.max(0, Math.min(target.blocks.length, to.index));
  return replaceSection(withoutBlock, to.location, (section) => ({
    ...section,
    blocks: [
      ...section.blocks.slice(0, index),
      block,
      ...section.blocks.slice(index),
    ],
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
  const index = section.blocks.findIndex((block) => block.id === blockId);
  if (index < 0) return document;
  return moveBlock(document, { location, blockId }, {
    location,
    index: Math.max(0, Math.min(section.blocks.length - 1, index + delta)),
  });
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
  return template.sections.reduce((sum, section) => sum + section.blocks.length, 0);
}

export function documentBlockCount(document: ThemeDocument): number {
  return document.templates.reduce(
    (sum, template) => sum + templateBlockCount(template),
    0,
  ) + document.header.reduce((sum, section) => sum + section.blocks.length, 0)
    + document.footer.reduce((sum, section) => sum + section.blocks.length, 0);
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
