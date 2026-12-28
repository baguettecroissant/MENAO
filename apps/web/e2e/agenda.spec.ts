import { expect, test, type Locator, type Page } from "./test";

// Agenda et disponibilités (F-44). Compte fictif du seed : valide@example.test (Lou, artisan
// validé, absent des tests de recherche : la pause et les absences ne les perturbent pas).
async function signIn(page: Page) {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill("valide@example.test");
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill("menao-local-dev-only");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL(/\/pro\/tableau-de-bord$/);
}

const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

/** Clique sur chaque bouton tant qu'il en reste (test rejoué sur une base déjà modifiée). */
async function clickAll(buttons: Locator) {
  while ((await buttons.count()) > 0) {
    const before = await buttons.count();
    await buttons.first().click();
    await expect(buttons).toHaveCount(before - 1);
  }
}

test("agenda : horaires, absence, pause, abonnement .ics et créneau bloqué", async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page);

  // Rubrique « Agenda » du menu.
  await page
    .getByRole("navigation", { name: "Navigation de l'espace pro" })
    .getByRole("link", { name: "Agenda" })
    .click();
  await expect(page).toHaveURL(/\/pro\/agenda$/);
  await expect(page.getByRole("heading", { name: "Agenda", level: 1 })).toBeVisible();

  // Point de départ : aucun horaire, aucune absence, pas de pause ni d'abonnement.
  await page.getByRole("link", { name: "Mes disponibilités" }).click();
  await expect(page.getByRole("heading", { name: "Mes disponibilités", level: 1 })).toBeVisible();
  // Une page en lignes (F-454, ADR 0616) : la semaine d'un coup d'œil, le détail à la demande.
  const hours = page.getByRole("region", { name: "Vos horaires" });
  const saveHours = hours.getByRole("button", { name: "Enregistrer mes horaires" });
  const editHours = hours.getByRole("button", { name: "Modifier", exact: true });
  const clearHours = hours.getByRole("button", { name: "Tout effacer" });
  await expect(editHours.or(clearHours)).toBeVisible();
  if (await editHours.isVisible()) await editHours.click();
  await clearHours.click();
  if (await saveHours.isEnabled()) {
    await saveHours.click();
    await expect(hours.getByText("Horaires enregistrés.")).toBeVisible();
  }
  const absences = page.getByRole("region", { name: "Congés et absences" });
  const absencesRow = page.locator("#absences > summary");
  await absencesRow.click();
  await clickAll(absences.getByRole("button", { name: /Supprimer l'absence/ }));
  const receive = page.getByRole("switch", { name: "Recevoir de nouvelles demandes" });
  if ((await receive.getAttribute("aria-checked")) === "false") {
    await receive.click();
    await expect(receive).toBeChecked();
  }
  const sync = page.getByRole("region", { name: "Agenda de mon téléphone" });
  const syncRow = page.locator("#calendrier > summary");
  await syncRow.click();
  await expect(sync).toBeVisible();
  const disable = sync.getByRole("button", { name: "Désactiver l'abonnement" });
  if (await disable.isVisible()) await disable.click();

  // Sans horaires, l'agenda invite à les renseigner.
  await page.goto("/pro/agenda");
  await expect(page.getByText("Renseignez vos horaires de travail")).toBeVisible();
  await page.getByRole("link", { name: "Renseigner mes horaires" }).click();
  await expect(page).toHaveURL(/\/pro\/agenda\/disponibilites#horaires$/);

  // Horaires : modèle « lundi au vendredi », enregistré.
  await hours.getByRole("button", { name: /^Lun – ven/ }).click();
  await expect(hours.getByText("Modifications non enregistrées")).toBeVisible();
  await saveHours.click();
  await expect(hours.getByText("Horaires enregistrés.")).toBeVisible();
  await expect(hours.getByText(/ · 40\sh$/).first()).toBeVisible();

  // Absence en cours : « En congés », puis supprimée.
  await absencesRow.click();
  await absences.getByLabel("Premier jour").fill(day(0));
  await absences.getByLabel("Dernier jour").fill(day(1));
  await absences.getByRole("button", { name: "Congés", exact: true }).click();
  await absences.getByRole("button", { name: "Ajouter l'absence" }).click();
  await expect(absences.getByText("Absence ajoutée.")).toBeVisible();
  await expect(page.getByRole("heading", { name: /En congés jusqu'au/ })).toBeVisible();
  await absences.getByRole("button", { name: /Supprimer l'absence/ }).click();
  await expect(absencesRow.getByText("Aucune absence prévue")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Vous recevez de nouvelles demandes" }),
  ).toBeVisible();

  // Pause, puis reprise des demandes.
  await receive.click();
  await expect(page.getByRole("heading", { name: "En pause", exact: true })).toBeVisible();
  await expect(receive).not.toBeChecked();
  await receive.click();
  await expect(
    page.getByRole("heading", { name: "Vous recevez de nouvelles demandes" }),
  ).toBeVisible();

  // Abonnement .ics : lien secret lisible sans session, puis renouvelé (l'ancien ne répond plus).
  await syncRow.click();
  await sync.getByRole("button", { name: "Créer mon lien d'abonnement" }).click();
  const link = sync.getByLabel("Lien d'abonnement");
  await expect(link).toHaveValue(/\/calendrier\/[0-9a-f]{48}\.ics$/);
  const feedUrl = new URL(await link.inputValue()).pathname;
  const feed = await page.request.get(feedUrl);
  expect(feed.status()).toBe(200);
  expect(feed.headers()["content-type"]).toContain("text/calendar");
  expect(await feed.text()).toContain("X-WR-CALNAME:MENAO");
  await sync.getByRole("button", { name: "Renouveler le lien" }).click();
  await expect(sync.getByText("Nouveau lien créé")).toBeVisible();
  expect((await page.request.get(feedUrl)).status()).toBe(404);

  // Créneau perso : ajouté depuis l'agenda, visible dans sa semaine, puis supprimé depuis sa
  // fiche (F-450).
  const date = day(2);
  await page.goto(`/pro/agenda?vue=semaine&date=${date}`);
  const slot = page.getByRole("button", { name: "Perso · 14h00 – 16h00 · Chantier hors MENAO" });
  const panel = page.getByRole("dialog", { name: "Chantier hors MENAO" });
  const releaseSlot = async () => {
    const before = await slot.count();
    await slot.first().click();
    await panel.getByRole("button", { name: /^Supprimer/ }).click();
    await expect(page.getByRole("status").getByText("Retiré de votre agenda.")).toBeVisible();
    await expect(slot).toHaveCount(before - 1);
  };
  while ((await slot.count()) > 0) await releaseSlot();
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Ajouter à l'agenda" });
  await dialog.getByRole("button", { name: "Perso / bureau" }).click();
  await dialog.getByLabel("Jour", { exact: true }).fill(date);
  await dialog.getByLabel("Début", { exact: true }).fill("14:00");
  await dialog.getByRole("button", { name: "2 h", exact: true }).click();
  await dialog.getByLabel("Motif").fill("Chantier hors MENAO");
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(dialog).toBeHidden();
  await expect(slot).toHaveCount(1);

  // Mode appli (ADR 0405) : changer de semaine se fait sans recharger la page, aller et retour.
  await page.evaluate(() => Object.assign(window, { agendaSansRechargement: true }));
  await page.getByRole("link", { name: "Période suivante" }).click();
  await expect(page).toHaveURL(new RegExp(`vue=semaine&date=${day(9)}$`));
  await expect(slot).toHaveCount(0);
  await page.getByRole("link", { name: "Période précédente" }).click();
  await expect(page).toHaveURL(new RegExp(`vue=semaine&date=${date}$`));
  await expect(slot).toHaveCount(1);
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`date=${day(9)}$`));
  await expect(slot).toHaveCount(0);
  await page.goForward();
  await expect(slot).toHaveCount(1);
  expect(await page.evaluate(() => "agendaSansRechargement" in window)).toBe(true);
  await releaseSlot();
  await expect(slot).toHaveCount(0);

  // Mois et chantiers : la période suit, sans recharger.
  await page.getByRole("link", { name: "Mois", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`vue=mois&date=${date}$`));
  await page
    .getByRole("navigation", { name: "Affichage de l'agenda" })
    .getByRole("link", { name: "Chantiers", exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp(`vue=chantiers&date=${date}$`));
});
