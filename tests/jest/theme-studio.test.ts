import { createThemeDocument, newBlock, newSection } from "@/lib/theme-editor/defaults";
import { normalizeDocument } from "@/lib/theme-editor/normalize";
import { getSectionSchema } from "@/lib/theme-editor/schema";
import { marketMatches, resolveText } from "@/components/theme-renderer/style";
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
} from "@/lib/theme-studio/history";
import {
  evaluateCondition,
  isFieldVisible,
  visibleFields,
} from "@/lib/theme-studio/conditions";
import {
  locateSection,
  findSection,
  findBlockInTree,
  type SectionLocation,
} from "@/lib/theme-studio/selection";
import {
  addPalette,
  addTemplate,
  blockBudgetLeft,
  clearSectionOverrides,
  duplicateBlock,
  duplicateSection,
  insertBlock,
  insertSection,
  isBlockCompatible,
  moveBlock,
  moveSection,
  removeBlock,
  removePalette,
  removeSection,
  removeTemplate,
  updateBlockSettings,
  updateSectionSettings,
  updateThemeSettings,
} from "@/lib/theme-studio/mutations";
import { runThemeCheck } from "@/lib/theme-studio/theme-check";
import { buildSourceGroups, isSourceValue } from "@/lib/theme-studio/sources";
import { buildBuiltinSourceMaps, resolveDynamicSource } from "@/lib/theme-editor/dynamic-sources";
import { parseAiJson, sanitizeBlocks, sanitizeSection, sanitizeSectionSettings } from "@/lib/theme-studio/ai";

describe("moteur V4 — historique", () => {
  it("annule et rétablit", () => {
    let history = createHistory({ step: 0 });
    history = pushHistory(history, { step: 1 }, { now: 1000 });
    history = pushHistory(history, { step: 2 }, { now: 3000 });
    expect(canUndo(history)).toBe(true);
    expect(canRedo(history)).toBe(false);

    history = undoHistory(history);
    expect(history.present.step).toBe(1);
    expect(canRedo(history)).toBe(true);

    history = redoHistory(history);
    expect(history.present.step).toBe(2);
  });

  it("fusionne les frappes successives sur le même champ", () => {
    let history = createHistory({ text: "" });
    history = pushHistory(history, { text: "S" }, { key: "heading", now: 1000 });
    history = pushHistory(history, { text: "Sa" }, { key: "heading", now: 1200 });
    history = pushHistory(history, { text: "Sal" }, { key: "heading", now: 1400 });
    expect(history.past).toHaveLength(1);
    history = undoHistory(history);
    expect(history.present.text).toBe("");
  });

  it("sépare deux champs différents", () => {
    let history = createHistory({ a: "", b: "" });
    history = pushHistory(history, { a: "x", b: "" }, { key: "a", now: 1000 });
    history = pushHistory(history, { a: "x", b: "y" }, { key: "b", now: 1100 });
    expect(history.past).toHaveLength(2);
  });
});

describe("moteur V4 — champs conditionnels", () => {
  it("évalue equals, notEquals, in, empty, notEmpty", () => {
    expect(evaluateCondition({ key: "mode", equals: "image" }, { mode: "image" })).toBe(true);
    expect(evaluateCondition({ key: "mode", equals: "image" }, { mode: "video" })).toBe(false);
    expect(evaluateCondition({ key: "mode", notEquals: "none" }, { mode: "image" })).toBe(true);
    expect(evaluateCondition({ key: "mode", in: ["a", "b"] }, { mode: "b" })).toBe(true);
    expect(evaluateCondition({ key: "x", empty: true }, {})).toBe(true);
    expect(evaluateCondition({ key: "x", notEmpty: true }, { x: "ok" })).toBe(true);
  });

  it("masque la hauteur personnalisée sauf si le mode est personnalisé", () => {
    const schema = getSectionSchema("hero")!;
    const heightField = schema.fields.find((field) => field.key === "sectionHeightCustom")!;
    expect(isFieldVisible(heightField, { sectionHeight: "auto" })).toBe(false);
    expect(isFieldVisible(heightField, { sectionHeight: "custom" })).toBe(true);
    expect(
      visibleFields(schema.fields, { sectionHeight: "custom" }).some(
        (field) => field.key === "sectionHeightCustom",
      ),
    ).toBe(true);
  });
});

describe("moteur V4 — sources dynamiques", () => {
  it("résout un attribut produit via le contexte enrichi", () => {
    const maps = buildBuiltinSourceMaps({
      storeName: "Boutique Démo",
      homePath: "/fr/store/demo",
      product: { name: "T-shirt", slug: "t-shirt", priceLabel: "10 000 FCFA" },
      productImages: ["https://cdn/image.jpg"],
    });
    expect(
      resolveDynamicSource({ owner: "product", attribute: "title", fallback: "Repli" }, maps),
    ).toBe("T-shirt");
    expect(
      resolveDynamicSource({ owner: "product", attribute: "price", fallback: "" }, maps),
    ).toBe("10 000 FCFA");
    expect(
      resolveDynamicSource({ owner: "product", attribute: "url", fallback: "" }, maps),
    ).toBe("/fr/store/demo/products/t-shirt");
    expect(
      resolveDynamicSource({ owner: "product", attribute: "vendor", fallback: "Aucun" }, maps),
    ).toBe("Aucun");
  });

  it("résout un méta-champ", () => {
    const value = resolveDynamicSource(
      { owner: "product", attribute: "metafield:custom.delai", fallback: "48 h" },
      { product: { "custom.delai": "24 h" } },
    );
    expect(value).toBe("24 h");
  });

  it("resout un texte dynamique dans le moteur de rendu", () => {
    const maps = buildBuiltinSourceMaps({ storeName: "Ma boutique" });
    expect(
      resolveText(
        { heading: { $source: { owner: "shop", attribute: "name", fallback: "Repli" } } },
        "heading",
        maps,
        "",
      ),
    ).toBe("Ma boutique");
  });

  it("conserve une source dynamique à la normalisation", () => {
    const document = createThemeDocument("horizon");
    document.templates[0].sections[0].settings.heading = {
      $source: { owner: "product", attribute: "title", fallback: "Titre" },
    };
    const normalized = normalizeDocument(document);
    expect(normalized!.templates[0].sections[0].settings.heading).toEqual({
      $source: { owner: "product", attribute: "title", fallback: "Titre" },
    });
  });

  it("liste les sources par propriétaire avec les méta-champs", () => {
    const groups = buildSourceGroups([
      { owner: "product", namespace: "custom", key: "delai", label: "Delai" },
    ]);
    const product = groups.find((group) => group.owner === "product")!;
    expect(product.options.some((option) => option.attribute === "metafield:custom.delai")).toBe(true);
    expect(product.options.some((option) => option.attribute === "title" && option.kind === "attribute")).toBe(true);
    expect(isSourceValue({ $source: { owner: "shop", attribute: "name", fallback: "" } })).toBe(true);
  });
});

describe("moteur V4 — mutations de sections", () => {
  const document = createThemeDocument("horizon");
  const index = document.templates.find((template) => template.type === "index")!;
  const location: SectionLocation = {
    area: "template",
    templateId: index.id,
    sectionId: index.sections[0].id,
  };

  it("retrouve une section dans le document", () => {
    expect(locateSection(document, index.sections[0].id)?.templateId).toBe(index.id);
    expect(findSection(document, location)?.id).toBe(index.sections[0].id);
  });

  it("modifie un réglage de section sans muter l’original", () => {
    const next = updateSectionSettings(document, location, { heading: "Nouveau titre" });
    expect(findSection(next, location)?.settings.heading).toBe("Nouveau titre");
    expect(findSection(document, location)?.settings.heading).not.toBe("Nouveau titre");
  });

  it("insère, déplace, duplique et supprime une section", () => {
    const created = newSection("rich-text", { name: "Texte libre" });
    const inserted = insertSection(
      document,
      { area: "template", templateId: index.id, afterId: index.sections[0].id },
      created,
    );
    expect(inserted.inserted).toBe(true);
    expect(inserted.document.templates.find((t) => t.id === index.id)!.sections[1].id).toBe(created.id);

    const moved = moveSection(inserted.document, { ...location, sectionId: created.id }, 0);
    expect(moved.templates.find((t) => t.id === index.id)!.sections[0].id).toBe(created.id);

    const duplicated = duplicateSection(inserted.document, location);
    expect(duplicated.section?.id).not.toBe(index.sections[0].id);
    expect(duplicated.document.templates.find((t) => t.id === index.id)!.sections.length).toBe(
      index.sections.length + 2,
    );

    const removed = removeSection(inserted.document, location);
    expect(findSection(removed, location)).toBeNull();
  });

  it("refuse de dépasser 25 sections par modèle", () => {
    let doc = document;
    const templateId = index.id;
    for (let count = index.sections.length; count < 25; count += 1) {
      const result = insertSection(
        doc,
        { area: "template", templateId },
        newSection("rich-text"),
      );
      doc = result.document;
      expect(result.inserted).toBe(true);
    }
    const overflow = insertSection(
      doc,
      { area: "template", templateId },
      newSection("rich-text"),
    );
    expect(overflow.inserted).toBe(false);
    expect(overflow.document.templates.find((t) => t.id === templateId)!.sections).toHaveLength(25);
  });

  it("réinitialise les réglages d’une section sur les valeurs par défaut", () => {
    const custom = updateSectionSettings(document, location, { heading: "Perso" });
    const reset = clearSectionOverrides(custom, location);
    const schema = getSectionSchema(findSection(document, location)!.type)!;
    expect(findSection(reset, location)?.settings.heading).toBe(
      schema.fields.find((field) => field.key === "heading")?.defaultValue,
    );
  });

  it("limite les sections d’en-tête à 8", () => {
    let doc = document;
    for (let i = 0; i < 8; i += 1) {
      doc = insertSection(doc, { area: "header" }, newSection("announcement-bar")).document;
    }
    const overflow = insertSection(doc, { area: "header" }, newSection("announcement-bar"));
    expect(overflow.inserted).toBe(false);
  });
});

describe("moteur V4 — mutations de blocs", () => {
  const base = createThemeDocument("horizon");
  const index = base.templates.find((template) => template.type === "index")!;
  const richSection = newSection("multicolumn");
  const sectionLocation: SectionLocation = {
    area: "template",
    templateId: index.id,
    sectionId: richSection.id,
  };
  const withSection = insertSection(
    base,
    { area: "template", templateId: index.id },
    richSection,
  ).document;
  const block = newBlock("column", { settings: { heading: "Colonne 1" } });

  it("insère un bloc compatible et refuse un bloc incompatible", () => {
    const inserted = insertBlock(withSection, sectionLocation, block);
    expect(inserted.inserted).toBe(true);

    const incompatible = insertBlock(withSection, sectionLocation, newBlock("faq"));
    expect(incompatible.inserted).toBe(false);
    expect(isBlockCompatible(richSection.type, block.type)).toBe(true);
    expect(isBlockCompatible(richSection.type, "faq")).toBe(false);
  });

  it("modifie, duplique, déplace et supprime un bloc", () => {
    const inserted = insertBlock(withSection, sectionLocation, block).document;
    const updated = updateBlockSettings(inserted, sectionLocation, block.id, { heading: "Modifié" });
    expect(findSection(updated, sectionLocation)!.blocks[0].settings.heading).toBe("Modifié");

    const dup = duplicateBlock(inserted, sectionLocation, block.id);
    expect(dup.block?.id).not.toBe(block.id);
    expect(findSection(dup.document, sectionLocation)!.blocks).toHaveLength(2);

    const moved = moveBlock(
      dup.document,
      { location: sectionLocation, blockId: dup.block!.id },
      { location: sectionLocation, index: 0 },
    );
    expect(findSection(moved, sectionLocation)!.blocks[0].id).toBe(dup.block!.id);

    const removed = removeBlock(inserted, sectionLocation, block.id);
    expect(findSection(removed, sectionLocation)!.blocks).toHaveLength(0);
  });

  it("déplace un bloc vers une autre section seulement si compatible", () => {
    const second = newSection("multicolumn");
    let doc = insertSection(
      insertBlock(withSection, sectionLocation, block).document,
      { area: "template", templateId: index.id },
      second,
    ).document;
    const target: SectionLocation = {
      area: "template",
      templateId: index.id,
      sectionId: second.id,
    };
    doc = moveBlock(doc, { location: sectionLocation, blockId: block.id }, { location: target, index: 0 });
    expect(findSection(doc, sectionLocation)!.blocks).toHaveLength(0);
    expect(findSection(doc, target)!.blocks[0].id).toBe(block.id);

    // Section incompatible : le bloc reste où il est.
    const texts = newSection("rich-text");
    doc = insertSection(doc, { area: "template", templateId: index.id }, texts).document;
    const textLocation: SectionLocation = {
      area: "template",
      templateId: index.id,
      sectionId: texts.id,
    };
    const result = moveBlock(doc, { location: target, blockId: block.id }, { location: textLocation, index: 0 });
    expect(findSection(result, target)!.blocks).toHaveLength(1);
  });

  it("calcule le budget de blocs restant", () => {
    expect(blockBudgetLeft(base)).toBeGreaterThan(1200);
  });
});

describe("moteur V4 — thème, palettes, modèles, contrôle qualité", () => {
  const document = createThemeDocument("horizon");

  it("ajoute, applique et supprime un schéma de couleurs", () => {
    const added = addPalette(document, { name: "Schéma test" });
    expect(added.document.settings.palettes.length).toBe(document.settings.palettes.length + 1);
    const next = updateThemeSettings(added.document, { activePaletteId: added.palette.id });
    expect(next.settings.activePaletteId).toBe(added.palette.id);

    const removed = removePalette(next, added.palette.id);
    expect(removed.settings.palettes.some((palette) => palette.id === added.palette.id)).toBe(false);
    expect(removed.settings.activePaletteId).not.toBe(added.palette.id);
  });

  it("crée et supprime un modèle personnalisé sans toucher au modèle par défaut", () => {
    const created = addTemplate(document, { type: "product", name: "Produits électroniques" });
    expect(created.template).not.toBeNull();
    expect(created.template!.sections.length).toBeGreaterThan(0);
    const removed = removeTemplate(created.document, created.template!.id);
    expect(removed.templates.some((template) => template.id === created.template!.id)).toBe(false);

    const indexTemplate = document.templates.find((template) => template.type === "index")!;
    const kept = removeTemplate(created.document, indexTemplate.id);
    expect(kept.templates.some((template) => template.id === indexTemplate.id)).toBe(true);
  });

  it("ne signale aucune erreur sur le thème Pashove Horizon", () => {
    const issues = runThemeCheck(document);
    expect(issues.filter((issue) => issue.level === "error")).toHaveLength(0);
  });

  it("signale un bouton sans lien et un lien javascript", () => {
    const broken = structuredClone(document);
    const index = broken.templates.find((template) => template.type === "index")!;
    index.sections[0].settings.buttonLabel = "Cliquer";
    index.sections[0].settings.buttonLink = "";
    index.sections[0].settings.heading = "Test";
    const issues = runThemeCheck(broken);
    expect(issues.some((issue) => issue.code === "button_without_link")).toBe(true);

    index.sections[0].settings.buttonLink = "javascript:alert(1)";
    expect(runThemeCheck(broken).some((issue) => issue.code === "unsafe_link")).toBe(true);
  });
});

describe("moteur V4 — validation des réponses IA", () => {
  it("extrait un objet JSON entouré de fences", () => {
    expect(parseAiJson('```json\n{"text":"Bonjour"}\n```')).toEqual({ text: "Bonjour" });
    expect(parseAiJson("pas de json")).toBeNull();
  });

  it("nettoie les blocs générés et refuse les types non autorisés", () => {
    const allowed = ["column"];
    const blocks = sanitizeBlocks(
      {
        blocks: [
          {
            type: "column",
            settings: {
              heading: "Livraison rapide",
              text: "Sous 48 h",
              inconnu: "à ignorer",
              imageUrl: { $source: { owner: "product", attribute: "title" } },
            },
          },
          { type: "faq", settings: { question: "Interdit" } },
        ],
      },
      allowed,
    );
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toEqual({
      type: "column",
      settings: { heading: "Livraison rapide", text: "Sous 48 h" },
    });
  });

  it("nettoie une section générée avec ses blocs compatibles", () => {
    const section = sanitizeSection(
      {
        type: "testimonials",
        settings: { heading: "Ils nous font confiance", inconnu: true },
        blocks: [
          { type: "testimonial", settings: { name: "Awa", text: "Parfait", rating: 5 } },
          { type: "column", settings: { heading: "Refusé" } },
        ],
      },
      ["testimonials"],
    );
    expect(section).not.toBeNull();
    expect(section!.settings).toEqual({ heading: "Ils nous font confiance" });
    expect(section!.blocks).toHaveLength(1);
    expect(section!.blocks[0].type).toBe("testimonial");
    expect(sanitizeSection({ type: "hero", settings: {} }, ["testimonials"])).toBeNull();
  });
});


describe("moteur V4 — blocs imbriqués", () => {
  const baseDoc = createThemeDocument("horizon");
  const index = baseDoc.templates.find((template) => template.type === "index")!;
  const free = newSection("blocks", { name: "Blocs libres" });
  const doc1 = insertSection(
    baseDoc,
    { area: "template", templateId: index.id },
    free,
  ).document;
  const loc: SectionLocation = {
    area: "template",
    templateId: index.id,
    sectionId: free.id,
  };
  const group = newBlock("group");

  it("ajoute un groupe, des enfants, et refuse un type interdit", () => {
    const withGroup = insertBlock(doc1, loc, group);
    expect(withGroup.inserted).toBe(true);

    const heading = newBlock("heading", { settings: { heading: "Bonjour" } });
    const withHeading = insertBlock(withGroup.document, loc, heading, {
      parentBlockId: group.id,
    });
    expect(withHeading.inserted).toBe(true);

    const section = findSection(withHeading.document, loc)!;
    const hit = findBlockInTree(section.blocks, heading.id);
    expect(hit?.parentId).toBe(group.id);
    expect(hit?.depth).toBe(2);
    expect(hit?.block.settings.heading).toBe("Bonjour");

    const refused = insertBlock(withHeading.document, loc, newBlock("faq"), {
      parentBlockId: group.id,
    });
    expect(refused.inserted).toBe(false);

    const nestedGroup = insertBlock(withHeading.document, loc, newBlock("group"), {
      parentBlockId: group.id,
    });
    expect(nestedGroup.inserted).toBe(true);
  });

  it("modifie, duplique et supprime un bloc imbriqué", () => {
    const withGroup = insertBlock(doc1, loc, group).document;
    const heading = newBlock("heading", { settings: { heading: "Titre" } });
    const withHeading = insertBlock(withGroup, loc, heading, {
      parentBlockId: group.id,
    }).document;

    const updated = updateBlockSettings(withHeading, loc, heading.id, {
      heading: "Titre modifié",
    });
    expect(
      findBlockInTree(findSection(updated, loc)!.blocks, heading.id)?.block.settings.heading,
    ).toBe("Titre modifié");

    const dup = duplicateBlock(withHeading, loc, group.id);
    expect(dup.block).not.toBeNull();
    expect(dup.block!.id).not.toBe(group.id);
    expect(dup.block!.children).toHaveLength(1);
    expect(dup.block!.children![0].id).not.toBe(heading.id);
    expect(
      findBlockInTree(findSection(dup.document, loc)!.blocks, dup.block!.children![0].id)
        ?.parentId,
    ).toBe(dup.block!.id);

    const removed = removeBlock(withHeading, loc, group.id);
    const sectionAfter = findSection(removed, loc)!;
    expect(sectionAfter.blocks).toHaveLength(0);
    expect(findBlockInTree(sectionAfter.blocks, heading.id)).toBeNull();
  });

  it("déplace un bloc imbriqué dans son groupe et entre groupes", () => {
    let doc = insertBlock(doc1, loc, group).document;
    const group2 = newBlock("group");
    doc = insertBlock(doc, loc, group2).document;
    const first = newBlock("heading", { settings: { heading: "1" } });
    const second = newBlock("text", { settings: { text: "2" } });
    doc = insertBlock(doc, loc, first, { parentBlockId: group.id }).document;
    doc = insertBlock(doc, loc, second, { parentBlockId: group.id }).document;

    doc = moveBlock(doc, { location: loc, blockId: second.id }, {
      location: loc,
      index: 0,
      parentBlockId: group.id,
    });
    const children = findBlockInTree(findSection(doc, loc)!.blocks, group.id)!.block.children!;
    expect(children.map((block) => block.id)).toEqual([second.id, first.id]);

    doc = moveBlock(doc, { location: loc, blockId: first.id }, {
      location: loc,
      index: 0,
      parentBlockId: group2.id,
    });
    const section = findSection(doc, loc)!;
    expect(findBlockInTree(section.blocks, first.id)?.parentId).toBe(group2.id);
    expect(findBlockInTree(section.blocks, group.id)!.block.children).toHaveLength(1);
  });

  it("conserve les blocs imbriqués à la normalisation et borne la profondeur", () => {
    const deep = newBlock("group");
    let cursor = deep;
    for (let depth = 0; depth < 11; depth += 1) {
      const child = newBlock("group");
      cursor.children = [child];
      cursor = child;
    }
    cursor.children = [newBlock("heading", { settings: { heading: "Trop profond" } })];

    const doc = insertSection(
      baseDoc,
      { area: "template", templateId: index.id },
      newSection("blocks", { blocks: [deep] }),
    ).document;

    const normalized = normalizeDocument(doc)!;
    const section = normalized.templates
      .find((template) => template.id === index.id)!
      .sections.find((entry) => entry.type === "blocks")!;
    let depth = 0;
    let node = section.blocks[0];
    while (node?.children?.length) {
      depth += 1;
      node = node.children[0];
    }
    expect(depth).toBeLessThanOrEqual(8);
  });
});


describe("moteur V4 — personnalisations par marché", () => {
  it("affiche les sections du marché actif et masque celles des autres marchés", () => {
    const section = newSection("rich-text");
    section.settings.market = "GH";
    expect(marketMatches(section, "GH")).toBe(true);
    expect(marketMatches(section, "ML")).toBe(false);
    expect(marketMatches(section, "all")).toBe(true);
  });

  it("affiche les sections communes sur tous les marchés", () => {
    const section = newSection("rich-text");
    expect(marketMatches(section, "ML")).toBe(true);
    expect(marketMatches(section, "all")).toBe(true);
  });
});


describe("moteur V4 — modification IA d’une section", () => {
  it("accepte les réglages valides et ignore les champs interdits ou invalides", () => {
    const settings = sanitizeSectionSettings(
      {
        heading: "Nouveau titre",
        columnsDesktop: 2,
        showArrows: false,
        paletteId: "palette-nuit",
        customCss: "body { color: red; }",
        market: "GH",
        inconnu: 123,
        textAlign: "center",
        sectionHeight: "valeur-invalide",
        headingSize: 9999,
      },
      "multicolumn",
    );
    expect(settings).toEqual({
      heading: "Nouveau titre",
      columnsDesktop: 2,
      showArrows: false,
      textAlign: "center",
      headingSize: 96,
    });
  });

  it("refuse une section inconnue", () => {
    expect(sanitizeSectionSettings({ heading: "Test" }, "inconnue")).toEqual({});
  });
});
