import { expect, test, type Page } from "@playwright/test";
import { setArtisanPlan } from "./plan";

// Secrétaire au téléphone (F-423 à F-425, ADR 0591 à 0593), chez la carreleuse du seed passée en
// Premium. Aucun vrai appel : les fonctions que le serveur vocal appelle écrivent en base (clé
// serveur de l'instance locale), puis l'artisane part de ses appels.
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const ARTISAN = "b0000000-0000-4000-8000-000000000017";
const HEADERS = {
  apikey: SERVICE_KEY,
  Authorization: `Bearer ${SERVICE_KEY}`,
  "Content-Type": "application/json",
};

async function rpc(name: string, args: Record<string, unknown>) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: HEADERS,
    body: JSON.stringify(args),
  });
  expect(response.ok, `${name} : ${await response.text()}`).toBe(true);
}

/** Appels et réglages de l'essai, pour repartir d'une page vide à chaque tentative. */
async function reset() {
  for (const table of [
    "secretary_messages",
    "secretary_calls",
    "secretary_settings",
    "artisan_hours",
  ]) {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}?artisan_id=eq.${ARTISAN}`, {
      method: "DELETE",
      headers: HEADERS,
    });
    expect(response.ok, table).toBe(true);
  }
}

async function signIn(page: Page) {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill("carreleur-nice@example.test");
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill("menao-local-dev-only");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL(/\/pro\/tableau-de-bord$/);
}

test.describe("secrétaire au téléphone", () => {
  test.beforeEach(async () => {
    await reset();
    await setArtisanPlan(ARTISAN, "premium");
  });
  test.afterEach(async () => {
    await reset();
    await setArtisanPlan(ARTISAN, "base");
  });

  test("d'un appel au devis et au rendez-vous, puis les réglages", async ({ page }, { retry }) => {
    test.setTimeout(150_000);
    // Un numéro par tentative : la cliente de la première est déjà au carnet.
    const phone = `+3363998011${retry}`;
    const said = `06 39 98 01 1${retry}`;
    // Deux essais du même numéro pendant la pause : une seule ligne « à rappeler ».
    for (const n of [1, 2]) {
      await rpc("voice_secretary_missed", {
        p_artisan_id: ARTISAN,
        p_call_id: `e2e-manque-${n}`,
        p_caller: "+33639980102",
        p_status: "pause",
      });
    }
    await rpc("voice_secretary_record", {
      p_artisan_id: ARTISAN,
      p_call_id: "e2e-message",
      p_kind: "message",
      p_caller_name: "Rose Exemple",
      p_caller_phone: phone,
      p_caller_phone_captured: true,
      p_channel: "telephone",
      p_city: "Antibes",
      p_reason: "Refaire la faïence de la douche",
    });
    await signIn(page);
    await page.goto("/pro/secretaire");

    // Mise en route : les horaires courants se posent d'un toucher.
    await expect(
      page.getByRole("heading", { name: /étapes et Manon répond pour vous/ }),
    ).toBeVisible();
    await page.getByRole("button", { name: /^Du lundi au vendredi/ }).click();
    await expect(page.getByRole("heading", { name: /^Deux étapes/ })).toBeVisible();

    // Appel non pris : la raison et le nombre d'essais.
    await expect(page.getByText("A essayé 2 fois.", { exact: false }).first()).toBeVisible();

    // Fiche du message : le devis part de ce que la cliente a dit, sans rien retaper.
    await page.getByRole("button", { name: "Ouvrir l'appel de Rose Exemple" }).click();
    const detail = page.getByRole("complementary", { name: "Détail de l'appel" });
    await expect(detail.getByText(said)).toBeVisible();
    await detail.getByRole("button", { name: "Poser un rendez-vous" }).click();
    const drawer = page.getByRole("dialog");
    await drawer
      .getByRole("button", { name: /à \d+\s?h/ })
      .first()
      .click();
    await drawer.getByRole("button", { name: "Poser le rendez-vous" }).click();
    // L'appel est traité et quitte la liste : la confirmation reste ouverte.
    await expect(page.getByLabel("Ouvrir l'appel de Rose Exemple")).toHaveCount(0);
    await expect(drawer.getByText("C'est dans votre agenda")).toBeVisible();
    await expect(drawer.getByRole("link", { name: "Confirmer par SMS" })).toHaveAttribute(
      "href",
      new RegExp(`^sms:\\${phone}`),
    );
    await drawer.getByRole("button", { name: "Fermer" }).first().click();

    // Rendez-vous posé : l'appel est traité ; on le retrouve dans « Tous » pour créer le devis.
    await page.getByRole("link", { name: "Tous", exact: true }).click();
    await page.getByRole("button", { name: "Ouvrir l'appel de Rose Exemple" }).click();
    await detail.getByRole("button", { name: "Créer le devis" }).click();
    await expect(drawer.getByLabel("Prénom")).toHaveValue("Rose");
    await expect(drawer.getByLabel("Téléphone")).toHaveValue(said);
    await drawer.getByRole("button", { name: "Enregistrer le client" }).click();
    await expect(drawer.getByLabel("Titre du chantier")).toHaveValue(
      "Refaire la faïence de la douche",
    );
    await drawer.getByRole("button", { name: "Créer le devis" }).click();
    await expect(page).toHaveURL(/\/pro\/chantiers\/[0-9a-f-]+\/devis/);

    // Le client rappelle pour annuler (F-425) : une trace à lire, et le créneau se libère.
    await rpc("voice_secretary_cancel", {
      p_artisan_id: ARTISAN,
      p_call_id: "e2e-annule",
      p_caller: phone,
    });
    await page.goto("/pro/secretaire");
    await expect(page.getByText(/A annulé son rendez-vous du/).first()).toBeVisible();

    // Réglages : rien à enregistrer à la main, tout se retrouve après un rechargement.
    // Une ligne par réglage (F-454, ADR 0616) : chacune s'ouvre d'un toucher.
    await page.goto("/pro/secretaire?vue=reglages");
    const row = (text: string) => page.locator("summary").filter({ hasText: text });
    await row("doit savoir").click();
    await page.getByRole("button", { name: "Ne donnez aucun prix au téléphone." }).click();
    await row("Vos rendez-vous").click();
    await page.getByText("1 h 30", { exact: true }).click();
    await expect(page.getByText("Enregistré", { exact: true })).toBeVisible();
    await page.reload();
    await row("doit savoir").click();
    await row("Vos rendez-vous").click();
    await expect(page.getByLabel("Vos consignes, en entier")).toHaveValue(
      "Ne donnez aucun prix au téléphone.",
    );
    await expect(page.getByRole("radio", { name: "1 h 30" })).toBeChecked();

    // Une seule personne (F-459, ADR 0623) : la page change de nom avec elle, puis Manon revient.
    for (const [name, next] of [
      ["Baptiste", "Manon"],
      ["Manon", "Baptiste"],
    ] as const) {
      await page.goto("/pro/secretaire?vue=reglages");
      await row("Votre assistant").click();
      await page.getByRole("radio", { name: new RegExp(`^${name},`) }).check({ force: true });
      await expect(page.getByText("Enregistré", { exact: true })).toBeVisible();
      await page.goto("/pro/secretaire");
      await expect(page.getByRole("heading", { name: "Appels", level: 1 })).toBeVisible();
      await expect(page.getByText(new RegExp(`^${name} `)).first()).toBeVisible();
      await expect(page.getByText(new RegExp(`^${next} `))).toHaveCount(0);
    }
  });
});
