import { teamCan, type TeamPosition } from "@menao/core";

/** Onglets de l'artisan qui peuvent paraître dans la barre du bas, par ordre d'importance. */
export const PRO_TABS = ["index", "agenda", "chantiers", "argent", "demandes", "messages"] as const;
export type ProTab = (typeof PRO_TABS)[number];

/** Quatre rubriques autour de Manon. */
const SHOWN = 4;
const PLUS_AT = 2;

/**
 * Barre du bas de l'espace artisan selon la place dans l'entreprise (ADR 0241, 0619), comme
 * `barItems` du site. Les demandes sont en tête de Chantiers ; elles ont leur onglet chez le chef
 * d'équipe, qui n'a pas l'argent. L'ouvrier a les messages. Place pas encore lue, ou fiche en cours
 * d'inscription : celle du patron.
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
