import { expect, test } from "@playwright/test";

// Démo de l'espace commercial par lien (F-65, lot 57, ADR 0344) : le lien est activé avec une clé
// connue (clé serveur de l'instance locale de la CI), puis ouvert sans compte : bandeau, données
// fictives, action arrêtée, entraînement d'exemple, démo artisan ; le lien changé ne marche plus.
// Puis la même démo avec un vrai compte de connexion (F-373, ADR 0544).
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const KEY = "0123456789abcdef0123456789abcdef";

async function setDemo(values: { key: string; enabled: boolean }) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/commercial_demo?id=eq.true`, {
    method: "PATCH",
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify(values),
  });
  expect(response.ok).toBe(true);
}

test("démo commerciale : lien secret, données fictives, rien d'envoyé", async ({ page }) => {
  test.setTimeout(90_000);
  await setDemo({ key: KEY, enabled: true });

  await page.goto(`/commercial/demo/${KEY}`);
  await expect(page).toHaveURL(/\/commercial$/);
  await expect(page.getByText("Démo de l'espace conseiller MENAO.")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Voici ce qu'un conseiller MENAO a en main/ }),
  ).toBeVisible();
  // Un inscrit de la semaine (portefeuille d'exemple, ADR 0544).
  await expect(page.getByText("Fenêtres de Cagnes").first()).toBeVisible();

  // La fiche du copilote déjà préparée ; « Appeler » ne lance rien.
  await page.getByRole("link", { name: /Le copilote/ }).click();
  await expect(page.getByRole("heading", { name: "Chauffage des Collines" })).toBeVisible();
  await expect(page.getByText("Des demandes près de chez lui").first()).toBeVisible();
  await page
    .getByRole("button", { name: /^Appeler/ })
    .first()
    .click();
  await page.getByRole("dialog").getByRole("link", { name: "Appeler" }).click();
  await expect(page.getByRole("status").getByText("C'est une démo")).toBeVisible();
  await expect(page).toHaveURL(/\/commercial\/prospects\//);

  // Entraînement : l'échange d'exemple et sa note, sans simulateur.
  await page.goto("/commercial/guide/entrainement");
  await expect(page.getByRole("region", { name: "La note du coach" })).toContainText("16");
  await expect(page.getByText("Jeudi 8 h, ça marche.")).toBeVisible();

  // Résultats fictifs, puis la démo de l'espace artisan.
  await page.goto("/commercial/gains");
  // Gains centrés sur l'argent (lot 106, ADR 0453) : le mois en grand.
  await expect(page.getByRole("heading", { name: "Gains", exact: true })).toBeVisible();
  // Gains du mois et primes à venir (ADR 0397) : les montants suivent la date du jour (ADR 0544).
  await expect(
    page
      .getByText(/jusqu'à \d[\d\s]*\s€/)
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
  await page.getByRole("link", { name: /Voir aussi l'espace artisan/ }).click();
  await expect(page).toHaveURL(/\/pro\/decouvrir/);
  // L'entreprise fictive de l'inscription de démonstration, pas la conseillère.
  await expect(page.getByRole("heading", { name: /Bonjour Marc/ })).toBeVisible();

  // Lien changé : la démo se ferme, l'ancien lien explique pourquoi.
  await setDemo({ key: "fedcba9876543210fedcba9876543210", enabled: true });
  await page.goto("/commercial");
  await expect(page).toHaveURL(/\/connexion/);
  await page.goto(`/commercial/demo/${KEY}`);
  await expect(page.getByRole("heading", { name: "Ce lien de démo ne marche plus" })).toBeVisible();
  await setDemo({ key: KEY, enabled: false });

  // L'entrée réservée à l'équipe (ADR 0428) ne s'ouvre pas sans compte de l'équipe.
  await page.goto("/commercial/demo/equipe");
  await expect(page.getByRole("heading", { name: "Ce lien de démo ne marche plus" })).toBeVisible();
});

const DEMO_EMAIL = "demo-conseiller@example.test";
const DEMO_PASSWORD = "menao-local-dev-only";

/** Compte de démonstration, posé comme le fait l'Edge Function commercial-demo-account. */
async function createDemoAccount() {
  const headers = {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    "Content-Type": "application/json",
  };
  const created = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers,
    body: JSON.stringify({ email: DEMO_EMAIL, password: DEMO_PASSWORD, email_confirm: true }),
  });
  // Déjà créé par un essai précédent (nouvelle tentative) : il sert tel quel.
  if (created.status === 422) return;
  expect(created.ok).toBe(true);
  const { id } = (await created.json()) as { id: string };
  const marked = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${id}`, {
    method: "PUT",
    headers,
    body: JSON.stringify({ app_metadata: { role: "commercial", commercial_demo: true } }),
  });
  expect(marked.ok).toBe(true);
}

test("compte de démonstration : un vrai compte, l'espace de Sarah, rien à lui à modifier", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await createDemoAccount();

  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(DEMO_EMAIL);
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Me connecter" }).click();

  // Dossier complet : la connexion mène droit à « Aujourd'hui », remplie, avec le bandeau.
  await expect(page).toHaveURL(/\/commercial\/journee$/);
  await expect(page.getByText("Démo de l'espace conseiller MENAO.")).toBeVisible();
  await expect(page.getByText("Chauffage des Collines").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Quitter la démo" })).toHaveCount(0);

  // Le compte est partagé pendant la formation : ses réglages restent fermés.
  await page.goto("/compte");
  await expect(page).toHaveURL(/\/commercial\/journee$/);
  await page.goto("/nouveau-mot-de-passe");
  await expect(page).toHaveURL(/\/commercial\/journee$/);

  // Il ouvre aussi l'inscription de démonstration (ADR 0522).
  await page.goto("/pro/onboarding/demonstration");
  await expect(page).toHaveURL(/\/pro\/onboarding$/);

  // Et il se déconnecte, contrairement à la démo par lien.
  await page.goto("/commercial/journee");
  await page.getByRole("button", { name: "Mon compte" }).filter({ visible: true }).first().click();
  await page.getByRole("button", { name: "Me déconnecter" }).click();
  await expect(page).toHaveURL(/\/$/);
});
