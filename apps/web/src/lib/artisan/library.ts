import "server-only";
import {
  DEFAULT_LIBRARY_SETTINGS,
  lineCostCents,
  parseLineOrigin,
  quoteMargin,
  type ComponentKind,
  type LineOrigin,
  type LibrarySettings,
  type LibrarySupply,
  type MenaoTrade,
  type PricePick,
  type QuoteUnit,
  type WorkComponent,
  type WorkPricing,
  workPricing,
} from "@menao/core";
import { allRows } from "@/lib/supabase/all-rows";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export type SupplyRow = {
  id: string;
  designation: string;
  reference: string | null;
  supplier: string | null;
  unit: QuoteUnit;
  /** Null : fourniture copiée de la bibliothèque MENAO, prix d'achat à renseigner (F-147). */
  purchase_price_cents: number | null;
  price_on: string | null;
  waste_bp: number;
  /** Fourniture copiée de la bibliothèque MENAO (F-147). */
  menao_supply_id?: string | null;
  /** Son code dans la bibliothèque MENAO : son prix d'achat vaut aussi pour le catalogue (F-378). */
  menao_code?: string | null;
  /** Prix publics HT de la fourniture MENAO liée, quand une source est branchée (F-147). */
  public_range?: PublicRange | null;
};

/** Fourchette de prix publics d'une fourniture MENAO : HT, source et date du relevé. */
export type PublicRange = {
  minCents: number;
  maxCents: number;
  source: string | null;
  on: string | null;
};

export type ComponentRow = {
  work_id: string;
  position: number;
  kind: ComponentKind;
  supply_id: string | null;
  label: string | null;
  quantity_milli: number;
  cost_cents: number | null;
};

export type WorkRow = {
  id: string;
  designation: string;
  description: string | null;
  unit: QuoteUnit;
  line_type: "materiel" | "main_oeuvre" | "autre";
  vat_rate_bp: number;
  detailed: boolean;
  manual_price_cents: number | null;
  source: "devis" | "manuel" | "menao" | "import";
  /** Prix courant enregistré (appels d'offres, ADR 0294). */
  price_cents?: number | null;
  /** Prix retenu dans la fourchette indicative (F-147). */
  price_pick?: PricePick;
  /** Métier de l'ouvrage MENAO d'origine (F-147). */
  trade_code?: string | null;
  /** Code de l'ouvrage MENAO d'origine (F-378). */
  menao_code?: string | null;
};

export type LibraryWork = WorkRow & { components: ComponentRow[]; pricing: WorkPricing };

export type Library = {
  settings: LibrarySettings;
  /** Premier passage fait : bibliothèque MENAO adoptée ou autre choix (F-147). */
  onboarded: boolean;
  seededCount: number | null;
  supplies: SupplyRow[];
  works: LibraryWork[];
};

const toComponent = (c: ComponentRow): WorkComponent => ({
  kind: c.kind,
  supplyId: c.supply_id,
  quantityMilli: c.quantity_milli,
  costCents: c.cost_cents,
});

export function supplyMap(supplies: readonly SupplyRow[]): Map<string, LibrarySupply> {
  return new Map(
    supplies.map((s) => [
      s.id,
      {
        id: s.id,
        purchasePriceCents: s.purchase_price_cents,
        wasteBp: s.waste_bp,
        publicRange: s.public_range
          ? { minCents: s.public_range.minCents, maxCents: s.public_range.maxCents }
          : null,
      },
    ]),
  );
}

type MenaoWorkJoin = { code: string; trade_code: string | null } | null;
type MenaoSupplyJoin = {
  code: string;
  price_min_cents: number | null;
  price_max_cents: number | null;
  price_source: string | null;
  price_on: string | null;
} | null;

/**
 * Bibliothèque de l'entreprise (lecture : RLS, patron et chef d'équipe). Remplie une seule fois
 * avec les anciens devis à la première ouverture ; prix et marges calculés par packages/core.
 */
export async function loadLibrary(
  supabase: Client,
  { seed = true }: { seed?: boolean } = {},
): Promise<Library> {
  // Remplissage initial (sans effet après la première fois).
  const { data: seeded } = seed ? await supabase.rpc("artisan_seed_library") : { data: null };
  const [{ data: settings }, supplies, works, components] = await Promise.all([
    supabase
      .from("artisan_pricing_settings")
      .select(
        "hour_cost_cents, hour_price_cents, supply_coef_bp, margin_alert_bp, price_max_age_months, library_onboarded_at",
      )
      .maybeSingle(),
    allRows((from, to) =>
      supabase
        .from("artisan_supplies")
        .select(
          "id, designation, reference, supplier, unit, purchase_price_cents, price_on, waste_bp, menao_supply_id, menao_supplies(code, price_min_cents, price_max_cents, price_source, price_on)",
        )
        .order("designation")
        .order("id")
        .range(from, to),
    ),
    allRows((from, to) =>
      supabase
        .from("artisan_works")
        .select(
          "id, designation, description, unit, line_type, vat_rate_bp, detailed, manual_price_cents, source, price_cents, price_pick, menao_works(code, trade_code)",
        )
        .order("designation")
        .order("id")
        .range(from, to),
    ),
    allRows((from, to) =>
      supabase
        .from("artisan_work_components")
        .select("work_id, position, kind, supply_id, label, quantity_milli, cost_cents")
        .order("work_id")
        .order("position")
        .range(from, to),
    ),
  ]);
  const libSettings: LibrarySettings = settings
    ? {
        hourCostCents: settings.hour_cost_cents,
        hourPriceCents: settings.hour_price_cents,
        supplyCoefBp: settings.supply_coef_bp,
        marginAlertBp: settings.margin_alert_bp,
        priceMaxAgeMonths: settings.price_max_age_months,
      }
    : DEFAULT_LIBRARY_SETTINGS;
  const supplyRows: SupplyRow[] = supplies.map(({ menao_supplies, ...s }) => {
    const m = menao_supplies as MenaoSupplyJoin;
    return {
      ...s,
      unit: s.unit as QuoteUnit,
      menao_code: m?.code ?? null,
      public_range:
        m && m.price_min_cents !== null && m.price_max_cents !== null
          ? {
              minCents: m.price_min_cents,
              maxCents: m.price_max_cents,
              source: m.price_source,
              on: m.price_on,
            }
          : null,
    };
  });
  return {
    onboarded: Boolean(settings?.library_onboarded_at),
    seededCount: typeof seeded === "number" && seeded > 0 ? seeded : null,
    ...pricedLibrary(
      libSettings,
      supplyRows,
      works.map(
        ({ menao_works, ...row }) =>
          ({
            ...row,
            trade_code: (menao_works as MenaoWorkJoin)?.trade_code ?? null,
            menao_code: (menao_works as MenaoWorkJoin)?.code ?? null,
          }) as WorkRow,
      ),
      components as ComponentRow[],
    ),
  };
}

/**
 * Ouvrages chiffrés (coût, prix, marge calculés par packages/core) à partir des lignes brutes :
 * celles de la base, ou celles de la bibliothèque d'exemple (ADR 0364).
 */
export function pricedLibrary(
  settings: LibrarySettings,
  supplies: SupplyRow[],
  works: readonly WorkRow[],
  components: readonly ComponentRow[],
): Pick<Library, "settings" | "supplies" | "works"> {
  const bySupply = supplyMap(supplies);
  const byWork = new Map<string, ComponentRow[]>();
  for (const c of components) byWork.set(c.work_id, [...(byWork.get(c.work_id) ?? []), c]);
  return {
    settings,
    supplies,
    works: works.map((w) => {
      const parts = byWork.get(w.id) ?? [];
      return {
        ...w,
        components: parts,
        pricing: workPricing(
          w.manual_price_cents,
          parts.map(toComponent),
          settings,
          bySupply,
          w.price_pick ?? "milieu",
        ),
      };
    }),
  };
}

/**
 * Prix courant de chaque ouvrage (fixé à la main ou calculé), enregistré pour les appels d'offres
 * (ADR 0294) : après un changement d'ouvrage, de réglage ou de fourniture.
 */
export async function refreshWorkPrices(supabase: Client): Promise<void> {
  // Bibliothèque lue en partie seulement : mieux vaut les prix d'avant que des prix faux.
  const library = await loadLibrary(supabase, { seed: false }).catch(() => null);
  if (!library) return;
  const changed = library.works
    .filter((w) => (w.price_cents ?? null) !== w.pricing.priceCents)
    .map((w) => ({ id: w.id, priceCents: w.pricing.priceCents }));
  if (changed.length) await supabase.rpc("artisan_set_work_prices", { p_prices: changed });
}

/** Seuil d'alerte de marge réglé par l'entreprise (null : pas d'alerte). */
export async function marginAlertBp(supabase: Client): Promise<number | null> {
  const { data } = await supabase
    .from("artisan_pricing_settings")
    .select("margin_alert_bp")
    .maybeSingle();
  return data?.margin_alert_bp ?? null;
}

/**
 * Coût privé des lignes d'un devis, par position (ADR 0294), et origine des lignes du brouillon
 * préparé par MENAO (ADR 0433) : coût inconnu (null) quand seule l'origine est gardée.
 */
export async function quoteLineCosts(
  supabase: Client,
  quoteId: string,
): Promise<
  Map<number, { unitCostCents: number | null; workId: string | null; origin: LineOrigin | null }>
> {
  const { data } = await supabase
    .from("quote_line_costs")
    .select("position, unit_cost_cents, work_id, origin")
    .eq("quote_id", quoteId);
  return new Map(
    (data ?? []).map((c) => [
      c.position,
      { unitCostCents: c.unit_cost_cents, workId: c.work_id, origin: parseLineOrigin(c.origin) },
    ]),
  );
}

/** Marge d'un devis enregistré, sur les lignes dont le coût est connu. */
export async function savedQuoteMargin(supabase: Client, quoteId: string) {
  const [{ data: lines }, { data: quote }, costs] = await Promise.all([
    supabase
      .from("quote_lines")
      .select("position, quantity_milli, total_ht_cents, is_option")
      .eq("quote_id", quoteId),
    supabase.from("quotes").select("discount_ht_cents").eq("id", quoteId).maybeSingle(),
    quoteLineCosts(supabase, quoteId),
  ]);
  // Lot 111 (F-284) : options hors marge, remise déduite.
  return quoteMargin(
    (lines ?? []).map((l) => ({
      totalHtCents: l.total_ht_cents,
      costCents: lineCostCents(costs.get(l.position)?.unitCostCents ?? null, l.quantity_milli),
      isOption: l.is_option,
    })),
    quote?.discount_ht_cents ?? 0,
  );
}

/** Libellés des métiers (table publique des métiers actifs), dans l'ordre d'affichage. */
export async function tradeLabels(supabase: Client): Promise<{ code: string; label: string }[]> {
  const { data } = await supabase
    .from("trades")
    .select("code, label")
    .eq("active", true)
    .order("sort_order");
  return data ?? [];
}

/**
 * Métiers de la bibliothèque MENAO (F-147, F-378) : nombre d'ouvrages par métier, et ceux que
 * l'entreprise suit (choisis au premier passage, sinon ceux de sa fiche).
 */
export async function loadMenaoTrades(
  supabase: Client,
  artisanId: string,
): Promise<{ trades: MenaoTrade[]; catalogue: boolean }> {
  const { data, error } = await supabase.rpc("artisan_menao_trades");
  if (!error) return { trades: data, catalogue: data.length > 0 };
  // Base sans le catalogue complet (migration F-378 pas encore passée) : la première version, lue
  // directement, et seulement au premier passage.
  const [works, mine, trades] = await Promise.all([
    allRows((from, to) =>
      supabase
        .from("menao_works")
        .select("trade_code")
        .eq("active", true)
        .order("id")
        .range(from, to),
    ),
    supabase.from("artisan_trades").select("trade_code").eq("artisan_id", artisanId),
    tradeLabels(supabase),
  ]);
  const picked = new Set((mine.data ?? []).map((t) => t.trade_code));
  return {
    trades: trades
      .map((t) => ({
        ...t,
        works: works.filter((w) => w.trade_code === t.code).length,
        mine: picked.has(t.code),
      }))
      .filter((t) => t.works > 0),
    catalogue: false,
  };
}
