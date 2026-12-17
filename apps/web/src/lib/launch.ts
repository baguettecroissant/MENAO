import { PAYMENTS_OPEN, parseRequestsOpening, type RequestsOpening } from "@menao/core";
import { unstable_cache } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * Ouverture progressive (F-188, ADR 0387) : paiements fermés jusqu'au lancement. Les tests de bout
 * en bout les rouvrent (NEXT_PUBLIC_MENAO_FULL_ACCESS=true au build, CI uniquement).
 */
const fullAccess = process.env.NEXT_PUBLIC_MENAO_FULL_ACCESS === "true";

export const paymentsOpen = PAYMENTS_OPEN || fullAccess;

/** Étiquette du cache de la date d'ouverture, vidé quand l'équipe la change. */
export const REQUESTS_OPENING_TAG = "requests-opening";

const readOpening = unstable_cache(
  async () => {
    const { data } = await createPublicClient().rpc("requests_opening");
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
