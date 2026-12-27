import "server-only";
import {
  type Catalogue,
  catalogueParts,
  COMMON_TRADE,
  DEFAULT_LIBRARY_SETTINGS,
  type LineToSupply,
  type OwnSupplyPrices,
  parseCatalogue,
  type PostToPrice,
  type PricedCatalogueWork,
  priceCatalogue,
  type PurchaseWork,
  searchText,
  tenderPricer,
  workOfLine,
} from "@menao/core";
import type { createClient } from "@/lib/supabase/server";
import { type LibraryWork, loadLibrary, loadMenaoTrades, type SupplyRow } from "./library";
import { ownMenaoPrices } from "./menao-catalogue";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Ouvrage d'une bibliothèque, avec ce qu'il consomme, son temps et son coût pour une unité. */
export type KnownWork = PurchaseWork & {
  /** Ouvrage de la bibliothèque de l'entreprise ; null pour celle de MENAO. */
  id: string | null;
  costCents: number | null;
};

export type AskedLine = LineToSupply &
  Pick<PostToPrice, "unit"> & {
    /** Métiers du lot, quand ils sont connus. */
    trades?: readonly string[];
  };

const waste = (quantityMilli: number, wasteBp: number) =>
  Math.round((quantityMilli * (10_000 + wasteBp)) / 10_000);

/** Ouvrage de l'entreprise ; rien quand il n'a que son prix (repris d'un ancien devis). */
function ownWork(work: LibraryWork, supplies: ReadonlyMap<string, SupplyRow>): KnownWork | null {
  const { id, designation, unit, pricing } = work;
  const parts = work.components.flatMap((c) => {
    const supply = c.kind === "fourniture" && c.supply_id ? supplies.get(c.supply_id) : undefined;
    if (!supply) return [];
    const range = supply.public_range;
    return {
      key: supply.menao_code ?? supply.id,
      designation: supply.designation,
      unit: supply.unit,
      quantityMilli: waste(c.quantity_milli, supply.waste_bp),
      unitPriceCents:
        supply.purchase_price_cents ??
        (range ? Math.round((range.minCents + range.maxCents) / 2) : null),
      own: supply.purchase_price_cents !== null,
      supplier: supply.supplier,
      reference: supply.reference,
    };
  });
  const { hoursMilli } = pricing.labor;
  if (parts.length === 0 && hoursMilli === 0) return null;
  const trade = work.trade_code ?? null;
  return { id, designation, unit, trade, hoursMilli, parts, costCents: pricing.costCents };
}

/**
 * Ouvrages derrière des lignes chiffrées (devis ou DPGF), dans l'ordre des lignes : l'ouvrage dont
 * vient le prix, dans la bibliothèque de l'entreprise puis dans celle de MENAO. Avec `near`, une
 * ligne au prix tapé à la main ou tiré d'un ancien devis prend l'ouvrage MENAO qui lui ressemble,
 * signalé comme tel.
 */
export async function worksOfLines(
  supabase: Client,
  artisanId: string,
  lines: readonly AskedLine[],
  { near = false }: { near?: boolean } = {},
): Promise<({ work: KnownWork; near: boolean } | null)[]> {
  if (lines.length === 0) return [];
  const [library, { trades, catalogue }] = await Promise.all([
    loadLibrary(supabase, { seed: false }).catch(() => null),
    loadMenaoTrades(supabase, artisanId),
  ]);
  const settings = library?.settings ?? DEFAULT_LIBRARY_SETTINGS;
  const byId = new Map<string, KnownWork>();
  const names = new Map<string, KnownWork>();
  const learn = (work: KnownWork) => {
    const name = searchText(work.designation);
    if (!names.has(name)) names.set(name, work);
  };
  const supplies = new Map((library?.supplies ?? []).map((s) => [s.id, s]));
  for (const row of library?.works ?? []) {
    const work = ownWork(row, supplies);
    if (!work) continue;
    byId.set(row.id, work);
    learn(work);
  }

  // Seuls le temps et les fournitures comptent ici : un prix de l'heure à régler ne doit pas
  // cacher les ouvrages de MENAO.
  const shown = { ...settings, hourPriceCents: settings.hourPriceCents ?? 5000 };
  const own: OwnSupplyPrices = new Map(ownMenaoPrices(library?.supplies ?? []));
  const read = new Map<string, Promise<PricedCatalogueWork[]>>();
  const worksOf = (trade: string) => {
    const known = read.get(trade);
    if (known) return known;
    const works = Promise.resolve(
      supabase.rpc("artisan_menao_catalogue", { p_trade_code: trade }),
    ).then(({ data, error }) => {
      if (error) return [];
      const entries = parseCatalogue(data, trade);
      const priced = priceCatalogue(entries, shown, own);
      for (const work of priced) menaoWorks.set(searchText(work.designation), { entries, work });
      return priced;
    });
    read.set(trade, works);
    return works;
  };
  const menaoWorks = new Map<string, { entries: Catalogue; work: PricedCatalogueWork }>();
  const menaoWork = (name: string): KnownWork | null => {
    const found = menaoWorks.get(name);
    if (!found) return null;
    const { entries, work } = found;
    const known: KnownWork = {
      id: null,
      designation: work.designation,
      unit: work.unit,
      trade: work.trade === COMMON_TRADE ? null : work.trade,
      hoursMilli: work.hoursMilli,
      costCents: work.pricing.costCents,
      parts: catalogueParts(entries, work.code, settings, own).map((part) => ({
        key: part.code,
        designation: part.designation,
        unit: part.unit,
        quantityMilli: waste(part.quantityMilli, own.get(part.code)?.wasteBp ?? 0),
        unitPriceCents: part.unitPriceCents,
        own: part.own,
        supplier: null,
        reference: null,
      })),
    };
    learn(known);
    return known;
  };
  const byName = (name: string) => names.get(searchText(name)) ?? menaoWork(searchText(name));

  const found: ({ work: KnownWork; near: boolean } | null)[] = lines.map(() => null);
  const give = () =>
    lines.forEach((line, at) => {
      const work = found[at] ? null : workOfLine(line, { byId, byName });
      if (work) found[at] = { work, near: false };
    });
  give();
  if (!catalogue) return found;
  const missing = () =>
    lines.some((line, at) => line.origin?.source === "menao" && found[at] === null);
  // Les métiers des lots d'abord ; les autres seulement si un ouvrage repris n'y est pas.
  const codes = trades.map((trade) => trade.code);
  const followed = trades.filter((trade) => trade.mine).map((trade) => trade.code);
  const said = new Set(lines.flatMap((line) => line.trades ?? []));
  const close = new Set(said.size ? said : followed);
  for (const some of [codes.filter((c) => close.has(c)), codes.filter((c) => !close.has(c))]) {
    if (!missing()) break;
    await Promise.all([...some, COMMON_TRADE].map(worksOf));
    give();
  }
  if (!near) return found;
  const left = lines.flatMap((line, at) => (found[at] ? [] : [at]));
  const prices = await tenderPricer(
    [],
    followed,
    worksOf,
  )(
    left.flatMap((at) => {
      const line = lines[at];
      return line ? [{ designation: line.designation, unit: line.unit, trade: line.trades }] : [];
    }),
  );
  give();
  left.forEach((at, rank) => {
    const work = found[at] ? null : byName(prices[rank]?.reference ?? "");
    if (work) found[at] = { work, near: true };
  });
  return found;
}
