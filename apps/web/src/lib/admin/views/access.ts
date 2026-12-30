import type { TeamNeed } from "@menao/core";

/**
 * Description d'une vue, connue du navigateur et du serveur : ce qu'elle demande comme la garde de
 * sa page (ADR 0640 : `true` pour toute l'équipe, `"direction"`, ou une rubrique au moins parmi
 * celles citées), son paramètre d'adresse (`id` pour une fiche) et les paramètres de recherche dont
 * dépendent ses données (filtre, recherche, page). Les paramètres d'affichage seul (`fait`,
 * onglet…) n'y figurent pas : l'écran les lit lui-même.
 */
export type AdminViewSpec = {
  access: TeamNeed;
  param?: "id";
  search?: readonly string[];
};
