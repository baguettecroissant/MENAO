import { expect, test } from "@playwright/test";

// Bibliothèque d'ouvrages et marge (F-141, ADR 0293) : au premier passage, la carreleuse du seed
// ouvre la bibliothèque MENAO de son métier (F-147, F-378), donne son prix d'achat dans une fiche et
// adapte un ouvrage. Puis elle règle son chiffrage, ajoute une fourniture, compose un ouvrage
// (fourniture + heures) et voit son prix et sa marge ; une fourniture utilisée ne peut pas être
// supprimée. Données fictives.
test("bibliothèque : ouvrages MENAO, réglages, ouvrage composé, prix et marge", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const run = `${test.info().retry}`;
  const supply = `Bâti-support fictif E2E ${run}`;
  const work = `Pose WC fictive E2E ${run}`;

  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill("carreleur-nice@example.test");
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill("menao-local-dev-only");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL(/\/pro\/tableau-de-bord$/);

  // « Mes ouvrages », dans l'onglet Devis d'Argent (lot 104, ADR 0447).
  await page.goto("/pro/devis");
  await page.getByRole("link", { name: "Mes ouvrages" }).click();
  await expect(page).toHaveURL(/\/pro\/bibliotheque$/);

  // Premier passage (F-147, ADR 0307) : bibliothèque MENAO pour le carrelage, et les deux réglages.
  // Fait une seule fois : déjà fait lors d'une nouvelle tentative du test.
  const start = page.getByRole("heading", {
    name: "Comment voulez-vous remplir votre bibliothèque ?",
  });
  const views = page.getByRole("navigation", { name: "Contenu de la bibliothèque" });
  await expect(start.or(views)).toBeVisible();
  if (await start.isVisible()) {
    await expect(
      page.getByRole("radio", { name: /Démarrer avec la bibliothèque MENAO/ }),
    ).toBeChecked();
    // Deux étapes courtes (F-454, ADR 0616) : ses métiers d'abord, puis ses deux prix.
    const tiler = page.getByRole("checkbox", { name: /Carrel/ });
    const others = page.getByRole("button", { name: "Autres métiers" });
    if ((await tiler.count()) === 0) await others.click();
    await tiler.check({ force: true });
    await page.getByRole("button", { name: "Continuer", exact: true }).click();
    await page.getByLabel("Prix de vente de l'heure").fill("55");
    await page.getByLabel("Coefficient fournitures").fill("1,30");
    await page.getByRole("button", { name: "Créer ma bibliothèque" }).click();
    await expect(page).toHaveURL(/\/pro\/bibliotheque\?vue=menao/);
  }

  // Bibliothèque MENAO (F-378, ADR 0548) : rien n'est copié, chaque prix suit ses deux réglages.
  await expect(views.getByRole("link", { name: "Bibliothèque MENAO" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByLabel("Prix de l'heure")).toHaveValue("55,00");
  await page
    .getByRole("searchbox", { name: "Chercher dans la bibliothèque MENAO" })
    .fill("faience");
  await page
    .getByRole("button", { name: /faïence/i })
    .first()
    .click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText(/ h × 55,00\s€$/)).toBeVisible();
  // Son prix d'achat remplace le prix public, dans tous les ouvrages.
  const purchase = sheet.getByLabel(/^Prix d'achat HT/).first();
  await purchase.fill("21,50");
  await purchase.press("Enter");
  await expect(sheet.getByText("Votre prix", { exact: true })).toBeVisible();
  // L'adapter en fait une copie dans ses ouvrages (déjà là lors d'une nouvelle tentative).
  await sheet
    .getByRole("button", { name: "Adapter cet ouvrage" })
    .or(sheet.getByRole("link", { name: "Ouvrir mon ouvrage" }))
    .click();
  await expect(page).toHaveURL(/\/pro\/bibliotheque\/[0-9a-f-]{36}$/);
  await expect(page.getByLabel("Désignation")).toHaveValue(/faïence/i);

  // Ses ouvrages, à côté.
  await page.goto("/pro/bibliotheque");
  await views.getByRole("link", { name: /^Mes ouvrages/ }).click();
  await expect(page).toHaveURL(/vue=ouvrages/);
  await expect(page.getByRole("row", { name: /faïence/i }).getByText("MENAO")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Filtrer par métier" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Mes réglages de chiffrage" })).toBeVisible();

  // Réglages : heure à 35 € de coût et 55 € de vente, coefficient 1,30, pas de seuil.
  await page.getByLabel("Coût d'une heure").fill("35");
  await page.getByLabel("Prix de vente de l'heure").fill("55");
  await page.getByLabel("Coefficient fournitures").fill("1,30");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Réglages enregistrés.")).toBeVisible();

  // Une fourniture.
  await views.getByRole("link", { name: /^Fournitures/ }).click();
  await expect(page).toHaveURL(/vue=fournitures/);
  const add = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: "Ajouter une fourniture" }) });
  await add.getByLabel("Désignation : Désignation").fill(supply);
  await add.getByLabel("Prix d'achat HT : Désignation").fill("180");
  await Promise.all([
    page.waitForResponse(
      (r) => r.request().method() === "POST" && r.ok() && !r.url().endsWith("/pro/vues"),
    ),
    add.getByRole("button", { name: "Ajouter une fourniture" }).click(),
  ]);
  await page.reload();
  await expect(page.getByLabel(`Désignation : ${supply}`)).toHaveValue(supply);

  // Ouvrage composé : la fourniture et 3 h. Coût 180 + 105 = 285 € ; prix 234 + 165 = 399 €.
  await page.goto("/pro/bibliotheque/nouveau");
  await page.getByLabel("Désignation").fill(work);
  await page.getByRole("button", { name: "Une fourniture" }).click();
  const option = await page.locator("option", { hasText: supply }).first().getAttribute("value");
  await page.getByLabel("Élément : Fourniture").selectOption(option ?? "");
  await page.getByRole("button", { name: "Des heures" }).click();
  await page.getByLabel("Quantité : Main d'œuvre").fill("3");
  await expect(page.getByText(/^399,00\s€$/)).toBeVisible();
  await expect(page.getByText(/^Marge 114,00\s€$/)).toBeVisible();
  await expect(page.getByText("28,6 % du prix")).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page).toHaveURL(/\/pro\/bibliotheque\/[0-9a-f-]{36}\?enregistre=1/);
  await expect(page.getByText("Ouvrage enregistré.")).toBeVisible();

  // Dans la liste : prix, coût, marge en euros et en taux de marque.
  await page.goto(`/pro/bibliotheque?q=${encodeURIComponent(work)}`);
  const row = page.getByRole("row", { name: new RegExp(work) });
  await expect(row.getByText(/^399,00\s€$/)).toBeVisible();
  await expect(row.getByText(/114,00\s€ · 28,6 %/)).toBeVisible();
  await expect(row.getByText("Composé")).toBeVisible();

  // Fourniture utilisée : non supprimable.
  await page.goto("/pro/bibliotheque?vue=fournitures");
  await page.getByRole("button", { name: `Supprimer ${supply}` }).click();
  await expect(page.getByText(/^Cette fourniture est utilisée dans un ouvrage/)).toBeVisible();
});
