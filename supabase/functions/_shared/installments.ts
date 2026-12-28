import type { SupabaseClient } from "@supabase/supabase-js";
import { installmentsAmountOk } from "../../../packages/core/src/installments.ts";

/**
 * Paiement en 2, 3 ou 4 fois avec Alma (F-447, ADR 0609). Deux paiements bien séparés : Alma seul
 * quand le client l'a choisi, sinon les moyens habituels de l'artisan, sans aucun paiement en
 * plusieurs fois (Klarna écarté : une seule solution, décidée le 28/12/2026).
 */
export type PaymentChoice =
  | { allowed_payment_method_types: ["alma"] }
  | { excluded_payment_method_types: ["alma", "klarna"] };

export function paymentChoice(installments: boolean): PaymentChoice {
  return installments
    ? { allowed_payment_method_types: ["alma"] }
    : { excluded_payment_method_types: ["alma", "klarna"] };
}

/** Réponse au client quand le paiement en plusieurs fois n'est pas possible. */
export const INSTALLMENTS_REFUSED = {
  status: "refused",
  message:
    "Le paiement en plusieurs fois n'est pas possible pour cette somme. Vous pouvez payer en une fois.",
} as const;

/** Relu au moment de payer : montant accepté par Alma, choix de l'artisan et client particulier. */
export async function installmentsAllowed(
  admin: SupabaseClient,
  quoteId: string,
  amountCents: number,
): Promise<boolean> {
  if (!installmentsAmountOk(amountCents)) return false;
  const { data, error } = await admin.rpc("installments_open_for_quote", {
    p_quote_id: quoteId,
  });
  return !error && data === true;
}
