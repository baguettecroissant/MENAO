import { expect, test } from "./test";

// « Ma fiche » et « Mes avis » (F-10, F-28). Compte fictif du seed : valide@example.test
// (Lou, électricien validé, sans photo ni avis).
test("aperçu de la fiche publique et page « Mes avis »", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill("valide@example.test");
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill("menao-local-dev-only");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL(/\/pro\/tableau-de-bord$/);
  const nav = page.getByRole("navigation", { name: "Navigation de l'espace pro" });

  // « Mon entreprise » (ADR 0447), dernière rubrique du menu : l'entreprise et son dossier, chaque
  // ligne avec son état. L'ancienne adresse « Mon profil » y mène.
  await nav.getByRole("link", { name: /^Mon entreprise/ }).click();
  await expect(page).toHaveURL(/\/pro\/entreprise$/);
  await expect(page.getByRole("heading", { name: /^Valide Exemple$/i, level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: /RC Pro/ })).toHaveAttribute(
    "href",
    "/pro/entreprise/documents",
  );
  await expect(page.getByRole("link", { name: /^Zone d'intervention / })).toHaveAttribute(
    "href",
    "/pro/entreprise/zone",
  );
  await page.goto("/pro/mon-profil");
  await expect(page).toHaveURL(/\/pro\/entreprise$/);

  // « Ma vitrine » (ADR 0188) : fiche, avis et grade en onglets. Fiche telle que la voient les
  // particuliers, avec les conseils pour la compléter.
  await nav.getByRole("link", { name: /^Ma vitrine/ }).click();
  await expect(page).toHaveURL(/\/pro\/profil$/);
  await expect(
    page.getByRole("heading", { name: "Ma fiche", exact: true, level: 2 }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Lou - Électricien", level: 2 })).toBeVisible();
  const tips = page.getByRole("region", { name: "Pour une fiche plus convaincante" });
  await expect(tips.getByRole("link", { name: "Ajouter ma photo" })).toBeVisible();
  await expect(tips.getByRole("link", { name: "Compléter ma présentation" })).toHaveAttribute(
    "href",
    "/pro/profil/modifier",
  );
  await expect(page.getByRole("region", { name: "À propos de Lou" })).toContainText(
    "Électricien validé du jeu de données",
  );
  // Ni SIRET, ni adresse : rien de plus que la fiche publique.
  expect(await page.getByRole("main").innerText()).not.toMatch(/SIRET|00000007500010/);

  // « Mes avis » : pas encore d'avis, score à venir, fonctionnement expliqué.
  const tabs = page.getByRole("navigation", { name: "Ma vitrine" });
  await expect(tabs.getByRole("link", { name: "Ma fiche" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await tabs.getByRole("link", { name: "Avis", exact: true }).click();
  await expect(page).toHaveURL(/\/pro\/avis$/);
  await expect(page.getByRole("heading", { name: "Mes avis", level: 2 })).toBeVisible();
  await expect(page.getByText("Aucun avis pour le moment.")).toBeVisible();
  await expect(
    page.getByText("Votre note apparaîtra avec votre premier avis publié."),
  ).toBeVisible();
  // Sans avis encore, le fonctionnement est déjà déplié (F-454, ADR 0616).
  await expect(page.locator("summary").filter({ hasText: "Comment ça marche" })).toBeVisible();
  await expect(page.getByText(/^Votre client est invité à donner son avis/)).toBeVisible();
  await page.getByRole("link", { name: "Voir ma fiche publique" }).click();
  await expect(page).toHaveURL(/\/pro\/profil$/);

  // Téléphone (ADR 0619) : messages à côté du titre, le reste derrière le rond du compte.
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("link", { name: /^Messages/ })).toHaveAttribute(
    "href",
    "/pro/messages",
  );
  await page.getByRole("button", { name: /^Mon compte et mes rubriques/ }).click();
  await page
    .getByRole("dialog", { name: "Mon compte et mes rubriques" })
    .getByRole("link", { name: /^Ma vitrine/ })
    .click();
  await expect(page).toHaveURL(/\/pro\/profil$/);
  if (viewport) await page.setViewportSize(viewport);
});
