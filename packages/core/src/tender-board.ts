/**
 * Appels d'offres en cartes (lot 103, F-247, ADR 0445) : jours avant la remise, avancement par
 * lot et chiffres de la liste. Les totaux restent ceux de `tenderTotals` (dpgf-totals.ts).
 */
import { daysUntil } from "./expiry";
import { type TenderLineAmounts, tenderTotals } from "./dpgf-totals";
import { parisToday } from "./project";

/** Remise proche : l'anneau des jours passe au rouge à partir de ce nombre de jours. */
export const TENDER_DUE_URGENT_DAYS = 3;

export type TenderStatus = "en_cours" | "envoye" | "retenu" | "perdu";

/** Jours avant la date de remise (jour de Paris), négatif si elle est passée ; null sans date. */
export function tenderDaysLeft(dueOn: string | null, now: Date = new Date()): number | null {
  if (!dueOn) return null;
  return daysUntil(dueOn, parisToday(now));
}

/**
 * Chiffres en tête de la liste : dossiers à rendre, jours avant la prochaine remise (dossiers en
 * cours dont la date n'est pas passée), et dossiers retenus parmi ceux rendus.
 */
export function tenderListFigures(
  rows: readonly { status: string; due_on: string | null }[],
  now: Date = new Date(),
): { toSubmit: number; nextDueDays: number | null; submitted: number; won: number } {
  let toSubmit = 0;
  let nextDueDays: number | null = null;
  let submitted = 0;
  let won = 0;
  for (const r of rows) {
    if (r.status === "en_cours") {
      toSubmit++;
      const days = tenderDaysLeft(r.due_on, now);
      if (days !== null && days >= 0 && (nextDueDays === null || days < nextDueDays)) {
        nextDueDays = days;
      }
    } else {
      submitted++;
      if (r.status === "retenu") won++;
    }
  }
  return { toSubmit, nextDueDays, submitted, won };
}

export type TenderLotLine = {
  kind: "titre" | "poste";
  lot: string | null;
  /** Intitulé de la ligne : celui d'un titre sert de nom au lot quand le lot n'est qu'un numéro. */
  designation?: string | null;
  quantityMilli: number | null;
  unitPriceHtCents: number | null;
};

/**
 * Avancement de chaque lot, dans l'ordre du DPGF : postes et postes chiffrés (quantité et prix).
 * `name` : l'intitulé du premier titre du lot s'il y en a un, sinon le lot tel quel.
 */
export function tenderLotProgress(
  lines: readonly TenderLotLine[],
): { lot: string; name: string; posts: number; priced: number }[] {
  const names = new Map<string, string>();
  for (const l of lines) {
    const key = l.lot?.trim() || "";
    const title = l.designation?.trim();
    if (l.kind === "titre" && key && title && !names.has(key)) names.set(key, title);
  }
  const lots = new Map<string, { posts: number; priced: number }>();
  for (const l of lines) {
    if (l.kind !== "poste") continue;
    const key = l.lot?.trim() || "";
    const lot = lots.get(key) ?? { posts: 0, priced: 0 };
    lot.posts++;
    if (l.quantityMilli !== null && l.unitPriceHtCents !== null) lot.priced++;
    lots.set(key, lot);
  }
  return [...lots].map(([lot, v]) => ({ lot, name: names.get(lot) ?? lot, ...v }));
}

/** Ce qu'affiche la carte d'un appel d'offres : avancement, total HT et noms des lots chiffrés. */
export function tenderCardProgress(
  lines: readonly (TenderLineAmounts & TenderLotLine)[],
  vatRateBp: number,
): { posts: number; priced: number; totalHtCents: number; lots: string[] } {
  const totals = tenderTotals(lines, vatRateBp);
  return {
    posts: totals.posts,
    priced: totals.priced,
    totalHtCents: totals.totalHtCents,
    lots: tenderLotProgress(lines)
      .map((p) => p.name)
      .filter(Boolean),
  };
}
