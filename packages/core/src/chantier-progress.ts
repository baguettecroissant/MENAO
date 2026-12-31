/**
 * Avancement du chantier présenté au client et à l'artisan (F-12, F-22) : stepper en 5 étapes
 * (spec §9), action attendue du client, échéancier payé et restant, sections de « Mes chantiers ».
 */
import type { ChantierStatus } from "./chantier-state";
import type { PaymentStatus } from "./payment";
import { parisToday } from "./project";
import { quoteExpired } from "./quote";

export const CHANTIER_STEPS = [
  "signature",
  "paiement",
  "planification",
  "travaux",
  "reception",
] as const;
export type ChantierStep = (typeof CHANTIER_STEPS)[number];

/**
 * Étape en cours du stepper, index dans CHANTIER_STEPS ; CHANTIER_STEPS.length quand toutes les
 * étapes sont franchies (chantier clôturé) ; null sans stepper (chantier annulé, devis refusé,
 * litige). Signature jusqu'au devis signé, puis paiement de l'acompte, planification (date de
 * démarrage), travaux, réception jusqu'au paiement du solde.
 */
export function chantierStepIndex(status: ChantierStatus): number | null {
  switch (status) {
    case "demande_envoyee":
    case "rdv_planifie":
    case "devis_envoye":
    case "devis_en_revision":
      return 0;
    case "devis_signe":
      return 1;
    case "acompte_paye":
    case "planifie":
      return 2;
    case "en_cours":
      return 3;
    case "travaux_termines":
    case "reserves_a_lever":
    case "receptionne":
      return 4;
    case "cloture":
      return CHANTIER_STEPS.length;
    default:
      return null;
  }
}

/** « Mes chantiers terminés » : clôturés, annulés ou dont le devis a été refusé. */
export const FINISHED_CHANTIER_STATUSES = [
  "cloture",
  "annule",
  "devis_refuse",
] as const satisfies readonly ChantierStatus[];

export function isChantierFinished(status: ChantierStatus): boolean {
  return (FINISHED_CHANTIER_STATUSES as readonly ChantierStatus[]).includes(status);
}

export type ClientChantierAction =
  | { kind: "signer_devis"; quoteId: string }
  | { kind: "devis_expire"; quoteId: string }
  | { kind: "payer_acompte"; quoteId: string; amountCents: number }
  | { kind: "payer_demarrage"; quoteId: string; amountCents: number }
  | { kind: "payer_solde"; quoteId: string; amountCents: number };

export type ClientActionInput = {
  status: ChantierStatus;
  quoteId: string | null;
  quoteStatus: string | null;
  /** Fin de validité du devis envoyé (AAAA-MM-JJ) : le dernier jour compte encore. */
  quoteValidUntil?: string | null;
  depositCents: number | null;
  depositStatus: PaymentStatus | null;
  balanceCents?: number | null;
  balanceStatus?: PaymentStatus | null;
  startCents?: number | null;
  startStatus?: PaymentStatus | null;
};

/** Paiement à faire : ni payé, ni en cours de confirmation (paiement différé). */
const payable = (status: PaymentStatus | null | undefined) =>
  status !== "paye" && status !== "en_cours";

/**
 * Action attendue du client (maquettes « Voir et signer le devis », « Payer maintenant ») :
 * devis envoyé à signer (expiré, F-491 : nouvelle version à demander), acompte à payer une fois le
 * devis signé (sauf devis sans acompte), paiement au démarrage pendant les travaux s'il est prévu
 * (F-146), puis solde une fois le chantier réceptionné (F-32). Aucune action pendant la
 * confirmation d'un paiement différé.
 */
export function clientChantierAction(
  input: ClientActionInput,
  today: string = parisToday(),
): ClientChantierAction | null {
  const { status, quoteId, quoteStatus, depositCents, depositStatus } = input;
  if (!quoteId) return null;
  if (status === "devis_envoye" && quoteStatus === "envoye") {
    const expired = quoteExpired(
      { status: quoteStatus, valid_until: input.quoteValidUntil ?? null },
      today,
    );
    return { kind: expired ? "devis_expire" : "signer_devis", quoteId };
  }
  if (
    status === "devis_signe" &&
    quoteStatus === "signe" &&
    depositCents !== null &&
    depositCents > 0 &&
    payable(depositStatus)
  ) {
    return { kind: "payer_acompte", quoteId, amountCents: depositCents };
  }
  // Au démarrage : proposé pendant les travaux ; une fois terminés, la réception passe d'abord
  // (le paiement reste possible depuis le chantier, sinon il est compris dans le solde).
  if (
    status === "en_cours" &&
    quoteStatus === "signe" &&
    input.startCents != null &&
    input.startCents > 0 &&
    payable(input.startStatus)
  ) {
    return { kind: "payer_demarrage", quoteId, amountCents: input.startCents };
  }
  if (
    status === "receptionne" &&
    quoteStatus === "signe" &&
    input.balanceCents != null &&
    input.balanceCents > 0 &&
    payable(input.balanceStatus)
  ) {
    return { kind: "payer_solde", quoteId, amountCents: input.balanceCents };
  }
  return null;
}

/** Nombre de chantiers qui attendent une action du client : devis à signer, acompte ou solde. */
export function clientPendingActions(
  chantiers: readonly ClientActionInput[],
  today: string = parisToday(),
): number {
  return chantiers.filter((c) => clientChantierAction(c, today) !== null).length;
}

/**
 * Échéancier du dossier : déjà payé (paiements reçus) et restant à payer, toujours calculé
 * (CLAUDE.md règle 5 : solde = total − acomptes).
 */
export function paymentProgress(
  totalTtcCents: number,
  payments: readonly { status: PaymentStatus; amountCents: number }[],
): { paidCents: number; remainingCents: number } {
  const paidCents = payments
    .filter((p) => p.status === "paye")
    .reduce((sum, p) => sum + p.amountCents, 0);
  return { paidCents, remainingCents: Math.max(0, totalTtcCents - paidCents) };
}

export type NextIntervention = {
  kind: "rendez_vous" | "demarrage" | "travaux";
  startsAt: string;
};

/** Prochaine intervention : rendez-vous planifié, puis démarrage des travaux confirmé. */
export function nextIntervention(c: {
  status: ChantierStatus;
  appointmentAt: string | null;
  startAt: string | null;
}): NextIntervention | null {
  if (c.status === "rdv_planifie" && c.appointmentAt) {
    return { kind: "rendez_vous", startsAt: c.appointmentAt };
  }
  if (c.status === "planifie" && c.startAt) return { kind: "demarrage", startsAt: c.startAt };
  return null;
}

/**
 * Rang du jour de travaux (F-454) : « jour 3 sur 8 » aujourd'hui, ou le dernier jour déjà passé
 * entre deux passages. Rien avant le premier jour, ni sans jours posés dans l'agenda.
 */
export function workDayRank(
  slots: readonly { startsAt: string }[],
  now: Date,
): { index: number; count: number } | null {
  const days = [...new Set(slots.map((s) => parisToday(new Date(s.startsAt))))].sort();
  const today = parisToday(now);
  const index = days.filter((day) => day <= today).length;
  return index > 0 ? { index, count: days.length } : null;
}

/** Étapes où l'artisan vient travailler sur place : ses jours de travaux comptent (F-268). */
const WORK_STATUSES: readonly ChantierStatus[] = [
  "acompte_paye",
  "planifie",
  "en_cours",
  "reserves_a_lever",
];

/**
 * Prochain passage à annoncer au client (carte et fiche du chantier) : la prochaine intervention
 * du stade du chantier, sinon le plus proche à venir parmi le rendez-vous, le démarrage et les
 * jours de travaux posés par l'artisan (F-268 : « sur place demain dès 8 h » plutôt qu'une visite
 * oubliée), quel que soit le stade. Rien pour un chantier terminé.
 */
export function upcomingIntervention(
  c: { status: ChantierStatus; appointmentAt: string | null; startAt: string | null },
  now: Date,
  workSlots: readonly { startsAt: string }[] = [],
): NextIntervention | null {
  const current = nextIntervention(c);
  if (current) return current;
  if (isChantierFinished(c.status)) return null;
  const work = WORK_STATUSES.includes(c.status) ? workSlots : [];
  const future = [
    c.appointmentAt ? { kind: "rendez_vous" as const, startsAt: c.appointmentAt } : null,
    c.startAt ? { kind: "demarrage" as const, startsAt: c.startAt } : null,
    ...work.map((w) => ({ kind: "travaux" as const, startsAt: w.startsAt })),
  ]
    .filter((e): e is NextIntervention => e !== null && Date.parse(e.startsAt) >= now.getTime())
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  return future[0] ?? null;
}
