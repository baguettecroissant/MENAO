/**
 * Ouverture progressive de MENAO (F-188, ADR 0387). Décision des dirigeants du 23 novembre 2026 :
 * le site public ouvre (référencement, découverte par le public et les futurs collaborateurs).
 * Décision du 22 décembre 2026 : les paiements Stripe ouvrent à leur tour, avant les demandes de
 * devis. Chaque interrupteur s'ouvre en passant sa valeur à `true`, dans une seule PR.
 *
 * Demandes de devis (lot 117, F-309, ADR 0501) : plus d'interrupteur dans le code. Une seule date,
 * réglée par l'équipe et vérifiée par la base (`requests_opening`), lue par le site, l'application
 * et Manon.
 */

/** Site public ouvert : plus de page d'attente, indexation en production. */
export const SITE_OPEN = true;

/**
 * Paiements Stripe : abonnement des artisans, compte de paiement (Connect), acomptes et soldes des
 * particuliers, recharges de minutes, espace de facturation. Un artisan peut donc choisir sa formule,
 * signer son contrat et donner son IBAN dès l'inscription ; ses 2 mois gratuits ne commencent jamais
 * avant l'ouverture des demandes (ADR 0519).
 */
export const PAYMENTS_OPEN = true;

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

/** Ouverture des demandes lue dans la base (`requests_opening`, ADR 0501). */
export interface RequestsOpening {
  /** Date et heure d'ouverture (ISO 8601). */
  opensAt: string;
  /** Demandes ouvertes maintenant. */
  open: boolean;
  /** Code SMS demandé au particulier avant son premier envoi. */
  sms: boolean;
}

/** Valeur prudente si la base ne répond pas : fermé, à la date annoncée. */
export const DEFAULT_REQUESTS_OPENING: RequestsOpening = {
  opensAt: `${LAUNCH_DATE}T00:00:00+02:00`,
  open: false,
  sms: true,
};

/** Réponse de `requests_opening` lue et contrôlée ; valeur prudente si elle est inattendue. */
export function parseRequestsOpening(data: unknown): RequestsOpening {
  if (!data || typeof data !== "object") return DEFAULT_REQUESTS_OPENING;
  const d = data as Record<string, unknown>;
  const opensAt =
    typeof d.opens_at === "string" && !Number.isNaN(Date.parse(d.opens_at))
      ? d.opens_at
      : DEFAULT_REQUESTS_OPENING.opensAt;
  return {
    opensAt,
    open: d.open === true,
    sms: d.sms !== false,
  };
}

/** Jour d'ouverture en France (« AAAA-MM-JJ »). */
export function openingDay(opensAt: string): string {
  return parisDay(new Date(opensAt));
}

const MONTHS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

/** « 1er avril 2027 » : la date d'ouverture en toutes lettres (jour de Paris). */
export function openingLabel(opensAt: string, withYear = true): string {
  const [year, month, day] = openingDay(opensAt).split("-").map(Number);
  const d = day === 1 ? "1er" : String(day);
  return `${d} ${MONTHS[(month ?? 1) - 1]}${withYear ? ` ${year}` : ""}`;
}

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
