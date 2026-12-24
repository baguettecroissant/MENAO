import { expect, test } from "./test";
import { dates, files, mockGeocoding } from "./fixtures";

// Recherche IA (F-05 à F-07) en session anonyme. L'Edge Function analyze-need interroge le faux
// serveur IA (e2e/mock-ai.mjs) : « fuite » → plombier à Nice ; « hésitant » → repli sur le modèle
// de secours ; « panne » → réponse invalide.

// Micro simulé par Chromium (son de test) pour la dictée.
test.use({
  launchOptions: {
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
  },
  permissions: ["microphone"],
});

const UUID = "[0-9a-f-]{36}";

test("propositions instantanées : demande type choisie au clavier (ADR 0178)", async ({ page }) => {
  await page.goto("/recherche");
  const description = page.getByLabel("Décrivez votre projet");
  await description.pressSequentially("salle de b");
  const proposals = page.getByRole("listbox", { name: "Demandes proposées" });
  await expect(
    proposals.getByRole("option", { name: "Rénover entièrement ma salle de bain" }),
  ).toBeVisible();
  await description.press("ArrowDown");
  await description.press("Enter");
  await expect(description).toHaveValue("Rénover entièrement ma salle de bain ");
  await expect(proposals).toHaveCount(0);
});

test("photo → description : la photo jointe rédige le début de la demande (ADR 0180)", async ({
  page,
}) => {
  await page.goto("/recherche");
  await page.getByLabel("Joindre des photos").setInputFiles(files.png);
  await expect(page.getByText("Description rédigée d'après votre photo")).toBeVisible();
  await expect(page.getByLabel("Décrivez votre projet")).toHaveValue(
    "Une fissure traverse le mur de mon salon, je voudrais la faire réparer. ",
  );
  await expect(page.getByRole("button", { name: "Retirer la photo 1" })).toBeVisible();
});

test("suggestions pendant la saisie : suite, compréhension, question et idées (ADR 0177, 0179)", async ({
  page,
}) => {
  await page.goto("/recherche");
  const description = page.getByLabel("Décrivez votre projet");
  await description.fill("Je veux refaire ma salle de bain");
  // Les demandes proposées passent d'abord ; Échap les ferme et laisse place à la suite.
  await expect(page.getByRole("listbox", { name: "Demandes proposées" })).toBeVisible();
  await description.press("Escape");
  // Ce qui a été compris (F-271 : colonne « Ce que MENAO comprend ») : le métier (nom du
  // référentiel) et la pièce, à la place de l'aperçu illustratif des exemples.
  const understood = page.getByRole("region", { name: "Ce que MENAO comprend" });
  await expect(understood.getByText("Plombier / chauffagiste", { exact: true })).toBeVisible();
  await expect(understood.getByText("Salle de bain", { exact: true })).toBeVisible();
  await expect(understood.getByText("Plombier · Carreleur")).toHaveCount(0);
  // Suite proposée en gris, acceptée par le bouton (ou Tab).
  await page.getByRole("button", { name: /^Compléter avec/ }).click();
  await expect(description).toHaveValue(
    "Je veux refaire ma salle de bain en remplaçant la baignoire par une douche",
  );
  // Question qui manque, réponse en un toucher.
  await page
    .getByRole("group", { name: "Quelle surface environ ?" })
    .getByRole("button", { name: "5 à 10 m²" })
    .click();
  await expect(description).toHaveValue(
    "Je veux refaire ma salle de bain en remplaçant la baignoire par une douche, d'environ 5 à 10 m²",
  );
  // Idée ajoutée à la fin, « … » sélectionné : la frappe le remplace.
  await page.getByRole("button", { name: "Ajouter : Ville" }).click();
  await page.keyboard.type("Nice");
  await expect(description).toHaveValue(
    "Je veux refaire ma salle de bain en remplaçant la baignoire par une douche, d'environ 5 à 10 m² à Nice",
  );
});

test("saisie, analyse, vérification des critères et lancement de la recherche", async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  await mockGeocoding(page);
  await page.goto("/recherche");

  const submit = page.getByRole("button", { name: "Trouver mon artisan" });
  await expect(submit).toBeDisabled();

  // Dictée : le texte transcrit est inséré dans le champ.
  await page.getByRole("button", { name: "Dicter mon projet" }).click();
  await expect(page.getByText(/Écoute…/)).toBeVisible();
  await page.waitForTimeout(1500);
  await page.getByRole("button", { name: /Écoute…/ }).click();
  const description = page.getByLabel("Décrivez votre projet");
  await expect(description).toHaveValue("Fuite sous l'évier de la cuisine à Nice.");
  await expect(page.getByText("Afin d'obtenir de meilleurs résultats")).toBeVisible();

  await description.fill(
    "Fuite sous l'évier de la cuisine de mon appartement à Nice, à réparer rapidement. Rappelez-moi au 06 00 00 00 00.",
  );
  await expect(page.getByText("nous avons de quoi trouver votre artisan idéal")).toBeVisible();
  // Urgence repérée dans le texte (ADR 0279) : le bouton s'allume, un geste l'éteint ou le rallume.
  const urgentButton = page.getByRole("button", { name: "Urgent", exact: true });
  await expect(urgentButton).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Urgence détectée : fuite en cours")).toBeVisible();
  await page.getByRole("button", { name: "Ce n'est pas urgent" }).click();
  await expect(urgentButton).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByText("Urgence détectée : fuite en cours")).toHaveCount(0);
  await urgentButton.click();
  await expect(urgentButton).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Joindre des photos").setInputFiles(files.png);
  await expect(page.getByRole("button", { name: "Retirer la photo 1" })).toBeVisible();

  await submit.click();
  await expect(page).toHaveURL(new RegExp(`/recherche/${UUID}$`), { timeout: 30_000 });
  await expect(
    page.getByRole("heading", { name: "Vérifiez vos critères de recherche" }),
  ).toBeVisible();

  const trade = page.getByRole("region", { name: "Artisan recherché" });
  await expect(trade.getByLabel("Métier")).toHaveValue("plombier");
  const works = page.getByRole("region", { name: "Travaux attendus" });
  await expect(works.getByText("Recherche et réparation de fuite", { exact: true })).toBeVisible();
  const place = page.getByRole("region", { name: "Lieu et pièces" });
  await expect(place.getByText("Cuisine", { exact: true })).toBeVisible();
  await expect(place.getByRole("button", { name: "Appartement" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const surface = page.getByRole("region", { name: "Surface", exact: true });
  await expect(surface.getByRole("button", { name: "< 10 m²" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // Métier et ville trouvés par l'analyse (F-271) : badges, jauge de la demande.
  await expect(trade.getByText("Détecté", { exact: true })).toBeVisible();
  const gauge = page.getByRole("progressbar", { name: "Demande complétée" });
  expect(Number(await gauge.getAttribute("aria-valuenow"))).toBeGreaterThan(0);
  // Urgence activée à la saisie : en tête des critères, et premier choix du délai.
  const urgency = page.getByRole("region", { name: "Demande urgente" });
  await expect(urgency.getByText("Vous l'avez signalée comme urgente.")).toBeVisible();
  const address = page.getByRole("region", { name: "Adresse" });
  await expect(address.getByText("Nice (06000)")).toBeVisible();
  await expect(address.getByText("Détectée", { exact: true })).toBeVisible();
  const photos = page.getByRole("region", { name: "Ajoutez des photos" });
  await expect(photos.getByRole("img", { name: "Photo 1 du chantier" })).toBeVisible();

  // Adresse exacte, proposée parmi les adresses de la ville choisie.
  await address.getByRole("button", { name: "Préciser l'adresse" }).click();
  await address.getByRole("combobox", { name: "Adresse exacte" }).fill("1 rue de l'Exemple");
  await address.getByRole("option", { name: "1 Rue de l'Exemple 06000 Nice" }).click();
  await address.getByRole("button", { name: "Enregistrer" }).click();
  await expect(address.getByText("1 Rue de l'Exemple 06000 Nice")).toBeVisible();

  // Date : passée refusée, future acceptée.
  const date = page.getByRole("region", { name: "Date de début souhaitée" });
  await expect(date.getByRole("radio", { name: /^Urgent/ })).toBeChecked();
  await date.getByText("À partir d'une date").click();
  await date.getByLabel("Date de début", { exact: true }).fill(dates.yesterday);
  await date.getByRole("button", { name: "Enregistrer" }).click();
  await expect(date.getByText("La date de début ne peut pas être passée.")).toBeVisible();
  await date.getByLabel("Date de début", { exact: true }).fill(dates.inTwoWeeks);
  await date.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Critères enregistrés.")).toBeVisible();
  // Une date choisie retire l'urgence ; le particulier la remet, puis la retire depuis le bandeau.
  await expect(urgency).toHaveCount(0);
  await expect(date.getByRole("radio", { name: /^À partir d'une date/ })).toBeChecked();
  await date.getByText("Urgent", { exact: true }).click();
  await expect(urgency.getByText("Vous l'avez signalée comme urgente.")).toBeVisible();
  await urgency.getByRole("button", { name: "Ce n'est pas urgent" }).click();
  await expect(urgency).toHaveCount(0);
  await expect(date.getByRole("radio", { name: /^Dès que possible/ })).toBeChecked();

  // Le métier est enregistré dès qu'il change ; les travaux d'un autre métier sont retirés, et
  // le métier n'est plus marqué « Détecté ».
  await trade.getByLabel("Métier").selectOption("carreleur");
  await expect(works.getByText("Recherche et réparation de fuite")).toHaveCount(0);
  await expect(place.getByText("Cuisine", { exact: true })).toBeVisible();
  await expect(trade.getByText("Détecté", { exact: true })).toHaveCount(0);
  // Choix simples enregistrés aussitôt (F-271) : surface, lieu.
  await surface.getByRole("button", { name: "10 à 20 m²" }).click();
  await expect(surface.getByRole("button", { name: "10 à 20 m²" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await place.getByRole("button", { name: "Maison" }).click();
  await expect(place.getByRole("button", { name: "Maison" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(place.getByRole("button", { name: "Appartement" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );

  // Un autre visiteur ne voit pas ce projet.
  const projectUrl = page.url();
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await otherPage.goto(projectUrl);
  await expect(otherPage).toHaveURL(/\/$/);
  await other.close();

  await photos.getByRole("button", { name: /Supprimer/ }).click();
  await expect(photos.getByRole("img")).toHaveCount(0);

  // Carreleur : aucun artisan dans le jeu de données → état vide et dossier envoyé à MENAO.
  await page.getByRole("button", { name: "Trouver l'artisan idéal" }).click();
  await expect(page).toHaveURL(new RegExp(`/recherche/${UUID}/artisans$`));
  await expect(
    page.getByRole("heading", { name: "Aucun artisan disponible pour l'instant" }),
  ).toBeVisible();
  const ticket = page.getByRole("region", { name: "Vous ne trouvez pas votre artisan idéal ?" });
  await ticket.getByRole("button", { name: "Envoyer mon dossier à MENAO" }).click();
  await ticket.getByLabel("Votre message (facultatif)").fill("Carrelage de cuisine, environ 8 m².");
  await ticket.getByLabel("Votre adresse e-mail").fill("visiteur@example.test");
  await ticket.getByRole("button", { name: "Envoyer mon dossier à MENAO" }).click();
  await expect(ticket.getByText("Votre dossier est transmis à l'équipe MENAO")).toBeVisible();
});

test("repli : modèle de secours si l'analyse est peu sûre, formulaire vide si elle échoue", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto("/recherche");
  await page
    .getByLabel("Décrivez votre projet")
    .fill("Je suis hésitant, il faudrait rafraîchir le salon.");
  await page.getByRole("button", { name: "Trouver mon artisan" }).click();
  await expect(page).toHaveURL(new RegExp(`/recherche/${UUID}$`), { timeout: 30_000 });
  await expect(
    page.getByRole("region", { name: "Artisan recherché" }).getByLabel("Métier"),
  ).toHaveValue("peintre");
  // Ville inconnue : la recherche ne peut pas encore être lancée.
  await expect(page.getByRole("button", { name: "Trouver l'artisan idéal" })).toBeDisabled();

  await page.goto("/recherche");
  await page.getByLabel("Décrivez votre projet").fill("Panne de chaudière.");
  await page.getByRole("button", { name: "Plomberie" }).click();
  await page.getByRole("button", { name: "Trouver mon artisan" }).click();
  await expect(page).toHaveURL(new RegExp(`/recherche/${UUID}$`), { timeout: 30_000 });
  await expect(page.getByText("Nous n'avons pas pu analyser votre description")).toBeVisible();
  // Le métier choisi avec les puces est conservé.
  const trade = page.getByRole("region", { name: "Artisan recherché" }).getByLabel("Métier");
  await expect(trade).toHaveValue("plombier");
  // Sans analyse, l'urgence est tout de même repérée dans les mots de la description (ADR 0279).
  await expect(
    page.getByRole("region", { name: "Demande urgente" }).getByText("« Panne de chaudière »"),
  ).toBeVisible();

  // Description modifiée (ADR 0044) : la nouvelle analyse complète les critères encore vides,
  // sans remplacer le métier déjà choisi.
  const text = page.getByRole("region", { name: "Votre description" });
  await expect(text.getByText("Panne de chaudière.")).toBeVisible();
  await text.getByRole("button", { name: "Modifier : Votre description" }).click();
  await text
    .getByLabel("Description de votre projet")
    .fill("Fuite sous l'évier de la cuisine de mon appartement à Nice.");
  await text.getByRole("button", { name: "Enregistrer" }).click();
  await expect(
    page.getByText("Description enregistrée. Critères complétés : Votre chantier, Adresse."),
  ).toBeVisible({ timeout: 30_000 });
  await expect(text.getByText("Fuite sous l'évier de la cuisine")).toBeVisible();
  await expect(trade).toHaveValue("plombier");
  await expect(
    page
      .getByRole("region", { name: "Travaux attendus" })
      .getByText("Recherche et réparation de fuite", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Adresse" }).getByText("Nice (06000)"),
  ).toBeVisible();
  await expect(page.getByText("Nous n'avons pas pu analyser votre description")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Trouver l'artisan idéal" })).toBeEnabled();
});

test("une session anonyme n'ouvre pas l'espace client", async ({ page }) => {
  await page.goto("/recherche");
  await page.getByLabel("Décrivez votre projet").fill("Fuite dans la cuisine à Nice.");
  await page.getByRole("button", { name: "Trouver mon artisan" }).click();
  await expect(page).toHaveURL(new RegExp(`/recherche/${UUID}$`), { timeout: 30_000 });
  await page.goto("/mon-espace");
  await expect(page).toHaveURL(/\/connexion/);
  await expect(page.getByRole("heading", { name: "Bon retour parmi nous" })).toBeVisible();
});

test("page de saisie : exemples, tous les métiers et l'assistant (F-271)", async ({ page }) => {
  await page.goto("/recherche");
  await expect(
    page.getByRole("heading", {
      name: "Trouvez l'artisan du BTP dont vous avez besoin",
      level: 1,
    }),
  ).toBeVisible();
  // Un exemple remplit la saisie ; il reste marqué comme choisi.
  const example = page.getByRole("button", { name: "Fuite sous l'évier, à Antibes" });
  await example.click();
  await expect(page.getByLabel("Décrivez votre projet")).toHaveValue(
    "J'ai une fuite sous l'évier de la cuisine à Antibes, l'eau coule dans le meuble.",
  );
  await expect(example).toHaveAttribute("aria-pressed", "true");
  // Huit métiers, puis tous les autres.
  const trades = page.getByRole("group", { name: "Vous savez déjà quel artisan il vous faut ?" });
  await expect(trades.getByRole("button", { name: "Jardin, paysage" })).toHaveCount(0);
  await trades.getByRole("button", { name: "Tous les métiers" }).click();
  await expect(trades.getByRole("button", { name: "Jardin, paysage" })).toBeVisible();
  // Engagements, puis l'assistante.
  await expect(
    page.getByRole("heading", { name: "Des artisans du bâtiment vérifiés" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Demander à MENAO" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
