/**
 * Chiffres de l'accueil du particulier (refonte « Nette », lot 6), communs au site et à
 * l'application : chantiers en cours, devis à signer, prochain rendez-vous et total déjà payé
 * aux artisans. Calcul pur sur les lignes déjà lues de `particulier_chantiers`.
 */
import { type AgendaKind, upcomingAgenda } from "./appointment";
import { isChantierFinished } from "./chantier-progress";
import type { ChantierStatus } from "./chantier-state";
import type { PaymentStatus } from "./payment";

export type ClientHomeFigureRow = {
  status: ChantierStatus;
  quote_status: string | null;
  appointment_at: string | null;
  start_at: string | null;
  artisan_name: string;
  /** Titre du chantier, sous le prochain passage (lot 107) ; absent des anciennes lignes. */
  title?: string;
  deposit_cents: number | null;
  deposit_status: PaymentStatus | null;
  balance_cents: number | null;
  balance_status: PaymentStatus | null;
  /** Paiement au démarrage des travaux (F-146), absent des anciennes lignes. */
  start_payment_cents?: number | null;
  start_payment_status?: PaymentStatus | null;
  /** Total TTC du devis signé : une fois le solde payé, tout le devis l'est (F-262). */
  quote_total_ttc_cents?: number | null;
};

export type ClientHomeFigures = {
  /** Chantiers non terminés (ni clôturés, ni annulés, ni au devis refusé). */
  active: number;
  /** Devis envoyés qui attendent la signature du particulier. */
  toSign: number;
  /** Prochaine visite ou prochain démarrage à venir, sur un chantier en cours. */
  next: { kind: AgendaKind; at: string; artisan: string; title: string | null } | null;
  /** Acomptes, paiements au démarrage et soldes payés, en centimes entiers (règle 5), versés
   * directement aux artisans. */
  paidCents: number;
};

/** Montant payé d'une échéance : compté seulement au statut « payé ». */
const paid = (cents: number | null, status: PaymentStatus | null) =>
  status === "paye" && cents !== null && cents > 0 ? cents : 0;

/**
 * Payé sur un chantier. `balance_cents` est le reste à payer (0 une fois le solde réglé) : avec
 * le solde payé, c'est tout le devis (règle 5 : solde = total − acomptes) ; sinon les acomptes.
 */
function paidOnRow(r: ClientHomeFigureRow): number {
  const before =
    paid(r.deposit_cents, r.deposit_status) +
    paid(r.start_payment_cents ?? null, r.start_payment_status ?? null);
  if (r.balance_status !== "paye") return before;
  if (r.quote_total_ttc_cents != null) return Math.max(before, r.quote_total_ttc_cents);
  return before + paid(r.balance_cents, r.balance_status);
}

export function clientHomeFigures(
  rows: readonly ClientHomeFigureRow[],
  now: Date = new Date(),
): ClientHomeFigures {
  const active = rows.filter((r) => !isChantierFinished(r.status));
  const [first] = upcomingAgenda(
    active.map((r) => ({
      status: r.status,
      appointmentAt: r.appointment_at,
      startAt: r.start_at,
      artisan: r.artisan_name,
      title: r.title ?? null,
    })),
    now,
    1,
  );
  return {
    active: active.length,
    toSign: rows.filter((r) => r.status === "devis_envoye" && r.quote_status === "envoye").length,
    next: first
      ? { kind: first.kind, at: first.at, artisan: first.row.artisan, title: first.row.title }
      : null,
    paidCents: rows.reduce((sum, r) => sum + paidOnRow(r), 0),
  };
}
