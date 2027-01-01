import { expect, test } from "./test";

// Espace des conseillers sur le terrain (F-194, lot 83, ADR 0394). Compte fictif du seed :
// commercial@example.test (Rémi) ; prospect fictif Plomberie Prospect Exemple, suivi par Rémi avec
// une relance en retard, donc proposé en tête de tournée depuis Nice.
test("terrain : bien démarrer, quiz, tournée, suite d'une visite et bilan", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill("commercial@example.test");
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill("menao-local-dev-only");
  await page.getByRole("button", { name: "Me connecter" }).click();

  // Bien démarrer : arrivée, numéro RSAC.
  await expect(page).toHaveURL(/\/commercial\/demarrer\?arrivee=1$/);
  await expect(page.getByRole("heading", { name: "Bienvenue, Rémi", level: 1 })).toBeVisible();
  await page.getByLabel("Numéro RSAC").fill("2027 AC 00042");
  await page.getByLabel("Greffe (facultatif)").fill("Nice");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Greffe de Nice · n° 2027 AC 00042")).toBeVisible();

  // Un module : 5 bonnes réponses, module réussi.
  await page.goto("/commercial/demarrer/formation/menao");
  const answers = [
    "3 au plus",
    "Rien : seul l'abonnement est payé, à prix fixe",
    "L'artisan seul",
    "Non : disponibilité, Score MENAO puis distance",
    "Dossier validé, formule choisie et compte Stripe ouvert",
  ];
  for (const [i, answer] of answers.entries()) {
    await page.getByRole("radio", { name: answer }).click();
    await page.getByRole("button", { name: "Valider ma réponse" }).click();
    await expect(page.getByText("Bonne réponse")).toBeVisible();
    await page
      .getByRole("button", {
        name: i === answers.length - 1 ? "Voir mon résultat" : "Question suivante",
      })
      .click();
  }
  await expect(page.getByText("Module réussi : 5/5")).toBeVisible();
  await page.getByRole("link", { name: "Retour à Bien démarrer" }).click();
  await expect(page.getByText("Quiz réussi : 5/5")).toBeVisible();

  // Tournée depuis Nice : le plombier à recontacter est proposé.
  await page
    .getByRole("navigation", { name: "Navigation de l'espace commercial" })
    .getByRole("link", { name: "Terrain" })
    .click();
  // Liste, carte et tournée : trois vues du terrain (ADR 0427).
  await page
    .getByRole("navigation", { name: "Vues du terrain" })
    .getByRole("link", { name: "Tournée" })
    .click();
  await expect(page.getByRole("heading", { name: "Ma tournée", level: 2 })).toBeVisible();
  // « Autour de moi » est déjà choisi : un toucher demande la position, puis propose (F-441).
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({ latitude: 43.7031, longitude: 7.2661 });
  await page.getByRole("button", { name: "Proposer une tournée" }).click();
  await expect(page.getByRole("heading", { name: /arrêts? proposés?/ })).toBeVisible();
  await page.getByRole("button", { name: "Depuis une commune" }).click();
  await page.getByRole("combobox").selectOption("NICE");
  await page.getByRole("button", { name: "Maçons" }).click();
  await page.getByRole("button", { name: "Électriciens" }).click();
  await page.getByRole("button", { name: "Proposer une tournée" }).click();
  await expect(page.getByRole("heading", { name: /arrêts? proposés?/ })).toBeVisible();
  // La liste du terrain reste en mémoire (onglet gardé) : on vise la page affichée.
  await expect(page.getByRole("main").getByText("Plomberie Prospect Exemple")).toBeVisible();
  await page.getByRole("button", { name: "Commencer la tournée" }).click();

  // En tournée : un arrêt à la fois, la suite de la visite, puis la fin.
  await expect(page).toHaveURL(/\/commercial\/en-tournee$/);
  await expect(page.getByRole("heading", { name: "Plomberie Prospect Exemple" })).toBeVisible();
  await page.getByRole("button", { name: "Intéressé", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Intéressé" })).toBeVisible();
  await page.getByRole("button", { name: "Tous les arrêts" }).click();
  await page
    .getByRole("dialog", { name: "Tous les arrêts" })
    .getByRole("button", { name: "Finir la tournée" })
    .click();
  await expect(page.getByRole("heading", { name: /^1 visite, / })).toBeVisible();
  await page.getByRole("button", { name: "Revenir à l'accueil" }).click();
  await expect(page).toHaveURL(/\/commercial\/journee$/);

  // Le bilan reste dans « Terrain », avec les dernières tournées.
  await page.goto("/commercial/tournee");
  await page
    .getByRole("region", { name: "Mes dernières tournées" })
    .getByRole("link")
    .first()
    .click();
  await expect(page).toHaveURL(/\/commercial\/tournee\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Belle tournée, Rémi", level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Bilan de la tournée" })).toContainText(
    "Intéressés",
  );

  // « Montrer à l'artisan » : le QR code d'inscription avec son code.
  await page.goto("/commercial/montrer?onglet=inscription");
  await expect(page.getByText(/\/p\/remi-06\/pro$/)).toBeVisible();
});
