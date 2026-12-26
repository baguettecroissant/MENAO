import {
  DEFAULT_LIBRARY_SETTINGS,
  EXAMPLE_CATALOGUE,
  exampleLibrary,
  isExampleId,
  type LibraryQuoteLine,
  type LibrarySettings,
  type LineOrigin,
  type MenaoTrade,
  type OwnMenaoPrice,
  parseLineOrigin,
  type LibrarySupply,
  type PriceRange,
  type PricePick,
  type WorkPricing,
  workPricing,
  workQuoteLines,
} from "@menao/core";
import { fr } from "@/i18n/fr";
import { allRows } from "./all-rows";
import { examplesActive } from "./examples";
import { refreshWorkPrices } from "./library-prices";
import { supabase } from "./supabase";
import { myArtisanKey } from "./team";

/** Coût privé d'une ligne de devis (bibliothèque d'ouvrages, ADR 0294) : jamais montré au client. */
/** Coût privé d'une ligne (ADR 0294) et origine d'une ligne du brouillon de MENAO (ADR 0433). */
export type LineCost = {
  unitCostCents: number | null;
  workId: string | null;
  origin?: LineOrigin | null;
};

export type AppWork = {
  id: string;
  designation: string;
  unit: string;
  detailed: boolean;
  composed: boolean;
  source: "devis" | "manuel" | "menao" | "import";
  /** Métier et code de l'ouvrage MENAO d'origine (F-147, F-378). */
  tradeCode: string | null;
  menaoCode: string | null;
  pricing: WorkPricing;
  /** Fourchette indicative quand le prix en découle (ni prix à la main, ni prix d'achat complets). */
  range: PriceRange | null;
  lines: LibraryQuoteLine[];
};

export type AppLibrary = {
  settings: LibrarySettings;
  /** Premier passage fait : bibliothèque MENAO adoptée ou autre choix (F-147). */
  onboarded: boolean;
  works: AppWork[];
  seeded: number | null;
  /** Libellés des métiers MENAO présents dans la bibliothèque. */
  trades: { code: string; label: string }[];
  /** Date du relevé de prix publics le plus récent (fournitures MENAO). */
  publicPricesOn: string | null;
  /** Ses prix d'achat pour des fournitures MENAO : ils valent dans tout le catalogue (F-378). */
  own: OwnMenaoPrice[];
};

type MenaoSupplyJoin = {
  code: string;
  price_min_cents: number | null;
  price_max_cents: number | null;
  price_on: string | null;
} | null;

const plain = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Bibliothèque de l'entreprise (F-141, ADR 0293, 0294), comme sur le site : ouvrages, prix et
 * marges calculés par @menao/core (RLS : patron et chef d'équipe). `seed` : remplissage initial
 * avec les anciens devis, une seule fois. Null : lecture impossible, même en partie.
 */
export async function loadLibrary({
  seed = false,
}: { seed?: boolean } = {}): Promise<AppLibrary | null> {
  if (examplesActive()) return exampleAppLibrary();
  const { data: seeded } = seed ? await supabase.rpc("artisan_seed_library") : { data: null };
  const [settingsRes, supplyRows, workRows, componentRows] = await Promise.all([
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
          "id, purchase_price_cents, waste_bp, menao_supplies(code, price_min_cents, price_max_cents, price_on)",
        )
        .order("id")
        .range(from, to),
    ),
    allRows((from, to) =>
      supabase
        .from("artisan_works")
        .select(
          "id, designation, description, unit, line_type, vat_rate_bp, detailed, manual_price_cents, source, price_pick, menao_works(code, trade_code)",
        )
        .order("designation")
        .order("id")
        .range(from, to),
    ),
    allRows((from, to) =>
      supabase
        .from("artisan_work_components")
        .select("work_id, kind, supply_id, quantity_milli, cost_cents")
        .order("work_id")
        .order("position")
        .range(from, to),
    ),
  ]);
  if (settingsRes.error || !supplyRows || !workRows || !componentRows) return null;
  const s = settingsRes.data;
  const settings: LibrarySettings = s
    ? {
        hourCostCents: s.hour_cost_cents,
        hourPriceCents: s.hour_price_cents,
        supplyCoefBp: s.supply_coef_bp,
        marginAlertBp: s.margin_alert_bp,
        priceMaxAgeMonths: s.price_max_age_months,
      }
    : DEFAULT_LIBRARY_SETTINGS;
  const publicDates: string[] = [];
  const own: OwnMenaoPrice[] = [];
  const supplies = new Map<string, LibrarySupply>(
    supplyRows.map((x) => {
      const m = x.menao_supplies as MenaoSupplyJoin;
      if (m && x.purchase_price_cents !== null) {
        own.push([m.code, { priceCents: x.purchase_price_cents, wasteBp: x.waste_bp }]);
      }
      const ranged = m && m.price_min_cents !== null && m.price_max_cents !== null;
      if (ranged && m.price_on) publicDates.push(m.price_on);
      return [
        x.id,
        {
          id: x.id,
          purchasePriceCents: x.purchase_price_cents,
          wasteBp: x.waste_bp,
          publicRange: ranged
            ? { minCents: m.price_min_cents ?? 0, maxCents: m.price_max_cents ?? 0 }
            : null,
        },
      ];
    }),
  );
  const byWork = new Map<string, typeof componentRows>();
  for (const c of componentRows) byWork.set(c.work_id, [...(byWork.get(c.work_id) ?? []), c]);
  const labels = {
    supplies: fr.proQuote.library.suppliesSuffix,
    labor: fr.proQuote.library.laborSuffix,
  };
  const works = workRows.map((w): AppWork => {
    const parts = byWork.get(w.id) ?? [];
    const menao = w.menao_works as { code: string; trade_code: string | null } | null;
    const pricing = workPricing(
      w.manual_price_cents,
      parts.map((c) => ({
        kind: c.kind as "fourniture" | "heures" | "frais",
        supplyId: c.supply_id,
        quantityMilli: c.quantity_milli,
        costCents: c.cost_cents,
      })),
      settings,
      supplies,
      (w.price_pick ?? "milieu") as PricePick,
    );
    const range =
      w.manual_price_cents === null &&
      pricing.computedPriceCents === null &&
      pricing.range !== null &&
      pricing.range.lowCents !== pricing.range.highCents
        ? pricing.range
        : null;
    return {
      id: w.id,
      designation: w.designation,
      unit: w.unit,
      detailed: w.detailed,
      composed: parts.length > 0,
      source: w.source as AppWork["source"],
      tradeCode: menao?.trade_code ?? null,
      menaoCode: menao?.code ?? null,
      pricing,
      range,
      lines: workQuoteLines(
        {
          id: w.id,
          designation: w.designation,
          description: w.description,
          unit: w.unit,
          lineType: w.line_type,
          vatRateBp: w.vat_rate_bp,
          detailed: w.detailed,
        },
        pricing,
        labels,
      ),
    };
  });
  const codes = new Set(works.map((w) => w.tradeCode).filter(Boolean));
  const trades = codes.size ? await tradeLabels() : [];
  return {
    settings,
    onboarded: Boolean(s?.library_onboarded_at),
    seeded: typeof seeded === "number" && seeded > 0 ? seeded : null,
    works,
    trades: trades.filter((tr) => codes.has(tr.code)),
    publicPricesOn: works.some((w) => w.range) ? (publicDates.sort().at(-1) ?? null) : null,
    own,
  };
}

/**
 * Bibliothèque d'exemple (ADR 0364) : les ouvrages fictifs du site, chiffrés par @menao/core.
 * Rien n'est lu ni écrit en base.
 */
function exampleAppLibrary(): AppLibrary {
  const example = exampleLibrary();
  const supplies = new Map<string, LibrarySupply>(
    example.supplies.map((x) => [
      x.id,
      {
        id: x.id,
        purchasePriceCents: x.purchase_price_cents,
        wasteBp: x.waste_bp,
        publicRange: null,
      },
    ]),
  );
  const labels = {
    supplies: fr.proQuote.library.suppliesSuffix,
    labor: fr.proQuote.library.laborSuffix,
  };
  return {
    settings: example.settings,
    onboarded: true,
    seeded: null,
    trades: [],
    publicPricesOn: null,
    own: [],
    works: example.works.map((w): AppWork => {
      const parts = example.components.filter((c) => c.work_id === w.id);
      const pricing = workPricing(
        w.manual_price_cents,
        parts.map((c) => ({
          kind: c.kind,
          supplyId: c.supply_id,
          quantityMilli: c.quantity_milli,
          costCents: c.cost_cents,
        })),
        example.settings,
        supplies,
      );
      return {
        id: w.id,
        designation: w.designation,
        unit: w.unit,
        detailed: w.detailed,
        composed: parts.length > 0,
        source: w.source,
        tradeCode: null,
        menaoCode: null,
        pricing,
        range: null,
        lines: workQuoteLines(
          {
            id: w.id,
            designation: w.designation,
            description: w.description,
            unit: w.unit,
            lineType: w.line_type,
            vatRateBp: w.vat_rate_bp,
            detailed: w.detailed,
          },
          pricing,
          labels,
        ),
      };
    }),
  };
}

/** Libellés des métiers actifs, dans l'ordre d'affichage. */
async function tradeLabels(): Promise<{ code: string; label: string }[]> {
  const { data } = await supabase
    .from("trades")
    .select("code, label")
    .eq("active", true)
    .order("sort_order");
  return data ?? [];
}

/** Métiers de la bibliothèque MENAO ; `catalogue` : elle est complète dans la base (F-378). */
export type MenaoTrades = { trades: MenaoTrade[]; catalogue: boolean };

/** Fonction absente de la base : elle n'a pas encore reçu la bibliothèque complète. */
const NOT_THERE = "PGRST202";
/** Refus de la base : le dossier de l'entreprise n'est pas encore validé. */
const REFUSED = "42501";

/**
 * Métiers de la bibliothèque MENAO (F-147, F-378) : nombre d'ouvrages par métier, et ceux que
 * l'entreprise suit (choisis au premier passage, sinon ceux de sa fiche). « dossier » : pas avant
 * la validation du dossier. Null : lecture impossible.
 */
export async function loadMenaoTrades(): Promise<MenaoTrades | "dossier" | null> {
  if (examplesActive()) {
    const { trade, works } = EXAMPLE_CATALOGUE;
    const label = fr.proLibrary.catalogue.exampleTrade;
    return { trades: [{ code: trade, label, works: works.length, mine: true }], catalogue: true };
  }
  const { data, error } = await supabase.rpc("artisan_menao_trades");
  if (!error) return { trades: data, catalogue: data.length > 0 };
  if (error.code === REFUSED) return "dossier";
  if (error.code !== NOT_THERE) return null;
  const artisanId = await myArtisanKey();
  const [works, mine, labels] = await Promise.all([
    supabase.from("menao_works").select("trade_code").eq("active", true).limit(1000),
    supabase.from("artisan_trades").select("trade_code").eq("artisan_id", artisanId),
    tradeLabels(),
  ]);
  if (works.error || mine.error) return null;
  const own = new Set(mine.data.map((m) => m.trade_code));
  return {
    trades: labels
      .map((l) => ({
        ...l,
        works: works.data.filter((w) => w.trade_code === l.code).length,
        mine: own.has(l.code),
      }))
      .filter((l) => l.works > 0),
    catalogue: false,
  };
}

/**
 * Premier passage (F-147, ADR 0307) : prix de l'heure et coefficient, puis métiers suivis dans la
 * bibliothèque MENAO, ou départ depuis les devis. Rend le nombre d'ouvrages copiés (seulement si la
 * base n'a que la première version, sans catalogue), ou un message d'erreur.
 */
export async function startLibrary(input: {
  choice: "menao" | "devis";
  trades: string[];
  hourPriceCents: number | null;
  coefBp: number;
}): Promise<{ ok: true; added: number } | { ok: false; error: string }> {
  const t = fr.proLibrary.start;
  const artisanId = await myArtisanKey();
  const { error: settingsError } = await supabase.from("artisan_pricing_settings").upsert({
    artisan_id: artisanId,
    supply_coef_bp: input.coefBp,
    ...(input.hourPriceCents === null ? {} : { hour_price_cents: input.hourPriceCents }),
  });
  if (settingsError) return { ok: false, error: t.error };
  if (input.choice === "devis") {
    const { error } = await supabase.rpc("artisan_dismiss_menao_library");
    if (error) return { ok: false, error: t.error };
    await refreshWorkPrices();
    return { ok: true, added: 0 };
  }
  // Bibliothèque complète (F-378) : les métiers suivis suffisent, rien n'est copié.
  const picked = { p_trade_codes: input.trades };
  const opened = await supabase.rpc("artisan_open_menao_library", picked);
  const { data, error } =
    opened.error?.code === NOT_THERE
      ? await supabase.rpc("artisan_adopt_menao_library", picked)
      : { data: 0, error: opened.error };
  if (error) return { ok: false, error: error.code === "22023" ? error.message : t.error };
  await refreshWorkPrices();
  return { ok: true, added: data ?? 0 };
}

/**
 * Prix de l'heure et coefficient, depuis la bibliothèque MENAO (F-378) : les autres réglages
 * restent. Rend faux si rien n'a été enregistré.
 */
export async function saveMenaoRates(rates: {
  hourPriceCents: number | null;
  supplyCoefBp: number;
}): Promise<boolean> {
  const { error } = await supabase.from("artisan_pricing_settings").upsert({
    artisan_id: await myArtisanKey(),
    hour_price_cents: rates.hourPriceCents,
    supply_coef_bp: rates.supplyCoefBp,
  });
  if (error) return false;
  await refreshWorkPrices();
  return true;
}

/**
 * Son prix d'achat pour une fourniture de la bibliothèque MENAO (F-378) ; null : retour au prix
 * public. Il compte dans tous les ouvrages qui utilisent cette fourniture, les siens compris.
 */
export async function setMenaoSupplyPrice(
  code: string,
  priceCents: number | null,
): Promise<boolean> {
  const { error } = await supabase.rpc("artisan_set_menao_supply_price", {
    p_code: code,
    // Vide : retour au prix public. Les types générés ne disent pas qu'un argument peut l'être.
    p_price_cents: priceCents as number,
  });
  if (error) return false;
  await refreshWorkPrices();
  return true;
}

/** Ouvrages dont la désignation contient tous les mots cherchés. */
export function filterWorks(works: readonly AppWork[], query: string): AppWork[] {
  const words = plain(query.slice(0, 100)).split(/\s+/).filter(Boolean);
  return works.filter((w) => words.every((word) => plain(w.designation).includes(word)));
}

/** Coûts privés des lignes du brouillon, dans l'ordre des positions, et seuil d'alerte. */
export async function loadQuoteCosts(
  quoteId: string | null,
  positions: readonly number[],
): Promise<{ costs: (LineCost | null)[]; alertBp: number | null }> {
  if (!quoteId || isExampleId(quoteId)) return { costs: positions.map(() => null), alertBp: null };
  const [{ data: costs }, { data: settings }] = await Promise.all([
    supabase
      .from("quote_line_costs")
      .select("position, unit_cost_cents, work_id, origin")
      .eq("quote_id", quoteId),
    supabase.from("artisan_pricing_settings").select("margin_alert_bp").maybeSingle(),
  ]);
  const byPosition = new Map(
    (costs ?? []).map((c) => [
      c.position,
      { unitCostCents: c.unit_cost_cents, workId: c.work_id, origin: parseLineOrigin(c.origin) },
    ]),
  );
  return {
    costs: positions.map((p) => byPosition.get(p) ?? null),
    alertBp: settings?.margin_alert_bp ?? null,
  };
}
