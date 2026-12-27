import { capture } from "./fixtures";
import { expect, test } from "./test";

// Page profil d'un commercial (F-445, ADR 0608), ouverte par le QR code de sa carte de visite.
// Compte fictif du seed : commercial@example.test (Rémi, code remi-06), sans téléphone.
test.use({ viewport: { width: 390, height: 664 } });

test("QR code d'un commercial : son profil, son contact, et l'inscription à son code", async ({
  page,
}) => {
  await page.goto("/p/remi-06/pro");
  // Même adresse que celle imprimée : aucune redirection.
  await expect(page).toHaveURL(/\/p\/remi-06\/pro$/);
  await expect(page.getByRole("heading", { name: "Rémi Commercial", level: 1 })).toBeVisible();
  await expect(page.getByText("Agent commercial", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "E-mail" })).toHaveAttribute(
    "href",
    "mailto:commercial@example.test",
  );
  // Sans téléphone enregistré, aucun bouton mort.
  await expect(page.getByRole("link", { name: "Appeler" })).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await capture(page, "fiche-commercial");

  // Le contact à enregistrer garde le lien du QR code.
  const href = await page
    .getByRole("link", { name: "Enregistrer le contact" })
    .getAttribute("href");
  const contact = await page.request.get(href ?? "");
  expect(contact.headers()["content-type"]).toContain("text/vcard");
  const file = await contact.text();
  expect(file).toContain("FN:Rémi Commercial\r\n");
  expect(file).toMatch(/item1\.URL:.*\/p\/remi-06\/pro/);

  await page.getByRole("link", { name: /Créer mon compte artisan/ }).click();
  await expect(page).toHaveURL(/\/pro\/inscription\?p=remi-06$/);
});

test("code qui n'est pas celui d'un commercial : page des campagnes, code gardé", async ({
  page,
}) => {
  await page.goto("/p/code-inconnu/pro");
  await expect(page).toHaveURL(/\/pro\/rejoindre\?p=code-inconnu$/);
  expect((await page.request.get("/p/code-inconnu/contact.vcf")).status()).toBe(404);
});
