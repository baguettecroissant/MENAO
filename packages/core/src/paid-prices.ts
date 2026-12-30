/**
 * Prix déjà payés pour ce qu'il doit commander (F-486, ADR 0647), et où le commander.
 */
import { designationKey, referenceKey } from "./library-invoices";
import { countsAlike } from "./purchase-list";
import {
  GAP_MAX_PERCENT,
  supplierKey,
  type SupplierLine,
  type SupplierPrice,
} from "./supplier-prices";
import { supplyLikeness, supplyName } from "./supply-names";

/** Un article ressemblant coûte à peu près le même prix. */
const NEAR_TIMES = 2;

/** Fourniture à commander ; `cents` : son prix connu, pour écarter un rapprochement absurde. */
export type SupplyAsked = {
  designation: string;
  reference: string | null;
  unit: string | null;
  cents?: number | null;
};

const byPrice = (a: SupplierPrice, b: SupplierPrice) =>
  a.cents - b.cents || b.on.localeCompare(a.on);

/**
 * Ce qu'il a déjà payé pour un article, le moins cher d'abord : même référence ou même désignation ;
 * à défaut, un nom qui ressemble (mêmes dimensions, rien qui se contredit, prix du même ordre).
 */
export function paidPrices(lines: readonly SupplierLine[]): (x: SupplyAsked) => SupplierPrice[] {
  const groups = new Map<string, Map<string, SupplierPrice>>();
  const names = new Map<string, { name: ReturnType<typeof supplyName>; line: SupplierLine }>();
  const keysOf = (x: SupplyAsked) => {
    const ref = referenceKey(x.reference);
    const word = designationKey(x.designation);
    return [
      ...(ref ? [`r:${ref}|${x.unit}`] : []),
      ...(word.length > 1 ? [`d:${word}|${x.unit}`] : []),
    ];
  };
  for (const l of [...lines].sort((a, b) => a.on.localeCompare(b.on))) {
    const supplier = l.supplier?.trim();
    if (!supplier || !l.unitPriceCents || l.unitPriceCents <= 0) continue;
    for (const key of keysOf(l)) {
      const known = groups.get(key) ?? new Map<string, SupplierPrice>();
      known.set(supplierKey(supplier), { supplier, cents: l.unitPriceCents, on: l.on });
      groups.set(key, known);
    }
    // Le dernier prix de chaque nom, chez chacun.
    names.set(`${designationKey(l.designation)}|${l.unit}|${supplierKey(supplier)}`, {
      name: supplyName(l.designation),
      line: l,
    });
  }
  const nearOf = (x: SupplyAsked): SupplierPrice[] => {
    const asked = supplyName(x.designation);
    const best = new Map<string, { like: number; price: SupplierPrice }>();
    for (const { name, line } of names.values()) {
      const supplier = line.supplier?.trim() ?? "";
      const cents = line.unitPriceCents ?? 0;
      if (!countsAlike(line.unit, x.unit)) continue;
      if (x.cents && (cents > x.cents * NEAR_TIMES || cents * NEAR_TIMES < x.cents)) continue;
      const like = supplyLikeness(asked, name);
      if (like > (best.get(supplierKey(supplier))?.like ?? 0)) {
        const near = line.designation.trim();
        best.set(supplierKey(supplier), { like, price: { supplier, cents, on: line.on, near } });
      }
    }
    return [...best.values()].map((b) => b.price);
  };
  return (x) => {
    const exact = keysOf(x).flatMap((key) => [...(groups.get(key)?.values() ?? [])]);
    const found = new Map([...nearOf(x), ...exact].map((p) => [supplierKey(p.supplier), p]));
    const prices = [...found.values()].sort(byPrice);
    const [low, high] = [prices[0], prices.at(-1)];
    // Un écart énorme vient d'un autre conditionnement : seul le plus récent se dit.
    return low && high && (high.cents - low.cents) * 100 > low.cents * GAP_MAX_PERCENT
      ? [...prices].sort((a, b) => b.on.localeCompare(a.on)).slice(0, 1)
      : prices;
  };
}

/** Où commander : là où c'est le moins cher, sinon le fournisseur de sa bibliothèque. */
export const supplierFor = (x: {
  supplier: string | null;
  paid?: readonly SupplierPrice[];
}): string | null => x.paid?.[0]?.supplier ?? x.supplier?.trim() ?? null;
