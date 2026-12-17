import {
  netToPayCents,
  retentionWorkTtcCents,
  situationRetentionCents,
  type ChantierPayments,
  type QuoteRetention,
  type RetentionView,
  type SituationInput,
} from "@menao/core";
import { fr } from "@/i18n/fr";
import { formatCents } from "./format";

/**
 * Retenue de garantie dans l'application (lot 114 F-299, finitions F-308, ADR 0492 et 0500) :
 * ce que montrent les écrans, sans réseau ni composant (testé seul). Les calculs viennent de
 * @menao/core ; la base refait tout et fait foi.
 */

/**
 * Avec des avenants, des situations ou une retenue de garantie, les paiements se lisent ligne par
 * ligne (F-297), comme sur le site (`hasDetailedPayments` de chantier-sheet).
 */
export function hasDetailedPayments(
  money: ChantierPayments | null | undefined,
): money is ChantierPayments {
  return (
    !!money &&
    (money.amendmentCount > 0 ||
      money.lines.some(
        (l) => l.kind === "situation" || l.kind === "acompte_avenant" || l.kind === "retenue",
      ))
  );
}

/** Retenue vue par le client sur son chantier : montant, paiement et réserve. */
export type ClientRetention = {
  /** Retenu (une fois réclamée : le montant à payer, comme `particulier_start_retention`). */
  amountCents: number;
  /** « Payer la retenue de garantie » : réclamée par l'artisan, sans réserve ni paiement en cours. */
  canPay: boolean;
  /** Réclamée par l'artisan (avec ou sans paiement en cours). */
  claimed: boolean;
  /** Paiement par virement en attente de confirmation. */
  inProgress: boolean;
  /** Réserve signalée et pas encore levée : date du signalement. */
  reserveAt: string | null;
  /** « Signaler une réserve » possible (pas de réserve en cours). */
  canReport: boolean;
};

/**
 * Mêmes conditions que le site (`RetentionReserve`) : rien sans retenue, à 0 ou déjà payée ; une
 * réserve en cours s'affiche à la place du formulaire.
 */
export function clientRetention(
  retention: RetentionView | null | undefined,
): ClientRetention | null {
  if (retention?.mode !== "retenue" || retention.totalCents <= 0 || retention.state === "payee") {
    return null;
  }
  const reserveAt = retention.state === "bloquee" ? (retention.reserve?.at ?? null) : null;
  const claimed = retention.state === "reclamee";
  return {
    amountCents: claimed ? retention.retainedCents : retention.totalCents,
    canPay: claimed && !retention.inProgress,
    claimed,
    inProgress: retention.inProgress,
    reserveAt,
    canReport: reserveAt === null,
  };
}

/** Réserve écrite par le client : 3 à 1 000 caractères (règle de la base). */
export const RETENTION_RESERVE_MIN = 3;
export const RETENTION_RESERVE_MAX = 1000;
export function retentionReserveValid(text: string): boolean {
  const n = text.trim().length;
  return n >= RETENTION_RESERVE_MIN && n <= RETENTION_RESERVE_MAX;
}

/**
 * Facture avec une retenue (situation, solde) : « Net à payer 1 716,00 € · retenue 132,00 € » ;
 * null sans retenue. Le total TTC de la facture reste affiché à côté.
 */
export function invoiceNetText(
  totalTtcCents: number,
  retentionCents: number | null | undefined,
): string | null {
  if (!retentionCents || retentionCents <= 0) return null;
  return fr.proInvoices.netToPay(
    formatCents(netToPayCents(totalTtcCents, retentionCents)),
    formatCents(retentionCents),
  );
}

/**
 * Retenues déjà prises (situations et solde) et avoirs du devis hors avenants, lus sur ses
 * factures : les entrées de `app.invoice_retention` (`app.retention_credits_cents`).
 */
export function situationRetentionInputs(
  invoices: readonly {
    kind: string;
    totalTtcCents: number;
    retentionCents: number | null;
    amendmentId: string | null;
  }[],
): { previousCents: number; creditsCents: number } {
  let previousCents = 0;
  let creditsCents = 0;
  for (const i of invoices) {
    if (i.kind === "situation" || i.kind === "solde") previousCents += i.retentionCents ?? 0;
    else if (i.kind === "avoir" && i.amendmentId === null) creditsCents += i.totalTtcCents;
  }
  return { previousCents, creditsCents };
}

export type SituationRetentionPreview =
  | { mode: "retenue"; percent: number; cents: number; netCents: number }
  | { mode: "caution" }
  | null;

/**
 * Retenue de la situation à l'aperçu, comme le déclencheur de la base (`app.invoice_retention`) :
 * travaux TTC à date (mêmes entrées que `situationAmounts`, sans acomptes) − avoirs, × taux, moins
 * les retenues déjà prises, jamais plus que la facture ; puis le net à payer.
 */
export function situationRetentionPreview(input: {
  retention: QuoteRetention;
  work: Omit<SituationInput, "depositsTtcCents" | "previous">;
  creditsCents: number;
  previousCents: number;
  /** Total TTC de la situation (acomptes repris). */
  invoiceTtcCents: number;
}): SituationRetentionPreview {
  const r = input.retention;
  if (!r) return null;
  if (r.mode === "caution") return { mode: "caution" };
  const { cents } = situationRetentionCents({
    percent: r.percent,
    workTtcCents: retentionWorkTtcCents(input.work),
    creditsCents: input.creditsCents,
    previousCents: input.previousCents,
    invoiceTtcCents: input.invoiceTtcCents,
  });
  return {
    mode: "retenue",
    percent: r.percent,
    cents,
    netCents: netToPayCents(input.invoiceTtcCents, cents),
  };
}
