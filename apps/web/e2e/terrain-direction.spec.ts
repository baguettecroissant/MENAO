import { capture } from "./fixtures";
import { expect, test } from "./test";
import { totp } from "./totp";

// Espace terrain de la direction (F-516, ADR 0675). Compte fictif du seed : admin7@example.test.
// Il garde son adresse et son administration, et n'y voit que ses propres artisans et prospects.
test("direction : ouvrir son espace terrain, y aller et revenir", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill("admin7@example.test");
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill("menao-local-dev-only");
  await page.getByRole("button", { name: "Me connecter" }).click();
  // Sans la double authentification, l'espace terrain reste fermé lui aussi.
  await expect(page).toHaveURL(/\/admin\/mfa\/activer$/);
  await page.goto("/commercial/journee");
  await expect(page).toHaveURL(/\/admin\/mfa\/activer$/);
  const secret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
  await page.getByLabel("Code à 6 chiffres").fill(totp(secret));
  await page.getByRole("button", { name: "Vérifier" }).click();
  await expect(page).toHaveURL(/\/admin$/);

  // Pas encore de fiche : ni bouton ni espace terrain.
  const toField = page.getByRole("link", { name: "Mon espace terrain" });
  await expect(toField).toHaveCount(0);
  await page.goto("/commercial/journee");
  await expect(page).toHaveURL(/\/admin$/);

  // Commerciaux : l'espace s'ouvre pour un membre de la direction.
  await page.goto("/admin/commerciaux");
  await page.getByLabel("Membre de la direction").selectOption({ label: "Noa Admin" });
  const code = page.locator("#direction-code");
  await expect(code).toHaveValue("noa");
  await code.fill("noa-terrain");
  await page.getByRole("button", { name: "Ouvrir son espace terrain" }).click();
  await expect(page.getByText("Espace terrain ouvert.")).toBeVisible();

  // De l'administration au terrain.
  await page.goto("/admin");
  await toField.click();
  await expect(page).toHaveURL(/\/commercial\/journee$/);
  await expect(page.getByRole("heading", { name: "Bonjour Noa", level: 1 })).toBeVisible();
  await capture(page, "terrain-direction");

  // Ses artisans seulement : ceux de Rémi, conseiller du seed, n'y sont pas.
  await page.goto("/commercial/inscriptions");
  await expect(page.getByRole("heading", { name: "Inscrire un artisan", level: 1 })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Mes inscrits" }).getByRole("listitem"),
  ).toHaveCount(0);
  await page.getByRole("button", { name: /Mon QR code et mon lien/ }).click();
  await expect(page.getByText(/\/p\/noa-terrain\/pro$/)).toBeVisible();

  // Le compte reste dans l'espace d'où l'on vient, puis retour à l'administration, intacte.
  await page.goto("/compte");
  await expect(
    page.getByRole("navigation", { name: "Navigation de l'espace commercial" }),
  ).toBeVisible();
  // Nom, téléphone et photo de sa carte ; son accès à l'administration ne se règle pas ici.
  await expect(page.getByText("Photo", { exact: true })).toBeVisible();
  await expect(page.getByText("Mot de passe", { exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "L'administration" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(
    page.getByRole("navigation", { name: "Rubriques de l'administration" }),
  ).toBeVisible();
});
