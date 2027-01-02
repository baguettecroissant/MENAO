// Abonnement au logiciel seul (F-515, ADR 0674) : Stripe fait foi, la base n'en garde que la copie.
// Appelé par billing-software (retour de paiement, options) et stripe-webhook (renouvellements,
// impayés, arrêts) ; l'état est toujours relu chez Stripe, l'ordre des événements ne compte pas.
import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import {
  softwareSubscriptionFromStripe,
  type SoftwareSubscription,
} from "../../../packages/core/src/software-billing.ts";

/** Recopie l'abonnement dans la base ; null si ce n'est pas un abonnement au logiciel. */
export async function syncSoftwareSubscription(
  admin: SupabaseClient,
  stripe: Stripe,
  subscriptionId: string,
): Promise<SoftwareSubscription | null> {
  const subscription = softwareSubscriptionFromStripe(
    await stripe.subscriptions.retrieve(subscriptionId),
  );
  if (!subscription) return null;
  const { error } = await admin.rpc("save_software_subscription", {
    p_artisan_id: subscription.artisanId,
    p_subscription_id: subscription.id,
    p_status: subscription.status,
    p_period_end: subscription.periodEnd,
    p_cancel_at_period_end: subscription.cancelAtPeriodEnd,
    p_option_keys: subscription.items.map((item) => item.key),
  });
  if (error) throw error;
  return subscription;
}

const ENDED = new Set(["canceled", "incomplete_expired"]);

/** Abonnement au logiciel encore ouvert de ce client. */
export async function openSoftwareSubscription(
  stripe: Stripe,
  customer: string,
): Promise<SoftwareSubscription | null> {
  const list = await stripe.subscriptions.list({ customer, status: "all", limit: 20 });
  return (
    list.data.map(softwareSubscriptionFromStripe).find((s) => s !== null && !ENDED.has(s.status)) ??
    null
  );
}

/**
 * Il prend une formule avec chantiers : le logiciel s'arrête aussitôt, les jours déjà payés sont
 * déduits de ses prochaines factures.
 */
export async function endSoftwareSubscription(stripe: Stripe, customer: string): Promise<void> {
  const open = await openSoftwareSubscription(stripe, customer);
  if (open) await stripe.subscriptions.cancel(open.id, { prorate: true, invoice_now: true });
}
