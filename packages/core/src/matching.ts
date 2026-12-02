/** Résultats de recherche et fiche artisan (F-09, F-10). */

/** Nombre maximal d'artisans proposés (spec F-09 : 5 en V1, configurable). */
export const MAX_SEARCH_RESULTS = 5;
/** Engagement de réponse de l'équipe au dossier « Envoyer mon dossier à MENAO ». */
export const TICKET_RESPONSE_DAYS = 7;
const SPECIALTIES_SHOWN = 2;

export type Availability =
  { kind: "immediate" } | { kind: "from"; date: string } | { kind: "paused" };

/** Badge « Dispo immédiate » ou date de disponibilité (today au format AAAA-MM-JJ, Paris). */
export function availability(
  a: { paused: boolean; availableFrom: string | null },
  today: string,
): Availability {
  if (a.paused) return { kind: "paused" };
  if (!a.availableFrom || a.availableFrom <= today) return { kind: "immediate" };
  return { kind: "from", date: a.availableFrom };
}

/** Spécialités de la carte artisan : celles demandées par le projet d'abord, 2 au plus, puis « +N ». */
export function specialtiesPreview(
  workTypes: { code: string; label: string }[],
  projectWorkTypes: string[],
): { shown: string[]; more: number } {
  const wanted = new Set(projectWorkTypes);
  const sorted = [...workTypes].sort(
    (a, b) => Number(wanted.has(b.code)) - Number(wanted.has(a.code)),
  );
  return {
    shown: sorted.slice(0, SPECIALTIES_SHOWN).map((w) => w.label),
    more: Math.max(0, sorted.length - SPECIALTIES_SHOWN),
  };
}

export function ticketDueDate(createdAt: Date): Date {
  return new Date(createdAt.getTime() + TICKET_RESPONSE_DAYS * 86_400_000);
}

/**
 * Place réservée aux nouveaux artisans (ADR 0151). Un artisan est « nouveau » pendant ses 90
 * premiers jours après la validation de son dossier, ou tant qu'il a moins de 3 chantiers menés à
 * terme. Si aucun nouveau ne figure parmi les MAX_SEARCH_RESULTS premiers, l'un d'eux prend la
 * 3e place : il reçoit ses premières demandes, donc ses premiers avis. Mêmes règles en base
 * (app.artisan_is_newcomer, public.match_artisans).
 */
export const NEWCOMER = { days: 90, completedChantiers: 3, position: 3 } as const;

export function isNewcomer(
  daysSinceValidation: number | null,
  completedChantiers: number,
): boolean {
  return (
    daysSinceValidation === null ||
    daysSinceValidation < NEWCOMER.days ||
    completedChantiers < NEWCOMER.completedChantiers
  );
}

export type MatchCandidate = {
  id: string;
  availableNow: boolean;
  /** AAAA-MM-JJ, null si aucune date. */
  availableFrom: string | null;
  /** Score de la charte (ADR 0105), de 0 à 100. */
  score: number;
  distanceKm: number | null;
  /** Tirage propre au projet (md5 du projet et de l'artisan en base). */
  draw: string;
  newcomer: boolean;
  /**
   * Demandes reçues sur 30 jours si l'artisan est à servir en priorité (`priorityServed`), sinon
   * null ou absent.
   */
  served?: number | null;
  /**
   * Artisan local (ADR 0425) : installé à moins de LOCAL_RADIUS_KM du chantier, ou qui a choisi
   * ses communes une par une. Absent : considéré comme local.
   */
  local?: boolean;
};

/**
 * Rayon des artisans locaux, en kilomètres (réglage `classement_rayon_local_km`, 0 : règle coupée).
 * À disponibilité égale, un artisan local passe devant un artisan qui vient de plus loin.
 */
export const LOCAL_RADIUS_KM = 15;

/** L'artisan est-il local pour ce chantier ? Mêmes règles en base (app.match_artisans_core). */
export function isLocal(input: {
  /** Réglage `classement_rayon_local_km`. */
  radiusKm: number;
  /** Distance de l'adresse de départ au chantier, null sans adresse de départ ou sans lieu. */
  distanceKm: number | null;
  /** Mode « communes » : pas d'adresse de départ, la commune a été choisie. */
  communes: boolean;
  /** Le chantier est-il situé ? */
  located: boolean;
}): boolean {
  if (input.radiusKm <= 0 || !input.located) return true;
  if (input.distanceKm !== null) return input.distanceKm <= input.radiusKm;
  return input.communes;
}

/**
 * Priorité au moins servi (ADR 0420) : un artisan en essai, suivi (objectif > 0) et sous son
 * objectif mensuel de demandes sur 30 jours glissants passe devant les autres, celui qui a le
 * moins reçu en premier. Renvoie le nombre de demandes reçues, ou null s'il n'est pas prioritaire.
 * Mêmes règles en base (app.artisan_priority_served).
 */
export function priorityServed(input: {
  /** Réglage `priorite_moins_servi`. */
  enabled: boolean;
  /** Abonnement en période d'essai. */
  trial: boolean;
  /** Objectif mensuel de demandes (0 : hors suivi). */
  target: number;
  /** Demandes reçues sur 30 jours glissants, hors demandes directes. */
  received30: number;
}): number | null {
  if (!input.enabled || !input.trial || input.target <= 0) return null;
  return input.received30 >= input.target ? null : input.received30;
}

const served = (c: MatchCandidate) => c.served ?? null;

const nullsLast = (a: number | null, b: number | null) =>
  a === b ? 0 : a === null ? 1 : b === null ? -1 : a - b;
const nullsFirst = (a: string | null, b: string | null) =>
  a === b ? 0 : a === null ? -1 : b === null ? 1 : a < b ? -1 : 1;
const byDraw = (a: MatchCandidate, b: MatchCandidate) =>
  a.draw < b.draw ? -1 : a.draw > b.draw ? 1 : 0;

const local = (c: MatchCandidate) => c.local ?? true;

/**
 * Ordre au mérite : disponibles tout de suite d'abord, puis les artisans locaux (ADR 0425), puis
 * les artisans à servir en priorité (le moins servi en premier, ADR 0420), puis score, date de
 * disponibilité, distance, tirage.
 */
function byMerit(a: MatchCandidate, b: MatchCandidate): number {
  return (
    Number(b.availableNow) - Number(a.availableNow) ||
    Number(local(b)) - Number(local(a)) ||
    nullsLast(served(a), served(b)) ||
    b.score - a.score ||
    nullsFirst(a.availableFrom, b.availableFrom) ||
    nullsLast(a.distanceKm, b.distanceKm) ||
    byDraw(a, b)
  );
}

/** Ordre des artisans proposés pour une demande, place des nouveaux comprise (ADR 0151). */
export function rankCandidates<T extends MatchCandidate>(candidates: readonly T[]): T[] {
  const merit = [...candidates].sort(byMerit);
  if (merit.slice(0, MAX_SEARCH_RESULTS).some((c) => c.newcomer)) return merit;
  // Le nouveau retenu : disponible tout de suite d'abord, puis le tirage (rotation entre projets).
  const chosen = merit
    .filter((c) => c.newcomer)
    .sort((a, b) => Number(b.availableNow) - Number(a.availableNow) || byDraw(a, b))[0];
  if (!chosen) return merit;
  const others = merit.filter((c) => c !== chosen);
  return [
    ...others.slice(0, NEWCOMER.position - 1),
    chosen,
    ...others.slice(NEWCOMER.position - 1),
  ];
}

/**
 * Zone élargie (ADR 0165) : quand plus aucun artisan de la zone n'est à contacter pour un projet,
 * des artisans dont la zone s'arrête à 20 km au plus du chantier sont proposés (`hors_zone` de
 * `match_artisans`). Ils peuvent décliner « hors zone » sans pénalité.
 */
export const ZONE_WIDENING_KM = 20;

/**
 * Artisans de la zone élargie montrés : seulement s'il reste des places et qu'aucun artisan de la
 * zone n'est encore à contacter (tous déjà sollicités, ou aucun).
 */
export function showWiderZone(c: {
  inZoneToContact: number;
  slots: number;
  nearby: number;
}): boolean {
  return c.inZoneToContact === 0 && c.slots > 0 && c.nearby > 0;
}
