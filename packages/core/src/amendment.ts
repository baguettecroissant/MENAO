/**
 * Avenants (lot 112 F, F-295, ADR 0488) : un changement pendant les travaux, ajouté au devis signé
 * sans jamais le modifier. Lignes en plus (plus-values) et en moins (moins-values), toujours en
 * quantités et prix positifs ; le sens porte le signe. Total du chantier = devis signé + avenants
 * signés ; le solde reste calculé en base (`app.quote_balance`, CLAUDE.md règle 5). Mêmes calculs
 * en base (`app.amendment_totals`), qui fait foi.
 * TODO(legal) : mentions obligatoires de l'avenant (référence au devis, ce qui change, nouveau prix,
 * nouveau délai) et délai de rétractation d'un avenant signé hors établissement, à faire relire.
 */

import { AMENDMENT_OPEN_STATUSES as OPEN_STATUSES, canAmend } from "./amendment-status";
import type { ChantierStatus } from "./chantier-state";
import { depositInvoiceVat, type VatPart } from "./invoice";
import {
  formatQuantity,
  lineTotalHtCents,
  type QuoteLineType,
  type QuoteUnit,
  type VoiceLine,
} from "./quote";

export type AmendmentDirection = "plus" | "moins";
export const AMENDMENT_DIRECTIONS = ["plus", "moins"] as const;

export type AmendmentLine = {
  direction: AmendmentDirection;
  type: QuoteLineType;
  designation: string;
  description?: string | null;
  /** Quantité ajoutée ou retirée, toujours positive. */
  quantityMilli: number;
  unit: QuoteUnit;
  unitPriceHtCents: number;
  vatRateBp: number;
  /** Ligne du devis signé reprise (moins-value ou changement de quantité). */
  quoteLineId?: string | null;
};

export type AmendmentTotals = {
  plusHtCents: number;
  moinsHtCents: number;
  /** Plus-values − moins-values : négatif pour une moins-value. */
  totalHtCents: number;
  totalTvaCents: number;
  totalTtcCents: number;
  /** Base et TVA par taux, signées. */
  vat: VatPart[];
};

/**
 * Avenant possible entre la signature du devis et la réception des travaux. Liste dans
 * amendment-status.ts (sans import, lue aussi par les Edge Functions), vérifiée ici.
 */
export const AMENDMENT_OPEN_STATUSES = OPEN_STATUSES satisfies readonly ChantierStatus[];
export { canAmend };

/** Plus d'avenants par devis : au-delà, un nouveau devis est plus clair. */
export const AMENDMENT_MAX_PER_QUOTE = 20;
export const AMENDMENT_MAX_LINES = 50;
export const AMENDMENT_MAX_EXTRA_DAYS = 120;

/** Division arrondie au plus proche, la moitié loin de zéro (TVA négative symétrique). */
function roundSigned(numerator: bigint, denominator: bigint): number {
  const sign = numerator < 0n ? -1n : 1n;
  const abs = numerator * sign;
  return Number(((abs * 2n + denominator) / (denominator * 2n)) * sign);
}

const signOf = (direction: AmendmentDirection) => (direction === "moins" ? -1 : 1);

export function amendmentLineHtCents(line: AmendmentLine): number {
  return lineTotalHtCents(line.quantityMilli, line.unitPriceHtCents);
}

export function amendmentTotals(lines: readonly AmendmentLine[]): AmendmentTotals {
  let plusHtCents = 0;
  let moinsHtCents = 0;
  const bases = new Map<number, number>();
  for (const line of lines) {
    const ht = amendmentLineHtCents(line);
    if (line.direction === "moins") moinsHtCents += ht;
    else plusHtCents += ht;
    bases.set(line.vatRateBp, (bases.get(line.vatRateBp) ?? 0) + signOf(line.direction) * ht);
  }
  const vat = [...bases.entries()]
    .sort(([a], [b]) => a - b)
    .filter(([, base]) => base !== 0)
    .map(([rateBp, baseHtCents]) => ({
      rateBp,
      baseHtCents,
      tvaCents: roundSigned(BigInt(baseHtCents) * BigInt(rateBp), 10_000n),
    }));
  const totalTvaCents = vat.reduce((sum, v) => sum + v.tvaCents, 0);
  const totalHtCents = plusHtCents - moinsHtCents;
  return {
    plusHtCents,
    moinsHtCents,
    totalHtCents,
    totalTvaCents,
    totalTtcCents: totalHtCents + totalTvaCents,
    vat,
  };
}

/** Total du chantier : devis signé + avenants signés (TTC). */
export function chantierTotalTtcCents(
  quoteTotalTtcCents: number,
  signedAmendmentsTtcCents: readonly number[],
): number {
  return signedAmendmentsTtcCents.reduce((sum, v) => sum + v, quoteTotalTtcCents);
}

export type AmendmentPaymentMode = "solde" | "acompte";
export const AMENDMENT_PAYMENT_MODES = ["solde", "acompte"] as const;

/**
 * Paiement de l'avenant : ajouté au solde par défaut ; en option, un acompte à la signature (au
 * centime inférieur, comme l'échéancier), le reste au solde. Une moins-value n'a pas d'acompte.
 */
export function amendmentPayment(
  totalTtcCents: number,
  payment: { mode: AmendmentPaymentMode; depositPercent?: number },
): { depositCents: number; toBalanceCents: number } {
  const percent = payment.mode === "acompte" ? (payment.depositPercent ?? 0) : 0;
  const depositCents =
    totalTtcCents > 0 && percent > 0 ? Math.floor((totalTtcCents * percent) / 100) : 0;
  return { depositCents, toBalanceCents: totalTtcCents - depositCents };
}

export const isValidAmendmentDepositPercent = (value: number) =>
  Number.isInteger(value) && value >= 1 && value <= 99;

/** Parts d'un même sens (bases > 0 ou < 0), en valeur absolue, dans l'ordre des taux. */
function partsOfSign(vat: readonly VatPart[], sign: 1 | -1): VatPart[] {
  return vat
    .filter((v) => Math.sign(v.baseHtCents) === sign)
    .map((v) => ({
      rateBp: v.rateBp,
      baseHtCents: sign * v.baseHtCents,
      tvaCents: sign * v.tvaCents,
    }));
}

function shareVat(parts: readonly VatPart[], amountCents: number): VatPart[] {
  const total = parts.reduce((s, v) => s + v.baseHtCents + v.tvaCents, 0);
  return depositInvoiceVat(parts, total, amountCents);
}

/**
 * Facture d'acompte d'un avenant (lot 112 F2) : le montant payé réparti entre les taux en plus de
 * l'avenant (bases positives), au prorata de leur TTC, comme l'acompte du devis
 * (`depositInvoiceVat`). Même calcul en base (`app.amendment_share_vat`).
 */
export function amendmentDepositVat(vat: readonly VatPart[], depositCents: number): VatPart[] {
  return shareVat(partsOfSign(vat, 1), depositCents);
}

/**
 * Avoir de trop-perçu (lot 112 F2) : le montant réparti entre les taux en moins de l'avenant
 * (bases négatives, en valeur absolue), au prorata de leur TTC. Même calcul en base.
 * TODO(legal) : ventilation de la TVA de l'avoir après une moins-value à faire valider.
 */
export function amendmentCreditVat(vat: readonly VatPart[], amountCents: number): VatPart[] {
  return shareVat(partsOfSign(vat, -1), amountCents);
}

/** Trop-perçu : ce que le client a payé en trop quand le reste à facturer devient négatif. */
export const overpaymentCents = (balanceCents: number) => Math.max(0, -balanceCents);

/**
 * Factures créditées par l'avoir de trop-perçu : de la plus récente à la plus ancienne (ordre
 * donné), chacune jusqu'à son reste non crédité. Ce qui dépasse le total des restes n'est pas
 * réparti (en base, la signature n'émet alors que ce qui tient).
 */
export function overpaymentAllocation(
  invoices: readonly { invoiceId: string; remainingCents: number }[],
  amountCents: number,
): { invoiceId: string; amountCents: number }[] {
  const out: { invoiceId: string; amountCents: number }[] = [];
  let left = Math.max(0, amountCents);
  for (const invoice of invoices) {
    if (left <= 0) break;
    const share = Math.min(left, Math.max(0, invoice.remainingCents));
    if (share <= 0) continue;
    out.push({ invoiceId: invoice.invoiceId, amountCents: share });
    left -= share;
  }
  return out;
}

export type SignedQuoteLine = {
  id: string;
  type: QuoteLineType;
  designation: string;
  quantityMilli: number;
  unit: QuoteUnit;
  unitPriceHtCents: number;
  vatRateBp: number;
};

/**
 * Lignes d'avenant tirées de la dictée (lignes du devis signé envoyées dans l'ordre) : une ligne
 * nouvelle devient une plus-value ; une quantité changée, la différence au prix du devis ; un
 * nouveau prix, la ligne retirée puis la nouvelle ajoutée ; une ligne retirée, une moins-value
 * complète. Rien quand la dictée ne change rien.
 */
export function amendmentLinesFromVoice(
  signed: readonly SignedQuoteLine[],
  voice: readonly VoiceLine[],
  removes: readonly number[],
): AmendmentLine[] {
  const out: AmendmentLine[] = [];
  const full = (line: SignedQuoteLine, direction: AmendmentDirection): AmendmentLine => ({
    direction,
    type: line.type,
    designation: line.designation,
    description: null,
    quantityMilli: line.quantityMilli,
    unit: line.unit,
    unitPriceHtCents: line.unitPriceHtCents,
    vatRateBp: line.vatRateBp,
    quoteLineId: line.id,
  });
  for (const v of voice) {
    const old = v.replaces === undefined ? undefined : signed[v.replaces];
    if (!old) {
      out.push({
        direction: "plus",
        type: v.type,
        designation: v.designation,
        description: v.description.trim() || null,
        quantityMilli: v.quantityMilli,
        unit: v.unit,
        unitPriceHtCents: v.unitPriceHtCents,
        vatRateBp: v.vatRateBp,
        quoteLineId: null,
      });
      continue;
    }
    const price = v.keepPrice ? old.unitPriceHtCents : v.unitPriceHtCents;
    const vatRateBp = v.keepVat ? old.vatRateBp : v.vatRateBp;
    if (price !== old.unitPriceHtCents || vatRateBp !== old.vatRateBp || v.unit !== old.unit) {
      out.push(full(old, "moins"), {
        ...full(old, "plus"),
        designation: v.designation || old.designation,
        quantityMilli: v.quantityMilli,
        unit: v.unit,
        unitPriceHtCents: price,
        vatRateBp,
      });
      continue;
    }
    const diff = v.quantityMilli - old.quantityMilli;
    if (diff === 0) continue;
    out.push({
      ...full(old, diff > 0 ? "plus" : "moins"),
      designation: `${old.designation} : ${formatQuantity(old.quantityMilli)} → ${formatQuantity(v.quantityMilli)} ${old.unit}`,
      quantityMilli: Math.abs(diff),
    });
  }
  for (const index of removes) {
    const old = signed[index];
    if (old) out.push(full(old, "moins"));
  }
  return out;
}
