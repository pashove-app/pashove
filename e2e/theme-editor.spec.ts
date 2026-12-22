import { expect, test, type Page } from "@playwright/test";

/**
 * Parcours E2E de l'éditeur de thèmes V4 (« Studio »).
 *
 * Il s'exécute uniquement si un compte de test est fourni :
 *
 *   E2E_EMAIL=... E2E_PASSWORD=... E2E_STORE_SLUG=... \
 *   npx playwright test e2e/theme-editor.spec.ts --project=chromium
 *
 * `E2E_PUBLISH=1` ajoute la publication et la vérification de la vitrine.
 * Sans ces variables, le test est ignoré : aucun thème réel n'est modifié.
 */

const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;
const storeSlug = process.env.E2E_STORE_SLUG;
const shouldPublish = process.env.E2E_PUBLISH === "1";

test.skip(
  !email || !password,
  "Compte de test absent : définir E2E_EMAIL et E2E_PASSWORD pour exécuter le parcours.",
);

async function login(page: Page) {
  await page.goto("/fr/auth/login");
  await page.fill('input[name="email"]', email!);
  await page.fill('input[name="password"]', password!);
  await page.click('button[type="submit"]');
  await expect(page).not.toHaveURL(/\/auth\/login/, { timeout: 15_000 });
}

async function selectStore(page: Page, slug: string) {
  await page.goto("/fr/app");
  const select = page.getByLabel(/Boutique active|Active store/).first();
  await expect(select).toBeVisible({ timeout: 15_000 });

  const options = await select.locator("option").allTextContents();
  const wanted =
    process.env.E2E_STORE_NAME ??
    options.find((option) => option.toLowerCase().includes("démo")) ??
    options.find((option) => option.toLowerCase().includes(slug.toLowerCase()));

  if (!wanted) {
    throw new Error(
      `Boutique « ${slug} » introuvable dans le sélecteur (${options.join(", ")}).`,
    );
  }

  const before = await select.inputValue();
  await select.selectOption({ label: wanted });
  const storeId = await select
    .locator("option")
    .filter({ hasText: wanted })
    .first()
    .getAttribute("value");
  if (storeId) {
    await page.context().addCookies([
      { name: "pashove_store", value: storeId, url: "http://localhost:3000" },
    ]);
  }
  await expect
    .poll(
      async () => {
        try {
          return await page
            .getByLabel(/Boutique active|Active store/)
            .first()
            .inputValue();
        } catch {
          return before;
        }
      },
      { timeout: 20_000 },
    )
    .not.toBe(before);
}

async function openStudio(page: Page) {
  await page.goto("/fr/app/themes");

  const studioLink = page.getByRole("link", { name: "Personnaliser" }).first();
  if ((await studioLink.count()) === 0) {
    await page.getByRole("button", { name: /Créer un thème/ }).click();
    await page.getByRole("button", { name: /Créer et ouvrir l’éditeur/ }).click();
  } else {
    await studioLink.click();
  }

  await expect(page).toHaveURL(/\/app\/themes\/[^/]+\/studio/, { timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Structure", exact: true })).toBeVisible({
    timeout: 15_000,
  });
}

async function closeDropdown(page: Page) {
  const backdrop = page.locator('button[aria-label="Fermer"]').first();
  if (await backdrop.isVisible().catch(() => false)) await backdrop.click();
}

test.describe("éditeur de thèmes V4 « Studio »", () => {
  test.setTimeout(150_000);

  test("ajoute une bannière, modifie le titre, enregistre et vérifie le mobile", async ({
    page,
  }, testInfo) => {
    page.on("response", (response) => {
      if (response.url().includes("/api/themes/")) {
        console.log(
          `[api] ${response.request().method()} ${response.status()} ${response.url()}`,
        );
      }
    });
    page.on("pageerror", (error) => console.log(`[pageerror] ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error") console.log(`[console] ${message.text()}`);
    });

    await login(page);
    if (storeSlug) await selectStore(page, storeSlug);
    await openStudio(page);

    await page.screenshot({ path: testInfo.outputPath("studio-desktop.png"), fullPage: false });

    // L'éditeur V4 est ouvert sur un thème existant : rail, structure et barre.
    await expect(page.getByRole("button", { name: "Structure", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Paramètres du thème", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Code", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "PASHOVE AI", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /Publier|Mettre en ligne/ }).first()).toBeVisible();

    const heading = `Bienvenue Studio ${Date.now()}`;

    // Ajoute une section au modèle courant via le « + » entre sections dans l'aperçu.
    await page.getByRole("button", { name: "Ajouter une section ici" }).first().click();
    const library = page.getByRole("dialog", { name: "Ajouter une section" });
    await expect(library).toBeVisible();
    await library.getByRole("button", { name: /Bannière d.image/i }).first().click();

    // Le panneau de réglages s'ouvre sur la nouvelle section.
    const titleField = page.locator('[data-field-key="heading"] input').first();
    await expect(titleField).toBeVisible({ timeout: 10_000 });
    await titleField.fill(heading);

    // L'aperçu se met à jour en direct.
    await expect(page.getByText(heading).first()).toBeVisible();

    // Blocs imbriqués : section « Blocs libres » → Groupe → Titre.
    await page.getByRole("button", { name: "Ajouter une section ici" }).last().click();
    const library2 = page.getByRole("dialog", { name: "Ajouter une section" });
    await expect(library2).toBeVisible();
    await library2.getByRole("button", { name: /Blocs libres/i }).first().click();
    await expect(page.getByRole("button", { name: "Ajouter", exact: true })).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    const blockLibrary = page.getByRole("dialog", { name: "Ajouter un bloc" });
    await expect(blockLibrary).toBeVisible();
    await blockLibrary.getByRole("button", { name: "Groupe", exact: true }).click();
    await expect(page.getByRole("button", { name: "Ajouter", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    const blockLibrary2 = page.getByRole("dialog", { name: "Ajouter un bloc" });
    await expect(blockLibrary2).toBeVisible();
    await blockLibrary2.getByRole("button", { name: "Titre", exact: true }).click();
    const nestedHeading = `Titre imbriqué E2E ${Date.now()}`;
    const nestedField = page.locator('[data-field-key="heading"] input').first();
    await expect(nestedField).toBeVisible({ timeout: 10_000 });
    await nestedField.fill(nestedHeading);
    await expect(page.getByText(nestedHeading).first()).toBeVisible();

    // Paramètres du thème, Code (onglet Fichiers) et PASHOVE AI sont accessibles.
    await page.getByRole("button", { name: "Paramètres du thème", exact: true }).click();
    await expect(page.getByText("Apparence de la boutique")).toBeVisible();
    await page.getByRole("button", { name: "Code", exact: true }).click();
    await expect(page.getByText("Code du thème")).toBeVisible();
    await page.getByRole("button", { name: "Fichiers", exact: false }).click();
    await expect(page.getByText(/Fichiers techniques conservés/)).toBeVisible();
    await page.getByRole("button", { name: "PASHOVE AI", exact: true }).click();
    await expect(page.getByText("Assistant de création")).toBeVisible();
    await expect(page.getByRole("button", { name: "Modifier", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Structure", exact: true }).click();

    // Marché : le sélecteur liste les marchés personnalisables.
    await page.getByRole("button", { name: /Boutique par défaut/ }).first().click();
    await expect(page.getByText("Marchés personnalisables")).toBeVisible();
    await closeDropdown(page);

    // Sélecteur de pages : catégories, modèles et édition des ressources.
    const pageButton = page
      .locator('header button[aria-expanded]')
      .filter({ hasText: /Page d|Produit|Collection|Accueil/ })
      .first();
    await pageButton.click().catch(() => {});
    const pageSearch = page.getByPlaceholder("Rechercher dans la boutique en ligne");
    if (await pageSearch.isVisible().catch(() => false)) {
      await expect(page.getByRole("button", { name: "Produits", exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Produits", exact: true }).click();
      await expect(page.getByText("Modèles")).toBeVisible();
      await expect(page.getByText("Aperçu avec un produit")).toBeVisible();
      const editButtons = page.getByRole("button", { name: /^Modifier / });
      if ((await editButtons.count()) > 0) {
        await expect(editButtons.first()).toBeVisible();
      }
      await closeDropdown(page);
    }

    // Enregistre une version.
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    const toast = page.getByRole("status");
    await expect(toast).toContainText(/Version enregistrée|Brouillon enregistré|Impossible/, {
      timeout: 15_000,
    });
    await expect(toast).toContainText(/Version enregistrée|Brouillon enregistré/);

    await page.screenshot({ path: testInfo.outputPath("studio-section.png"), fullPage: false });

    // Vrai viewport téléphone : aperçu plein écran + barre flottante.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(4200);
    await page.screenshot({ path: testInfo.outputPath("studio-mobile.png"), fullPage: false });

    // Tiroir « Modifier » : structure du modèle.
    await page.getByRole("button", { name: "Modifier", exact: true }).click();
    const structureSheet = page.getByRole("dialog", { name: "Structure" });
    await expect(structureSheet).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("studio-mobile-structure.png"),
      fullPage: false,
    });

    // Toucher une section ouvre ses paramètres dans le même tiroir.
    await page.locator('[data-structure-row="section"]').last().click();
    const settingsSheet = page.getByRole("dialog", { name: "Réglages" });
    await expect(settingsSheet).toBeVisible();
    await expect(settingsSheet.getByText("Retour à la structure")).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("studio-mobile-settings.png"),
      fullPage: false,
    });
    await settingsSheet.getByRole("button", { name: "Fermer", exact: true }).click();

    // Sélecteur de pages (recherche + catégories + ressources).
    await page
      .getByRole("navigation")
      .getByRole("button", { name: /Accueil|Page d/ })
      .first()
      .click()
      .catch(async () => {
        await page.getByRole("button", { name: /Page d/ }).first().click();
      });
    const pagesSheet = page.getByRole("dialog", { name: /Page d/ }).first();
    await expect(pagesSheet).toBeVisible();
    await expect(pagesSheet.getByPlaceholder("Rechercher dans la boutique en ligne")).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("studio-mobile-pages.png"),
      fullPage: false,
    });
    await pagesSheet.getByRole("button", { name: "Fermer" }).first().click();

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(500);

    if (shouldPublish && storeSlug) {
      await page.getByRole("button", { name: /Publier|Mettre en ligne/ }).first().click();
      await page.getByRole("button", { name: "Publier", exact: true }).last().click();
      await expect(page.getByRole("status")).toContainText(/publié/i, { timeout: 20_000 });

      await page.goto(`/fr/store/${storeSlug}`);
      await expect(page.getByText(heading).first()).toBeVisible({ timeout: 20_000 });
      await expect(page.getByText(nestedHeading).first()).toBeVisible({ timeout: 20_000 });
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(1200);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(1000);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(600);
      await page.screenshot({ path: testInfo.outputPath("storefront-publie.png"), fullPage: true });
    }
  });
});
