/**
 * Échéancier d'un devis signé avec l'état de chaque tranche (fiche chantier de l'artisan, lot 101,
 * F-245) : acompte à la signature, paiement au démarrage, solde à la réception, chacune reçue ou
 * non d'après les paiements. Montants de l'échéancier enregistré, jamais recalculés ici.
 */
import type { PaymentTrigger } from "./quote";

export type ScheduleTrancheStatus = {
  trigger: PaymentTrigger;
  percent: number;
  amountCents: number;
  /** Date du paiement reçu, null tant qu'il ne l'est pas. */
  paidAt: string | null;
};

/** Type de paiement de chaque moment de l'échéancier (enum public.payment_kind). */
export const TRIGGER_PAYMENT_KIND: Record<PaymentTrigger, "acompte" | "demarrage" | "solde"> = {
  signature: "acompte",
  demarrage: "demarrage",
  reception: "solde",
};

export function scheduleStatus(
  schedule: readonly { trigger: string; percent?: number; amount_cents?: number }[],
  payments: readonly { kind: string; status: string; paidAt: string | null }[],
): ScheduleTrancheStatus[] {
  return schedule.flatMap((t) => {
    if (t.trigger !== "signature" && t.trigger !== "demarrage" && t.trigger !== "reception") {
      return [];
    }
    const kind = TRIGGER_PAYMENT_KIND[t.trigger];
    const paid = payments.find((p) => p.kind === kind && p.status === "paye");
    return [
      {
        trigger: t.trigger,
        percent: t.percent ?? 0,
        amountCents: t.amount_cents ?? 0,
        paidAt: paid ? (paid.paidAt ?? "") : null,
      },
    ];
  });
}
