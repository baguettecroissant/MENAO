/**
 * Mauvaises demandes signalées par l'artisan (lot 117, F-309, ADR 0501). Même règle que la base
 * (`app.unreachable_proven`) : « injoignable » exige 3 essais depuis MENAO (messages dans la
 * conversation ou appels lancés depuis la demande), le premier il y a 48 heures au moins, sans
 * réponse du client depuis. Une demande confirmée ne compte ni dans le plafond du mois, ni dans
 * l'objectif, ni dans la priorité ; elle est remplacée, jamais remboursée.
 */

export const REQUEST_REPORT_REASONS = [
  "injoignable",
  "faux_particulier",
  "doublon",
  "pas_serieuse",
] as const;
export type RequestReportReason = (typeof REQUEST_REPORT_REASONS)[number];

export const REQUEST_REPORT_STATUSES = ["en_verification", "confirme", "refuse"] as const;
export type RequestReportStatus = (typeof REQUEST_REPORT_STATUSES)[number];

/** Essais de contact nécessaires et délai depuis le premier. */
export const UNREACHABLE_ATTEMPTS = 3;
export const UNREACHABLE_HOURS = 48;

/** Essais de contact tracés dans MENAO (fiche de la demande). */
export interface ContactAttempts {
  messages: number;
  calls: number;
  first_at: string | null;
  last_at: string | null;
  client_replied: boolean;
}

export interface UnreachableStatus {
  /** Le motif « injoignable » peut être choisi. */
  ready: boolean;
  /** Essais encore à faire (0 si assez). */
  attemptsLeft: number;
  /** Heures à attendre avant le signalement (0 si le délai est passé). */
  hoursLeft: number;
  /** Le client a répondu depuis le premier essai : pas injoignable. */
  clientReplied: boolean;
}

export function unreachableStatus(
  attempts: ContactAttempts | null | undefined,
  now: Date = new Date(),
): UnreachableStatus {
  const total = (attempts?.messages ?? 0) + (attempts?.calls ?? 0);
  const attemptsLeft = Math.max(0, UNREACHABLE_ATTEMPTS - total);
  const first = attempts?.first_at ? Date.parse(attempts.first_at) : NaN;
  const hoursLeft = Number.isNaN(first)
    ? UNREACHABLE_HOURS
    : Math.max(0, Math.ceil((first + UNREACHABLE_HOURS * 3_600_000 - now.getTime()) / 3_600_000));
  const clientReplied = attempts?.client_replied === true;
  return {
    ready: attemptsLeft === 0 && hoursLeft === 0 && !clientReplied,
    attemptsLeft,
    hoursLeft,
    clientReplied,
  };
}
