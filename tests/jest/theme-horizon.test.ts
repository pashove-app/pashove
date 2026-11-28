import { createThemeDocument } from "@/lib/theme-editor/defaults";
import { normalizeDocument } from "@/lib/theme-editor/normalize";

describe("thème Pashove Horizon", () => {
  const document = createThemeDocument("horizon");

  it("utilise la palette Pashove par défaut", () => {
    expect(document.settings.activePaletteId).toBe("palette-horizon");
    const palette = document.settings.palettes[0];
    expect(palette.background).toBe("#FFFFFF");
    expect(palette.buttonBg).toBe("#2F5CFF");
    expect(document.settings.headingFont).toBe("inter");
  });

  it("compose l’accueil avec les sections du thème Shopify converti", () => {
    const home = document.templates.find((template) => template.type === "index");
    expect(home).toBeDefined();
    const types = home?.sections.map((section) => section.type) ?? [];
    expect(types).toEqual(
      expect.arrayContaining([
        "hero",
        "marquee",
        "featured-collection",
        "image-with-text",
        "multicolumn",
        "testimonials",
        "newsletter",
      ]),
    );
  });

  it("traverse la normalisation sans perdre les nouvelles sections", () => {
    const normalized = normalizeDocument(document);
    expect(normalized).not.toBeNull();
    const home = normalized?.templates.find((template) => template.type === "index");
    const hero = home?.sections.find((section) => section.type === "hero");
    const marquee = home?.sections.find((section) => section.type === "marquee");
    expect(hero?.settings.heading).toBeTruthy();
    expect(hero?.settings.imageUrl2).toBeTruthy();
    expect(marquee?.settings.speed).toBeGreaterThan(0);
  });

  it("active la barre de navigation mobile et la conserve à la normalisation", () => {
    expect(document.settings.mobileTabBar).toBe(true);
    expect(normalizeDocument(document)?.settings.mobileTabBar).toBe(true);
  });

  it("prévoit les onze modèles de page", () => {
    expect(document.templates).toHaveLength(11);
  });
});
