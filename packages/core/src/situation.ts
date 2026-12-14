/**
 * Factures de situation (lot 111 C2b, ADR 0483) : avancement cumulé par partie du devis signé.
 * Chaque situation ne facture que la différence avec les précédentes ; les acomptes déjà payés
 * sont repris au prorata de l'avancement (résorption). Même calcul en base
 * (`public.artisan_issue_situation`), qui fait foi ; ici pour l'aperçu à l'écran.
 * Calculs en centimes exacts (BigInt). TODO(legal) : résorption des acomptes et arrondis à faire
 * valider par l'expert-comptable.
 */

import type { VatPart } from "./invoice";

export type SituationLine = {
  /** Partie du devis ; null pour les lignes sans partie. */
  section: string | null;
  totalHtCents: number;
  vatRateBp: number;
  /** Ligne en option : hors total, donc hors avancement. */
  isOption?: boolean;
};

export type SituationGroup = {
  /** Clé de la partie (son nom, « » pour les lignes sans partie). */
  key: string;
  title: string | null;
  /** Total HT des lignes de la partie (avant remise). */
  htCents: number;
};

/** Plus grand avancement cumulé possible pour une partie, en %. */
export const SITUATION_MAX_PERCENT = 100;

const keyOf = (section: string | null) => section?.trim() ?? "";

/** Parties du devis, dans l'ordre de leur première ligne ; options exclues, parties vides omises. */
export function situationGroups(lines: readonly SituationLine[]): SituationGroup[] {
  const groups = new Map<string, SituationGroup>();
  for (const line of lines) {
    if (line.isOption) continue;
    const key = keyOf(line.section);
    const group = groups.get(key) ?? { key, title: key || null, htCents: 0 };
    group.htCents += line.totalHtCents;
    groups.set(key, group);
  }
  return [...groups.values()].filter((g) => g.htCents > 0);
}

function roundDiv(numerator: bigint, denominator: bigint): number {
  return Number((numerator * 2n + denominator) / (denominator * 2n));
}

export type SituationInput = {
  lines: readonly SituationLine[];
  /** TVA du devis signé (remise déjà répartie entre les taux). */
  quoteVat: readonly VatPart[];
  quoteTotalTtcCents: number;
  /** Acomptes payés (signature et démarrage), TTC. */
  depositsTtcCents: number;
  /** Avancement cumulé par partie (clé de `situationGroups`), en % entiers ; absent = 0. */
  progress: Readonly<Record<string, number>>;
  /** Parts de TVA de toutes les situations déjà émises. */
  previous: readonly VatPart[];
};

export type SituationAmounts = {
  /** Parts de TVA de cette situation (différence avec les précédentes). */
  vat: VatPart[];
  totalHtCents: number;
  totalTvaCents: number;
  totalTtcCents: number;
  /** Travaux faits, HT avant remise et acomptes, et part du devis (0 à 100). */
  workHtCents: number;
  workPercent: number;
  /** Toutes les parties à 100 % : le dernier pourcentage se facture avec le solde. */
  complete: boolean;
};

/**
 * Montants d'une situation. Pour chaque taux : travaux faits HT (lignes × avancement de leur
 * partie), ramenés à la base du devis après remise, puis diminués de la part des acomptes
 * (× (TTC − acomptes) ÷ TTC). TVA du cumul arrondie au centime ; la situation facture le cumul
 * moins les situations précédentes (jamais en négatif sur un taux).
 */
export function situationAmounts(input: SituationInput): SituationAmounts {
  const total = BigInt(Math.max(0, input.quoteTotalTtcCents));
  const deposits = BigInt(Math.min(Math.max(0, input.depositsTtcCents), input.quoteTotalTtcCents));
  const percentOf = (section: string | null) =>
    Math.min(SITUATION_MAX_PERCENT, Math.max(0, Math.trunc(input.progress[keyOf(section)] ?? 0)));

  const lines = new Map<number, bigint>();
  const done = new Map<number, bigint>();
  let gross = 0;
  let work = 0n;
  for (const line of input.lines) {
    if (line.isOption) continue;
    const ht = BigInt(line.totalHtCents);
    const p = BigInt(percentOf(line.section));
    lines.set(line.vatRateBp, (lines.get(line.vatRateBp) ?? 0n) + ht);
    done.set(line.vatRateBp, (done.get(line.vatRateBp) ?? 0n) + ht * p);
    gross += line.totalHtCents;
    work += ht * p;
  }
  const previous = new Map<number, { base: number; tva: number }>();
  for (const part of input.previous) {
    const sum = previous.get(part.rateBp) ?? { base: 0, tva: 0 };
    sum.base += part.baseHtCents;
    sum.tva += part.tvaCents;
    previous.set(part.rateBp, sum);
  }

  const vat: VatPart[] = [];
  for (const part of [...input.quoteVat].sort((a, b) => a.rateBp - b.rateBp)) {
    const linesHt = lines.get(part.rateBp) ?? 0n;
    const cumulBase =
      linesHt > 0n && total > 0n
        ? roundDiv(
            (done.get(part.rateBp) ?? 0n) * BigInt(part.baseHtCents) * (total - deposits),
            100n * linesHt * total,
          )
        : 0;
    const cumulTva = roundDiv(BigInt(cumulBase) * BigInt(part.rateBp), 10_000n);
    const before = previous.get(part.rateBp) ?? { base: 0, tva: 0 };
    const baseHtCents = Math.max(0, cumulBase - before.base);
    const tvaCents = Math.max(0, cumulTva - before.tva);
    if (baseHtCents > 0 || tvaCents > 0) vat.push({ rateBp: part.rateBp, baseHtCents, tvaCents });
  }
  const totalHtCents = vat.reduce((s, v) => s + v.baseHtCents, 0);
  const totalTvaCents = vat.reduce((s, v) => s + v.tvaCents, 0);
  const workHtCents = gross > 0 ? roundDiv(work, 100n) : 0;
  const groups = situationGroups(input.lines);
  return {
    vat,
    totalHtCents,
    totalTvaCents,
    totalTtcCents: totalHtCents + totalTvaCents,
    workHtCents,
    workPercent: gross > 0 ? Number(work / BigInt(gross)) : 0,
    complete:
      groups.length > 0 && groups.every((g) => percentOf(g.title) === SITUATION_MAX_PERCENT),
  };
}

/** Facture d'un chantier, pour le reste à facturer au solde. */
export type ChantierInvoiceAmount = {
  id: string;
  kind: string;
  totalTtcCents: number;
  creditedInvoiceId: string | null;
};

/**
 * Ce qui, en plus des paiements, réduit le solde (comme `app.quote_balance`) : les situations
 * émises et les avoirs, sauf ceux qui annulent une situation (ils réduisent la situation).
 */
export function balanceDeductionsCents(invoices: readonly ChantierInvoiceAmount[]): number {
  const situations = new Set(invoices.filter((i) => i.kind === "situation").map((i) => i.id));
  return invoices.reduce(
    (sum, i) =>
      i.kind === "situation" ||
      (i.kind === "avoir" && !(i.creditedInvoiceId && situations.has(i.creditedInvoiceId)))
        ? sum + i.totalTtcCents
        : sum,
    0,
  );
}
