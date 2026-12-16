/**
 * Rentabilité du chantier (lot 115 B, F-301, ADR 0494) : totaux de la base
 * (`artisan_chantier_profits`, patron seul), marge et écart calculés par @menao/core, comme sur
 * le site.
 */
import {
  chantierProfit,
  chantierProfitList,
  parseChantierProfits,
  type ChantierProfit,
  type ChantierProfitLine,
} from "@menao/core";
import { examplesActive } from "./examples";
import { formatCents } from "./format";
import { supabase } from "./supabase";

/** Rentabilité d'un chantier ; null sans devis signé, sans droit « argent » ou en cas d'erreur. */
export async function loadChantierProfit(chantierId: string): Promise<ChantierProfit | null> {
  if (examplesActive()) return null;
  const { data, error } = await supabase.rpc("artisan_chantier_profits", {
    p_chantier_id: chantierId,
  });
  const row = error ? undefined : parseChantierProfits(data)[0];
  return row ? chantierProfit(row) : null;
}

/** « Marge de mes chantiers » (onglet Argent) ; liste vide en cas d'erreur ou en mode exemples. */
export async function loadChantierProfitList(
  chantiers: readonly {
    chantier_id: string;
    title: string;
    client_first_name?: string | null;
    client_last_name?: string | null;
  }[],
): Promise<ChantierProfitLine[]> {
  if (examplesActive()) return [];
  const { data, error } = await supabase.rpc("artisan_chantier_profits");
  return error ? [] : chantierProfitList(parseChantierProfits(data), chantiers);
}

/** « 4 155,90 € », « − 240,00 € » (vrai signe moins, comme la maquette). */
export const formatProfitCents = (cents: number) =>
  cents < 0 ? `− ${formatCents(-cents)}` : formatCents(cents);
