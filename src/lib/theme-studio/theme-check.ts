import { getBlockSchema, getSectionSchema } from "@/lib/theme-editor/schema";
import { countBlockTree } from "@/lib/theme-editor/normalize";
import type {
  ThemeDocument,
  ThemeSectionInstance,
} from "@/lib/theme-editor/types";
import type { SectionLocation, StudioArea } from "@/lib/theme-studio/selection";

export type ThemeCheckLevel = "error" | "warning" | "info";

export type ThemeCheckIssue = {
  level: ThemeCheckLevel;
  code: string;
  message: string;
  location?: SectionLocation;
  templateId?: string;
  blockId?: string;
};

const IMAGE_SECTIONS = new Set([
  "hero",
  "image-banner",
  "collage",
  "image-with-text",
  "video",
  "slideshow",
]);

function sectionIssues(
  section: ThemeSectionInstance,
  location: SectionLocation,
  issues: ThemeCheckIssue[],
) {
  const schema = getSectionSchema(section.type);
  if (!schema) {
    issues.push({
      level: "error",
      code: "unknown_section",
      message: `Section inconnue « ${section.type} » (elle sera ignorée à l’enregistrement).`,
      location,
    });
    return;
  }

  if (IMAGE_SECTIONS.has(section.type) && section.settings.imageUrl === "") {
    issues.push({
      level: "warning",
      code: "missing_image",
      message: `« ${section.name} » n’a pas d’image.`,
      location,
    });
  }

  const label = typeof section.settings.buttonLabel === "string" ? section.settings.buttonLabel : "";
  const link = typeof section.settings.buttonLink === "string" ? section.settings.buttonLink : "";
  if (label.trim() && !link.trim()) {
    issues.push({
      level: "warning",
      code: "button_without_link",
      message: `« ${section.name} » : le bouton « ${label} » n’a pas de lien.`,
      location,
    });
  }
  if (link.trim().toLowerCase().startsWith("javascript:")) {
    issues.push({
      level: "error",
      code: "unsafe_link",
      message: `« ${section.name} » : un lien commence par « javascript: ».`,
      location,
    });
  }

  if (section.settings.imageUrl && !section.settings.imageAlt) {
    issues.push({
      level: "info",
      code: "missing_alt",
      message: `« ${section.name} » : pense à ajouter un texte alternatif à l’image.`,
      location,
    });
  }

  if (section.blocks.length > 0 && !schema.blocks) {
    issues.push({
      level: "warning",
      code: "blocks_not_supported",
      message: `« ${section.name} » contient des blocs mais n’en accepte pas.`,
      location,
    });
  }

  const checkBlocks = (
    blocks: ThemeSectionInstance["blocks"],
    allowed: string[],
    parentLabel: string,
    depth: number,
  ) => {
    for (const block of blocks) {
      const blockSchema = getBlockSchema(block.type);
      if (!blockSchema) {
        issues.push({
          level: "error",
          code: "unknown_block",
          message: `Bloc inconnu « ${block.type} » dans « ${parentLabel} ».`,
          location,
          blockId: block.id,
        });
        continue;
      }
      if (!allowed.includes(block.type)) {
        issues.push({
          level: "error",
          code: "incompatible_block",
          message: `Le bloc « ${blockSchema.label} » n’est pas autorisé dans « ${parentLabel} ».`,
          location,
          blockId: block.id,
        });
      }
      if (block.children?.length) {
        if (!blockSchema.children) {
          issues.push({
            level: "warning",
            code: "unexpected_children",
            message: `Le bloc « ${blockSchema.label} » ne peut pas contenir de blocs imbriqués.`,
            location,
            blockId: block.id,
          });
        } else if (depth >= 8) {
          issues.push({
            level: "error",
            code: "too_deep_blocks",
            message: "Les blocs imbriqués dépassent 8 niveaux.",
            location,
            blockId: block.id,
          });
        } else {
          checkBlocks(
            block.children,
            blockSchema.children.allowed,
            `${section.name} › ${blockSchema.label}`,
            depth + 1,
          );
        }
      }
    }
  };

  checkBlocks(section.blocks, schema.blocks?.allowed ?? [], section.name, 1);
}

/** Contrôle qualité du thème, affiché dans le panneau Code. */
export function runThemeCheck(document: ThemeDocument): ThemeCheckIssue[] {
  const issues: ThemeCheckIssue[] = [];
  const seenSectionIds = new Set<string>();

  const checkArea = (sections: ThemeSectionInstance[], area: StudioArea, templateId?: string) => {
    for (const section of sections) {
      if (seenSectionIds.has(section.id)) {
        issues.push({
          level: "error",
          code: "duplicate_section_id",
          message: `Identifiant de section dupliqué : ${section.id}.`,
          location: { area, templateId, sectionId: section.id },
        });
      }
      seenSectionIds.add(section.id);
      sectionIssues(section, { area, templateId, sectionId: section.id }, issues);
    }
  };

  checkArea(document.header, "header");
  checkArea(document.footer, "footer");

  for (const template of document.templates) {
    if (template.sections.length > 25) {
      issues.push({
        level: "error",
        code: "too_many_sections",
        message: `Le modèle « ${template.name} » dépasse 25 sections.`,
        templateId: template.id,
      });
    }
    checkArea(template.sections, "template", template.id);
  }

  if (!document.templates.some((template) => template.type === "index")) {
    issues.push({
      level: "error",
      code: "missing_index",
      message: "Le modèle de page d’accueil est absent.",
    });
  }

  const paletteIds = new Set(document.settings.palettes.map((palette) => palette.id));
  if (!paletteIds.has(document.settings.activePaletteId)) {
    issues.push({
      level: "warning",
      code: "missing_active_palette",
      message: "Le schéma de couleurs actif n’existe plus.",
    });
  }

  const allSections = [
    ...document.header,
    ...document.footer,
    ...document.templates.flatMap((template) => template.sections),
  ];
  for (const section of allSections) {
    const paletteId = section.settings.paletteId;
    if (typeof paletteId === "string" && paletteId && !paletteIds.has(paletteId)) {
      issues.push({
        level: "warning",
        code: "unknown_palette",
        message: `La section « ${section.name} » utilise un schéma de couleurs introuvable.`,
        location: { area: "template", sectionId: section.id },
      });
    }
  }

  const css = document.settings.customCss ?? "";
  if (css) {
    const open = (css.match(/{/g) ?? []).length;
    const close = (css.match(/}/g) ?? []).length;
    if (open !== close) {
      issues.push({
        level: "warning",
        code: "css_braces",
        message: "CSS personnalisé : les accolades ne sont pas équilibrées.",
      });
    }
  }

  const totalBlocks =
    document.header.reduce((sum, section) => sum + countBlockTree(section.blocks), 0) +
    document.footer.reduce((sum, section) => sum + countBlockTree(section.blocks), 0) +
    document.templates.reduce(
      (sum, template) =>
        sum +
        template.sections.reduce((count, section) => count + countBlockTree(section.blocks), 0),
      0,
    );
  if (totalBlocks > 1250) {
    issues.push({
      level: "error",
      code: "too_many_blocks",
      message: "Le thème dépasse la limite de 1 250 blocs.",
    });
  }

  return issues;
}

export function themeCheckSummary(issues: ThemeCheckIssue[]): {
  errors: number;
  warnings: number;
  infos: number;
} {
  return {
    errors: issues.filter((issue) => issue.level === "error").length,
    warnings: issues.filter((issue) => issue.level === "warning").length,
    infos: issues.filter((issue) => issue.level === "info").length,
  };
}
