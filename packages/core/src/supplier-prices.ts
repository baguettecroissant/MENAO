/**
 * Ce que l'artisan paie chez ses fournisseurs (F-486, ADR 0647) : le même article retrouvé d'une
 * facture à l'autre (référence, sinon désignation, et même unité), où il coûte le moins cher, et ce
 * qui a augmenté. Rien n'est deviné : une ligne sans prix unitaire ou sans fournisseur est ignorée.
 */
import { designationKey, referenceKey } from "./library-invoices";

export type SupplierLine = {
  designation: string;
  reference: string | null;
  unit: string | null;
  quantityMilli: number | null;
  unitPriceCents: number | null;
  supplier: string | null;
  /** Jour de la facture. */
  on: string;
};

export type SupplierPrice = {
  supplier: string;
  cents: number;
  on: string;
  /** Nom écrit sur la facture, quand il ressemble sans être le même : à vérifier. */
  near?: string;
};
export type ComparedSupply = {
  designation: string;
  unit: string | null;
  /** Dernier prix payé chez chacun, le moins cher d'abord. */
  prices: SupplierPrice[];
  /** Écart entre le plus cher et le moins cher, en pourcentage du moins cher. */
  gapPercent: number;
  /** Ce qu'il aurait gagné en achetant tout au prix le plus bas. */
  savingCents: number;
  /** Hausse chez un même fournisseur, du premier au dernier achat. */
  rise: { supplier: string; percent: number; fromCents: number; toCents: number } | null;
  spentCents: number;
};
export type SupplierTotal = { supplier: string; cents: number };

const RISE_PERCENT = 5;
const GAP_PERCENT = 3;
/** Un écart plus grand vient d'un autre conditionnement, pas d'un meilleur prix. */
export const GAP_MAX_PERCENT = 150;
export const supplierKey = (name: string) => designationKey(name);

export function compareSuppliers(lines: readonly SupplierLine[]): {
  supplies: ComparedSupply[];
  suppliers: SupplierTotal[];
  savingCents: number;
} {
  type Line = SupplierLine & { unitPriceCents: number; supplier: string };
  const usable = lines.filter(
    (l): l is Line =>
      (l.unitPriceCents ?? 0) > 0 &&
      !!l.supplier?.trim() &&
      designationKey(l.designation).length > 1,
  );
  const names = new Map<string, string>();
  const totals = new Map<string, number>();
  const groups = new Map<string, Line[]>();
  // Une désignation déjà vue avec sa référence rejoint le même article.
  const refOf = new Map<string, string>();
  for (const l of usable) {
    const ref = referenceKey(l.reference);
    if (ref) refOf.set(`${designationKey(l.designation)}|${l.unit}`, ref);
  }
  for (const l of usable) {
    const who = supplierKey(l.supplier);
    if (!names.has(who)) names.set(who, l.supplier.trim());
    const cost = Math.round((l.unitPriceCents * (l.quantityMilli ?? 1000)) / 1000);
    totals.set(who, (totals.get(who) ?? 0) + cost);
    const word = `${designationKey(l.designation)}|${l.unit}`;
    const ref = referenceKey(l.reference) ?? refOf.get(word);
    const key = ref ? `r:${ref}|${l.unit}` : `d:${word}`;
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  const supplies = [...groups.values()].flatMap((all): ComparedSupply[] => {
    const sorted = [...all].sort((a, b) => a.on.localeCompare(b.on));
    const last = new Map<string, SupplierPrice>();
    const first = new Map<string, SupplierPrice>();
    for (const l of sorted) {
      const who = supplierKey(l.supplier);
      const price = { supplier: names.get(who) ?? l.supplier, cents: l.unitPriceCents, on: l.on };
      if (!first.has(who)) first.set(who, price);
      last.set(who, price);
    }
    const prices = [...last.values()].sort((a, b) => a.cents - b.cents || b.on.localeCompare(a.on));
    const [low, high, recent] = [prices[0], prices.at(-1), sorted.at(-1)];
    if (!low || !high || !recent) return [];
    const gapPercent = Math.round(((high.cents - low.cents) * 100) / low.cents);
    if (gapPercent > GAP_MAX_PERCENT) return [];
    const rise = [...last]
      .flatMap(([who, now]) => {
        const then = first.get(who) ?? now;
        const percent = Math.round(((now.cents - then.cents) * 100) / then.cents);
        return now.on > then.on && percent >= RISE_PERCENT && percent <= GAP_MAX_PERCENT
          ? [{ supplier: now.supplier, percent, fromCents: then.cents, toCents: now.cents }]
          : [];
      })
      .sort((a, b) => b.percent - a.percent)[0];
    if (gapPercent < GAP_PERCENT && !rise) return [];
    const quantity = (l: Line) => (l.quantityMilli ?? 1000) / 1000;
    return [
      {
        designation: recent.designation.trim(),
        unit: recent.unit,
        prices,
        gapPercent,
        savingCents:
          prices.length > 1
            ? Math.round(
                sorted.reduce(
                  (s, l) => s + Math.max(0, l.unitPriceCents - low.cents) * quantity(l),
                  0,
                ),
              )
            : 0,
        rise: rise ?? null,
        spentCents: Math.round(sorted.reduce((s, l) => s + l.unitPriceCents * quantity(l), 0)),
      },
    ];
  });
  supplies.sort((a, b) => b.savingCents - a.savingCents || b.spentCents - a.spentCents);
  return {
    supplies,
    suppliers: [...totals]
      .map(([who, cents]) => ({ supplier: names.get(who) ?? who, cents }))
      .sort((a, b) => b.cents - a.cents),
    savingCents: supplies.reduce((s, x) => s + x.savingCents, 0),
  };
}

export function parseSupplierLines(raw: unknown): SupplierLine[] {
  const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  return (Array.isArray(raw) ? raw : []).flatMap((item): SupplierLine[] => {
    const l = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const designation = text(l.designation);
    const on = text(l.le);
    return designation && on
      ? [
          {
            designation,
            reference: text(l.reference),
            unit: text(l.unite),
            quantityMilli: int(l.quantite_milli),
            unitPriceCents: int(l.prix_cents),
            supplier: text(l.fournisseur),
            on: on.slice(0, 10),
          },
        ]
      : [];
  });
}
