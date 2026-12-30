import { expect, test, type Page } from "./test";
import { capture } from "./fixtures";
import { totp } from "./totp";

// Comptes fictifs du seed : admin@example.test et dossier@example.test (dossier envoyé).
async function signIn(page: Page, email: string) {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill("menao-local-dev-only");
  await page.getByRole("button", { name: "Me connecter" }).click();
}

test("admin : double authentification obligatoire puis validation d'un dossier", async ({
  page,
}) => {
  test.setTimeout(210_000);

  // Sans second facteur, le back-office renvoie vers l'activation du TOTP.
  await signIn(page, "admin@example.test");
  await expect(page).toHaveURL(/\/admin\/mfa\/activer$/);
  await expect(page.getByRole("img", { name: /QR code/ })).toBeVisible();
  const secret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
  await page.getByLabel("Code à 6 chiffres").fill("000000");
  await page.getByRole("button", { name: "Vérifier" }).click();
  await expect(page.getByText("Code incorrect ou expiré")).toBeVisible();
  await page.getByLabel("Code à 6 chiffres").fill(totp(secret));
  await page.getByRole("button", { name: "Vérifier" }).click();

  // Accueil (F-479, ADR 0640) : ce qui presse, ce qui vient de se passer et le cap.
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: /^Bonjour/, level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "À traiter", level: 2 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Où il manque des demandes" })).toBeVisible();
  const live = page.locator("section", {
    has: page.getByRole("heading", { name: "En direct", level: 2 }),
  });
  await expect(live.getByRole("listitem").first()).toBeVisible();
  await capture(page, "admin-accueil");

  // Toute l'activité, page par page et par catégorie (ADR 0146).
  await live.getByRole("link", { name: "Tout voir" }).click();
  await expect(page).toHaveURL(/\/admin\/activite$/);
  await page
    .getByRole("navigation", { name: "Filtrer l'activité" })
    .getByRole("link", { name: "Artisans", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/activite\?categorie=dossiers$/);
  await expect(page.getByText("Dossier envoyé par PEINTURE DOSSIER EXEMPLE")).toBeVisible();

  // Alertes de l'équipe (ADR 0050) : la cloche du back-office, dossier envoyé par le seed.
  await page.getByRole("link", { name: /^Notifications/ }).click();
  await expect(page).toHaveURL(/\/notifications$/);
  await expect(
    page.getByRole("link", { name: /Dossier artisan à vérifier/ }).first(),
  ).toBeVisible();
  await page.goto("/admin");

  // Argent (ADR 0051), en lecture seule : abonnements des artisans (essais du seed), paiements des
  // chantiers et notifications Stripe et DocuSeal.
  const menu = page.getByRole("navigation", { name: "Rubriques de l'administration" });
  await menu.getByRole("link", { name: "Argent" }).click();
  await expect(page).toHaveURL(/\/admin\/abonnements$/);
  await expect(page.getByRole("heading", { name: "Argent", level: 1 })).toBeVisible();
  const money = page.getByRole("navigation", { name: "Onglets : Argent" });
  await expect(page.getByText("Revenu mensuel récurrent", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "PLOMBERIE DISPO EXEMPLE" })).toBeVisible();
  await capture(page, "admin-abonnements");
  await money.getByRole("link", { name: "Paiements des chantiers" }).click();
  await expect(page.getByText("Versé aux artisans (30 jours)")).toBeVisible();
  await capture(page, "admin-paiements");
  await money.getByRole("link", { name: "À verser" }).click();
  await expect(page).toHaveURL(/\/admin\/a-verser$/);
  await expect(page.getByText("Rien à verser aux partenaires.")).toBeVisible();
  // Ancienne adresse redirigée vers le Suivi technique (ADR 0283).
  await page.goto("/admin/paiements/notifications");
  await expect(page).toHaveURL(/\/admin\/technique\/notifications$/);
  await expect(page.getByRole("heading", { name: "Réglages", level: 1 })).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Suivi technique" })
      .getByRole("link", { name: /^Notifications Stripe et DocuSeal/ }),
  ).toHaveAttribute("aria-current", "page");
  await capture(page, "admin-notifications-stripe");

  // Contrôle (ADR 0052) : une pièce ajoutée puis désactivée, inscrite au journal ; suivi de l'IA.
  const room = `Véranda ${Date.now().toString(36)}`;
  const settings = page.getByRole("navigation", { name: "Onglets : Réglages" });
  await settings.getByRole("link", { name: "Métiers et travaux" }).click();
  const rooms = page.getByRole("region", { name: "Pièces" });
  await rooms.getByLabel("Nouvelle pièce").fill(room);
  await rooms.getByRole("button", { name: "Ajouter" }).click();
  await expect(rooms.getByText(`« ${room} » est ajouté en fin de liste.`)).toBeVisible();
  const added = rooms.getByRole("listitem", { name: room });
  await added.getByRole("button", { name: "Désactiver" }).click();
  await expect(added.getByText("Désactivée")).toBeVisible();
  await capture(page, "admin-referentiels");
  await settings.getByRole("link", { name: "Journal" }).click();
  await expect(
    page.getByRole("row").filter({ hasText: "Entrée désactivée" }).filter({ hasText: room }),
  ).toBeVisible();
  await capture(page, "admin-journal");
  await settings.getByRole("link", { name: "Technique" }).click();
  await expect(page).toHaveURL(/\/admin\/technique$/);
  await expect(page.getByRole("heading", { name: "Réglages", level: 1 })).toBeVisible();
  await capture(page, "admin-ia");

  // À traiter → la fiche du dossier à droite → le dossier.
  await menu.getByRole("link", { name: /^À traiter/ }).click();
  await expect(page).toHaveURL(/\/admin\/a-traiter$/);
  await page
    .getByRole("navigation", { name: "Onglets : À traiter" })
    .getByRole("link", { name: /^Dossiers/ })
    .click();
  await page
    .getByRole("region", { name: "Liste" })
    .getByRole("link", { name: /PEINTURE DOSSIER EXEMPLE/ })
    .click();
  await capture(page, "admin-a-traiter");
  await page.getByRole("link", { name: "Ouvrir le dossier" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("PEINTURE DOSSIER EXEMPLE");
  const validate = page.getByRole("button", { name: "Valider le dossier" });
  await expect(validate).toBeDisabled();

  // Vue côte à côte (ADR 0120) : saisie de l'artisan, fiche de l'entreprise, points à contrôler.
  const kbis = page.getByRole("listitem", { name: "Kbis ou extrait INSEE/RNE de moins de 3 mois" });
  await expect(kbis.getByText("À contrôler")).toBeVisible();
  await expect(kbis.getByText("Fiche de l'entreprise", { exact: true })).toBeVisible();
  // Un motif de la liste est exigé pour refuser un document.
  await kbis.getByRole("button", { name: "Refuser le document" }).click();
  await expect(kbis.getByRole("alert")).toContainText("Choisissez un motif de refus.");
  await expect(kbis.getByLabel("Motif du refus")).toBeVisible();

  for (const doc of [
    "Kbis ou extrait INSEE/RNE de moins de 3 mois",
    "Attestation d'assurance décennale",
    "Attestation de responsabilité civile professionnelle",
    "Pièce d'identité du dirigeant",
    "Attestation de vigilance URSSAF ou MSA",
  ]) {
    const item = page.getByRole("listitem", { name: doc });
    await item.getByRole("button", { name: "Valider le document" }).click();
    await expect(item.getByText("Vérifié", { exact: true })).toBeVisible();
  }

  await page.getByRole("button", { name: "Marquer comme vérifiée" }).click();
  await expect(page.getByText("✓ Vérifiée")).toBeVisible();

  await expect(validate).toBeEnabled();
  await validate.click();
  await expect(page.getByText("Ce dossier n'est pas en attente de vérification.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Historique des décisions" })).toContainText(
    "Dossier validé",
  );

  // Contrôle aléatoire (ADR 0121) : tirage du mois, puis résultat d'un dossier tiré au sort.
  // Ancienne adresse redirigée vers l'onglet de la rubrique « Conformité » (ADR 0283).
  await page.goto("/admin/controles");
  await expect(page).toHaveURL(/\/admin\/conformite\/controles$/);
  await expect(page.getByRole("heading", { level: 1, name: "Artisans" })).toBeVisible();
  await page.getByRole("button", { name: "Lancer le tirage du mois" }).click();
  await expect(
    page.getByText(/dossiers? tirés? au sort\.|objectif du mois est déjà atteint/),
  ).toBeVisible();
  const drawn = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: "Conforme", exact: true }) })
    .first();
  const drawnName = await drawn.getAttribute("aria-label");
  await drawn.getByLabel("Assureur appelé").check();
  await drawn.getByRole("button", { name: "Conforme", exact: true }).click();
  await expect(page.getByRole("listitem", { name: drawnName ?? "" })).toContainText("Contrôlé le");

  // Équipe et rôles (F-67, F-479) : les membres, les droits de chaque rôle, l'invitation. L'envoi
  // passe par l'Edge Function staff-invite, non servie ici.
  await menu.getByRole("link", { name: "Réglages" }).click();
  await expect(page).toHaveURL(/\/admin\/reglages\/equipe$/);
  await expect(page.getByRole("heading", { level: 1, name: "Réglages" })).toBeVisible();
  await expect(
    page.getByRole("table", { name: "Membres de l'équipe" }).getByText("Vous"),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ce que chaque rôle peut faire" })).toBeVisible();
  await expect(page.getByLabel("Rôle", { exact: true })).toHaveValue("support");
  await expect(page.getByRole("button", { name: "Envoyer l'invitation" })).toBeVisible();

  // Objectif de demandes (ADR 0282) : suivi du mois ; l'objectif par défaut se règle dans les
  // Réglages (ADR 0284), la page des objectifs en garde le résumé et le lien.
  await page.goto("/admin/objectifs");
  await expect(page.getByText("Objectif par défaut : 4 demandes par mois")).toBeVisible();
  await page.getByRole("link", { name: /Modifier dans Réglages/ }).click();
  await expect(page).toHaveURL(/\/admin\/reglages#demandes$/);
  const leads = page.locator("#demandes");
  await leads.getByLabel("Demandes par mois").fill("5");
  await leads.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/reglages\?fait=objectif#demandes$/);
  await expect(leads.getByText("Objectif enregistré.")).toBeVisible();
  await expect(leads.getByText(/^Modifié le /)).toBeVisible();
  await leads.getByLabel("Demandes par mois").fill("4");
  // Attendre la fin de l'enregistrement avant de quitter la page (sinon l'objectif à 5 s'affiche).
  await Promise.all([
    page.waitForResponse(
      (r) => r.request().method() === "POST" && r.url().includes("/admin/reglages"),
    ),
    leads.getByRole("button", { name: "Enregistrer", exact: true }).click(),
  ]);
  await page.goto("/admin/objectifs");
  await expect(page.getByText("Objectif par défaut : 4 demandes par mois")).toBeVisible();

  // Tour de contrôle des demandes (F-221, ADR 0420) : une campagne créée pour une case, avec le
  // lien à mettre dans l'annonce, puis sa dépense de la veille.
  await page.goto("/admin/tour-de-controle");
  await expect(page.getByRole("heading", { level: 1, name: "Croissance" })).toBeVisible();
  await expect(page.getByText("Priorité au moins servi : active")).toBeVisible();
  await page
    .getByRole("navigation", { name: "Onglets : Croissance" })
    .getByRole("link", { name: "Campagnes" })
    .click();
  await expect(page).toHaveURL(/vue=campagnes/);
  const towerCode = `e2e-tour-${Date.now().toString(36)}`;
  await page.getByLabel("Nom de la campagne").fill("Plombier Nice, recherche");
  await page.getByLabel("Code du lien").fill(towerCode);
  await page.getByLabel("Métier").selectOption("plombier");
  await page.getByLabel("Secteur").selectOption("1");
  await page.getByLabel("Budget par jour, en euros").fill("12,50");
  await page.getByRole("button", { name: "Enregistrer la campagne" }).click();
  await expect(page.getByText("Campagne enregistrée.")).toBeVisible();
  await expect(page.getByText(new RegExp(`/p/${towerCode}$`))).toBeVisible();
  await page.getByLabel("Dépense de « Plombier Nice, recherche », en euros").fill("8");
  await page.getByRole("button", { name: "Enregistrer les dépenses" }).click();
  await expect(page.getByText("Dépenses enregistrées.")).toBeVisible();

  // Mode démonstration (ADR 0423) : exemples fictifs sur la tour de contrôle, rien n'est
  // enregistré ; l'interrupteur ramène les vraies données.
  await page.getByRole("switch", { name: "Données d'exemple" }).click();
  await expect(page.getByText("Données d'exemple.", { exact: true })).toBeVisible();
  await page
    .getByRole("navigation", { name: "Onglets : Croissance" })
    .getByRole("link", { name: "Couverture" })
    .click();
  await page
    .getByRole("navigation", { name: "Vues de la tour de contrôle" })
    .getByRole("link", { name: /^Artisans/ })
    .click();
  await expect(
    page.getByRole("heading", { name: "Combien de demandes chaque artisan a-t-il reçues ?" }),
  ).toBeVisible();
  await expect(page.getByText(/\(démo\)$/).first()).toBeVisible();
  // Les autres écrans montrent aussi des exemples : dossiers validés et fiche d'un artisan fictif.
  await page.goto("/admin/artisans?statut=valide");
  await expect(page.getByRole("link", { name: /\(démo\)/ }).first()).toBeVisible();
  await page
    .getByRole("link", { name: /\(démo\)/ })
    .first()
    .click();
  await expect(page.getByRole("heading", { level: 1, name: /\(démo\)/ })).toBeVisible();
  // Le mode démonstration reste actif d'une connexion à l'autre : il ne refuse pas le code de
  // double authentification.
  await page.goto("/admin");
  await page.getByRole("button", { name: "Mon compte" }).click();
  await page.getByRole("button", { name: "Me déconnecter" }).click();
  await expect(page).toHaveURL("/");
  await signIn(page, "admin@example.test");
  await expect(page).toHaveURL(/\/admin\/mfa\/verifier$/);
  await page.getByLabel("Code à 6 chiffres").fill(totp(secret));
  await page.getByRole("button", { name: "Vérifier" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByText("Données d'exemple.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Revenir aux vraies données" }).click();
  await expect(page.getByText("Données d'exemple.", { exact: true })).toHaveCount(0);

  // Côté artisan : dossier validé. Déconnexion depuis le menu du compte (ADR 0035).
  await page.getByRole("button", { name: "Mon compte" }).click();
  await page.getByRole("button", { name: "Me déconnecter" }).click();
  await expect(page).toHaveURL("/");
  await signIn(page, "dossier@example.test");
  await expect(page).toHaveURL(/\/pro\/tableau-de-bord$/);
  // Accueil « À faire maintenant » (ADR 0131) : titre de bienvenue.
  await expect(page.getByRole("heading", { level: 1, name: /^Bonjour/ })).toBeVisible();
  // Grand rangement (F-332, ADR 0515) : une fois validé, l'ancienne page « Mon dossier » mène à
  // « Mon entreprise » ; l'inscription n'est plus accessible.
  await page.goto("/pro/onboarding");
  await expect(page).toHaveURL(/\/pro\/entreprise$/);
  await expect(page.getByRole("heading", { name: "Mes papiers", level: 2 })).toBeVisible();
});

test("le support : sa boîte de réception, et les fiches en lecture seule (ADR 0049, 0286)", async ({
  page,
  browser,
}) => {
  test.setTimeout(150_000);

  // Inscription (F-338, ADR 0521) : l'artisan bloqué demande qu'on l'appelle, sans quitter l'écran.
  const visit = await browser.newContext();
  const artisan = await visit.newPage();
  await signIn(artisan, "artisan@example.test");
  await expect(artisan).toHaveURL(/\/pro\/onboarding$/);
  await artisan.getByRole("button", { name: "Besoin d'aide ?" }).click();
  const help = artisan.getByRole("dialog", { name: "Besoin d'aide ?" });
  // Sans lien Google Meet dans les réglages, la visio n'est pas proposée.
  await expect(help.getByRole("radio", { name: "En visio" })).toHaveCount(0);
  await help.getByRole("button", { name: /^Appelez-moi/ }).click();
  await expect(help.getByText("Indiquez un numéro de téléphone valide.")).toBeVisible();
  await help.getByLabel("À quel numéro ?").fill("06 39 98 12 34");
  await help.getByRole("button", { name: /^Appelez-moi/ }).click();
  await expect(artisan.getByText("C'est noté, on vous appelle").first()).toBeVisible();
  await artisan.getByRole("button", { name: "Continuer mon inscription" }).click();
  await expect(artisan.getByRole("button", { name: "Besoin d'aide ?" })).toHaveCount(0);

  await signIn(page, "support@example.test");
  await expect(page).toHaveURL(/\/admin\/mfa\/activer$/);
  const secret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
  await page.getByLabel("Code à 6 chiffres").fill(totp(secret));
  await page.getByRole("button", { name: "Vérifier" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  // Quatre rubriques (F-479, ADR 0640) : accueil, à traiter, artisans, clients.
  const nav = page.getByRole("navigation", { name: "Rubriques de l'administration" });
  await expect(nav.getByRole("link")).toHaveCount(4);
  await expect(nav.getByRole("link", { name: "Clients" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Argent" })).toHaveCount(0);

  // « À appeler » : la demande, le numéro laissé, la note, puis « C'est réglé ».
  await page.goto("/admin/appels");
  const sheet = page.getByRole("complementary", { name: "Fiche de l'artisan" });
  await expect(sheet.getByText(/Dominique Artisan/)).toBeVisible();
  await expect(sheet.getByRole("link", { name: "Appeler le 06 39 98 12 34" })).toHaveAttribute(
    "href",
    "tel:+33639981234",
  );
  await page.getByRole("button", { name: "Je m'en occupe" }).first().click();
  await expect(sheet.getByRole("button", { name: "Laisser à un collègue" })).toBeVisible();
  await sheet.getByRole("button", { name: "Ajouter une note" }).click();
  await sheet.getByLabel("Votre note").fill("Cherche son Kbis.");
  await sheet.getByRole("button", { name: "Enregistrer la note" }).click();
  await expect(sheet.getByText("Cherche son Kbis.")).toBeVisible();
  await capture(page, "admin-a-appeler");
  await sheet.getByRole("button", { name: "C'est réglé" }).click();
  await expect(page.getByText("Personne n'attend d'appel.")).toBeVisible();
  // L'artisan retrouve son bouton.
  await artisan.reload();
  await expect(artisan.getByRole("button", { name: "Besoin d'aide ?" })).toBeVisible();
  await visit.close();

  // Les autres rubriques ne lui sont pas ouvertes : retour à l'accueil.
  await page.goto("/admin/paiements");
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/reglages/equipe");
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/personnes");
  await expect(page).toHaveURL(/\/admin\/personnes$/);
});

test("la vérification : dossiers artisans et conformité, rien d'autre (ADR 0286)", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await signIn(page, "verification@example.test");
  await expect(page).toHaveURL(/\/admin\/mfa\/activer$/);
  const secret = (await page.getByTestId("totp-secret").textContent())?.trim() ?? "";
  await page.getByLabel("Code à 6 chiffres").fill(totp(secret));
  await page.getByRole("button", { name: "Vérifier" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  const nav = page.getByRole("navigation", { name: "Rubriques de l'administration" });
  await expect(nav.getByRole("link")).toHaveCount(3);
  await expect(nav.getByRole("link", { name: "Artisans" })).toBeVisible();
  // La recherche du haut ne rend que des artisans (« Dossier » est aussi le nom d'une personne).
  await page.goto("/admin/recherche?q=Dossier");
  await expect(page.getByRole("region", { name: "Artisans" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Personnes" })).toHaveCount(0);
  // La fiche d'un dossier : deux onglets, pas d'activité ni de compte.
  await page
    .getByRole("region", { name: "Artisans" })
    .getByRole("link", { name: /DOSSIER EXEMPLE/ })
    .click();
  const tabs = page.getByRole("navigation", { name: "Onglets de la fiche" });
  await expect(tabs.getByRole("link")).toHaveCount(2);
  await expect(page.getByRole("heading", { name: "Décision sur le dossier" })).toBeVisible();
  await page.goto("/admin/conformite");
  await expect(page).toHaveURL(/\/admin\/conformite$/);
  await page.goto("/admin/demandes");
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto("/admin/tickets");
  await expect(page).toHaveURL(/\/admin$/);
});

test("un artisan n'accède pas au back-office", async ({ page }) => {
  await signIn(page, "artisan@example.test");
  await expect(page).toHaveURL(/\/pro\/onboarding/);
  await page.goto("/admin/artisans");
  await expect(page).toHaveURL(/\/pro\/onboarding/);
});
