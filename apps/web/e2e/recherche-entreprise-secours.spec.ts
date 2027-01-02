import { capture, mockGeocoding, pickCommune } from "./fixtures";
import { expect, test } from "./test";

// Secours de la recherche d'entreprise (F-340, ADR 0523) : l'annuaire de l'État est en panne, la
// même recherche passe par l'INSEE (faux serveur Sirene). Entreprise fictive.
test("inscription artisan : l'annuaire de l'État en panne, l'INSEE prend le relais", async ({
  page,
}) => {
  let annuaire = 0;
  await mockGeocoding(page);
  await page.route("https://recherche-entreprises.api.gouv.fr/**", async (route) => {
    annuaire++;
    await route.fulfill({ status: 503, contentType: "text/html", body: "<p>En panne</p>" });
  });

  await page.goto("/pro/inscription");
  await page.getByRole("button", { name: "Commencer" }).click();
  await pickCommune(page);
  await page.getByRole("checkbox", { name: "Menuisier" }).check();
  await page.getByRole("button", { name: "Continuer · 1 métier" }).click();
  await page.getByRole("button", { name: "Continuer", exact: true }).click();

  const search = page.getByRole("searchbox", { name: "Nom de l'entreprise ou SIRET" });
  await search.fill("menuiserie exemple nice");
  const company = page.getByRole("button", { name: /MENUISERIE EXEMPLE/ });
  await expect(company).toBeVisible();
  await expect(page.getByText("La recherche de l'État ne répond pas")).toHaveCount(0);
  await capture(page, "inscription-secours-insee");

  // Panne connue : la recherche suivante va droit à l'INSEE. Rien trouvé : la saisie du SIRET.
  await search.fill("introuvable");
  await expect(company).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Mon entreprise n'apparaît pas" })).toBeVisible();
  expect(annuaire).toBe(1);

  await search.fill("menuiserie exemple");
  await company.click();
  await expect(page.getByText("1 Rue de l'Exemple 06000 Nice")).toBeVisible();
  // L'INSEE ne donne pas le dirigeant d'une société : la question reste générale.
  await page.getByRole("radio", { name: "Oui" }).first().check();
  await page
    .getByRole("group", { name: "Votre entreprise facture-t-elle la TVA ?" })
    .getByRole("radio", { name: "Oui" })
    .check();
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await expect(page.getByText("Depuis Nice")).toBeVisible();
});
