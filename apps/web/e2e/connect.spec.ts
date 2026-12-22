import { type APIRequestContext, expect, test } from "./test";
import { signedStripeEvent } from "./stripe";

// Seed : paiement@example.test (validé, en essai, compte Connect acct_seed_paiement inactif).
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const CONNECT_SECRET = process.env.STRIPE_CONNECT_WEBHOOK_SECRET ?? "whsec_menao_connect_ci";
const longDayFormat = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeZone: "Europe/Paris",
});
/** « 1er janvier 2027 », comme sur le site (Intl n'écrit pas l'ordinal, ADR 0454). */
const longDay = (date: Date) => longDayFormat.format(date).replace(/^1 /, "1er ");

/** Webhook Connect « account.updated » signé, pour le compte du seed. */
async function accountUpdated(
  request: APIRequestContext,
  name: string,
  account: Record<string, unknown>,
) {
  const now = Math.floor(Date.now() / 1000);
  const event = {
    id: `evt_connect_${name}_${now}`,
    object: "event",
    type: "account.updated",
    api_version: "2026-09-30.endive",
    created: now,
    livemode: false,
    account: "acct_seed_paiement",
    data: { object: { id: "acct_seed_paiement", object: "account", metadata: {}, ...account } },
  };
  const signed = signedStripeEvent(event, CONNECT_SECRET);
  const res = await request.post(`${SUPABASE_URL}/functions/v1/stripe-webhook`, {
    data: signed.payload,
    headers: { "Stripe-Signature": signed.header, "Content-Type": "application/json" },
  });
  expect(res.status()).toBe(200);
}

test("paiements Stripe Connect : configuration, compte actif, artisan visible", async ({
  page,
  request,
}) => {
  test.setTimeout(90_000);
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill("paiement@example.test");
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill("menao-local-dev-only");
  await page.getByRole("button", { name: "Me connecter" }).click();
  await expect(page).toHaveURL(/\/pro\/tableau-de-bord$/);
  await expect(
    page.getByText("Votre profil n'est pas encore visible des particuliers"),
  ).toBeVisible();
  // Grand rangement (F-332, ADR 0515) : « Mon dossier » n'existe plus pour un artisan validé,
  // l'état de visibilité reste dans le menu latéral (ADR 0035), les réglages dans « Mon entreprise ».
  await page.goto("/pro/onboarding");
  await expect(page).toHaveURL(/\/pro\/entreprise$/);
  const main = page.getByRole("main");
  await expect(page.getByText("un compte de paiement actif").first()).toBeVisible();
  await expect(page.getByText("un abonnement actif")).toHaveCount(0);
  await expect(main.getByRole("link", { name: /^Paiement en ligne/ })).toHaveAttribute(
    "href",
    "/pro/entreprise/paiements",
  );

  // Reprise de la configuration : formulaire Stripe intégré (ADR 0215), page ouverte par un lien
  // simple, avec ses propres en-têtes (Stripe dans la CSP, fenêtre de connexion Stripe possible).
  await page.goto("/pro/entreprise/paiements");
  await expect(page.getByText("ne touche jamais l'argent de vos chantiers")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Reprendre la configuration Stripe" }),
  ).toHaveAttribute("href", "/pro/entreprise/paiements/stripe");
  const external: string[] = [];
  await page.route(
    (url) => url.hostname !== "localhost",
    (route) => {
      external.push(route.request().url());
      return route.fulfill({ contentType: "text/html", body: "<h1>Stripe (simulé)</h1>" });
    },
  );
  const embedded = await page.goto("/pro/entreprise/paiements/stripe");
  expect(embedded?.headers()["cross-origin-opener-policy"]).toBe("unsafe-none");
  expect(embedded?.headers()["content-security-policy"]).toContain("https://connect-js.stripe.com");
  // Secours : le site de Stripe (simulé). Sans clé publique en CI, le formulaire intégré ne se
  // charge pas et le bouton de secours devient le bouton principal.
  await page.getByRole("button", { name: "Continuer sur le site de Stripe" }).click();
  await expect
    .poll(() => external.some((u) => /(^|\.)stripe\.(com|me)$/.test(new URL(u).hostname)))
    .toBe(true);
  await page.unrouteAll();

  // Stripe attend encore des informations : rubriques lisibles et date limite (F-14).
  const deadline = Math.floor(Date.now() / 1000) + 10 * 86_400;
  await accountUpdated(request, "a_completer", {
    charges_enabled: false,
    payouts_enabled: false,
    details_submitted: true,
    requirements: {
      currently_due: ["external_account", "individual.verification.document"],
      past_due: [],
      pending_verification: [],
      disabled_reason: "requirements.past_due",
      current_deadline: deadline,
    },
  });
  await page.goto("/pro/entreprise/paiements");
  await expect(
    main.getByText("Stripe attend encore quelques informations pour activer vos paiements :"),
  ).toBeVisible();
  await expect(
    main.getByText("Coordonnées bancaires (IBAN) pour recevoir vos paiements"),
  ).toBeVisible();
  await expect(main.getByText("Pièce d'identité du représentant légal")).toBeVisible();
  await expect(
    main.getByText(`À fournir avant le ${longDay(new Date(deadline * 1000))}.`),
  ).toBeVisible();
  await expect(
    main.getByRole("link", { name: "Compléter mes informations sur Stripe" }),
  ).toHaveAttribute("href", "/pro/entreprise/paiements/stripe");

  // Informations transmises : Stripe les vérifie, rien à faire en attendant.
  await accountUpdated(request, "verification", {
    charges_enabled: false,
    payouts_enabled: false,
    details_submitted: true,
    requirements: {
      currently_due: [],
      past_due: [],
      pending_verification: ["individual.verification.document"],
      disabled_reason: "requirements.pending_verification",
    },
  });
  await page.goto("/pro/entreprise/paiements");
  await expect(
    main.getByText("Stripe vérifie les informations transmises.", { exact: false }),
  ).toBeVisible();
  await expect(main.getByText("Pièce d'identité du représentant légal")).toBeVisible();
  await expect(main.getByRole("link", { name: "Actualiser l'état de mon compte" })).toHaveAttribute(
    "href",
    "/pro/entreprise/paiements?retour=1",
  );
  await expect(main.getByRole("button", { name: /Stripe/ })).toHaveCount(0);

  // Stripe signale le compte actif (webhook Connect signé)
  await accountUpdated(request, "actif", {
    charges_enabled: true,
    payouts_enabled: true,
    details_submitted: true,
  });

  await page.goto("/pro/entreprise/paiements");
  await expect(page.getByText("Votre compte de paiement est actif")).toBeVisible();
  await expect(main.getByText("Stripe attend encore", { exact: false })).toHaveCount(0);
  // « Votre argent » (ADR 0152) : solde et virements lus chez Stripe (stripe-mock en CI).
  const money = main.getByRole("region", { name: "Votre argent" });
  await expect(money.getByText("Disponible", { exact: true })).toBeVisible();
  await expect(money.getByText("Encaissé via MENAO ce mois-ci")).toBeVisible();
  await expect(
    money.getByText("Les chiffres de Stripe sont momentanément indisponibles"),
  ).toHaveCount(0);
  await page.goto("/pro/entreprise");
  await expect(page.getByText("un compte de paiement actif")).toHaveCount(0);
});
