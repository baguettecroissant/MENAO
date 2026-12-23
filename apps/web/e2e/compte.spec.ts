import { expect, test } from "./test";
import { authLinkFor } from "./mailpit";

// « Mon compte » (F-08, ADR 0039) sur un compte particulier créé pour le test. Données fictives
// uniquement (domaine réservé .test, numéros de la tranche fiction ARCEP 06 39 98).
const password = "mot-de-passe-e2e-local";
const newPassword = "nouveau-mot-de-passe-e2e";

test("Mon compte : informations, communications, mot de passe, e-mail, données, suppression", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  const stamp = Date.now();
  const email = `compte-${stamp}@example.test`;
  const newEmail = `compte-nouveau-${stamp}@example.test`;

  // Page réservée aux comptes connectés.
  const anonymous = await request.get("/compte", { maxRedirects: 0 });
  expect(anonymous.status()).toBe(307);
  expect(anonymous.headers().location).toContain("/connexion?next=%2Fcompte");

  await page.goto("/inscription");
  await page.getByLabel("Prénom").fill("Camille");
  await page.getByLabel("Nom", { exact: true }).fill("Exemple");
  await page.getByLabel("Téléphone (optionnel)").fill("06 39 98 00 01");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByLabel(/J'accepte les conditions/).check();
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page).toHaveURL(/\/verifier-email$/);
  await page.goto(await authLinkFor(request, email));
  await expect(page).toHaveURL(/\/mon-espace$/);

  // Mobile (ADR 0043) : le menu latéral s'ouvre en tiroir ; plus d'onglets en bas d'écran.
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Ouvrir le menu" }).click();
  await page
    .getByRole("dialog", { name: "Navigation de mon espace" })
    .getByRole("link", { name: "Mes documents" })
    .click();
  await expect(page).toHaveURL(/\/mon-espace\/documents$/);
  // « Démarrer un chantier », toujours visible dans la barre du haut (ADR 0435).
  await expect(
    page.getByRole("link", { name: "Démarrer un chantier", exact: true }),
  ).toHaveAttribute("href", "/mon-espace/nouvelle-demande");
  if (viewport) await page.setViewportSize(viewport);

  // Accès depuis le menu du compte.
  await page.getByRole("button", { name: "Mon compte" }).click();
  await page.getByRole("link", { name: "Mon compte" }).click();
  await expect(page).toHaveURL(/\/compte$/);
  await expect(page.getByRole("heading", { level: 1, name: "Mon compte" })).toBeVisible();

  // Refonte F-322 : chaque ligne ouvre un tiroir.
  await expect(page.getByRole("heading", { level: 2, name: "Identité" })).toBeVisible();
  await expect(page.getByText("Membre depuis", { exact: false })).toBeVisible();

  // Mes informations.
  await page.getByRole("button", { name: "Nom", exact: true }).click();
  let infos = page.getByRole("dialog", { name: "Mes informations" });
  await infos.getByLabel("Prénom").fill("Camille-Marie");
  await infos.getByLabel(/Téléphone/).fill("06 39 98 00 02");
  await infos.getByRole("button", { name: "Enregistrer mes informations" }).click();
  await expect(infos.getByText("Vos informations sont enregistrées.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Nom", exact: true })).toContainText(
    "Camille-Marie Exemple",
  );
  await page.getByRole("button", { name: "Téléphone", exact: true }).click();
  infos = page.getByRole("dialog", { name: "Mes informations" });
  await expect(infos.getByLabel("Prénom")).toHaveValue("Camille-Marie");
  await expect(infos.getByLabel(/Téléphone/)).toHaveValue("0639980002");
  await infos.getByRole("button", { name: "Fermer" }).click();

  // Communications : les choix d'e-mails ont leur page dans « Mon compte » (F-332, ADR 0515) ;
  // la cloche n'affiche que la liste, avec un lien « Régler ».
  await expect(page.getByRole("link", { name: "Notifications et e-mails" })).toHaveAttribute(
    "href",
    "/compte/notifications",
  );
  await page.goto("/notifications");
  await expect(page.getByRole("region", { name: "Mes e-mails" })).toHaveCount(0);
  await page.getByRole("link", { name: "Régler", exact: true }).click();
  await expect(page).toHaveURL(/\/compte\/notifications$/);
  // Lot 107 : actualités dans le même formulaire que les e-mails de suivi, un seul bouton.
  const emails = page.getByRole("region", { name: "Mes e-mails" });
  await emails.getByLabel("Actualités et conseils de MENAO").check();
  await emails.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(emails.getByText("Préférences enregistrées.")).toBeVisible();
  await page.reload();
  await expect(emails.getByLabel("Actualités et conseils de MENAO")).toBeChecked();
  await page.goto("/compte");

  // Appareils connectés : celui-ci, sans bouton pour se fermer lui-même.
  await page.getByRole("button", { name: "Appareils connectés" }).click();
  const devices = page.getByRole("dialog", { name: "Appareils connectés" });
  await expect(devices.getByText("Cet appareil", { exact: true })).toBeVisible();
  await devices.getByRole("button", { name: "Fermer" }).click();

  // Mot de passe : l'actuel est vérifié.
  await page.getByRole("button", { name: "Mot de passe", exact: true }).click();
  const passwordSection = page.getByRole("dialog", { name: "Mot de passe" });
  await passwordSection.getByLabel("Mot de passe actuel").fill("pas-le-bon-mot-de-passe");
  await passwordSection.getByLabel("Nouveau mot de passe").fill(newPassword);
  await passwordSection.getByRole("button", { name: "Changer mon mot de passe" }).click();
  await expect(passwordSection.getByText("Mot de passe actuel incorrect.")).toBeVisible();
  await passwordSection.getByLabel("Mot de passe actuel").fill(password);
  await passwordSection.getByLabel("Nouveau mot de passe").fill(newPassword);
  await passwordSection.getByRole("button", { name: "Changer mon mot de passe" }).click();
  await expect(
    passwordSection.getByText("Mot de passe modifié. Vos autres appareils devront se reconnecter."),
  ).toBeVisible();
  await passwordSection.getByRole("button", { name: "Fermer" }).click();

  // Adresse e-mail : un lien à chaque adresse, changement effectif après les deux.
  await page.getByRole("button", { name: "Adresse e-mail", exact: true }).click();
  const emailSection = page.getByRole("dialog", { name: "Adresse e-mail" });
  await emailSection.getByLabel("Nouvelle adresse e-mail").fill(email.toUpperCase());
  await emailSection.getByRole("button", { name: "Changer d'adresse e-mail" }).click();
  await expect(emailSection.getByText("C'est déjà l'adresse de votre compte.")).toBeVisible();
  await emailSection.getByLabel("Nouvelle adresse e-mail").fill(newEmail);
  await emailSection.getByRole("button", { name: "Changer d'adresse e-mail" }).click();
  await expect(emailSection.getByText(/C'est presque fini/)).toBeVisible();
  await page.reload();
  const emailRow = page.getByRole("button", { name: "Adresse e-mail", exact: true });
  await expect(emailRow).toContainText(`Changement en attente vers ${newEmail}`);
  await page.goto(await authLinkFor(request, newEmail, "email_change"));
  await expect(page).toHaveURL(/\/compte\?email=confirme$/);
  await expect(page.getByText(/Premier lien confirmé/)).toBeVisible();
  await page.goto(await authLinkFor(request, email, "email_change"));
  await expect(page.getByText("C'est noté : votre adresse e-mail est confirmée.")).toBeVisible();
  await expect(emailRow).toContainText(newEmail);

  // Mes données : fichier JSON du compte.
  await expect(page.getByRole("link", { name: "Télécharger mes données" })).toHaveAttribute(
    "href",
    "/compte/donnees",
  );
  const exported = await page.request.get("/compte/donnees");
  expect(exported.status()).toBe(200);
  expect(exported.headers()["content-disposition"]).toMatch(
    /^attachment; filename="menao-mes-donnees-\d{4}-\d{2}-\d{2}\.json"$/,
  );
  const data = (await exported.json()) as {
    compte: { email: string; profil: { first_name: string; marketing_opt_in: boolean } };
    demandes: unknown[];
  };
  expect(data.compte.email).toBe(newEmail);
  expect(data.compte.profil.first_name).toBe("Camille-Marie");
  expect(data.compte.profil.marketing_opt_in).toBe(true);
  expect(data.demandes).toEqual([]);

  // Depuis la page publique donnée aux stores (ADR 0526) : la demande s'ouvre toute seule.
  await page.goto("/supprimer-mon-compte");
  await page.getByRole("link", { name: "Demander la suppression" }).click();
  const deletion = page.getByRole("dialog", { name: "Supprimer mon compte" });
  await expect(deletion).toBeVisible();

  // Suppression du compte : tout en bas, confirmation explicite, demande transmise à l'équipe.
  await page.goto("/compte");
  await page.getByRole("button", { name: "Supprimer mon compte" }).click();
  await deletion.getByRole("button", { name: "Envoyer ma demande" }).click();
  await expect(deletion.getByText("Cochez la case pour confirmer votre demande.")).toBeVisible();
  await deletion.getByLabel("Une remarque ?").fill("Demande de test de bout en bout.");
  await deletion.getByLabel("Je demande la suppression de mon compte MENAO.").check();
  await deletion.getByRole("button", { name: "Envoyer ma demande" }).click();
  await expect(page.getByText(/Demande de suppression envoyée le/)).toBeVisible();

  // « Me déconnecter », puis reconnexion avec les nouveaux identifiants.
  await page.getByRole("button", { name: "Me déconnecter" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(newEmail);
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill(newPassword);
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL(/\/mon-espace$/);
});
