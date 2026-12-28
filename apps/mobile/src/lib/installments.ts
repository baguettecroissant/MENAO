import { installmentsAmountOk, parseLinkPaymentView } from "@menao/core";
import { supabase } from "./supabase";

/**
 * Le client peut payer cette somme en 2, 3 ou 4 fois (F-447, ADR 0609), comme sur le site : montant
 * accepté par Alma et artisan qui l'a activé. Base pas encore à jour ou lecture impossible : non.
 */
export async function canPayInstallments(
  chantierId: string | null,
  amountCents: number,
): Promise<boolean> {
  if (!chantierId || !installmentsAmountOk(amountCents)) return false;
  const { data } = await supabase.rpc("particulier_pay_view", { p_chantier_id: chantierId });
  return parseLinkPaymentView(data)?.installments === true;
}
