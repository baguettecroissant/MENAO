import { cashCostsPayload, parseCashFacts, type CashCost, type CashFacts } from "@menao/core";
import { examplesActive } from "./examples";
import { supabase } from "./supabase";

/**
 * Trésorerie de l'entreprise (F-486, ADR 0647), comme sur le site. `null` : pas le patron, espace
 * d'exemples, ou lecture impossible.
 */
export async function loadCash(): Promise<CashFacts | null> {
  if (await examplesActive()) return null;
  const { data } = await supabase.rpc("my_cash_facts");
  return parseCashFacts(data);
}

export async function saveCash(balanceCents: number, costs: readonly CashCost[]): Promise<boolean> {
  const { error } = await supabase.rpc("save_my_cash", {
    p_balance_cents: balanceCents,
    p_costs: cashCostsPayload(costs),
  });
  return !error;
}
