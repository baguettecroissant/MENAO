/**
 * Fournitures à commander d'un chantier ou d'un appel d'offres (F-421, ADR 0589) : chaque ligne du
 * devis retrouve son ouvrage, chaque ouvrage dit ce qu'il consomme, et la même fourniture ne fait
 * qu'une ligne. Rien n'est inventé : une ligne sans ouvrage connu, ou comptée dans une autre unité,
 * est rendue à part. Quantités en millièmes, montants en centimes.
 */
import type { LineOrigin } from "./quote-draft";
import { searchText } from "./catalogue-search";
import { toBuyMilli } from "./plan-chat-price";

export type PurchasePart = {
  /** La même fourniture a la même clé, dans la bibliothèque de l'entreprise et dans celle de MENAO. */
  key: string;
  designation: string;
  unit: string;
  /** Pour une unité d'ouvrage, chutes comprises. */
  quantityMilli: number;
  /** Prix d'achat HT : celui de l'entreprise, sinon le milieu des prix publics. */
  unitPriceCents: number | null;
  own: boolean;
  supplier: string | null;
  reference: string | null;
};

export type PurchaseWork = {
  designation: string;
  unit: string;
  trade: string | null;
  /** Temps de pose d'une unité (millièmes d'heure) ; 0 quand il est inconnu. */
  hoursMilli: number;
  parts: readonly PurchasePart[];
};

export type PurchaseLine = {
  designation: string;
  unit: string | null;
  /** Négative pour une ligne retirée par un avenant. */
  quantityMilli: number;
  work: PurchaseWork | null;
  /** Ouvrage ressemblant, pas celui qui a donné le prix : à vérifier. */
  near?: boolean;
};

export type PurchaseItem = Omit<PurchasePart, "quantityMilli"> & {
  /** À commander : arrondi au-dessus, une fourniture à la pièce s'achète entière. */
  quantityMilli: number;
  totalCents: number | null;
  trade: string | null;
  /** Lignes du devis qui la demandent. */
  lines: string[];
  /** Demandée seulement par des ouvrages ressemblants. */
  near: boolean;
};

export type PurchaseList = {
  items: PurchaseItem[];
  /** Locations, bennes, mises en décharge… : à prévoir, mais pas chez le fournisseur. */
  services: PurchaseItem[];
  /** Total des fournitures dont le prix est connu. */
  totalCents: number;
  unpriced: number;
  /** Temps de pose des lignes dont l'ouvrage est connu. */
  hoursMilli: number;
  /** D'où vient la liste : chaque ligne reconnue et l'ouvrage retenu. */
  sources: { line: string; work: string; near: boolean }[];
  /** Lignes dont les fournitures ne sont pas connues. */
  missing: string[];
};

/** Ce qui se loue, s'use ou se fait faire : la bibliothèque le compte avec les fournitures d'un ouvrage. */
const SERVICE =
  /\b(?:location|transport|livraison|enlevement|evacuation et|mise en dech\w*|mise a disposition|(?:droit de )?depot (?:de|en)|traitement (?:de|du|des) dechets|avec (?:chauffeur|operateur|grutier|conducteur)|attestation|laboratoire|premier mois|pompage|vidange de|reprise et traitement|usure (?:de|par)|usage par|amortis au|semaine supplementaire|carburant et|carburant compris)\b/;
const isService = ({ designation, unit }: Pick<PurchasePart, "designation" | "unit">) =>
  unit === "jour" || unit === "h" || SERVICE.test(searchText(designation));

/** « u » et « ens. » comptent la même chose, « m » et « ml » aussi ; un forfait n'est pas un m². */
const COUNTED: Readonly<Record<string, string>> = { forfait: "u", ml: "m" };
const counted = (unit: string | null) => COUNTED[unit ?? ""] ?? unit;
/** Deux unités qui comptent la même chose. */
export const countsAlike = (a: string | null, b: string | null) => counted(a) === counted(b);

const unique = (values: readonly string[]) => [...new Set(values)];

export function purchaseList(lines: readonly PurchaseLine[]): PurchaseList {
  const found = new Map<
    string,
    { part: PurchasePart; milli: number; trade: string | null; lines: string[]; near: boolean }
  >();
  const sources: PurchaseList["sources"] = [];
  const missing: string[] = [];
  let hoursMilli = 0;
  for (const { designation, unit, quantityMilli, work, near = false } of lines) {
    if (quantityMilli === 0) continue;
    // Un ouvrage au m² ne dit rien d'une ligne au forfait.
    if (!work || !countsAlike(work.unit, unit)) {
      if (quantityMilli > 0) missing.push(designation);
      continue;
    }
    sources.push({ line: designation, work: work.designation, near });
    hoursMilli += (work.hoursMilli * quantityMilli) / 1000;
    for (const part of work.parts) {
      const known = found.get(part.key) ?? {
        part,
        milli: 0,
        trade: work.trade,
        lines: [],
        near: true,
      };
      known.milli += (part.quantityMilli * quantityMilli) / 1000;
      if (quantityMilli > 0) known.lines.push(designation);
      known.near &&= near;
      // Le prix, le fournisseur et la référence de l'entreprise passent devant.
      if (part.own && !known.part.own) known.part = part;
      found.set(part.key, known);
    }
  }
  const trades = unique([...found.values()].map(({ trade }) => trade ?? ""));
  const all = [...found.values()]
    .map(({ part, milli, trade, lines: from, near }): PurchaseItem => {
      const quantityMilli = toBuyMilli(milli, part.unit);
      return {
        ...part,
        quantityMilli,
        totalCents:
          part.unitPriceCents === null
            ? null
            : Math.round((part.unitPriceCents * quantityMilli) / 1000),
        trade,
        lines: unique(from),
        near,
      };
    })
    .filter((item) => item.quantityMilli > 0)
    .sort(
      (a, b) =>
        trades.indexOf(a.trade ?? "") - trades.indexOf(b.trade ?? "") ||
        (b.totalCents ?? -1) - (a.totalCents ?? -1) ||
        a.designation.localeCompare(b.designation, "fr"),
    );
  const items = all.filter((item) => !isService(item));
  return {
    items,
    services: all.filter(isService),
    totalCents: items.reduce((sum, item) => sum + (item.totalCents ?? 0), 0),
    unpriced: items.filter((item) => item.totalCents === null).length,
    hoursMilli: Math.max(0, Math.round(hoursMilli)),
    sources,
    missing: unique(missing),
  };
}

/** Ce qui permet de retrouver l'ouvrage d'une ligne : son lien, le nom gardé avec le prix, le sien. */
export type LineToSupply = {
  designation: string;
  workId?: string | null;
  origin?: Pick<LineOrigin, "source" | "priceRef"> | null;
};

/**
 * Noms sous lesquels chercher l'ouvrage d'une ligne, dans l'ordre : l'ouvrage dont vient son prix,
 * puis sa désignation, sans le n° du poste ni « (fournitures) ». La moitié « (main d'œuvre) » d'un
 * ouvrage détaillé n'achète rien : ses fournitures sont sur l'autre ligne.
 */
export function supplyNames(line: LineToSupply): string[] {
  const { source, priceRef } = line.origin ?? {};
  return unique(
    [
      priceRef && source !== "a_chiffrer" && source !== "reglages" ? priceRef : "",
      line.designation,
      line.designation.replace(/\s*\((?:fournitures|main d['’]œuvre)\)\s*$/i, ""),
      line.designation.replace(/^(?:lot\s*)?[A-Z]{0,3}\d+(?:[.-]\d+)*[.)-]?\s+/i, ""),
    ].filter(Boolean),
  );
}

/** Moitié d'un ouvrage détaillé (`workQuoteLines`) : l'une porte les fournitures, l'autre le temps. */
const SUPPLIES_HALF = /\(fournitures\)\s*$/i;
const LABOR_HALF = /\(main d['’]œuvre\)\s*$/i;

/** Ouvrage d'une ligne : son lien d'abord, puis les noms de `supplyNames`. */
export function workOfLine<W extends object>(
  line: LineToSupply,
  works: { byId: ReadonlyMap<string, W>; byName: (name: string) => W | null },
): W | null {
  let work = line.workId ? (works.byId.get(line.workId) ?? null) : null;
  for (const name of supplyNames(line)) work ??= works.byName(name);
  return work;
}

/** Ligne à compter, avec l'ouvrage trouvé : une moitié d'ouvrage détaillé ne compte que sa part. */
export function purchaseLine(
  {
    designation,
    unit,
    quantityMilli,
  }: Pick<PurchaseLine, "designation" | "unit" | "quantityMilli">,
  found: { work: PurchaseWork; near: boolean } | null,
): PurchaseLine {
  const line = { designation, unit, quantityMilli, near: found?.near ?? false };
  const work = found?.work ?? null;
  if (work && LABOR_HALF.test(designation)) return { ...line, work: { ...work, parts: [] } };
  if (work && SUPPLIES_HALF.test(designation)) return { ...line, work: { ...work, hoursMilli: 0 } };
  return { ...line, work };
}
