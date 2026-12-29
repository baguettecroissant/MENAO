// Ouvrages derrière les lignes d'un devis, et prix d'achat des fournitures (F-470, ADR 0633) : la
// bibliothèque de l'entreprise d'abord, celle de MENAO ensuite, comme « Fournitures à commander »
// sur le site (line-works.ts). Rien d'approchant ici : une ligne sans ouvrage exact est décrite par
// le modèle, et signalée comme estimée.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type Catalogue,
  cataloguePricer,
  catalogueParts,
  COMMON_TRADE,
  type OwnSupplyPrices,
} from "../../../packages/core/src/catalogue.ts";
import { searchText } from "../../../packages/core/src/catalogue-search.ts";
import type { LibrarySettings } from "../../../packages/core/src/library.ts";
import {
  countsAlike,
  type LineToSupply,
  purchaseLine,
  type PurchasePart,
  type PurchaseWork,
  workOfLine,
} from "../../../packages/core/src/purchase-list.ts";
import {
  lastPurchase,
  type NotePrice,
  type PastPurchase,
  type QuoteNote,
} from "../../../packages/core/src/quote-note.ts";
import { menaoCatalogues, PRICING_COLUMNS, pricingSettings } from "../_shared/menao-catalogue.ts";

type Supply = {
  id: string;
  designation: string;
  reference: string | null;
  supplier: string | null;
  unit: string;
  purchase_price_cents: number | null;
  waste_bp: number;
  menao_supplies: {
    code: string;
    price_min_cents: number | null;
    price_max_cents: number | null;
  } | null;
};
type OwnWork = {
  id: string;
  designation: string;
  unit: string;
  menao_works: { code: string } | null;
};
export type LineToKnow = LineToSupply & { unit: string; quantityMilli: number };
type Bought = PastPurchase & { unit: string | null };

export type CompanyShelf = {
  /** Ouvrage exact de chaque ligne, sinon null. */
  works: (PurchaseWork | null)[];
  /** Fournisseur habituel des fournitures sans fournisseur, puis prix de toutes celles de la note. */
  suppliers: (note: QuoteNote) => QuoteNote;
  prices: (note: QuoteNote) => Record<string, NotePrice>;
};

const withWaste = (quantityMilli: number, wasteBp: number) =>
  Math.round((quantityMilli * (10_000 + wasteBp)) / 10_000);
const middle = (min: number | null, max: number | null) =>
  min === null || max === null ? null : Math.round((min + max) / 2);

export async function companyShelf(
  admin: SupabaseClient,
  artisanId: string,
  lines: readonly LineToKnow[],
): Promise<CompanyShelf> {
  const [pricing, suppliesRead, worksRead, boughtRead] = await Promise.all([
    admin
      .from("artisan_pricing_settings")
      .select(PRICING_COLUMNS)
      .eq("artisan_id", artisanId)
      .maybeSingle(),
    admin
      .from("artisan_supplies")
      .select(
        "id, designation, reference, supplier, unit, purchase_price_cents, waste_bp, menao_supplies(code, price_min_cents, price_max_cents)",
      )
      .eq("artisan_id", artisanId)
      .limit(2000),
    admin
      .from("artisan_works")
      .select("id, designation, unit, menao_works(code)")
      .eq("artisan_id", artisanId)
      .order("updated_at", { ascending: false })
      .limit(1000),
    admin
      .from("expense_lines")
      .select(
        "designation, reference, unit, unit_price_ht_cents, expenses!inner(artisan_id, supplier_name, issued_on)",
      )
      .eq("expenses.artisan_id", artisanId)
      .gt("unit_price_ht_cents", 0)
      .order("issued_on", { referencedTable: "expenses", ascending: false })
      .limit(1000),
  ]);
  const settings: LibrarySettings = pricingSettings(pricing.data);
  const supplies = (suppliesRead.data ?? []) as unknown as Supply[];
  const ownWorks = (worksRead.data ?? []) as unknown as OwnWork[];
  const bought = (boughtRead.data ?? []).map((row): Bought => {
    const from = row.expenses as unknown as { supplier_name: string | null; issued_on: string };
    return {
      designation: row.designation as string,
      reference: row.reference as string | null,
      unit: row.unit as string | null,
      unitPriceCents: row.unit_price_ht_cents as number,
      supplier: from.supplier_name,
      on: from.issued_on,
    };
  });
  const supplyById = new Map(supplies.map((s) => [s.id, s]));
  const byMenaoCode = new Map(
    supplies.flatMap((s) => (s.menao_supplies ? [[s.menao_supplies.code, s]] : [])) as [
      string,
      Supply,
    ][],
  );
  const own: OwnSupplyPrices = new Map(
    supplies.flatMap((s) =>
      s.menao_supplies && s.purchase_price_cents !== null
        ? [
            [
              s.menao_supplies.code,
              { priceCents: s.purchase_price_cents, wasteBp: s.waste_bp },
            ] as const,
          ]
        : [],
    ),
  );

  /** Prix d'achat de chaque fourniture rencontrée. */
  const known = new Map<string, { unitCents: number; own: boolean }>();
  const keep = (part: PurchasePart) => {
    if (part.unitPriceCents !== null) {
      known.set(part.key, { unitCents: part.unitPriceCents, own: part.own });
    }
    return part;
  };

  // Catalogue de MENAO : lu seulement si une ligne en vient.
  const needsMenao =
    lines.some((l) => l.origin?.source === "menao") || ownWorks.some((w) => w.menao_works);
  const catalogues: Catalogue[] = needsMenao
    ? await menaoCatalogues(admin, [
        ...((await admin.from("trades").select("code").eq("active", true)).data ?? []).map(
          (t) => t.code as string,
        ),
        COMMON_TRADE,
      ])
    : [];
  type Found = { own: OwnWork } | { catalogue: Catalogue; code: string };
  const byId = new Map<string, Found>();
  const byName = new Map<string, Found>();
  for (const work of ownWorks) {
    byId.set(work.id, { own: work });
    const name = searchText(work.designation);
    if (!byName.has(name)) byName.set(name, { own: work });
  }
  const byCode = new Map<string, Found>();
  for (const catalogue of catalogues) {
    for (const work of catalogue.works) {
      const found = { catalogue, code: work.code };
      byCode.set(work.code, found);
      const name = searchText(work.designation);
      if (!byName.has(name)) byName.set(name, found);
    }
  }

  const found = lines.map((line) =>
    workOfLine<Found>(line, { byId, byName: (name) => byName.get(searchText(name)) ?? null }),
  );
  const used = [...new Set(found.flatMap((f) => (f && "own" in f ? [f.own.id] : [])))];
  const { data: components } = used.length
    ? await admin
        .from("artisan_work_components")
        .select("work_id, kind, supply_id, quantity_milli")
        .in("work_id", used)
        .order("position")
    : { data: [] };

  function menaoWork(catalogue: Catalogue, code: string): PurchaseWork | null {
    const work = cataloguePricer(catalogue, settings, own)(code);
    if (!work) return null;
    return {
      designation: work.designation,
      unit: work.unit,
      trade: catalogue.trade,
      hoursMilli: work.hoursMilli,
      parts: catalogueParts(catalogue, code, settings, own).map((part) => {
        const mine = byMenaoCode.get(part.code);
        return keep({
          key: part.code,
          designation: part.designation,
          unit: part.unit,
          quantityMilli: withWaste(part.quantityMilli, own.get(part.code)?.wasteBp ?? 0),
          unitPriceCents: part.unitPriceCents,
          own: part.own,
          supplier: mine?.supplier ?? null,
          reference: mine?.reference ?? null,
        });
      }),
    };
  }
  function ownWork(work: OwnWork): PurchaseWork | null {
    const mine = (components ?? []).filter((c) => c.work_id === work.id);
    const parts = mine.flatMap((c): PurchasePart[] => {
      const supply = c.kind === "fourniture" ? supplyById.get(c.supply_id ?? "") : undefined;
      if (!supply) return [];
      const range = supply.menao_supplies;
      return [
        keep({
          key: range?.code ?? supply.id,
          designation: supply.designation,
          unit: supply.unit,
          quantityMilli: withWaste(c.quantity_milli, supply.waste_bp),
          unitPriceCents:
            supply.purchase_price_cents ??
            middle(range?.price_min_cents ?? null, range?.price_max_cents ?? null),
          own: supply.purchase_price_cents !== null,
          supplier: supply.supplier,
          reference: supply.reference,
        }),
      ];
    });
    const hoursMilli = mine
      .filter((c) => c.kind === "heures")
      .reduce((sum, c) => sum + (c.quantity_milli as number), 0);
    if (parts.length || hoursMilli) {
      return { designation: work.designation, unit: work.unit, trade: null, hoursMilli, parts };
    }
    const from = byCode.get(work.menao_works?.code ?? "");
    return from && "catalogue" in from ? menaoWork(from.catalogue, from.code) : null;
  }

  const works = lines.map((line, at) => {
    const which = found[at];
    if (!which) return null;
    const work = "own" in which ? ownWork(which.own) : menaoWork(which.catalogue, which.code);
    // Un ouvrage au m² ne dit rien d'une ligne au forfait.
    if (!work || !countsAlike(work.unit, line.unit)) return null;
    return purchaseLine(line, { work, near: false }).work;
  });

  const past = new Map<string, Bought | null>();
  const lastOf = (m: { key: string; name: string; reference: string | null }) => {
    const seen = past.get(m.key);
    if (seen !== undefined) return seen;
    const last = lastPurchase(m, bought) as Bought | null;
    past.set(m.key, last);
    return last;
  };
  return {
    works,
    suppliers: (note) => ({
      ...note,
      posts: note.posts.map((post) => ({
        ...post,
        materials: post.materials.map((m) => ({
          ...m,
          supplier: m.supplier ?? lastOf(m)?.supplier ?? null,
        })),
      })),
    }),
    prices: (note) => {
      const prices: Record<string, NotePrice> = {};
      for (const m of note.posts.flatMap((p) => p.materials)) {
        if (prices[m.key]) continue;
        const last = lastOf(m);
        // Un prix payé au sac ne vaut pas pour un kilo.
        const paid = last && countsAlike(last.unit, m.unit) ? last : null;
        const price = known.get(m.key);
        const unitCents = price?.own ? price.unitCents : (paid?.unitPriceCents ?? price?.unitCents);
        if (unitCents === undefined) continue;
        prices[m.key] = {
          unitCents,
          own: price?.own === true || paid !== null,
          lastPaidCents: paid?.unitPriceCents ?? null,
          lastPaidOn: paid?.on ?? null,
        };
      }
      return prices;
    },
  };
}
