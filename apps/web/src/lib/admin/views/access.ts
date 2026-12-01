import type { TeamRole } from "../guard";

/**
 * Accès d'une vue, comme la garde de sa page (ADR 0049, 0286) : `team` (tous), `staff` (admin et
 * support), `verifier` (admin et vérification), `admin`.
 */
export type AdminAccess = "team" | "staff" | "verifier" | "admin";

const ROLES: Record<AdminAccess, readonly TeamRole[]> = {
  team: ["admin", "support", "verification"],
  staff: ["admin", "support"],
  verifier: ["admin", "verification"],
  admin: ["admin"],
};

export const canOpen = (access: AdminAccess, role: string) =>
  (ROLES[access] as readonly string[]).includes(role);

/**
 * Description d'une vue, connue du navigateur et du serveur : son accès, son paramètre d'adresse
 * (`id` pour une fiche) et les paramètres de recherche dont dépendent ses données (filtre,
 * recherche, page). Les paramètres d'affichage seul (`fait`, onglet…) n'y figurent pas : l'écran
 * les lit lui-même.
 */
export type AdminViewSpec = {
  access: AdminAccess;
  param?: "id";
  search?: readonly string[];
};
