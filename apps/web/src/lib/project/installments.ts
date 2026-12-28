import "server-only";
import { installmentsAmountOk, parseLinkPaymentView } from "@menao/core";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * Le client peut payer cette somme en 2, 3 ou 4 fois (F-447, ADR 0609) : montant accepté par Alma
 * et artisan qui l'a activé. Base pas encore à jour ou lecture impossible : non.
 */
export async function canPayInstallments(
  supabase: Client,
  chantierId: string | null | undefined,
  amountCents: number,
): Promise<boolean> {
  if (!chantierId || !installmentsAmountOk(amountCents)) return false;
  const { data } = await supabase.rpc("particulier_pay_view", { p_chantier_id: chantierId });
  return parseLinkPaymentView(data)?.installments === true;
}
