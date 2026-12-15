// Références de prix d'une entreprise (F-235, ADR 0433), partagées par le brouillon de devis et
// la dictée (F-292) : bibliothèque de l'entreprise chiffrée avec ses réglages, derniers prix de ses
// anciens devis, bibliothèque MENAO de ses métiers. Le modèle ne voit jamais ces prix : il choisit
// une référence, @menao/core pose le prix.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_LIBRARY_SETTINGS,
  type ComponentKind,
  type LibrarySettings,
  type LibrarySupply,
  type PricePick,
  type WorkComponent,
  workPricing,
} from "../../../packages/core/src/library.ts";
import {
  type DraftReference,
  type StandardLine,
  latestPreviousLines,
} from "../../../packages/core/src/quote-draft.ts";

const MAX_LIBRARY = 200;
const MAX_PREVIOUS = 120;
const MAX_MENAO = 120;

type WorkRow = {
  id: string;
  designation: string;
  description: string | null;
  unit: DraftReference["unit"];
  line_type: DraftReference["type"];
  vat_rate_bp: number;
  manual_price_cents: number | null;
  price_pick: string;
  menao_work_id: string | null;
};

const PICKS: readonly PricePick[] = ["bas", "milieu", "haut"];

/** Réglages de chiffrage, bibliothèque, anciens devis et bibliothèque MENAO de l'entreprise. */
export async function loadReferences(
  admin: SupabaseClient,
  artisanId: string,
  trades: readonly string[],
): Promise<{
  refs: DraftReference[];
  settings: LibrarySettings;
  standard: StandardLine[];
  /** TVA proposée des nouveaux devis (F-236), null = taux de la ligne. */
  defaultVatBp: number | null;
}> {
  const since = new Date(Date.now() - 365 * 86_400_000).toISOString();
  const [{ data: s }, { data: works }, { data: supplies }, { data: previous }, { data: extra }] =
    await Promise.all([
      admin
        .from("artisan_pricing_settings")
        .select(
          "hour_cost_cents, hour_price_cents, supply_coef_bp, margin_alert_bp, price_max_age_months, default_vat_bp",
        )
        .eq("artisan_id", artisanId)
        .maybeSingle(),
      admin
        .from("artisan_works")
        .select(
          "id, designation, description, unit, line_type, vat_rate_bp, manual_price_cents, price_pick, menao_work_id",
        )
        .eq("artisan_id", artisanId)
        .order("updated_at", { ascending: false })
        .limit(MAX_LIBRARY),
      admin
        .from("artisan_supplies")
        .select(
          "id, purchase_price_cents, waste_bp, menao_supplies(price_min_cents, price_max_cents)",
        )
        .eq("artisan_id", artisanId)
        .limit(2000),
      admin
        .from("quote_lines")
        .select(
          "designation, description, unit, type, unit_price_ht_cents, vat_rate_bp, quotes!inner(artisan_id, status, created_at)",
        )
        .eq("quotes.artisan_id", artisanId)
        .neq("quotes.status", "brouillon")
        .gte("quotes.created_at", since)
        .order("created_at", { ascending: false })
        .limit(600),
      admin
        .from("artisan_draft_lines")
        .select(
          "designation, line_type, unit, quantity_milli, unit_price_ht_cents, unit_cost_cents",
        )
        .eq("artisan_id", artisanId)
        .eq("active", true)
        .order("position"),
    ]);

  const settings: LibrarySettings = s
    ? {
        hourCostCents: s.hour_cost_cents,
        hourPriceCents: s.hour_price_cents,
        supplyCoefBp: s.supply_coef_bp,
        marginAlertBp: s.margin_alert_bp,
        priceMaxAgeMonths: s.price_max_age_months,
      }
    : DEFAULT_LIBRARY_SETTINGS;

  const refs: DraftReference[] = [];

  // 1. Bibliothèque de l'entreprise : prix et coût calculés comme sur le site.
  const workRows = (works ?? []) as WorkRow[];
  const { data: components } = workRows.length
    ? await admin
        .from("artisan_work_components")
        .select("work_id, kind, supply_id, quantity_milli, cost_cents")
        .in(
          "work_id",
          workRows.map((w) => w.id),
        )
    : { data: [] };
  const supplyMap = new Map<string, LibrarySupply>(
    (supplies ?? []).map((row) => {
      const menao = row.menao_supplies as unknown as {
        price_min_cents: number | null;
        price_max_cents: number | null;
      } | null;
      return [
        row.id as string,
        {
          id: row.id as string,
          purchasePriceCents: row.purchase_price_cents as number | null,
          wasteBp: row.waste_bp as number,
          publicRange:
            menao?.price_min_cents != null && menao.price_max_cents != null
              ? { minCents: menao.price_min_cents, maxCents: menao.price_max_cents }
              : null,
        },
      ];
    }),
  );
  const byWork = new Map<string, WorkComponent[]>();
  for (const c of components ?? []) {
    const list = byWork.get(c.work_id as string) ?? [];
    list.push({
      kind: c.kind as ComponentKind,
      supplyId: c.supply_id as string | null,
      quantityMilli: c.quantity_milli as number,
      costCents: c.cost_cents as number | null,
    });
    byWork.set(c.work_id as string, list);
  }
  const adopted = new Set<string>();
  for (const w of workRows) {
    if (w.menao_work_id) adopted.add(w.menao_work_id);
    const pick = PICKS.find((p) => p === w.price_pick) ?? "milieu";
    const pricing = workPricing(
      w.manual_price_cents,
      byWork.get(w.id) ?? [],
      settings,
      supplyMap,
      pick,
    );
    if (pricing.priceCents === null || pricing.priceCents <= 0) continue;
    refs.push({
      id: `B${refs.length + 1}`,
      source: "bibliotheque",
      designation: w.designation,
      description: w.description,
      unit: w.unit,
      type: w.line_type,
      unitPriceHtCents: pricing.priceCents,
      unitCostCents: pricing.costCents,
      vatRateBp: w.vat_rate_bp,
      workId: w.id,
    });
  }

  // 2. Anciens devis : le dernier prix donné par désignation et unité, sur 12 mois.
  const prev = latestPreviousLines(
    (previous ?? []).map((l) => ({
      designation: l.designation as string,
      description: l.description as string | null,
      unit: l.unit as DraftReference["unit"],
      type: l.type as DraftReference["type"],
      unitPriceHtCents: l.unit_price_ht_cents as number,
      vatRateBp: l.vat_rate_bp as number,
    })),
    MAX_PREVIOUS,
  );
  prev.forEach((l, i) =>
    refs.push({
      id: `D${i + 1}`,
      source: "devis",
      designation: l.designation,
      description: l.description,
      unit: l.unit,
      type: l.type,
      unitPriceHtCents: l.unitPriceHtCents,
      unitCostCents: null,
      vatRateBp: l.vatRateBp,
      workId: null,
    }),
  );

  // 3. Bibliothèque MENAO des métiers de la demande et de l'entreprise, chiffrée avec ses réglages
  // (prix de l'heure, coefficient, prix publics des fournitures quand ils sont connus).
  if (trades.length) {
    const { data: menaoWorks } = await admin
      .from("menao_works")
      .select("id, designation, description, unit, vat_rate_bp, hours_milli")
      .in("trade_code", [...trades])
      .eq("active", true)
      .order("position")
      .limit(MAX_MENAO);
    const fresh = (menaoWorks ?? []).filter((w) => !adopted.has(w.id as string));
    const { data: parts } = fresh.length
      ? await admin
          .from("menao_work_components")
          .select(
            "work_id, supply_id, quantity_milli, menao_supplies(price_min_cents, price_max_cents)",
          )
          .in(
            "work_id",
            fresh.map((w) => w.id as string),
          )
      : { data: [] };
    const menaoSupplies = new Map<string, LibrarySupply>();
    const menaoComponents = new Map<string, WorkComponent[]>();
    for (const p of parts ?? []) {
      const price = p.menao_supplies as unknown as {
        price_min_cents: number | null;
        price_max_cents: number | null;
      } | null;
      menaoSupplies.set(p.supply_id as string, {
        id: p.supply_id as string,
        purchasePriceCents: null,
        wasteBp: 0,
        publicRange:
          price?.price_min_cents != null && price.price_max_cents != null
            ? { minCents: price.price_min_cents, maxCents: price.price_max_cents }
            : null,
      });
      const list = menaoComponents.get(p.work_id as string) ?? [];
      list.push({
        kind: "fourniture",
        supplyId: p.supply_id as string,
        quantityMilli: p.quantity_milli as number,
        costCents: null,
      });
      menaoComponents.set(p.work_id as string, list);
    }
    fresh.forEach((w, i) => {
      const components: WorkComponent[] = [
        { kind: "heures", supplyId: null, quantityMilli: w.hours_milli as number, costCents: null },
        ...(menaoComponents.get(w.id as string) ?? []),
      ];
      const pricing = workPricing(null, components, settings, menaoSupplies);
      refs.push({
        id: `M${i + 1}`,
        source: "menao",
        designation: w.designation as string,
        description: w.description as string | null,
        unit: w.unit as DraftReference["unit"],
        type: "autre",
        unitPriceHtCents: pricing.priceCents,
        unitCostCents: pricing.costCents,
        vatRateBp: w.vat_rate_bp as number,
        workId: null,
      });
    });
  }

  const standard: StandardLine[] = (extra ?? []).map((l) => ({
    designation: l.designation as string,
    type: l.line_type as StandardLine["type"],
    unit: l.unit as StandardLine["unit"],
    quantityMilli: l.quantity_milli as number,
    unitPriceHtCents: l.unit_price_ht_cents as number,
    unitCostCents: l.unit_cost_cents as number | null,
  }));
  return { refs, settings, standard, defaultVatBp: s?.default_vat_bp ?? null };
}
