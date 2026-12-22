import { renderToString } from "react-dom/server";
import { createThemeDocument, newBlock, newSection } from "@/lib/theme-editor/defaults";
import { ThemeStudio } from "@/components/theme-studio/theme-studio";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}));

describe("Studio — rendu serveur initial", () => {
  it("rend l’éditeur complet sans erreur", () => {
    const document = createThemeDocument("horizon");
    const html = renderToString(
      <ThemeStudio
        themeId="theme-1"
        themeName="Pashove Horizon"
        themeStatus="draft"
        themeActive={false}
        initialDocument={document}
        locale="fr"
        store={{
          id: "store-1",
          name: "Boutique Démo",
          slug: "demo",
          currency: "XOF",
          country: "ML",
          codEnabled: true,
        }}
        renderContext={{
          storeId: "store-1",
          storeName: "Boutique Démo",
          storeSlug: "demo",
          homePath: "/fr/store/demo",
          locale: "fr",
          localeTag: "fr-FR",
          currency: "XOF",
          country: "ML",
          description: null,
          logoUrl: null,
          contactEmail: null,
          contactPhone: null,
          codEnabled: true,
          shippingLabel: null,
          paymentMethods: [],
          nav: [],
          products: [],
          collections: [],
        }}
        products={[]}
        collections={[]}
        productPreviews={[]}
        pages={[]}
        posts={[]}
        metafields={[]}
        appEmbeds={[]}
        appBlocks={[]}
        assignments={[]}
      />,
    );
    expect(html).toContain("Pashove Horizon");
    expect(html).toContain("Structure");
    expect(html).toContain("Page d’accueil");
  });

  it("rend une section de blocs imbriqués dans l’aperçu", () => {
    const document = createThemeDocument("horizon");
    const index = document.templates.find((template) => template.type === "index")!;
    const section = newSection("blocks", {
      blocks: [
        newBlock("group", {
          children: [
            newBlock("heading", { settings: { heading: "Titre imbriqué" } }),
            newBlock("button", { settings: { label: "Acheter", link: "/products" } }),
          ],
        }),
      ],
    });
    index.sections.push(section);
    const html = renderToString(
      <ThemeStudio
        themeId="theme-1"
        themeName="Pashove Horizon"
        themeStatus="draft"
        themeActive={false}
        initialDocument={document}
        locale="fr"
        store={{
          id: "store-1",
          name: "Boutique Démo",
          slug: "demo",
          currency: "XOF",
          country: "ML",
          codEnabled: true,
        }}
        renderContext={{
          storeId: "store-1",
          storeName: "Boutique Démo",
          storeSlug: "demo",
          homePath: "/fr/store/demo",
          locale: "fr",
          localeTag: "fr-FR",
          currency: "XOF",
          country: "ML",
          description: null,
          logoUrl: null,
          contactEmail: null,
          contactPhone: null,
          codEnabled: true,
          shippingLabel: null,
          paymentMethods: [],
          nav: [],
          products: [],
          collections: [],
        }}
        products={[]}
        collections={[]}
        productPreviews={[]}
        pages={[]}
        posts={[]}
        metafields={[]}
        appEmbeds={[]}
        appBlocks={[]}
        assignments={[]}
      />,
    );
    expect(html).toContain("Titre imbriqué");
    expect(html).toContain("Acheter");
  });
});
