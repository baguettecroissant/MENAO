import { expect, test, type Page } from "@playwright/test";

// Assistante personnelle (F-422, ADR 0590) : la carreleuse du seed lui demande un créneau, un
// rappel et un chantier. Le modèle est simulé (mock-ai.mjs) ; les gestes passent par la base.
async function signIn(page: Page) {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill("carreleur-nice@example.test");
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill("menao-local-dev-only");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL(/\/pro\/tableau-de-bord$/);
}

test("assistante : gestes faits, annulés, préparés puis confirmés d'un mot", async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page);

  await page.getByRole("button", { name: "Demander à Manon" }).click();
  const manon = page.getByRole("dialog", { name: "Discussion avec Manon" });
  await expect(manon.getByText("Bonjour Lina")).toBeVisible();
  const ask = async (text: string) => {
    await manon.getByLabel("Votre demande à Manon").fill(text);
    await page.keyboard.press("Enter");
    await expect(manon.getByText(`Vous : ${text}`)).toBeVisible();
  };

  // Ce qui reste dans l'espace se fait aussitôt, et se défait d'un toucher.
  await ask("Bloque un créneau chez le médecin");
  await expect(manon.getByText("Créneau bloqué")).toBeVisible();
  await expect(manon.getByRole("link", { name: "Ouvrir l'agenda" })).toBeVisible();
  await manon.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(manon.getByText("Annulé", { exact: true })).toBeVisible();

  // Elle connaît aussi l'entreprise et ses prix (F-429).
  await ask("Quelle est ma zone ?");
  await expect(manon.getByText("Zone d'intervention : Antibes.")).toBeVisible();
  await expect(manon.getByRole("link", { name: "Ouvrir ma zone" })).toBeVisible();
  await ask("Combien je facture 12 m² de faïence ?");
  await expect(manon.getByText("Prix de vente HT")).toBeVisible();

  // Une dépense dite en passant : notée aussitôt, puis annulée.
  await ask("J'ai pris 45 € de gasoil");
  await expect(manon.getByText("Dépense notée")).toBeVisible();
  await expect(manon.getByText("45 € TTC · Gasoil")).toBeVisible();
  await manon.getByRole("button", { name: "Annuler" }).last().click();
  await expect(manon.getByText("Annulé").last()).toBeVisible();

  // Un rappel : visible dans « Rappels et mémoire », et supprimable.
  await ask("Rappelle-moi les rails");
  await expect(manon.getByText("Je vous le rappellerai après-demain")).toBeVisible();
  await manon.getByRole("button", { name: "Rappels et mémoire" }).click();
  // Un essai rejoué peut en trouver un d'avant : on en retire un.
  const reminders = manon.getByRole("button", { name: "Supprimer : Commander les rails" });
  await expect(reminders.first()).toBeVisible();
  const before = await reminders.count();
  await reminders.first().click();
  await expect(reminders).toHaveCount(before - 1);
  await manon.getByRole("button", { name: "Revenir à la discussion" }).click();

  // Un nouveau chantier attend l'accord ; « Oui, vas-y » suffit.
  await ask("Nouveau chantier pour Paule Exemple");
  await expect(manon.getByRole("button", { name: "Ne pas le faire" })).toBeVisible();
  await ask("Oui, vas-y");
  await expect(manon.getByText("Chantier créé pour Paule Exemple")).toBeVisible();
  await expect(manon.getByRole("button", { name: "Ne pas le faire" })).toHaveCount(0);

  // Panneau fermé, l'espace est à jour et la discussion se retrouve après un rechargement.
  await manon.getByRole("button", { name: "Fermer la discussion" }).click();
  await expect(manon).toHaveCount(0);
  await page.goto("/pro/chantiers");
  await expect(page.getByText("Faïence de la cuisine").first()).toBeVisible();
  await page.getByRole("button", { name: "Demander à Manon" }).click();
  await expect(manon.getByText("Chantier créé pour Paule Exemple").last()).toBeVisible();

  // La cliente n'est pas sur MENAO : son message part du téléphone de l'artisane.
  await ask("Préviens ma cliente de mon retard");
  await expect(manon.getByRole("button", { name: "Copier le message" })).toBeVisible();
  // Un texte corrigé reste corrigé, panneau fermé puis rouvert.
  const text = manon.getByLabel(/^Texte à relire/).last();
  await text.fill("Bonjour, j'arrive dans une heure.");
  await manon.getByRole("button", { name: "Fermer la discussion" }).click();
  await page.getByRole("button", { name: "Demander à Manon" }).click();
  await expect(text).toHaveValue("Bonjour, j'arrive dans une heure.");
  await manon.getByRole("button", { name: "Ne pas le faire" }).click();
  await expect(manon.getByText("Laissé de côté")).toBeVisible();
});

test("assistante de l'espace d'exemples : demandes prêtes, rien ne part (F-426)", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await signIn(page);
  await page.goto("/pro/decouvrir/tableau-de-bord");
  await page.getByRole("button", { name: "Demander à Manon" }).click();
  const manon = page.getByRole("dialog", { name: "Discussion avec Manon" });
  const asked: string[] = [];
  page.on("request", (request) => {
    if (/\/functions\/v1\/|\/rpc\/assistant_/.test(request.url())) asked.push(request.url());
  });

  // Une réponse tirée des écrans d'exemple, puis sa suite : un message à confirmer.
  await manon.getByRole("button", { name: "Quel est mon prochain rendez-vous ?" }).click();
  await expect(manon.getByText(/visite chez Marc Fabre/)).toBeVisible();
  await manon.getByRole("button", { name: "Demande-lui une photo du chauffe-eau" }).click();
  await manon.getByRole("button", { name: "Envoyer", exact: true }).click();
  await expect(manon.getByText("Message envoyé à Marc Fabre")).toBeVisible();

  // Panneau fermé puis changement d'écran d'exemple : la discussion suit.
  await manon.getByRole("link", { name: "Ouvrir l'agenda" }).click();
  await expect(page).toHaveURL(/\/pro\/decouvrir\/agenda$/);
  await expect(manon.getByText("Message envoyé à Marc Fabre")).toBeVisible();
  await expect(manon.getByLabel("Votre demande à Manon")).toHaveCount(0);
  expect(asked).toEqual([]);
});
