// Prix des ouvrages dans « Demander à MENAO » (F-378, ADR 0548) : ceux de l'entreprise, puis ceux de
// la bibliothèque MENAO à ses réglages, avec la règle de @menao/core que le site suit pour le DPGF.
import type { SupabaseClient } from "@supabase/supabase-js";
import { priceCatalogue } from "../../../packages/core/src/catalogue.ts";
import type { DpgfUnit, PriceHistoryLine } from "../../../packages/core/src/dpgf.ts";
import { tenderPricer } from "../../../packages/core/src/tender-prices.ts";
import { menaoCatalogues, PRICING_COLUMNS, pricingSettings } from "../_shared/menao-catalogue.ts";

/** Ouvrages et anciens devis de l'entreprise (jeton de l'utilisateur : ses données seules). */
export async function priceHistory(asUser: SupabaseClient): Promise<PriceHistoryLine[]> {
  const { data } = await asUser.rpc("artisan_price_history");
  const rows = (data ?? []) as {
    designation: string;
    unit: DpgfUnit;
    unit_price_ht_cents: number;
    used_on: string;
    source: string;
  }[];
  return rows.map((h) => ({
    designation: h.designation,
    unit: h.unit,
    unitPriceHtCents: h.unit_price_ht_cents,
    usedOn: h.used_on,
    source: h.source === "bibliotheque" ? ("bibliotheque" as const) : ("devis" as const),
  }));
}

/**
 * Prix des postes pour cette entreprise, dans ces métiers. Sans prix de l'heure, un ouvrage MENAO
 * n'a pas de prix : rien n'est lu.
 */
export async function loadTenderPricer(
  admin: SupabaseClient,
  artisanId: string,
  history: readonly PriceHistoryLine[],
  trades: readonly string[],
): Promise<ReturnType<typeof tenderPricer>> {
  const [{ data: pricing }, { data: supplies }] = await Promise.all([
    admin
      .from("artisan_pricing_settings")
      .select(PRICING_COLUMNS)
      .eq("artisan_id", artisanId)
      .maybeSingle(),
    admin
      .from("artisan_supplies")
      .select("purchase_price_cents, waste_bp, menao_supplies!inner(code)")
      .eq("artisan_id", artisanId)
      .not("purchase_price_cents", "is", null)
      .limit(2000),
  ]);
  const settings = pricingSettings(pricing);
  // Prix d'achat donnés par l'entreprise : ils passent avant le relevé public.
  const own = new Map(
    (supplies ?? []).map((row) => [
      (row.menao_supplies as unknown as { code: string }).code,
      { priceCents: row.purchase_price_cents as number, wasteBp: row.waste_bp as number },
    ]),
  );
  return tenderPricer(history, trades, async (trade) => {
    if (!settings.hourPriceCents) return [];
    const catalogues = await menaoCatalogues(admin, [trade]);
    return catalogues.flatMap((catalogue) => priceCatalogue(catalogue, settings, own));
  });
}
