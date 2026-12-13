/**
 * Ouverture progressive de MENAO (F-188, ADR 0387). Décision des dirigeants du 23 novembre 2026 :
 * le site public ouvre (référencement, découverte par le public et les futurs collaborateurs),
 * mais les demandes de devis des particuliers et tous les paiements Stripe restent fermés jusqu'au
 * lancement. Chaque interrupteur s'ouvre en passant sa valeur à `true`, dans une seule PR.
 */

/** Site public ouvert : plus de page d'attente, indexation en production. */
export const SITE_OPEN = true;

/** Demandes de devis des particuliers (recherche d'artisans, demande préparée, widget). */
export const REQUESTS_OPEN = false;

/**
 * Paiements Stripe : abonnement des artisans, compte de paiement (Connect), acomptes et soldes des
 * particuliers, recharges de minutes, espace de facturation.
 */
export const PAYMENTS_OPEN = false;

/** Étapes du parcours de demande d'un particulier (F-271, ADR 0467). */
export type RequestStep = "saisie" | "criteres" | "artisans" | "envoi";

/**
 * Avant le lancement, le particulier décrit son besoin et vérifie ses critères (analyse IA
 * comprise) ; le choix des artisans et l'envoi n'ouvrent qu'avec les demandes de devis.
 */
export function requestStepOpen(step: RequestStep, requestsOpen: boolean): boolean {
  return requestsOpen || step === "saisie" || step === "criteres";
}

/** Date d'ouverture au public (décision des dirigeants, annoncée sur le site : lot 110, F-283). */
export const LAUNCH_DATE = "2027-04-01";

/** Date du jour en France (« AAAA-MM-JJ »), quel que soit le fuseau de l'appareil. */
function parisDay(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/**
 * Jours restants avant l'ouverture, comptés en jours du calendrier français : 1 la veille, 0 le
 * jour même et après (jamais négatif).
 */
export function daysUntilLaunch(now: Date, launchDate: string = LAUNCH_DATE): number {
  const today = Date.parse(`${parisDay(now)}T00:00:00Z`);
  const launch = Date.parse(`${launchDate}T00:00:00Z`);
  return Math.max(0, Math.round((launch - today) / 86_400_000));
}
