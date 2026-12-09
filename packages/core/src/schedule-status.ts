/**
 * Échéancier d'un devis signé avec l'état de chaque tranche (fiche chantier de l'artisan, lot 101,
 * F-245) : acompte à la signature, paiement au démarrage, solde à la réception, chacune reçue ou
 * non d'après les paiements. Montants de l'échéancier enregistré, jamais recalculés ici.
 */
import type { ChantierStatus } from "./chantier-state";
import type { PaymentTrigger } from "./quote";

/**
 * Tranche exigible à cette étape du chantier (F-268) : l'acompte une fois le devis signé, le
 * démarrage pendant les travaux jusqu'à la réception, le solde une fois les travaux réceptionnés.
 * Pas encore reçue, elle s'affiche « à encaisser » côté artisan (mêmes étapes que la liste
 * « À encaisser » d'Argent, app.money_open_items).
 */
export function trancheDue(trigger: PaymentTrigger, status: ChantierStatus): boolean {
  switch (trigger) {
    case "signature":
      return status === "devis_signe";
    case "demarrage":
      return (
        status === "en_cours" || status === "travaux_termines" || status === "reserves_a_lever"
      );
    case "reception":
      return status === "receptionne";
  }
}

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

/**
 * Ce qui reste à payer, tranche par tranche (F-262) : chaque moment pas encore payé, dans l'ordre
 * de l'échéancier. La dernière tranche prend le reste exact (règle 5 : solde = total − déjà
 * payé), les autres gardent le montant enregistré. Sans échéancier, rien : l'écran affiche alors
 * le « Reste à payer » global.
 */
export function remainingTranches(
  tranches: readonly ScheduleTrancheStatus[],
  totalTtcCents: number,
  paidCents: number,
): { trigger: PaymentTrigger; amountCents: number }[] {
  const unpaid = tranches.filter((t) => t.paidAt === null);
  const last = unpaid.at(-1);
  if (!last) return [];
  const remaining = Math.max(0, totalTtcCents - paidCents);
  const before = unpaid.slice(0, -1).map((t) => ({
    trigger: t.trigger,
    amountCents: Math.min(t.amountCents, remaining),
  }));
  const used = before.reduce((sum, t) => sum + t.amountCents, 0);
  return [...before, { trigger: last.trigger, amountCents: Math.max(0, remaining - used) }];
}
