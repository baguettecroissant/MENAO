import { teamCan, type TeamPosition } from "@menao/core";

/** Onglets de l'artisan qui peuvent paraître dans la barre du bas, dans l'ordre du site. */
export const PRO_TABS = ["index", "demandes", "chantiers", "argent", "agenda", "messages"] as const;
export type ProTab = (typeof PRO_TABS)[number];

/** Quatre rubriques autour du « + ». */
const SHOWN = 4;
const PLUS_AT = 2;

/**
 * Barre du bas de l'espace artisan selon la place dans l'entreprise (ADR 0241, 0616), comme
 * `barItems` du site : un chef d'équipe, qui n'a pas l'argent, a l'agenda ; un ouvrier a l'agenda
 * et les messages. Place pas encore lue, ou fiche en cours d'inscription : celle du patron.
 */
export function proTabs(position: TeamPosition | null | undefined): (ProTab | "nouveau")[] {
  const allowed = PRO_TABS.filter((tab) => {
    if (!position) return true;
    if (tab === "demandes") return teamCan(position, "requests");
    if (tab === "argent") return teamCan(position, "money");
    return true;
  }).slice(0, SHOWN);
  return [...allowed.slice(0, PLUS_AT), "nouveau", ...allowed.slice(PLUS_AT)];
}
