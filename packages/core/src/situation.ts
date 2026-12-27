/**
 * Factures de situation (lot 111 C2b, ADR 0483) : avancement cumulé par partie du devis signé.
 * Chaque situation ne facture que la différence avec les précédentes ; les acomptes déjà payés
 * sont repris au prorata de l'avancement (résorption). Même calcul en base
 * (`public.artisan_issue_situation`), qui fait foi ; ici pour l'aperçu à l'écran.
 * Calculs en centimes exacts (BigInt). TODO(legal) : résorption des acomptes et arrondis à faire
 * valider par l'expert-comptable.
 *
 * Poste par poste (F-416, ADR 0585) : dès qu'un poste a son propre avancement (clé `ligne:<n>`),
 * toute la situation se lit poste par poste, et le fait de chaque poste est arrondi au centime. Le
 * tableau joint à la facture tombe alors juste, ligne à ligne.
 *
 * Avenants signés (lot 112 F2, F-296, ADR 0489) : une partie par avenant (ses plus-values, sans la
 * remise du devis, avancement en % jamais en baisse, clé `avenant:<id>`) ; ses moins-values sont
 * déduites en entier dès la première situation qui suit sa signature ; son acompte payé est repris
 * au prorata de l'avancement de sa partie. TODO(legal) : présentation d'une situation avec
 * avenants à faire valider.
 */

import type { VatPart } from "./invoice";

export type SituationLine = {
  /** Rang de la ligne dans le devis : son avancement propre a la clé `ligne:<rang>`. */
  position?: number;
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

const LINE_PREFIX = "ligne:";

/** Clé de l'avancement d'un poste. */
export const situationLineKey = (position: number) => `${LINE_PREFIX}${position}`;

/** Vrai si l'avancement est suivi poste par poste, et non partie par partie. */
export function situationByLine(progress: Readonly<Record<string, number>>): boolean {
  return Object.keys(progress).some((key) => key.startsWith(LINE_PREFIX));
}

const clampPercent = (value: number | undefined) =>
  Math.min(SITUATION_MAX_PERCENT, Math.max(0, Math.trunc(value ?? 0)));

/** Avancement cumulé d'un poste : le sien, sinon celui de sa partie. */
export function situationLinePercent(
  line: SituationLine,
  progress: Readonly<Record<string, number>>,
): number {
  const own = line.position === undefined ? undefined : progress[situationLineKey(line.position)];
  return clampPercent(own ?? progress[keyOf(line.section)]);
}

/** Fait HT d'un poste, arrondi au centime. */
export function situationDoneHtCents(totalHtCents: number, percent: number): number {
  return roundSigned(BigInt(totalHtCents) * BigInt(percent), 100n);
}

/**
 * Avancement d'une partie dont les postes n'avancent pas ensemble : moyenne pondérée par les
 * montants, arrondie à l'entier inférieur (100 % seulement si tout est fait).
 */
export function situationPartPercent(
  key: string,
  lines: readonly SituationLine[],
  progress: Readonly<Record<string, number>>,
): number {
  let ht = 0n;
  let done = 0n;
  for (const line of lines) {
    if (line.isOption || keyOf(line.section) !== key) continue;
    ht += BigInt(line.totalHtCents);
    done += BigInt(line.totalHtCents) * BigInt(situationLinePercent(line, progress));
  }
  return ht > 0n ? Number(done / ht) : 0;
}

/**
 * Avancement poste par poste tiré d'un avancement par partie : chaque poste prend celui de sa
 * partie, sans jamais reculer. Les parties des avenants gardent le leur.
 */
export function situationProgressByLine(
  lines: readonly SituationLine[],
  progress: Readonly<Record<string, number>>,
): Record<string, number> {
  const out: Record<string, number> = {};
  const parts = new Set(lines.map((line) => keyOf(line.section)));
  for (const [key, value] of Object.entries(progress)) {
    if (!key.startsWith(LINE_PREFIX) && !parts.has(key)) out[key] = value;
  }
  for (const line of lines) {
    if (line.isOption || line.position === undefined || line.totalHtCents <= 0) continue;
    out[situationLineKey(line.position)] = situationLinePercent(line, progress);
  }
  return out;
}

/**
 * Avancement saisi partie par partie (application) sur un chantier déjà suivi poste par poste : les
 * postes en retard d'une partie avancée la rattrapent, aucun ne recule. Même règle que la base.
 */
export function situationCatchUp(
  lines: readonly SituationLine[],
  previous: Readonly<Record<string, number>>,
  parts: Readonly<Record<string, number>>,
): Record<string, number> {
  if (!situationByLine(previous)) return { ...parts };
  const out = situationProgressByLine(lines, { ...previous, ...parts });
  for (const line of lines) {
    if (line.position === undefined) continue;
    const key = situationLineKey(line.position);
    if (out[key] === undefined) continue;
    const before = situationLinePercent(line, previous);
    const part = clampPercent(parts[keyOf(line.section)]);
    const raised = part > clampPercent(previous[keyOf(line.section)]);
    out[key] = raised ? Math.max(before, part) : before;
  }
  return out;
}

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
  /**
   * Avancement cumulé en % entiers, par partie (clé de `situationGroups`) ou par poste
   * (`situationLineKey`) ; absent = 0.
   */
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
 * Montants d'une situation. Pour chaque taux : travaux faits HT (lignes × leur avancement, ou celui
 * de leur partie), ramenés à la base du devis après remise, puis diminués de la part des acomptes
 * (× (TTC − acomptes) ÷ TTC). Avenants : plus-values × avancement de leur partie × (TTC des plus −
 * acompte de l'avenant) ÷ TTC des plus, arrondi par avenant et par taux, moins les moins-values en
 * entier. TVA du cumul arrondie au centime (la moitié loin de zéro) ; la situation facture le cumul
 * moins les situations précédentes (jamais en négatif sur un taux).
 */
export function situationAmounts(input: SituationInput): SituationAmounts {
  const total = BigInt(Math.max(0, input.quoteTotalTtcCents));
  const deposits = BigInt(Math.min(Math.max(0, input.depositsTtcCents), input.quoteTotalTtcCents));
  const pct = (key: string) => clampPercent(input.progress[key]);
  const byLine = situationByLine(input.progress);
  const amendments = input.amendments ?? [];

  const lines = new Map<number, bigint>();
  const done = new Map<number, bigint>();
  let gross = 0;
  let work = 0n;
  for (const line of input.lines) {
    if (line.isOption) continue;
    const ht = BigInt(line.totalHtCents);
    const p = situationLinePercent(line, input.progress);
    // Poste par poste : le fait de chaque poste est d'abord arrondi au centime.
    const made = byLine
      ? BigInt(situationDoneHtCents(line.totalHtCents, p)) * 100n
      : ht * BigInt(p);
    lines.set(line.vatRateBp, (lines.get(line.vatRateBp) ?? 0n) + ht);
    done.set(line.vatRateBp, (done.get(line.vatRateBp) ?? 0n) + made);
    gross += line.totalHtCents;
    work += made;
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
      groups.every(
        (g) => situationPartPercent(g.key, input.lines, input.progress) === SITUATION_MAX_PERCENT,
      ) &&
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
