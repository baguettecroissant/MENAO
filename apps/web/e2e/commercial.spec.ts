import { capture } from "./fixtures";
import { expect, test } from "./test";

// Espace commercial (F-65, ADR 0205). Compte fictif du seed : commercial@example.test (code remi-06),
// un artisan inscrit avec ce code.
test("espace commercial : code, QR code, inscrits, guide terrain et cartes", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill("commercial@example.test");
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill("menao-local-dev-only");
  await page.getByRole("button", { name: "Me connecter" }).click();
  // Arrivée par « Bien démarrer » tant que le badge n'est pas obtenu (ADR 0394).
  await expect(page).toHaveURL(/\/commercial\/demarrer\?arrivee=1$/);
  await expect(page.getByRole("heading", { name: "Bienvenue, Rémi", level: 1 })).toBeVisible();
  // « /commercial » mène à l'accueil (ADR 0452).
  await page.goto("/commercial");
  await expect(page).toHaveURL(/\/commercial\/journee$/);
  await expect(page.getByRole("heading", { name: "Bonjour Rémi", level: 1 })).toBeVisible();

  // « Inscrire un artisan » (ADR 0452, 0453) : une feuille avec le QR code, le code et le lien.
  await page.goto("/commercial/inscriptions");
  await expect(page.getByRole("heading", { name: "Inscrire un artisan", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: /Mon QR code et mon lien/ }).click();
  const dialog = page.getByRole("dialog", { name: "Mon QR code et mon lien" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("remi-06", { exact: true })).toBeVisible();
  await expect(dialog.getByText(/\/p\/remi-06\/pro$/)).toBeVisible();
  await expect(dialog.getByRole("link", { name: "SMS" })).toBeVisible();
  await dialog.getByRole("button", { name: "Fermer" }).click();
  await expect(dialog).toBeHidden();

  // Ses inscrits : l'artisan du seed, à l'étape « En cours ».
  const signups = page.getByRole("region", { name: "Mes inscrits" });
  await expect(signups.getByRole("listitem")).toHaveCount(1);
  await expect(signups.getByText("En cours")).toBeVisible();
  await capture(page, "commercial-accueil");

  // Écran d'accueil du téléphone (ADR 0211) : manifeste propre à l'espace, ouvert en plein écran.
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    "href",
    "/commercial.webmanifest",
  );
  await expect(page.locator('meta[name="mobile-web-app-capable"]')).toHaveAttribute(
    "content",
    "yes",
  );
  const manifest = await (await page.request.get("/commercial.webmanifest")).json();
  expect(manifest).toMatchObject({
    start_url: "/commercial/journee",
    display: "standalone",
    scope: "/",
  });

  // Guide terrain : liste des rubriques, puis une rubrique.
  await page
    .getByRole("navigation", { name: "Navigation de l'espace commercial" })
    .getByRole("link", { name: "Outils" })
    .click();
  // Rubrique « Outils » (ADR 0427) : le guide y est rangé avec le reste.
  await page.getByRole("link", { name: /^Le guide/ }).click();
  await expect(page.getByRole("heading", { name: "Guide terrain", level: 1 })).toBeVisible();
  const sections = page.getByRole("navigation", { name: "Rubriques du guide" }).getByRole("link");
  await expect(sections.first()).toBeVisible();
  const first = (await sections.first().textContent())?.trim() ?? "";
  await sections.first().click();
  await expect(page).toHaveURL(/\/commercial\/guide\/[a-z-]+$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(first.length).toBeGreaterThan(0);
  await capture(page, "commercial-guide");

  // Simulateur d'entraînement (ADR 0224), rangé dans le guide : choix de l'artisan, sans appel à
  // l'IA ici.
  await page.goto("/commercial/guide");
  await page.getByRole("list", { name: "Entraînement" }).getByRole("link").click();
  await expect(page.getByRole("heading", { name: "S'entraîner", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: /Le méfiant/ }).click();
  await expect(page.getByText("Oui ? C'est pour quoi ?")).toBeVisible();

  // Gains (ADR 0397, 0453) : seulement l'argent ; primes non réglées pour le seed (règle 15).
  await page.goto("/commercial/gains");
  await expect(page.getByRole("heading", { name: "Gains", level: 1 })).toBeVisible();
  await expect(page.getByText("Pas encore de prime ce mois-ci")).toBeVisible();
  await expect(page.getByText("Votre premier relevé arrivera le 25.")).toBeVisible();
  await expect(
    page.getByText("Les montants des primes ne sont pas encore fixés par l'équipe MENAO."),
  ).toBeVisible();

  // Accueil (ADR 0453, 0673) : une seule liste « À faire » (règles, sans IA) ; les objections sont
  // dans « Outils » ; l'ancienne adresse de la semaine (e-mail du lundi) mène aux résultats.
  await page.goto("/commercial/journee");
  await expect(page.getByRole("heading", { name: "À faire", level: 2 })).toBeVisible();
  await page.goto("/commercial/outils");
  await page.getByRole("link", { name: /Une objection/ }).click();
  await expect(page.getByRole("heading", { name: "Une objection ?", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "C'est trop cher" })).toBeVisible();
  await page.goto("/commercial/semaine");
  await expect(page).toHaveURL(/\/commercial\/resultats$/);
  await page.goto("/commercial/planning");
  await expect(page.getByRole("heading", { name: "Ma semaine", level: 1 })).toBeVisible();
  await page
    .getByRole("navigation", { name: "Navigation de l'espace commercial" })
    .getByRole("link", { name: "Résultats" })
    .click();
  await expect(page.getByRole("heading", { name: "Mes résultats", level: 1 })).toBeVisible();
  await page.goto("/commercial/livre-dor");
  await expect(page.getByRole("heading", { name: "Livre d'or", level: 1 })).toBeVisible();

  // Équipe (ADR 0399) : contacts chauds, annonces, défi (aucun en cours dans le seed).
  await page.goto("/commercial/contacts-chauds");
  await expect(page.getByRole("heading", { name: "Contacts chauds", level: 1 })).toBeVisible();
  await page.goto("/commercial/annonces");
  await expect(page.getByRole("heading", { name: "Annonces", level: 1 })).toBeVisible();
  await page.goto("/commercial/defi");
  await expect(page.getByText("Pas de défi en cours.")).toBeVisible();

  // Informations de facturation (ADR 0397) : contrôlées, puis enregistrées. Données fictives.
  await page.goto("/commercial/facturation");
  await expect(
    page.getByRole("heading", { name: "Mes informations de facturation", level: 1 }),
  ).toBeVisible();
  await page.getByLabel("Nom ou raison sociale").fill("Rémi Exemple");
  await page.getByLabel("SIRET").fill("00000186300000");
  await page.getByLabel("Adresse").fill("12 rue de l'Exemple, 06000 Nice");
  await page.getByLabel("IBAN").fill("FR76 3000 6000 0112 3456 7890 188");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("IBAN invalide : vérifiez-le sur votre RIB.")).toBeVisible();
  await page.getByLabel("IBAN").fill("FR76 3000 6000 0112 3456 7890 189");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Informations enregistrées")).toBeVisible();

  // Carte de visite, hors de la coque, ouverte depuis les outils.
  await page.goto("/commercial/outils");
  await page.getByRole("link", { name: /^Ma carte de visite/ }).click();
  await expect(page).toHaveURL(/\/commercial\/cartes$/);
  await expect(page.getByRole("heading", { name: "Ma carte de visite", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Imprimer la planche" })).toBeVisible();
  await expect(page.getByText("Agent commercial").first()).toBeVisible();

  // Mémo A4 pour l'artisan (ADR 0347) : la liste à préparer, le code et le QR code.
  await page.goto("/commercial/memo");
  await expect(page.getByRole("heading", { name: "Mémo pour l'artisan", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Imprimer le mémo" })).toBeVisible();
  await expect(page.getByText("Attestation URSSAF ou MSA")).toBeVisible();
  await expect(page.getByText("Code conseiller : remi-06")).toBeVisible();

  // Le back-office et l'espace pro lui restent fermés.
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/commercial\/demarrer\?arrivee=1$/);
  await page.goto("/pro/tableau-de-bord");
  await expect(page).not.toHaveURL(/\/pro\/tableau-de-bord$/);
});
