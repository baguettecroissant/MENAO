// Abonnement artisan créé par MENAO une fois l'IBAN ou la carte enregistré (F-336, ADR 0519). Le
// formulaire de Stripe (session « setup ») ne fait qu'enregistrer le moyen de paiement : la formule,
// l'essai et le code promotionnel sont repris ici des métadonnées posées par billing-checkout.
// Appelé par stripe-webhook ; rejouable sans créer un second abonnement.
import type Stripe from "stripe";
import { TERM_TEXT_VERSION } from "../../../packages/core/src/subscription-term.ts";
import { softwareSubscriptionFromStripe } from "../../../packages/core/src/software-billing.ts";
import { env } from "./env.ts";
import { endSoftwareSubscription } from "./software-subscription.ts";

export const SUBSCRIPTION_SETUP_KIND = "abonnement";

/**
 * Fin d'essai provisoire, avant la mise en ligne : billing-go-live la ramène à 2 mois après la mise
 * en ligne. Assez longue pour qu'aucun prélèvement n'ait lieu pendant la vérification du dossier.
 */
const PROVISIONAL_TRIAL_DAYS = 365;

/** Abonnement déjà ouvert de ce client : jamais deux à la fois. */
const OPEN = new Set(["trialing", "active", "past_due", "unpaid", "incomplete", "paused"]);

const idOf = (v: string | { id: string } | null | undefined) =>
  typeof v === "string" ? v : (v?.id ?? null);

/** Crée l'abonnement d'une session terminée, ou rend celui qui existe déjà ; null si non concernée. */
export async function subscriptionFromSetup(
  stripe: Stripe,
  session: Stripe.Checkout.Session,
): Promise<Stripe.Subscription | null> {
  const meta = session.metadata ?? {};
  if (session.mode !== "setup" || meta.menao_kind !== SUBSCRIPTION_SETUP_KIND) return null;
  const customer = idOf(session.customer);
  const setupIntentId = idOf(session.setup_intent);
  if (!customer || !setupIntentId || !meta.price_id || !meta.artisan_id) {
    throw new Error("session d'abonnement incomplète");
  }

  const existing = await stripe.subscriptions.list({ customer, status: "all", limit: 20 });
  const open = existing.data.find(
    (s) => OPEN.has(s.status) && softwareSubscriptionFromStripe(s) === null,
  );
  if (open) {
    await endSoftwareSubscription(stripe, customer);
    return open;
  }

  const setupIntent = await stripe.setupIntents.retrieve(setupIntentId);
  const paymentMethod = idOf(setupIntent.payment_method);
  if (!paymentMethod) throw new Error("moyen de paiement absent de la session");

  // Moyen de paiement par défaut du client aussi : recharges et espace de facturation.
  await stripe.customers.update(customer, {
    invoice_settings: { default_payment_method: paymentMethod },
  });
  const taxRate = env("STRIPE_TAX_RATE_ID");
  const created = await stripe.subscriptions.create(
    {
      customer,
      items: [{ price: meta.price_id, quantity: 1 }],
      default_payment_method: paymentMethod,
      trial_period_days: PROVISIONAL_TRIAL_DAYS,
      off_session: true,
      metadata: {
        artisan_id: meta.artisan_id,
        periodicite: meta.periodicite ?? "mensuel",
        engagement_version: meta.engagement_version ?? TERM_TEXT_VERSION,
      },
      ...(taxRate ? { default_tax_rates: [taxRate] } : {}),
      ...(meta.promotion_code ? { discounts: [{ promotion_code: meta.promotion_code }] } : {}),
    },
    { idempotencyKey: `menao-abonnement-${session.id}` },
  );
  // Il n'avait que le logiciel (F-515) : sa nouvelle formule le remplace.
  await endSoftwareSubscription(stripe, customer);
  return created;
}
