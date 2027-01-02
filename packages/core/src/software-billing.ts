/**
 * Abonnement au logiciel seul (F-515, ADR 0674), lu chez Stripe. Fichier autonome (aucun import) :
 * il est aussi importé par les Edge Functions billing-software et stripe-webhook.
 */

/** `metadata.menao_kind` de l'abonnement et de sa session de paiement. */
export const SOFTWARE_SUBSCRIPTION_KIND = "logiciel";

export type SoftwareSubscription = {
  id: string;
  artisanId: string;
  status: string;
  /** Fin du mois payé. */
  periodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  items: { id: string; key: string }[];
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** Lit un objet « subscription » de Stripe ; null si ce n'est pas un abonnement au logiciel. */
export function softwareSubscriptionFromStripe(input: unknown): SoftwareSubscription | null {
  if (!isObj(input) || input.object !== "subscription" || typeof input.id !== "string") return null;
  const metadata = isObj(input.metadata) ? input.metadata : {};
  if (metadata.menao_kind !== SOFTWARE_SUBSCRIPTION_KIND) return null;
  if (typeof metadata.artisan_id !== "string" || typeof input.status !== "string") return null;
  const data = isObj(input.items) && Array.isArray(input.items.data) ? input.items.data : [];
  const items = data.filter(isObj).map((item) => ({
    id: String(item.id ?? ""),
    key:
      isObj(item.price) && typeof item.price.lookup_key === "string" ? item.price.lookup_key : "",
  }));
  const ends = data
    .filter(isObj)
    .map((item) => item.current_period_end)
    .filter((end) => typeof end === "number");
  const cancelAt = typeof input.cancel_at === "number";
  return {
    id: input.id,
    artisanId: metadata.artisan_id,
    status: input.status,
    periodEnd: ends.length > 0 ? new Date(Math.max(...ends) * 1000).toISOString() : null,
    cancelAtPeriodEnd: input.cancel_at_period_end === true || cancelAt,
    items,
  };
}

/** TVA des abonnements de MENAO (STRIPE_TAX_RATE_ID), pour annoncer le montant prélevé. */
const SOFTWARE_VAT_PERCENT = 20;

/** Ce qui est prélevé, toutes taxes comprises, pour un montant hors taxes en centimes. */
export function softwareCentsWithVat(cents: number): number {
  return Math.round((cents * (100 + SOFTWARE_VAT_PERCENT)) / 100);
}

/**
 * Changer une option : ajoutée, elle est payée aussitôt pour les jours qui restent, sauf si ce mois
 * était déjà payé ; retirée, elle n'est plus prélevée et reste ouverte jusqu'à la fin du mois payé.
 */
export function softwareOptionChange(
  subscription: SoftwareSubscription,
  option: { key: string; paidUntil: string | null },
  on: boolean,
  now: Date,
): { kind: "none" } | { kind: "add"; charge: boolean } | { kind: "remove"; itemId: string } {
  const item = subscription.items.find((i) => i.key === option.key);
  if (on) {
    if (item) return { kind: "none" };
    return {
      kind: "add",
      charge: option.paidUntil === null || Date.parse(option.paidUntil) <= now.getTime(),
    };
  }
  return item ? { kind: "remove", itemId: item.id } : { kind: "none" };
}
