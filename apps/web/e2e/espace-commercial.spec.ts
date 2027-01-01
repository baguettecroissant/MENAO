import { capture } from "./fixtures";
import { expect, test } from "./test";

// Espace commercial V3 (F-514, ADR 0673). Compte fictif du seed : commercial@example.test (Rémi).
// Tout ce que ce parcours ajoute est coché ou annulé à la fin : il peut être rejoué.
test("espace commercial : une tâche, un rendez-vous, la présentation et son lien", async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill("commercial@example.test");
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill("menao-local-dev-only");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL(/\/commercial\/demarrer\?arrivee=1$/);

  // Une tâche : elle arrive dans « À faire », et y reste cochée.
  await page.goto("/commercial/journee");
  const todo = page.getByRole("region", { name: "À faire" });
  const task = `Passer au dépôt ${Date.now().toString(36)}`;
  await todo.getByRole("button", { name: "Ajouter" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill(task);
  await page.getByRole("dialog").getByRole("button", { name: "Aujourd'hui" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const more = todo.getByRole("button", { name: /^Voir .* de plus$/ });
  if (await more.count()) await more.click();
  await expect(todo.getByText(task)).toBeVisible();
  await todo.getByRole("button", { name: `Marquer comme fait : ${task}` }).click();
  await expect(todo.getByRole("button", { name: `Remettre à faire : ${task}` })).toBeVisible();

  // Un rendez-vous demain : il est au planning après un rechargement, puis annulé.
  await page.goto("/commercial/planning");
  const meeting = `Point d'équipe ${Date.now().toString(36)}`;
  await page.getByRole("button", { name: "Ajouter un rendez-vous" }).first().click();
  const sheet = page.getByRole("dialog", { name: "Nouveau rendez-vous" });
  await sheet.getByRole("button", { name: "Quelqu'un d'autre, ou autre chose" }).click();
  await sheet.getByRole("textbox", { name: "Quelqu'un d'autre, ou autre chose" }).fill(meeting);
  await sheet.getByRole("group", { name: "Quel jour ?" }).getByRole("button").nth(1).click();
  await sheet.getByRole("group", { name: "À quelle heure ?" }).getByRole("button").first().click();
  await sheet.getByRole("button", { name: "Ajouter à ma semaine" }).click();
  await expect(sheet).toHaveCount(0);
  await capture(page, "commercial-planning");
  const planned = page.getByText(meeting).filter({ visible: true }).first();
  const tomorrow = new Intl.DateTimeFormat("fr-FR", { weekday: "short", timeZone: "Europe/Paris" })
    .format(new Date(Date.now() + 86_400_000))
    .startsWith("lun");
  await page.reload();
  // Le lendemain d'un dimanche est dans la semaine suivante.
  if (tomorrow) {
    await page
      .getByRole("button", { name: "Semaine d'après" })
      .filter({ visible: true })
      .first()
      .click();
  }
  await expect(planned).toBeVisible();
  await planned.click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Annuler/ })
    .click();
  await expect(page.getByText(meeting).filter({ visible: true })).toHaveCount(0);

  // Un lien de présentation inconnu dit quoi faire, sans erreur, hors connexion.
  const visitor = await browser.newContext();
  const open = await visitor.newPage();
  await open.goto("/presentation/000000000000000000000000");
  await expect(
    open.getByRole("heading", { name: "Cette présentation n'est plus en ligne" }),
  ).toBeVisible();
  await visitor.close();
});
