/**
 * Factures de situation (lot 111 C2b, ADR 0483) : avancement cumulé par partie du devis signé.
 * Chaque situation ne facture que la différence avec les précédentes ; les acomptes déjà payés
 * sont repris au prorata de l'avancement (résorption). Même calcul en base
 * (`public.artisan_issue_situation`), qui fait foi ; ici pour l'aperçu à l'écran.
 * Calculs en centimes exacts (BigInt). TODO(legal) : résorption des acomptes et arrondis à faire
 * valider par l'expert-comptable.
 *
 * Avenants signés (lot 112 F2, F-296, ADR 0489) : une partie par avenant (ses plus-values, sans la
 * remise du devis, avancement en % jamais en baisse, clé `avenant:<id>`) ; ses moins-values sont
 * déduites en entier dès la première situation qui suit sa signature ; son acompte payé est repris
 * au prorata de l'avancement de sa partie. TODO(legal) : présentation d'une situation avec
 * avenants à faire valider.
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

/** Arrondi au plus proche, la moitié loin de zéro (comme round() en base), signé. */
function roundSigned(numerator: bigint, denominator: bigint): number {
  return numerator < 0n ? -roundDiv(-numerator, denominator) : roundDiv(numerator, denominator);
}

/** Montant HT d'une ligne d'avenant, par taux. */
export type SituationAmendmentLine = { vatRateBp: number; totalHtCents: number };

/**
 * Avenant signé repris dans les situations (lot 112 F2). Seuls les avenants signés avant la
 * situation comptent (en base : `status = 'signe'`).
 */
export type SituationAmendment = {
  /** Clé de sa partie dans `progress` : `avenant:<id de l'avenant>`. */
  key: string;
  /** Libellé affiché, « Avenant n° 2 ». */
  label: string;
  /** Lignes en plus : elles avancent avec le % de la partie, sans la remise du devis. */
  plusLines: readonly SituationAmendmentLine[];
  /** Lignes en moins : déduites en entier (100 %), sans curseur. */
  moinsLines: readonly SituationAmendmentLine[];
  /** Acompte payé de cet avenant, TTC (repris sur sa partie seulement). */
  depositsTtcCents: number;
};

/** Partie d'avenant dans le résultat (aperçu de l'écran, document). */
export type SituationAmendmentPart = {
  key: string;
  label: string;
  /** Marché HT de la partie (plus-values). */
  plusHtCents: number;
  percent: number;
  /** Fait HT cumulé de la partie (plus-values × %). */
  workHtCents: number;
  /** Moins-values déduites en entier. */
  moinsHtCents: number;
};

/** TTC des lignes en plus d'un avenant : base par taux + TVA arrondie par taux. */
export function situationAmendmentPlusTtcCents(lines: readonly SituationAmendmentLine[]): number {
  const bases = new Map<number, number>();
  for (const l of lines) bases.set(l.vatRateBp, (bases.get(l.vatRateBp) ?? 0) + l.totalHtCents);
  let ttc = 0;
  for (const [rate, base] of bases) ttc += base + roundSigned(BigInt(base) * BigInt(rate), 10_000n);
  return ttc;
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
  /** Avenants signés (lot 112 F2) ; absent ou vide = calcul d'avant, inchangé. */
  amendments?: readonly SituationAmendment[];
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
  /** Toutes les parties à 100 % (devis et avenants) : le dernier pourcentage se facture avec le solde. */
  complete: boolean;
  /** Parties des avenants, dans l'ordre donné. */
  amendments: SituationAmendmentPart[];
  /** Moins-values des avenants, déduites en entier (HT). */
  moinsHtCents: number;
};

/**
 * Montants d'une situation. Pour chaque taux : travaux faits HT (lignes × avancement de leur
 * partie), ramenés à la base du devis après remise, puis diminués de la part des acomptes
 * (× (TTC − acomptes) ÷ TTC). Avenants : plus-values × avancement de leur partie × (TTC des plus −
 * acompte de l'avenant) ÷ TTC des plus, arrondi par avenant et par taux, moins les moins-values en
 * entier. TVA du cumul arrondie au centime (la moitié loin de zéro) ; la situation facture le cumul
 * moins les situations précédentes (jamais en négatif sur un taux).
 */
export function situationAmounts(input: SituationInput): SituationAmounts {
  const total = BigInt(Math.max(0, input.quoteTotalTtcCents));
  const deposits = BigInt(Math.min(Math.max(0, input.depositsTtcCents), input.quoteTotalTtcCents));
  const pct = (key: string) =>
    Math.min(SITUATION_MAX_PERCENT, Math.max(0, Math.trunc(input.progress[key] ?? 0)));
  const percentOf = (section: string | null) => pct(keyOf(section));
  const amendments = input.amendments ?? [];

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

  // Avenants : part cumulée par taux (plus-values faites, acompte repris) et moins-values.
  const extra = new Map<number, number>();
  const add = (rate: number, value: number) => extra.set(rate, (extra.get(rate) ?? 0) + value);
  const parts: SituationAmendmentPart[] = [];
  let moinsHtCents = 0;
  for (const a of amendments) {
    const p = pct(a.key);
    const plusTtc = BigInt(Math.max(0, situationAmendmentPlusTtcCents(a.plusLines)));
    const deposit = BigInt(Math.min(Math.max(0, a.depositsTtcCents), Number(plusTtc)));
    const plusByRate = new Map<number, number>();
    for (const l of a.plusLines) {
      plusByRate.set(l.vatRateBp, (plusByRate.get(l.vatRateBp) ?? 0) + l.totalHtCents);
    }
    let plusHt = 0;
    let plusWork = 0n;
    for (const [rate, ht] of plusByRate) {
      plusHt += ht;
      plusWork += BigInt(ht) * BigInt(p);
      add(
        rate,
        plusTtc > 0n
          ? roundDiv(BigInt(ht) * BigInt(p) * (plusTtc - deposit), 100n * plusTtc)
          : roundDiv(BigInt(ht) * BigInt(p), 100n),
      );
    }
    let moins = 0;
    for (const l of a.moinsLines) {
      add(l.vatRateBp, -l.totalHtCents);
      moins += l.totalHtCents;
    }
    moinsHtCents += moins;
    gross += plusHt - moins;
    work += plusWork - BigInt(moins) * 100n;
    parts.push({
      key: a.key,
      label: a.label,
      plusHtCents: plusHt,
      percent: p,
      workHtCents: roundDiv(plusWork, 100n),
      moinsHtCents: moins,
    });
  }

  const previous = new Map<number, { base: number; tva: number }>();
  for (const part of input.previous) {
    const sum = previous.get(part.rateBp) ?? { base: 0, tva: 0 };
    sum.base += part.baseHtCents;
    sum.tva += part.tvaCents;
    previous.set(part.rateBp, sum);
  }

  const quoteBases = new Map(input.quoteVat.map((part) => [part.rateBp, part.baseHtCents]));
  const rates = [...new Set([...quoteBases.keys(), ...extra.keys()])].sort((a, b) => a - b);
  const vat: VatPart[] = [];
  for (const rate of rates) {
    const linesHt = lines.get(rate) ?? 0n;
    const quoteBase = quoteBases.get(rate);
    const quotePart =
      quoteBase !== undefined && linesHt > 0n && total > 0n
        ? roundDiv(
            (done.get(rate) ?? 0n) * BigInt(quoteBase) * (total - deposits),
            100n * linesHt * total,
          )
        : 0;
    const cumulBase = quotePart + (extra.get(rate) ?? 0);
    const cumulTva = roundSigned(BigInt(cumulBase) * BigInt(rate), 10_000n);
    const before = previous.get(rate) ?? { base: 0, tva: 0 };
    const baseHtCents = Math.max(0, cumulBase - before.base);
    const tvaCents = Math.max(0, cumulTva - before.tva);
    if (baseHtCents > 0 || tvaCents > 0) vat.push({ rateBp: rate, baseHtCents, tvaCents });
  }
  const totalHtCents = vat.reduce((s, v) => s + v.baseHtCents, 0);
  const totalTvaCents = vat.reduce((s, v) => s + v.tvaCents, 0);
  const positiveWork = work > 0n ? work : 0n;
  const workHtCents = gross > 0 ? roundDiv(positiveWork, 100n) : 0;
  const groups = situationGroups(input.lines);
  return {
    vat,
    totalHtCents,
    totalTvaCents,
    totalTtcCents: totalHtCents + totalTvaCents,
    workHtCents,
    workPercent:
      gross > 0 ? Math.min(SITUATION_MAX_PERCENT, Number(positiveWork / BigInt(gross))) : 0,
    complete:
      groups.length > 0 &&
      groups.every((g) => percentOf(g.title) === SITUATION_MAX_PERCENT) &&
      parts.every((p) => p.plusHtCents <= 0 || p.percent === SITUATION_MAX_PERCENT),
    amendments: parts,
    moinsHtCents,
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
