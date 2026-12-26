/**
 * Bibliothèque d'ouvrages MENAO (F-378, ADR 0548) : le catalogue est commun, jamais ses prix.
 * Chaque ouvrage donne un temps de pose et des fournitures ; le prix se calcule avec le prix de
 * l'heure et le coefficient de l'artisan, ses propres prix d'achat quand il les a, sinon le milieu
 * de la fourchette de prix publics relevée par MENAO.
 */
import {
  componentAmounts,
  type LibraryQuoteLine,
  type LibrarySettings,
  type LibrarySupply,
  type WorkComponent,
  type WorkPricing,
  workPricing,
} from "./library";

/** Ouvrages de tous les métiers : déplacement, protection, bennes, échafaudage… */
export const COMMON_TRADE = "commun";

export type CatalogueSupply = {
  code: string;
  designation: string;
  unit: string;
  /** Fourchette de prix publics HT, en centimes ; vide tant qu'aucun prix n'est relevé. */
  min: number | null;
  max: number | null;
};

export type CatalogueEntry = {
  code: string;
  designation: string;
  description: string | null;
  unit: string;
  vatRateBp: number;
  hoursMilli: number;
  family: string | null;
  keywords: string[];
  reference: string | null;
  essential: boolean;
  /** Fournitures : rang dans `supplies`, quantité en millièmes. */
  parts: [number, number][];
};

/** Catalogue d'un métier, tel que rendu par la base. */
export type Catalogue = {
  trade: string;
  /** Date du relevé de prix le plus récent. */
  pricesOn: string | null;
  supplies: CatalogueSupply[];
  works: CatalogueEntry[];
};

/** Ouvrage du catalogue avec son métier : ce que parcourt la recherche. */
export type CatalogueWork = Omit<CatalogueEntry, "parts"> & { trade: string };

export type PricedCatalogueWork = CatalogueWork & {
  /** Prix, temps et fourchette avec les réglages de l'artisan. */
  pricing: WorkPricing;
};

/** Prix d'achat de l'artisan pour une fourniture MENAO : prix et perte, par code. */
export type OwnSupplyPrices = ReadonlyMap<string, { priceCents: number; wasteBp: number }>;
/** Le même, tel qu'il voyage de la base à l'écran. */
export type OwnMenaoPrice = [string, { priceCents: number; wasteBp: number }];

/** Métier du catalogue : nombre d'ouvrages, et s'il fait partie de ceux que l'entreprise suit. */
export type MenaoTrade = { code: string; label: string; works: number; mine: boolean };

/** Métiers suivis par l'entreprise, puis les ouvrages de tous les métiers. */
export const followedTrades = (trades: readonly MenaoTrade[]): string[] => [
  ...trades.filter((t) => t.mine).map((t) => t.code),
  COMMON_TRADE,
];

const isPart = (value: unknown): value is [number, number] =>
  Array.isArray(value) && Number.isInteger(value[0]) && Number.isInteger(value[1]);

/** Lecture prudente de la réponse de la base : un catalogue illisible vaut un catalogue vide. */
export function parseCatalogue(value: unknown, asked?: string): Catalogue {
  const raw = (value ?? {}) as Partial<Catalogue>;
  const trade = asked ?? (typeof raw.trade === "string" ? raw.trade : COMMON_TRADE);
  const supplies = Array.isArray(raw.supplies) ? raw.supplies : [];
  const works = Array.isArray(raw.works) ? raw.works : [];
  return {
    trade,
    pricesOn: typeof raw.pricesOn === "string" ? raw.pricesOn : null,
    supplies,
    works: works.filter(
      (w) =>
        typeof w?.code === "string" &&
        typeof w.designation === "string" &&
        Array.isArray(w.parts) &&
        w.parts.every((p) => isPart(p) && p[0] < supplies.length),
    ),
  };
}

const componentsOf = (work: CatalogueEntry, catalogue: Catalogue): WorkComponent[] => [
  { kind: "heures", supplyId: null, quantityMilli: work.hoursMilli, costCents: null },
  ...work.parts.map(([rank, quantityMilli]): WorkComponent => ({
    kind: "fourniture",
    supplyId: catalogue.supplies[rank]?.code ?? null,
    quantityMilli,
    costCents: null,
  })),
];

const suppliesOf = (catalogue: Catalogue, own: OwnSupplyPrices): Map<string, LibrarySupply> =>
  new Map(
    catalogue.supplies.map((s) => {
      const mine = own.get(s.code);
      return [
        s.code,
        {
          id: s.code,
          purchasePriceCents: mine?.priceCents ?? null,
          wasteBp: mine?.wasteBp ?? 0,
          publicRange:
            s.min !== null && s.max !== null ? { minCents: s.min, maxCents: s.max } : null,
        },
      ];
    }),
  );

/**
 * Prix d'un ouvrage à la demande : sur un téléphone, seuls les ouvrages montrés sont chiffrés, et
 * chacun une seule fois.
 */
export function cataloguePricer(
  catalogue: Catalogue,
  settings: LibrarySettings,
  own: OwnSupplyPrices = new Map(),
): (code: string) => PricedCatalogueWork | null {
  const supplies = suppliesOf(catalogue, own);
  const works = new Map(catalogue.works.map((w) => [w.code, w]));
  const done = new Map<string, PricedCatalogueWork>();
  return (code) => {
    const known = done.get(code);
    if (known) return known;
    const entry = works.get(code);
    if (!entry) return null;
    const { parts, ...work } = entry;
    const priced = {
      ...work,
      trade: catalogue.trade,
      pricing: workPricing(null, componentsOf({ ...work, parts }, catalogue), settings, supplies),
    };
    done.set(code, priced);
    return priced;
  };
}

/** Tous les ouvrages d'un métier, chiffrés avec les réglages de l'artisan. */
export function priceCatalogue(
  catalogue: Catalogue,
  settings: LibrarySettings,
  own: OwnSupplyPrices = new Map(),
): PricedCatalogueWork[] {
  const price = cataloguePricer(catalogue, settings, own);
  return catalogue.works.flatMap((w) => price(w.code) ?? []);
}

export type CataloguePart = {
  code: string;
  designation: string;
  unit: string;
  quantityMilli: number;
  /** Prix d'achat retenu : celui de l'artisan, sinon le milieu de la fourchette publique. */
  unitPriceCents: number | null;
  own: boolean;
  /** Vendu au client : quantité × prix d'achat × coefficient. */
  saleCents: number | null;
};

/** Détail d'un ouvrage : ses fournitures une par une, avec le prix qui compte pour chacune. */
export function catalogueParts(
  catalogue: Catalogue,
  code: string,
  settings: LibrarySettings,
  own: OwnSupplyPrices = new Map(),
): CataloguePart[] {
  const work = catalogue.works.find((w) => w.code === code);
  if (!work) return [];
  return work.parts.flatMap(([rank, quantityMilli]) => {
    const supply = catalogue.supplies[rank];
    if (!supply) return [];
    const mine = own.get(supply.code);
    const unitPriceCents =
      mine?.priceCents ??
      (supply.min !== null && supply.max !== null
        ? Math.round((supply.min + supply.max) / 2)
        : null);
    const { saleCents } = componentAmounts(
      { kind: "fourniture", supplyId: supply.code, quantityMilli, costCents: null },
      settings,
      new Map([
        [
          supply.code,
          {
            id: supply.code,
            purchasePriceCents: unitPriceCents,
            wasteBp: mine?.wasteBp ?? 0,
          },
        ],
      ]),
    );
    return [
      {
        code: supply.code,
        designation: supply.designation,
        unit: supply.unit,
        quantityMilli,
        unitPriceCents,
        own: mine !== undefined,
        saleCents,
      },
    ];
  });
}

export type CatalogueFamily<W> = { name: string; works: W[] };

/** Ouvrages rangés par famille, dans l'ordre du catalogue. */
export function catalogueFamilies<W extends { family?: string | null }>(
  works: readonly W[],
  fallback: string,
): CatalogueFamily<W>[] {
  const families = new Map<string, W[]>();
  for (const work of works) {
    const name = work.family || fallback;
    const list = families.get(name);
    if (list) list.push(work);
    else families.set(name, [work]);
  }
  return [...families].map(([name, list]) => ({ name, works: list }));
}

/** Rayon du catalogue : un métier, et une de ses familles (rien : les ouvrages courants). */
export type CatalogueShelf = { trade: string; family: string | null };

export type CatalogueShelfOption = { shelf: CatalogueShelf; label: string; count: number };

/** Rayons d'un métier : les plus courants d'abord, puis ses familles dans l'ordre du catalogue. */
export function catalogueShelves(
  catalogue: Pick<Catalogue, "trade" | "works">,
  labels: { essentials: string; other: string },
): CatalogueShelfOption[] {
  const { trade, works } = catalogue;
  const essentials = works.filter((w) => w.essential).length;
  return [
    ...(essentials > 0
      ? [{ shelf: { trade, family: null }, label: labels.essentials, count: essentials }]
      : []),
    ...catalogueFamilies(works, labels.other).map((f) => ({
      shelf: { trade, family: f.name },
      label: f.name,
      count: f.works.length,
    })),
  ];
}

/** Ouvrages d'un rayon ; `other` : le nom donné aux ouvrages sans famille. */
export const shelfWorks = <W extends Pick<CatalogueEntry, "essential" | "family">>(
  works: readonly W[],
  shelf: CatalogueShelf,
  other: string,
): W[] =>
  works.filter((w) => (shelf.family === null ? w.essential : (w.family || other) === shelf.family));

/** Ligne de devis d'un ouvrage du catalogue, pour une unité ; rien tant que son prix est inconnu. */
export function catalogueQuoteLine(
  work: Pick<PricedCatalogueWork, "designation" | "description" | "unit" | "vatRateBp" | "pricing">,
): LibraryQuoteLine | null {
  if (work.pricing.priceCents === null) return null;
  return {
    type: "autre",
    designation: work.designation,
    description: work.description ?? "",
    unit: work.unit,
    unitPriceHtCents: work.pricing.priceCents,
    vatRateBp: work.vatRateBp,
    unitCostCents: work.pricing.costCents,
    workId: null,
  };
}
