import { expect, test, type Page } from "./test";
import { signedStripeEvent } from "./stripe";

// Stripe est remplacé par stripe-mock en CI ; les webhooks sont simulés et signés ici.
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET ?? "whsec_menao_ci";
const ARTISAN_ID = "b0000000-0000-4000-8000-000000000009"; // seed : abonnement@example.test

async function signIn(page: Page, email: string) {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByRole("button", { name: "Continuer", exact: true }).click();
  await page.getByLabel("Mot de passe").fill("menao-local-dev-only");
  await page.getByRole("button", { name: "Me connecter" }).click();
  // Artisan validé : tableau de bord ; dossier en cours : inscription.
  await expect(page).toHaveURL(/\/pro\/(tableau-de-bord|onboarding)/);
}

test("abonnement : Checkout, webhook signé et idempotent, portail", async ({ page, request }) => {
  test.setTimeout(120_000);
  await signIn(page, "abonnement@example.test");
  await page.goto("/pro/entreprise/formule");

  // Formule et paiement (ADR 0383, ADR 0519) : gratuité, formule, prélèvement ou carte.
  await expect(page.getByRole("heading", { name: "2 mois gratuits. 0 € prélevé." })).toBeVisible();
  await expect(page.getByRole("radio", { name: /Prélèvement bancaire/ })).toBeChecked();
  const base = page.getByRole("radio", { name: /^Base/ });
  await expect(page.getByText("150 € / mois")).toBeVisible();
  await expect(page.getByText("Jusqu'à 15 demandes de chantier par mois")).toBeVisible();
  // Premium mise en avant (encadré vert, badge), cochée par défaut (ADR 0200).
  await expect(page.getByRole("radio", { name: /Premium/ })).toBeChecked();
  await expect(page.getByText("Meilleur rapport qualité-prix")).toBeVisible();
  await expect(page.getByText("2 mois, dès la mise en ligne de votre fiche")).toBeVisible();
  await base.check();
  await expect(page.getByText("150 € HT par mois pendant 12 mois")).toBeVisible();
  // Prix de la deuxième année sur chaque formule (contrat, article 7.3).
  await expect(page.getByText("même prix la 2e année")).toBeVisible();
  await expect(page.getByText("puis 500 € / mois dès la 2e année")).toBeVisible();

  // Ultimate payé d'avance dépasse 10 000 € en une fois : la carte seulement.
  await page.getByRole("radio", { name: /Ultimate/ }).check();
  await page.getByText("D'avance, 1 mois offert").click();
  await expect(page.getByRole("radio", { name: /Prélèvement bancaire/ })).toBeDisabled();
  await expect(page.getByRole("radio", { name: /Carte bancaire/ })).toBeChecked();
  await page.getByText("Payer chaque mois").click();
  await base.check();

  // Le formulaire de Stripe s'ouvre dans MENAO (stripe-mock n'en fournit pas de vrai).
  await page.route("https://js.stripe.com/**", (route) =>
    route.fulfill({ contentType: "text/javascript", body: "" }),
  );
  await page.getByRole("button", { name: "Continuer vers mon contrat" }).click();

  // Contrat (F-337, ADR 0520) : l'essentiel, le texte rempli, puis les deux cases, jamais cochées.
  await expect(page).toHaveURL(/\/pro\/entreprise\/formule\/contrat$/);
  await expect(page.getByRole("heading", { name: "L'essentiel de votre contrat" })).toBeVisible();
  const contract = page.getByRole("region", { name: "Contrat d'abonnement fictif" }).last();
  await expect(contract.getByText("BASE", { exact: true })).toBeVisible();
  await expect(contract.getByText(/\[\[/)).toHaveCount(0);
  const engagement = page.getByRole("checkbox", {
    name: /Je m'engage pour 12 mois sur la formule/,
  });
  const accept = page.getByRole("checkbox", { name: /J'ai lu et j'accepte le contrat/ });
  await expect(engagement).not.toBeChecked();
  await expect(accept).not.toBeChecked();
  await engagement.check();
  await accept.check();
  const preview = await page.request.get("/pro/contrat");
  expect(preview.headers()["content-type"]).toContain("application/pdf");
  await page.getByRole("button", { name: "Signer mon contrat" }).click();
  // Signature chez le prestataire (simulé), puis retour dans MENAO.
  await page.getByRole("button", { name: "Signer le document" }).click();
  await expect(page).toHaveURL(/\/pro\/entreprise\/formule\/contrat\?signature=terminee/);
  await expect(page.getByRole("heading", { name: "C'est signé." })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("button", { name: "Continuer vers mon IBAN" }).click();
  await expect(page).toHaveURL(/\/pro\/entreprise\/formule\/reglement\?session=cs_/);
  await expect(page.getByRole("heading", { name: "Vos coordonnées bancaires" })).toBeVisible();

  // Stripe confirme l'abonnement en essai : webhook signé
  const now = Math.floor(Date.now() / 1000);
  const trialEnd = now + 60 * 86_400;
  const event = {
    id: `evt_e2e_${now}`,
    object: "event",
    type: "customer.subscription.created",
    api_version: "2026-09-30.endive",
    created: now,
    livemode: false,
    data: {
      object: {
        id: `sub_e2e_${now}`,
        object: "subscription",
        customer: "cus_e2e",
        status: "trialing",
        cancel_at_period_end: false,
        trial_end: trialEnd,
        metadata: { artisan_id: ARTISAN_ID, engagement_version: "2026-11-20" },
        items: {
          object: "list",
          data: [
            {
              current_period_end: trialEnd,
              price: { id: "price_e2e", lookup_key: "menao_base_mensuel" },
            },
          ],
        },
      },
    },
  };
  const url = `${SUPABASE_URL}/functions/v1/stripe-webhook`;
  const signed = signedStripeEvent(event, WEBHOOK_SECRET);
  const first = await request.post(url, {
    data: signed.payload,
    headers: { "Stripe-Signature": signed.header, "Content-Type": "application/json" },
  });
  expect(first.status()).toBe(200);
  expect(await first.json()).toEqual({ received: true });

  const again = signedStripeEvent(event, WEBHOOK_SECRET);
  const duplicate = await request.post(url, {
    data: again.payload,
    headers: { "Stripe-Signature": again.header, "Content-Type": "application/json" },
  });
  expect(await duplicate.json()).toEqual({ received: true, duplicate: true });

  const forged = signedStripeEvent({ ...event, id: `evt_forge_${now}` }, "whsec_mauvais_secret");
  const rejected = await request.post(url, {
    data: forged.payload,
    headers: { "Stripe-Signature": forged.header, "Content-Type": "application/json" },
  });
  expect(rejected.status()).toBe(400);

  // L'artisan voit son abonnement et ouvre le portail
  await page.goto("/pro/entreprise/formule");
  await expect(page.getByRole("heading", { name: "Votre abonnement : Base" })).toBeVisible();
  // Engagé, fiche pas encore en ligne : l'essai attend le lancement, puis la mise en ligne (ADR 0519).
  await expect(page.getByRole("status")).toContainText("il démarre au lancement de MENAO");
  await expect(page.getByText("12 mois à partir du premier paiement")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Mon contrat, signé le / })).toBeVisible();

  // Passage au prix annuel (portail ou nouvel abonnement) : périodicité enregistrée par le webhook.
  const yearly = {
    ...event,
    id: `evt_e2e_annuel_${now}`,
    type: "customer.subscription.updated",
    data: {
      object: {
        ...event.data.object,
        items: {
          object: "list",
          data: [
            {
              current_period_end: trialEnd,
              price: {
                id: "price_e2e_annuel",
                lookup_key: "menao_base_annuel",
                recurring: { interval: "year" },
              },
            },
          ],
        },
      },
    },
  };
  const yearlySigned = signedStripeEvent(yearly, WEBHOOK_SECRET);
  const yearlyResponse = await request.post(url, {
    data: yearlySigned.payload,
    headers: { "Stripe-Signature": yearlySigned.header, "Content-Type": "application/json" },
  });
  expect(yearlyResponse.status()).toBe(200);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Votre abonnement : Base" })).toBeVisible();
  await expect(page.getByText(/^À l'année · /)).toBeVisible();
  // Grand rangement (F-332, ADR 0515) : « Ma formule » s'ouvre depuis « Mon entreprise ».
  await page.goto("/pro/entreprise");
  await expect(
    page
      .getByRole("region", { name: "Formule et équipe" })
      .getByRole("link", { name: /^Formule Base/ }),
  ).toHaveAttribute("href", "/pro/entreprise/formule");
  await page.goto("/pro/entreprise/formule");

  // URL du portail fournie par Stripe (stripe-mock en CI) : toute navigation externe est simulée.
  const external: string[] = [];
  await page.route(
    (url) => url.hostname !== "localhost",
    (route) => {
      external.push(route.request().url());
      return route.fulfill({ contentType: "text/html", body: "<h1>Portail Stripe (simulé)</h1>" });
    },
  );
  await page.getByRole("button", { name: "Moyen de paiement et factures" }).click();
  await expect
    // Vrai Stripe : billing.stripe.com ; stripe-mock : *.stripe.me.
    .poll(() => external.some((u) => /(^|\.)stripe\.(com|me)$/.test(new URL(u).hostname)))
    .toBe(true);
  await page.unrouteAll({ behavior: "ignoreErrors" });

  // Arrêt dans MENAO (ADR 0383) : fiche pas encore en ligne, renoncer ne coûte rien.
  await page.goto("/pro/entreprise/formule");
  await page.getByRole("link", { name: "Arrêter mon abonnement" }).click();
  await expect(page.getByText("Vous êtes en essai gratuit")).toBeVisible();
  await expect(page.getByText("retirée tout de suite")).toBeVisible();
  await page.getByText("Trop cher").click();
  await page.getByRole("button", { name: "Renoncer sans frais" }).click();
  await expect(page.getByText("Votre demande d'arrêt est enregistrée.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Arrêter mon abonnement" })).toHaveCount(0);
});

test("avant la validation, la formule se choisit et se paie déjà (ADR 0370)", async ({ page }) => {
  await signIn(page, "artisan@example.test");
  await page.goto("/pro/onboarding/formule");
  await expect(page.getByText("2 mois gratuits. 0 € prélevé.")).toBeVisible();
  // Paiement proposé sans attendre la validation ; l'ancien choix sans paiement a disparu.
  await expect(page.getByRole("button", { name: "Continuer vers mon contrat" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Choisir la formule/ })).toHaveCount(0);
});
