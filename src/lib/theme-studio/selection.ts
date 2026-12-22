import type {
  ThemeBlockInstance,
  ThemeDocument,
  ThemeSectionInstance,
  ThemeTemplate,
} from "@/lib/theme-editor/types";

export type StudioArea = "header" | "footer" | "template";

export type SectionLocation = {
  area: StudioArea;
  templateId?: string;
  sectionId: string;
};

export type StudioSelection =
  | (SectionLocation & { kind: "section" })
  | (SectionLocation & { kind: "block"; blockId: string })
  | { kind: "template"; templateId: string }
  | null;

export function findTemplate(document: ThemeDocument, templateId: string): ThemeTemplate | null {
  return document.templates.find((template) => template.id === templateId) ?? null;
}

export function indexTemplate(document: ThemeDocument): ThemeTemplate | null {
  return document.templates.find((template) => template.type === "index") ?? document.templates[0] ?? null;
}

export function getAreaSections(
  document: ThemeDocument,
  area: StudioArea,
  templateId?: string,
): ThemeSectionInstance[] {
  if (area === "header") return document.header;
  if (area === "footer") return document.footer;
  return findTemplate(document, templateId ?? "")?.sections ?? [];
}

export function setAreaSections(
  document: ThemeDocument,
  area: StudioArea,
  templateId: string | undefined,
  sections: ThemeSectionInstance[],
): ThemeDocument {
  if (area === "header") return { ...document, header: sections };
  if (area === "footer") return { ...document, footer: sections };
  return {
    ...document,
    templates: document.templates.map((template) =>
      template.id === templateId ? { ...template, sections } : template,
    ),
  };
}

/** Retrouve l'emplacement d'une section à partir de son identifiant. */
export function locateSection(
  document: ThemeDocument,
  sectionId: string,
): SectionLocation | null {
  if (document.header.some((section) => section.id === sectionId)) {
    return { area: "header", sectionId };
  }
  if (document.footer.some((section) => section.id === sectionId)) {
    return { area: "footer", sectionId };
  }
  for (const template of document.templates) {
    if (template.sections.some((section) => section.id === sectionId)) {
      return { area: "template", templateId: template.id, sectionId };
    }
  }
  return null;
}

export function findSection(
  document: ThemeDocument,
  location: Pick<SectionLocation, "area" | "templateId" | "sectionId">,
): ThemeSectionInstance | null {
  return (
    getAreaSections(document, location.area, location.templateId).find(
      (section) => section.id === location.sectionId,
    ) ?? null
  );
}

export type BlockTreeHit = {
  block: ThemeBlockInstance;
  siblings: ThemeBlockInstance[];
  index: number;
  parentId?: string;
  /** Profondeur du bloc (1 = racine de la section). */
  depth: number;
};

/** Retrouve un bloc, à n'importe quel niveau d'imbrication. */
export function findBlockInTree(
  blocks: ThemeBlockInstance[],
  blockId: string,
  parentId?: string,
  depth = 1,
): BlockTreeHit | null {
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    if (block.id === blockId) {
      return { block, siblings: blocks, index, parentId, depth };
    }
    if (block.children?.length) {
      const nested = findBlockInTree(block.children, blockId, block.id, depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}

export function findBlock(
  document: ThemeDocument,
  location: Pick<SectionLocation, "area" | "templateId" | "sectionId">,
  blockId: string,
): { section: ThemeSectionInstance; block: ThemeBlockInstance } | null {
  const section = findSection(document, location);
  if (!section) return null;
  const hit = findBlockInTree(section.blocks, blockId);
  return hit ? { section, block: hit.block } : null;
}

export function selectionLocation(
  selection: StudioSelection,
): SectionLocation | null {
  if (!selection) return null;
  if (selection.kind === "template") return null;
  return {
    area: selection.area,
    templateId: selection.templateId,
    sectionId: selection.sectionId,
  };
}

export function sameSelection(a: StudioSelection, b: StudioSelection): boolean {
  if (a === b) return true;
  if (!a || !b || a.kind !== b.kind) return false;
  if (a.kind === "template" && b.kind === "template") {
    return a.templateId === b.templateId;
  }
  if (a.kind === "template" || b.kind === "template") return false;
  if (
    a.area !== b.area ||
    a.templateId !== b.templateId ||
    a.sectionId !== b.sectionId
  ) {
    return false;
  }
  if (a.kind === "block" && b.kind === "block") return a.blockId === b.blockId;
  return a.kind === b.kind;
}
