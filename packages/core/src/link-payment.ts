/**
 * Payer depuis le lien, sans compte (lot 113, F-298, ADR 0491) : la somme due maintenant. Le
 * client du carnet paie une somme à la fois, la plus ancienne demandée d'abord (acompte du devis,
 * démarrage, situation, acompte d'avenant, solde, retenue de garantie réclamée). Les montants viennent de `chantierPayments`
 * (lus dans `chantier_money_summary`) ; la base refait le même choix et le même calcul au moment de
 * payer (`app.chantier_due_items`), seule à décider du montant encaissé.
 */
import type { ChantierPaymentLine, ChantierPayments } from "./chantier-payments";
import { parseRetention, type RetentionView } from "./retention";

/**
 * Clé d'une somme due, la même qu'en base (`due_key` des annonces de virement) : « acompte »,
 * « demarrage », « solde », « avenant:<id> » ou « situation:<id de la facture> ».
 */
export type DueKey = string;

/** Lignes encore demandées (montant positif), de la plus ancienne à la plus récente. */
export function dueLines(payments: Pick<ChantierPayments, "lines">): ChantierPaymentLine[] {
  return payments.lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => line.state === "demande" && line.amountCents > 0)
    .sort((a, b) => {
      // Date inconnue : après les autres ; à date égale, l'ordre de l'échéancier.
      const da = a.line.date ?? "￿";
      const db = b.line.date ?? "￿";
      return da < db ? -1 : da > db ? 1 : a.index - b.index;
    })
    .map(({ line }) => line);
}

/** La somme à payer maintenant : la plus ancienne encore demandée ; null s'il n'y a rien à payer. */
export function dueNow(payments: Pick<ChantierPayments, "lines">): ChantierPaymentLine | null {
  return dueLines(payments)[0] ?? null;
}

/**
 * Reste à payer sur le chantier : total (devis + avenants signés) − encaissé − retenue de garantie
 * pas encore due (lot 114), jamais négatif.
 */
export function remainingCents(
  payments: Pick<ChantierPayments, "totalCents" | "collectedCents"> & { heldCents?: number },
): number {
  return Math.max(0, payments.totalCents - payments.collectedCents - (payments.heldCents ?? 0));
}

/**
 * Lecture prudente de la somme due renvoyée par la base (`client_link_payment`,
 * `particulier_pay_view`) ; null si rien n'est dû ou si la réponse est invalide.
 */
export type LinkDue = {
  key: DueKey;
  kind: "acompte" | "demarrage" | "situation" | "acompte_avenant" | "solde" | "retenue";
  amountCents: number;
  /** Date de la demande (signature, début des travaux, émission, réception). */
  since: string | null;
  /** Situation : date limite de règlement (AAAA-MM-JJ) et numéro de facture. */
  dueOn: string | null;
  invoiceNumero: string | null;
  situationNumber: number | null;
  amendmentNumber: number | null;
};

export type LinkPaymentView = {
  due: LinkDue | null;
  /** Nom de l'entreprise de l'artisan. */
  company: string;
  /** IBAN de l'artisan (facultatif) et référence à indiquer au virement. */
  iban: string | null;
  reference: string | null;
  /** « J'ai fait le virement » déjà dit pour cette somme : date de l'annonce. */
  announcedAt: string | null;
  /** L'artisan peut recevoir un paiement par carte (compte Stripe prêt). */
  card: boolean;
  /** Paiement en 2, 3 ou 4 fois ouvert par l'artisan (F-447) ; reste à vérifier le montant. */
  installments: boolean;
  /** Retenue de garantie du chantier (lot 114) : réserve possible tant qu'elle n'est pas payée. */
  retention: RetentionView;
};

const DUE_KINDS = [
  "acompte",
  "demarrage",
  "situation",
  "acompte_avenant",
  "solde",
  "retenue",
] as const;
const rec = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const text = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const whole = (v: unknown): number | null =>
  typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null;

export function parseLinkPaymentView(value: unknown): LinkPaymentView | null {
  const r = rec(value);
  if (!("company" in r)) return null;
  const d = rec(r.due);
  const kind = DUE_KINDS.find((k) => k === d.tranche);
  const amount = whole(d.montant_cents);
  const key = text(d.due_key);
  return {
    due:
      kind && amount && key
        ? {
            key,
            kind,
            amountCents: amount,
            since: text(d.depuis),
            dueOn: text(d.echeance),
            invoiceNumero: kind === "situation" ? text(d.numero) : null,
            situationNumber: whole(d.situation),
            amendmentNumber: whole(d.avenant),
          }
        : null,
    company: text(r.company) ?? "",
    iban: text(r.iban),
    reference: text(r.reference),
    announcedAt: text(r.announced_at),
    card: r.card === true,
    installments: r.installments === true,
    retention: parseRetention(r.retention),
  };
}
