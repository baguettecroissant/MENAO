// Code promotionnel d'un abonnement (F-15) : actif, et libre ou réservé à ce client.
import type Stripe from "stripe";

/** Identifiant du code chez Stripe ; null s'il n'existe pas, a expiré ou est réservé à un autre. */
export async function promotionCodeId(
  stripe: Stripe,
  code: string,
  customerId: string | null,
): Promise<string | null> {
  const codes = await stripe.promotionCodes.list({ code, active: true, limit: 1 });
  const found = codes.data[0];
  if (!found) return null;
  const reserved = typeof found.customer === "string" ? found.customer : found.customer?.id;
  return reserved && reserved !== customerId ? null : found.id;
}
