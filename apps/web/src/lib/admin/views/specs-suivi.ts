import type { AdminViewSpec } from "./access";

/**
 * Vues du groupe « suivi » de l'administration (ADR 0419) : accès, fiche, paramètres d'adresse.
 * Le pôle de l'accueil (`?pole=`) ne filtre que l'affichage : l'écran le lit lui-même.
 */
export const suiviSpecs = {
  accueil: { access: "admin" },
  recherche: { access: "team", search: ["q"] },
  tickets: { access: "staff", search: ["file", "q", "page"] },
  "tickets-fiche": { access: "staff", param: "id" },
  demandes: { access: "staff", search: ["filtre", "q", "page"] },
  "demandes-fiche": { access: "staff", param: "id" },
  chantiers: { access: "staff", search: ["etape", "q", "page"] },
  "chantiers-fiche": { access: "staff", param: "id" },
  personnes: { access: "staff", search: ["role", "q", "page"] },
  "personnes-fiche": { access: "staff", param: "id" },
  // Suivi des pilotes de la secrétaire (F-278, ADR 0474).
  secretaire: { access: "staff" },
} as const satisfies Record<string, AdminViewSpec>;
