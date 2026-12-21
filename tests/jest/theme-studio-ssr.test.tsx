import { renderToString } from "react-dom/server";
import { createThemeDocument } from "@/lib/theme-editor/defaults";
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
});
