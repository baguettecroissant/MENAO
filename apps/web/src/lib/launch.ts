import {
  PAYMENTS_OPEN,
  firstPaymentDayAfter,
  openingDay,
  openingLabel,
  parisMidnight,
  parseRequestsOpening,
  type RequestsOpening,
} from "@menao/core";
import { unstable_cache } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * Ouverture progressive (F-188, ADR 0387) : paiements ouverts depuis le 22 décembre 2026. Les tests
 * de bout en bout ouvrent aussi les demandes (NEXT_PUBLIC_MENAO_FULL_ACCESS=true, CI uniquement).
 */
const fullAccess = process.env.NEXT_PUBLIC_MENAO_FULL_ACCESS === "true";

export const paymentsOpen = PAYMENTS_OPEN || fullAccess;

/** Étiquette du cache de la date d'ouverture, vidé quand l'équipe la change. */
export const REQUESTS_OPENING_TAG = "requests-opening";

const readOpening = unstable_cache(
  async () => {
    const { data, error } = await createPublicClient().rpc("requests_opening");
    // Une panne n'est pas une réponse : la date déjà en cache reste (F-417, ADR 0586).
    if (error) throw new Error("requests_opening");
    return data ?? null;
  },
  ["requests-opening"],
  { revalidate: 300, tags: [REQUESTS_OPENING_TAG] },
);

/**
 * Demandes de devis (lot 117, F-309, ADR 0501) : une seule date, réglée par l'équipe et vérifiée
 * par la base ; lue sans session et gardée 5 minutes. L'état « ouvert » se recalcule à chaque
 * lecture depuis la date. Les tests de bout en bout ouvrent les demandes par leurs données.
 */
export async function getRequestsOpening(): Promise<RequestsOpening> {
  const opening = parseRequestsOpening(await readOpening().catch(() => null));
  return {
    ...opening,
    open: opening.open || fullAccess || Date.now() >= Date.parse(opening.opensAt),
  };
}

/** Début de la gratuité et premier paiement, au plus tôt, en toutes lettres. */
export type FreeMonthsCalendar = { opening: string; firstPayment: string };

/**
 * Avant l'ouverture aux particuliers, les 2 mois gratuits ne commencent pas (F-336, ADR 0519) : ces
 * dates sont donc les premières possibles. Null une fois MENAO ouvert.
 */
export async function getFreeMonthsCalendar(): Promise<FreeMonthsCalendar | null> {
  const { opensAt } = await getRequestsOpening();
  if (Date.parse(opensAt) <= Date.now()) return null;
  const firstPayment = parisMidnight(firstPaymentDayAfter(openingDay(opensAt))).toISOString();
  return { opening: openingLabel(opensAt), firstPayment: openingLabel(firstPayment) };
}
