import { cashCostsPayload, parseCashFacts, type CashCost, type CashFacts } from "@menao/core";
import type { AgendaClient } from "./agenda-data";
import { MONEY_KEY } from "./money-data";

/** Trésorerie de l'entreprise (F-486, ADR 0647) : ce que la base sait, et ce que le patron donne. */
export const cashKey = [...MONEY_KEY, "tresorerie"] as const;

/** `null` : pas le patron, ou base pas encore à jour. */
export async function fetchCash(supabase: AgendaClient): Promise<CashFacts | null> {
  const { data } = await supabase.rpc("my_cash_facts");
  return parseCashFacts(data);
}

/** Vrai si le solde et les charges sont enregistrés. */
export async function saveCash(
  supabase: AgendaClient,
  balanceCents: number,
  costs: readonly CashCost[],
): Promise<boolean> {
  const { error } = await supabase.rpc("save_my_cash", {
    p_balance_cents: balanceCents,
    p_costs: cashCostsPayload(costs),
  });
  return !error;
}
