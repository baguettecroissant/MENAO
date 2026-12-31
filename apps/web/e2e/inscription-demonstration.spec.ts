import { capture } from "./fixtures";
import { expect, test, type Page } from "./test";

// Inscription de démonstration (F-339, ADR 0522) : un commercial montre les onze étapes avec une
// entreprise fictive. Comptes fictifs du seed : commercial@example.test, artisan@example.test.
const COOKIE = "menao_inscription_demo";

async function signIn(page: Page, email: string) {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill("menao-local-dev-only");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).not.toHaveURL(/\/connexion/);
}

test("inscription de démonstration : onze étapes, rien d'enregistré", async ({ page }) => {
  test.setTimeout(120_000);
  // Rien ne part vers la base pendant la démonstration : ni document, ni envoi, ni signature.
  const writes: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    if (/\/storage\/v1\/object\/(?!public)|\/functions\/v1\/|stripe\.com/.test(url)) {
      writes.push(`${request.method()} ${url}`);
    }
  });
  const fill = page.getByRole("button", { name: "Remplir avec l'exemple" });
  const next = (name: string) =>
    page
      .getByRole("button", { name })
      .or(page.getByRole("link", { name }))
      .filter({ visible: true })
      .first();

  await signIn(page, "commercial@example.test");
  // Sans démonstration ouverte, l'inscription reste fermée à un commercial.
  await page.goto("/pro/onboarding");
  await expect(page).toHaveURL(/\/commercial/);

  await page.goto("/commercial/montrer?onglet=demo");
  await capture(page, "montrer-inscription");
  await page.getByRole("link", { name: "Montrer l'inscription" }).click();
  await expect(page).toHaveURL(/\/pro\/onboarding$/);
  // Le bandeau existe en deux versions, téléphone et ordinateur : seule l'une est affichée.
  await expect(
    page.getByText("Inscription de démonstration").filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByText("0 étape faite sur 11")).toBeVisible();
  await expect(page.getByRole("button", { name: "Me déconnecter" })).toHaveCount(0);

  await next("Continuer : votre entreprise").click();
  for (const step of ["entreprise", "metiers", "zone"]) {
    await expect(page).toHaveURL(new RegExp(`/pro/onboarding/${step}$`));
    await fill.click();
    await expect(fill).toHaveCount(0);
    await next("Enregistrer et continuer").click();
  }

  // Les tarifs, avant tout document (F-503) : la formule choisie reste cochée pour la suite.
  await expect(page).toHaveURL(/\/tarifs$/);
  await expect(fill).toHaveCount(0);
  await expect(page.getByRole("radio", { name: /^Premium/ })).toBeChecked();
  await next("Continuer avec Premium").click();

  await expect(page).toHaveURL(/\/charte$/);
  await fill.click();
  await expect(page.getByRole("heading", { name: /Félicitations Marc/ })).toBeVisible();
  await page.locator('main a[href*="suite?apres=charte"]').first().click();

  // Documents : toujours marqués « SPÉCIMEN ». Chaque étape s'ouvre sur son titre.
  await expect(page).toHaveURL(/type=kbis/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await fill.click();
  await expect(page.getByText("Extrait Kbis")).toBeVisible();
  await capture(page, "inscription-demo-kbis");
  await next("Continuer").click();
  await expect(page).toHaveURL(/type=identite/);
  await fill.click();
  await expect(page.getByText("Recto", { exact: true })).toBeVisible();
  await next("Continuer").click();

  await expect(page).toHaveURL(/\/profil$/);
  await fill.click();
  await expect(fill).toHaveCount(0);
  await next("Enregistrer et continuer").click();

  // Formule Premium, contrat, code déjà rempli, IBAN d'exemple.
  await expect(page).toHaveURL(/\/formule$/);
  await page.locator('form[data-signup-demo="plan"] button[type="submit"]').click();
  await expect(page).toHaveURL(/\/formule\/contrat$/);
  await expect(page.getByText("Premium").first()).toBeVisible();
  await fill.click();
  await page.locator('form[data-signup-demo="sign"] button[type="submit"]').click();
  const code = page.getByRole("dialog", { name: "Votre code de signature" });
  await expect(code).toBeVisible();
  await code.getByRole("button", { name: "Signer mon contrat" }).click();
  await expect(page.getByRole("heading", { name: "Votre IBAN" })).toBeVisible();
  await next("Valider").click();

  await expect(page).toHaveURL(/\/attestations$/);
  await fill.click();
  await expect(page.getByText("SPÉCIMEN").first()).toBeVisible();
  await next("Continuer").click();
  await expect(page).toHaveURL(/\/paiements$/);
  await fill.click();
  await expect(page.getByText("Le formulaire Stripe", { exact: true })).toBeVisible();
  await next("Continuer").click();

  await expect(page.getByRole("heading", { name: "Votre dossier est validé" })).toBeVisible();
  await capture(page, "inscription-demo-fin");
  await page.getByRole("link", { name: "Voir son espace" }).click();
  await expect(page.getByRole("heading", { name: /Bonjour Marc/ })).toBeVisible();
  await expect(page.getByRole("note", { name: "Espace de démonstration" })).toBeVisible();

  // « Recommencer » repart de zéro, « Quitter » referme tout.
  await page.goto("/pro/onboarding/demonstration");
  await expect(page.getByText("0 étape faite sur 11")).toBeVisible();
  await page.goto("/pro/onboarding/demonstration/quitter");
  await expect(page).toHaveURL(/\/commercial\/montrer/);
  await page.goto("/pro/onboarding");
  await expect(page).toHaveURL(/\/commercial/);
  expect(writes).toEqual([]);
});

test("inscription de démonstration : un artisan garde son vrai dossier", async ({
  page,
  baseURL,
}) => {
  await signIn(page, "artisan@example.test");
  // Le lien le renvoie chez lui ; le cookie, même posé à la main, n'ouvre rien.
  await page.goto("/pro/onboarding/demonstration");
  await expect(page).toHaveURL(/\/pro\/onboarding$/);
  await page.context().addCookies([
    {
      name: COOKIE,
      value: "1.entreprise-metiers-zone.premium.mensuel.prelevement",
      url: `${baseURL}/pro/onboarding`,
    },
  ]);
  await page.goto("/pro/onboarding/entreprise");
  await expect(page.getByText("Inscription de démonstration")).toHaveCount(0);
  await expect(page.getByText("Lenoir Plomberie")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Remplir avec l'exemple" })).toHaveCount(0);
});
