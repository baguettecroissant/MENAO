// Ouverture progressive (F-188, ADR 0387) : paiements Stripe ouverts depuis le 22 décembre 2026. Si
// on les referme, les tests de bout en bout les rouvrent avec MENAO_FULL_ACCESS=true (CI uniquement).
import { PAYMENTS_OPEN } from "../../../packages/core/src/launch.ts";
import { env } from "./env.ts";

export const paymentsOpen = PAYMENTS_OPEN || env("MENAO_FULL_ACCESS") === "true";

/**
 * Comptes de démonstration (F-260, ADR 0456) : `app_metadata.demo` posé par l'équipe (jamais par
 * l'utilisateur) rouvre les paiements pour ces seuls comptes, avant le lancement.
 */
export function paymentsOpenFor(
  user: { app_metadata?: Record<string, unknown> | null } | null | undefined,
): boolean {
  return paymentsOpen || user?.app_metadata?.demo === true;
}

/** Réponse des fonctions de paiement tant qu'ils sont fermés. */
export function paymentsClosed(): Response {
  return new Response(JSON.stringify({ status: "payments_closed" }), {
    status: 503,
    headers: { "Content-Type": "application/json" },
  });
}
