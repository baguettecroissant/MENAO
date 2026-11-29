/**
 * Équipe et pilotage des conseillers (F-199, lot 88, ADR 0399) : contacts chauds confiés au
 * conseiller du secteur, défis d'équipe sans quota, entonnoir des visites à l'abonnement payant,
 * couverture des communes.
 */

// ---------------------------------------------------------------------------------------------
// Contacts chauds
// ---------------------------------------------------------------------------------------------

export const HOT_CONTACT_SOURCES = ["inscription", "pub", "rappel"] as const;
export type HotContactSource = (typeof HOT_CONTACT_SOURCES)[number];

/** Inscription commencée sans conseiller : contact chaud après 24 h sans la finir. */
export const HOT_STALE_HOURS = 24;
/** Réservé au conseiller du secteur pendant 48 h, puis ouvert à tous. */
export const HOT_SECTOR_HOURS = 48;
/** Gardé 7 jours par celui qui le prend ; sans suite, il revient à l'équipe. */
export const HOT_KEEP_DAYS = 7;

export type HotContactState = "a_moi" | "pris" | "reserve_secteur" | "libre";

/**
 * État d'un contact chaud pour un conseiller : à lui, pris par un autre, réservé au conseiller du
 * secteur (avec l'heure où il sera libre), ou libre.
 */
export function hotContactState(input: {
  me: string;
  claimedBy: string | null;
  sectorCommercials: readonly string[];
  offeredAt: string;
  now?: Date;
}): { state: HotContactState; freeAt: string | null } {
  if (input.claimedBy) {
    return { state: input.claimedBy === input.me ? "a_moi" : "pris", freeAt: null };
  }
  const freeAt = new Date(new Date(input.offeredAt).getTime() + HOT_SECTOR_HOURS * 3_600_000);
  const now = input.now ?? new Date();
  if (
    input.sectorCommercials.length > 0 &&
    !input.sectorCommercials.includes(input.me) &&
    now < freeAt
  ) {
    return { state: "reserve_secteur", freeAt: freeAt.toISOString() };
  }
  return { state: "libre", freeAt: null };
}

/** Le conseiller couvre-t-il ce code postal (préfixes de sa zone) ? */
export function zoneCovers(zone: readonly string[], postalCode: string | null): boolean {
  return (
    postalCode !== null && postalCode !== "" && zone.some((code) => postalCode.startsWith(code))
  );
}

/** Prénom, métier et commune d'une demande « Être rappelé » (message du ticket). */
export function parseCallbackMessage(message: string | null): {
  firstName: string | null;
  trade: string | null;
  city: string | null;
} {
  const field = (label: string) => {
    const m = new RegExp(`^${label} : (.+)$`, "m").exec(message ?? "");
    return m?.[1]?.trim() || null;
  };
  return { firstName: field("Prénom"), trade: field("Métier"), city: field("Commune") };
}

/** Message prêt pour rappeler une demande « Être rappelé ». */
export function callbackMessage(input: { firstName: string | null; advisor: string }): string {
  const hello = input.firstName ? `Bonjour ${input.firstName},` : "Bonjour,";
  const me = input.advisor ? `${input.advisor} de MENAO` : "MENAO";
  return `${hello} c'est ${me}. Vous avez demandé à être rappelé : je vous appelle pour répondre à vos questions et, si vous le souhaitez, vous aider à vous inscrire. Quand êtes-vous disponible ?`;
}

// ---------------------------------------------------------------------------------------------
// Défis d'équipe
// ---------------------------------------------------------------------------------------------

/** Avancement d'un défi collectif : jamais d'objectif individuel. */
export function challengeProgress(input: {
  done: number;
  target: number;
  endsOn: string;
  today: string;
}): { percent: number; remaining: number; daysLeft: number; reached: boolean } {
  const target = Math.max(1, input.target);
  const days = Math.round(
    (new Date(`${input.endsOn}T12:00:00Z`).getTime() -
      new Date(`${input.today}T12:00:00Z`).getTime()) /
      86_400_000,
  );
  return {
    percent: Math.min(100, Math.round((input.done / target) * 100)),
    remaining: Math.max(0, target - input.done),
    daysLeft: Math.max(0, days + 1),
    reached: input.done >= target,
  };
}

// ---------------------------------------------------------------------------------------------
// Pilotage
// ---------------------------------------------------------------------------------------------

export type Funnel = { visits: number; signups: number; validated: number; subscribed: number };

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : null);

/** Taux de l'entonnoir, en pourcentage entier (null sans base). */
export function funnelRates(f: Funnel): {
  visitToValidated: number | null;
  signupToValidated: number | null;
  validatedToSubscribed: number | null;
} {
  return {
    visitToValidated: pct(f.validated, f.visits),
    signupToValidated: pct(f.validated, f.signups),
    validatedToSubscribed: pct(f.subscribed, f.validated),
  };
}

export type ZoneCoverage = "bonne" | "moyenne" | "faible";

/** Part des artisans d'une commune suivis ou visités depuis 30 jours. */
export function coverageLevel(covered: number, total: number): ZoneCoverage {
  const ratio = total > 0 ? covered / total : 0;
  return ratio >= 0.5 ? "bonne" : ratio >= 0.1 ? "moyenne" : "faible";
}

/** Période du pilotage : début (inclus) et fin (exclue), au format AAAA-MM-JJ. */
export function pilotPeriod(
  kind: "mois" | "trimestre" | "debut",
  today: string,
): { from: string; to: string } {
  const [y, m] = today.split("-").map(Number) as [number, number];
  const next = (year: number, month: number) =>
    month > 12 ? `${year + 1}-01-01` : `${year}-${String(month).padStart(2, "0")}-01`;
  if (kind === "mois") return { from: `${today.slice(0, 7)}-01`, to: next(y, m + 1) };
  if (kind === "trimestre") {
    const first = Math.floor((m - 1) / 3) * 3 + 1;
    return { from: `${y}-${String(first).padStart(2, "0")}-01`, to: next(y, first + 3) };
  }
  return { from: "2026-01-01", to: next(y, m + 1) };
}
