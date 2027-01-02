import { capture, fakeSiret, mockCompanySearch, mockGeocoding, pickCommune } from "./fixtures";
import { authCodeFor } from "./mailpit";
import { paySoftware } from "./software";
import { expect, test } from "./test";

// Logiciel seul (F-515, ADR 0674) : un artisan lyonnais arrive par l'inscription, découvre le
// logiciel, s'inscrit en quatre écrans et entre dans son espace, sans dossier ni demandes.
test("logiciel seul : de la commune à l'espace, puis les options", async ({ page, request }) => {
  test.setTimeout(120_000);
  const email = `e2e-logiciel-${Date.now()}@example.test`;
  await mockGeocoding(page);
  await mockCompanySearch(page, fakeSiret("active"));

  await page.goto("/pro/inscription");
  await page.getByRole("button", { name: "Commencer" }).click();
  await pickCommune(page, "Lyon (69001)");
  await expect(
    page.getByRole("heading", {
      name: "À Lyon, les demandes de chantiers ne sont pas encore ouvertes.",
    }),
  ).toBeVisible();
  await capture(page, "inscription-hors-zone");
  await page.getByRole("button", { name: "Découvrir le logiciel" }).click();

  await expect(page).toHaveURL(/\/logiciel$/);
  await expect(
    page.getByRole("heading", { level: 1, name: /Vous avez déjà vos clients/ }),
  ).toBeVisible();
  await capture(page, "logiciel");
  // Le prix se compose sur la page : 79 € + 149 €.
  await page.getByRole("button", { name: /L’ajouter pour 149\s€ HT par mois/ }).click();
  await expect(page.locator("#prix").getByText(/^228\s€$/)).toBeVisible();
  await page.getByRole("link", { name: "Ouvrir mon logiciel" }).first().click();

  // La commune déjà donnée ne se redemande pas : l'entreprise d'abord.
  await page.getByRole("searchbox", { name: "Nom de l'entreprise ou SIRET" }).fill("menuiserie");
  await page.getByRole("button", { name: /MENUISERIE EXEMPLE/ }).click();
  await page.getByRole("radio", { name: "Oui, c'est moi" }).check();
  await page
    .getByRole("group", { name: "Votre entreprise facture-t-elle la TVA ?" })
    .getByRole("radio", { name: "Oui" })
    .check();
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByRole("checkbox", { name: "Menuisier" }).check();
  await page.getByRole("button", { name: "Continuer · 1 métier" }).click();
  await page.getByLabel("E-mail professionnel").fill(email);
  await page.getByLabel("Mot de passe").fill("motdepasse-e2e-1234");
  await page.getByLabel("Téléphone portable").fill("06 39 98 00 15");
  await page.getByLabel(/J'accepte les conditions générales d'utilisation/).check();
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByText(`envoyé à ${email}`)).toBeVisible();
  await page.getByLabel("Code reçu par e-mail").fill(await authCodeFor(request, email));
  await page.getByRole("button", { name: "Valider" }).click();

  // Rien ne s'ouvre avant le paiement : options au choix, montant du jour TVA comprise.
  await expect(page.getByRole("heading", { name: "Votre compte est créé." })).toBeVisible({
    timeout: 20_000,
  });
  // L'option choisie sur la page est déjà cochée, et se retire.
  const plans = page.getByRole("checkbox", { name: /Plans et appels d'offres/ });
  await expect(plans).toBeChecked();
  await expect(page.getByText(/^273,60\s€ TTC$/)).toBeVisible();
  await plans.uncheck();
  await expect(page.getByText(/^94,80\s€ TTC$/)).toBeVisible();
  await plans.check();
  await capture(page, "logiciel-options");
  await page.goto("/pro/tableau-de-bord");
  await expect(page).not.toHaveURL(/tableau-de-bord/);

  // Le premier mois est payé : l'espace s'ouvre.
  await paySoftware(email, ["menao_logiciel_etudes"]);
  await page.goto("/logiciel/ouverture");
  await expect(page.getByRole("heading", { name: "Votre bureau est ouvert." })).toBeVisible({
    timeout: 20_000,
  });
  await capture(page, "logiciel-ouverture");
  await page.getByRole("link", { name: "Aller à mon accueil" }).click();
  await expect(page).toHaveURL(/\/pro\/tableau-de-bord/);
  await expect(page.getByRole("link", { name: "Demandes", exact: true })).toHaveCount(0);

  // Ma formule : ce qui est payé, et rien ne se paie sans confirmation.
  await page.goto("/pro/entreprise/formule");
  await expect(page.getByRole("heading", { name: "Recevoir des chantiers" })).toBeVisible();
  await expect(page.getByText(/^228\s€$/)).toBeVisible();
  await expect(page.getByText(/^Prochain prélèvement le /)).toBeVisible();
  const manon = page.getByRole("listitem").filter({ hasText: "Manon au téléphone" });
  await manon.getByRole("button", { name: "Ajouter" }).click();
  await expect(manon.getByRole("button", { name: "Ajouter et payer" })).toBeVisible();
  await capture(page, "logiciel-formule");
  await manon.getByRole("button", { name: "Annuler" }).click();
  await page.getByRole("button", { name: "Arrêter mon abonnement" }).click();
  await expect(page.getByText(/Vos outils restent ouverts jusqu'au/)).toBeVisible();

  // Fiche publique et demandes : sans objet, retour à l'accueil.
  await page.goto("/pro/demandes");
  await expect(page).toHaveURL(/\/pro\/tableau-de-bord/);
});
