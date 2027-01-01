import { expect, test, type Page } from "./test";

// Écrans gardés sur l'appareil (F-506, ADR 0665). Seed : Inès, PLOMBERIE DISPO EXEMPLE.

const savedKeys = (page: Page) =>
  page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("menao.lecture")));

async function signIn(page: Page) {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill("plombier-dispo@example.test");
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill("menao-local-dev-only");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL(/\/pro\/tableau-de-bord$/);
}

const openCompany = (page: Page) =>
  page.getByRole("navigation").getByRole("link", { name: "Mon entreprise" }).first().click();
const company = (page: Page) =>
  page.getByRole("main").getByText("PLOMBERIE DISPO EXEMPLE").filter({ visible: true }).first();

test("écrans gardés sur l'appareil : affichés sans attendre, effacés à la déconnexion", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await signIn(page);
  // Lu d'avance, sans ouvrir l'écran, puis gardé.
  await expect.poll(() => savedKeys(page)).toContain('menao.lecture.["pro","entreprise"]');
  const text = await page.evaluate(() => JSON.stringify(localStorage));
  expect(text).not.toMatch(/FR76\d/);
  for (const key of await savedKeys(page))
    expect(key).not.toMatch(/devis-editeur|devis-apercu|clients|courriers|adresse-factures/);

  // Le serveur ne répond plus : l'écran s'affiche quand même, et dit qu'il se met à jour.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/pro/vues", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/pro/tableau-de-bord");
  // L'accueil est un écran du navigateur : affiché, la navigation sans serveur est en place.
  await expect(page.getByRole("main").getByRole("heading").first()).toBeVisible();
  await openCompany(page);
  await expect(company(page)).toBeVisible();
  const notice = page.getByRole("status").filter({ hasText: "Mise à jour…" });
  await expect(notice).toBeVisible();
  release();
  await expect(notice).toBeHidden();
  await expect(company(page)).toBeVisible();
  await page.unroute("**/pro/vues");

  // Mémoire laissée par un autre compte : jamais affichée, effacée à l'ouverture.
  await page.evaluate(() => {
    localStorage.setItem("menao.lectures", JSON.stringify([1, "autre", "pro:autre-compte"]));
    localStorage.setItem(
      'menao.lecture.["pro","secretaire"]',
      JSON.stringify({ at: Date.now() - 1000, data: { kind: "autre-compte" } }),
    );
  });
  await page.goto("/pro/tableau-de-bord");
  await expect
    .poll(() => page.evaluate(() => JSON.stringify(localStorage)))
    .not.toContain("autre-compte");
  await expect.poll(() => savedKeys(page)).toContain('menao.lecture.["pro","entreprise"]');

  // Déconnexion : plus rien sur l'appareil, et rien ne s'y réécrit ensuite.
  await page.getByRole("button", { name: "Mon compte" }).click();
  await page.getByRole("button", { name: "Me déconnecter" }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(await savedKeys(page)).toEqual([]);
});

test("session finie : la page de connexion efface la mémoire de l'appareil", async ({ page }) => {
  await signIn(page);
  await expect.poll(() => savedKeys(page)).toContain('menao.lecture.["pro","entreprise"]');
  await page.context().clearCookies();
  await page.goto("/pro/tableau-de-bord");
  await expect(page).toHaveURL(/\/connexion\?next=/);
  await expect.poll(() => savedKeys(page)).toEqual([]);
});
