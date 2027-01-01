import { capture } from "./fixtures";
import { expect, test } from "./test";

// Suivi des prospects (F-65, lot 2, ADR 0206). Compte fictif du seed : commercial@example.test ;
// prospects fictifs du seed : PLOMBERIE (suivi, relance en retard), ELEC et MACONNERIE (libres).
test("prospects : journée, recherche, suivi, rendez-vous et ne plus contacter", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill("commercial@example.test");
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill("menao-local-dev-only");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL(/\/commercial\/demarrer\?arrivee=1$/);
  const nav = page.getByRole("navigation", { name: "Navigation de l'espace commercial" });

  // Accueil : la relance en retard du seed, dans la liste « À faire » (lot 106, ADR 0453).
  await nav.getByRole("link", { name: "Accueil" }).click();
  await expect(page.getByRole("heading", { name: /^Bonjour/, level: 1 })).toBeVisible();
  const followUps = page.getByRole("region", { name: "À faire" });
  await expect(followUps.getByText("Plomberie Prospect Exemple")).toBeVisible();

  // Recherche, puis suivi d'un prospect libre avec un rendez-vous aujourd'hui.
  await nav.getByRole("link", { name: "Terrain" }).click();
  await expect(page.getByRole("heading", { name: "Terrain", level: 1 })).toBeVisible();
  await page.getByRole("searchbox").fill("ELEC");
  await page.getByRole("button", { name: "Chercher" }).click();
  const list = page.getByRole("list", { name: "Prospects" });
  await expect(list.getByText("Elec Prospect Exemple")).toBeVisible();
  await capture(page, "prospects-liste");
  await list.getByRole("link", { name: /Elec Prospect Exemple/ }).click();
  await expect(
    page.getByRole("heading", { name: "Elec Prospect Exemple", level: 1 }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Suivre ce prospect" }).click();
  // Copilote (ADR 0223) : visible dès que le prospect est suivi, sans appel à l'IA ici.
  await expect(page.getByRole("tab", { name: "Préparer ma visite" })).toBeVisible();
  await page.getByRole("button", { name: "Ajouter" }).first().click();
  await page
    .getByRole("group", { name: "Étape" })
    .getByText("Rendez-vous pris", { exact: true })
    .click();
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(new Date());
  await page.getByLabel("Prochaine action (rendez-vous ou relance)").fill(`${today}T23:30`);
  await page.getByLabel("Téléphone").fill("+33600000000");
  await page.getByLabel("Notes").fill("Rendez-vous à l'atelier.");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Suivi enregistré.")).toBeVisible();
  await capture(page, "prospects-fiche");

  await nav.getByRole("link", { name: "Accueil" }).click();
  await expect(page.getByRole("button", { name: /Elec Prospect Exemple/ }).first()).toBeVisible();

  // Ne plus contacter : confirmation, puis l'entreprise disparaît de la base.
  await nav.getByRole("link", { name: "Terrain" }).click();
  await page.getByRole("searchbox").fill("MACONNERIE");
  await page.getByRole("button", { name: "Chercher" }).click();
  await page
    .getByRole("list", { name: "Prospects" })
    .getByRole("link", { name: /Maconnerie/i })
    .click();
  await page.getByRole("button", { name: "Ne plus contacter" }).click();
  const dialog = page.getByRole("dialog", { name: "Ne plus contacter" });
  await dialog
    .getByRole("button", { name: "Confirmer : ne plus jamais contacter cette entreprise" })
    .click();
  await expect(page.getByText("C'est noté : l'entreprise ne sera plus contactée.")).toBeVisible();
  await page.getByRole("searchbox").fill("MACONNERIE");
  await page.getByRole("button", { name: "Chercher" }).click();
  await expect(page.getByText("Aucun prospect ne correspond à votre recherche.")).toBeVisible();
});
