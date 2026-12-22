/**
 * Offre de lancement (F-233, ADR 0431) : le tarif en vigueur est réservé aux premiers artisans,
 * face à un prix de référence barré (`plans.prix_reference_ht_centimes`). Nombre de places et
 * places restantes lus en base (`launch_offer()`). Sans offre, aucun prix n'est barré.
 *
 * Le prix de référence s'applique à partir de la deuxième année payante (contrat, article 7.3).
 * TODO(legal) : annonce d'une réduction de prix (prix de référence, durée de l'offre) à faire valider
 * par l'avocat avant l'ouverture des paiements.
 */

export type LaunchOffer = {
  /** Places de l'offre. */
  places: number;
  /** Places encore libres, entre 1 et `places`. */
  remaining: number;
  /** Places déjà prises. */
  taken: number;
};

const whole = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;

/** Offre en cours, ou null : coupée, épuisée ou réponse illisible. */
export function parseLaunchOffer(raw: unknown): LaunchOffer | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const places = whole(r.places);
  const remaining = Math.min(whole(r.restantes), places);
  if (r.active !== true || places === 0 || remaining === 0) return null;
  return { places, remaining, taken: places - remaining };
}

/**
 * Remise d'un prix face au prix de référence : pourcentage arrondi et économie par mois, en
 * centimes. Null sans prix de référence plus élevé.
 */
export function launchSaving(
  priceCents: number,
  referenceCents: number | null | undefined,
): { percent: number; savingCents: number } | null {
  if (!referenceCents || priceCents <= 0 || referenceCents <= priceCents) return null;
  const savingCents = referenceCents - priceCents;
  return { percent: Math.round((savingCents / referenceCents) * 100), savingCents };
}

/** Prix à barrer : le prix de référence, seulement pendant l'offre et s'il est plus élevé. */
export function strikePriceCents(
  priceCents: number,
  referenceCents: number | null | undefined,
  offer: LaunchOffer | null,
): number | null {
  return offer && launchSaving(priceCents, referenceCents) ? (referenceCents ?? null) : null;
}
