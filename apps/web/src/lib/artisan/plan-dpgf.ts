import "server-only";
import {
  DEMOLITION_LOT,
  ELECTRICAL_SYMBOLS,
  followRooms,
  keepTenderChoices,
  lineMeasured,
  normalizePlanCounts,
  parseLineMeasure,
  planTakeoff,
  settledPrice,
  symbolCounts,
  takeoffFigures,
} from "@menao/core";
import { fr } from "@/i18n/fr";
import type { createClient } from "@/lib/supabase/server";
import { loadTenderPricer } from "./tender-prices";
import type { Json } from "@menao/db";
import { getLineMarks, getOptions, getTenderRooms, getTenderWorks, planSymbols } from "./tenders";

type Client = Awaited<ReturnType<typeof createClient>>;

const t = fr.pro.tenders;

/**
 * Lots et postes du DPGF calculés avec le relevé enregistré (pièces, éléments comptés, ouvrages
 * mesurés). Ce que l'artisan a choisi reste (F-269, F-388) : ses prix, ses quantités saisies quand
 * leur calcul n'a pas bougé, et celles qu'il a mesurées sur les plans, remises à jour sur les pièces
 * corrigées depuis (F-404). `added` : prix des ouvrages qu'il vient d'ajouter dans le chat.
 */
export async function rebuildPlanDpgf(
  supabase: Client,
  artisanId: string,
  tenderId: string,
  added: Parameters<typeof keepTenderChoices>[2] = [],
): Promise<{ error: string } | { figures: ReturnType<typeof takeoffFigures> }> {
  const [{ data: tender }, rooms, works, priceOf, { data: saved }, marks, options] =
    await Promise.all([
      supabase
        .from("tenders")
        .select("plan_trades, plan_counts, plan_symbols")
        .eq("id", tenderId)
        .maybeSingle(),
      getTenderRooms(supabase, tenderId),
      getTenderWorks(supabase, tenderId),
      loadTenderPricer(supabase, artisanId),
      supabase
        .from("tender_lines")
        .select(
          "id, kind, lot, designation, unit, quantity_milli, quantity_source, quantity_detail, unit_price_ht_cents, price_source, price_reference",
        )
        .eq("tender_id", tenderId),
      getLineMarks(supabase, tenderId),
      getOptions(supabase, [tenderId]),
    ]);
  const measuredRooms = rooms.map((r) => ({
    id: r.id,
    name: r.name,
    areaCm2: r.area_cm2,
    perimeterMm: r.perimeter_mm,
  }));
  const previous = (saved ?? []).map((row) => {
    const line = { ...row, option: options?.get(row.id) };
    const measure = parseLineMeasure(marks?.get(line.id));
    if (!measure) return line;
    const followed = followRooms(measure, measuredRooms);
    const now = lineMeasured(followed);
    return {
      ...line,
      ...(now && { quantity_milli: now.quantityMilli, quantity_detail: now.detail }),
      quantity_marks: followed,
    };
  });
  if (!tender) return { error: t.errors.generic ?? "" };
  const { data: trades } = await supabase
    .from("trades")
    .select("code, label")
    .in("code", tender.plan_trades)
    .order("sort_order");
  // Le lot « Démolition » n'est pas un métier de la table : son libellé vient des textes.
  const lots = [
    ...(tender.plan_trades.includes(DEMOLITION_LOT)
      ? [{ code: DEMOLITION_LOT, label: t.plan.works.notes.demolition }]
      : []),
    ...(trades ?? []),
  ];
  const lines = keepTenderChoices(
    planTakeoff(
      rooms.map((r) => ({
        name: r.name,
        level: r.level,
        areaCm2: r.area_cm2,
        perimeterMm: r.perimeter_mm,
        heightMm: r.height_mm,
        wet: r.wet,
        habitable: r.habitable,
        source: r.source,
        uncertain: r.uncertain,
        sloped: /rampant/i.test(r.ceiling_note ?? ""),
        finishes: {
          floor: r.floor ?? "aucun",
          walls: r.walls ?? "aucun",
          ceiling: r.ceiling ?? "aucun",
          tileHeightMm: r.tile_height_mm,
        },
      })),
      normalizePlanCounts(tender.plan_counts),
      lots,
      works.map((w) => ({
        name: w.name,
        kind: w.kind,
        quantityMilli: w.quantity_milli,
        source: w.source,
        detail: w.detail,
        trade: w.trade_code,
        page: w.page,
        uncertain: w.uncertain,
        room: w.room,
        removal: w.removal,
        building: !!w.building,
      })),
      // Symboles électriques comptés sur les plans (ADR 0336) : comptes par type et par pièce.
      symbolCounts(
        planSymbols(tender.plan_symbols).filter((x) => ELECTRICAL_SYMBOLS.includes(x.type)),
      ),
    ),
    previous,
    added,
  );
  const posts = lines.filter((x) => x.line.kind === "poste");
  const proposed = await priceOf(posts.map((x) => x.line));
  const proposals = new Map(posts.map((x, at) => [x.line, proposed[at]]));
  const { error } = await supabase.rpc("artisan_import_plan_lines", {
    p_tender_id: tenderId,
    p_lines: lines.map(({ line, price, option }) => {
      const settled = settledPrice(price, proposals.get(line));
      return {
        ...line,
        marks: line.marks as Json | undefined,
        option,
        unitPriceHtCents: settled?.cents ?? null,
        priceReference: settled?.reference ?? null,
        priceSource: settled?.source ?? null,
      };
    }),
  });
  if (error)
    return { error: (error.code === "42501" ? t.errors.forbidden : t.errors.generic) ?? "" };
  return { figures: takeoffFigures(lines.map((x) => x.line)) };
}
