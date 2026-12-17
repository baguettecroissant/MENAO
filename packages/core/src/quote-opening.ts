/**
 * Suivi d'ouverture d'un devis envoyé (F-285, F-306, ADR 0480 et 0498) : par le lien (client du
 * carnet) et dans l'espace du particulier, additionnés en base (`app.quote_opening`). Ce que la
 * fiche du chantier et la liste des devis en disent.
 */

/** Suivi lu en base ; null sans suivi (brouillon, devis MENAO envoyé avant le suivi). */
export type QuoteOpeningInput = {
  open_count: number | null;
  last_opened_at: string | null;
} | null;

export type QuoteOpeningState =
  { kind: "opened"; count: number; lastOpenedAt: string } | { kind: "notOpened" } | null;

/** Étapes du chantier où une réponse au devis est attendue. */
const AWAITING_CHANTIER_STATUSES: readonly string[] = ["devis_envoye", "devis_en_revision"];

/**
 * Ouvert (nombre, dernière fois), « pas encore ouvert », ou rien. « Pas encore ouvert » seulement
 * tant qu'une réponse est attendue : un devis signé sur place (lot 111 D) n'est jamais ouvert.
 */
export function quoteOpeningState(
  opening: QuoteOpeningInput,
  awaitingReply: boolean,
): QuoteOpeningState {
  if (!opening) return null;
  if ((opening.open_count ?? 0) > 0 && opening.last_opened_at) {
    return { kind: "opened", count: opening.open_count ?? 0, lastOpenedAt: opening.last_opened_at };
  }
  return awaitingReply ? { kind: "notOpened" } : null;
}

/** Réponse attendue selon l'étape du chantier (fiche du chantier). */
export const chantierAwaitsQuoteReply = (status: string) =>
  AWAITING_CHANTIER_STATUSES.includes(status);

/** Réponse attendue selon l'état du devis (liste des devis, bloc du devis envoyé). */
export const quoteAwaitsReply = (status: string) => status === "envoye";
