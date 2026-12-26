import "server-only";
import {
  parseCatalogue,
  priceCatalogue,
  type PriceHistoryLine,
  tenderPricer,
  type TenderPrice,
  tradesOfRows,
} from "@menao/core";
import type { createClient } from "@/lib/supabase/server";
import { loadLibrary, loadMenaoTrades } from "./library";
import { ownMenaoPrices } from "./menao-catalogue";

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * Prix des postes d'un appel d'offres : ceux de l'entreprise (bibliothèque et anciens devis), puis
 * ceux de la bibliothèque MENAO à ses réglages (F-378, ADR 0548), dans les métiers du lot ou, s'ils
 * ne sont pas dits, dans ceux qu'elle suit. Sans prix de l'heure, un ouvrage MENAO n'a pas de
 * prix : rien n'est lu.
 */
export async function loadTenderPricer(
  supabase: Client,
  artisanId: string,
): Promise<ReturnType<typeof tenderPricer>> {
  const [{ data: history }, library, { trades, catalogue }] = await Promise.all([
    supabase.rpc("artisan_price_history"),
    loadLibrary(supabase, { seed: false }).catch(() => null),
    loadMenaoTrades(supabase, artisanId),
  ]);
  const lines = (history ?? []).map((h): PriceHistoryLine => ({
    designation: h.designation,
    unit: h.unit,
    unitPriceHtCents: h.unit_price_ht_cents,
    usedOn: h.used_on,
    source: h.source === "bibliotheque" ? "bibliotheque" : "devis",
  }));
  const own = new Map(ownMenaoPrices(library?.supplies ?? []));
  const followed = trades.filter((trade) => trade.mine).map((trade) => trade.code);
  return tenderPricer(lines, followed, async (trade) => {
    if (!catalogue || !library?.settings.hourPriceCents) return [];
    const { data, error } = await supabase.rpc("artisan_menao_catalogue", { p_trade_code: trade });
    return error ? [] : priceCatalogue(parseCatalogue(data, trade), library.settings, own);
  });
}

/** Prix proposé, dans la forme attendue par la base. */
export const priceColumns = (price: TenderPrice | null | undefined) => ({
  unitPriceHtCents: price?.unitPriceHtCents ?? null,
  priceReference: price?.reference ?? null,
  priceSource: price?.source ?? null,
});

/**
 * Propose un prix pour chaque poste d'un DPGF qui vient d'être lu, et rend le nombre de postes
 * chiffrés. Fait ici plutôt que par la fonction qui lit le fichier : elle n'a que 2 s de calcul, et
 * un dossier de tous les lots en demande davantage.
 */
export async function priceTender(
  supabase: Client,
  artisanId: string,
  tenderId: string,
): Promise<number> {
  const [{ data: tender }, { data: lines }, priceOf] = await Promise.all([
    supabase.from("tenders").select("sheet").eq("id", tenderId).maybeSingle(),
    supabase
      .from("tender_lines")
      .select(
        "kind, lot, code, designation, unit, unitLabel:unit_label, quantityMilli:architect_quantity_milli, sheetRow:sheet_row",
      )
      .eq("tender_id", tenderId)
      .order("position"),
    loadTenderPricer(supabase, artisanId),
  ]);
  const trades = tradesOfRows(
    (lines ?? []).map((line) => ({ ...line, kind: line.kind === "titre" ? "titre" : "poste" })),
  );
  const tradesOf = new Map((lines ?? []).map((line, at) => [line, trades[at]]));
  const posts = (lines ?? []).filter((line) => line.kind === "poste");
  const prices = await priceOf(posts.map((post) => ({ ...post, trade: tradesOf.get(post) })));
  const priceAt = new Map(posts.map((post, at) => [post, prices[at]]));
  if (!tender || !lines || !prices.some(Boolean)) return 0;
  const { error } = await supabase.rpc("artisan_import_tender_lines", {
    p_tender_id: tenderId,
    p_sheet: tender.sheet,
    p_lines: lines.map((line) => ({ ...line, ...priceColumns(priceAt.get(line)) })),
  });
  return error ? 0 : prices.filter(Boolean).length;
}
