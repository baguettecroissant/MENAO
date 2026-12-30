import type { AdminViewSpec } from "./access";

/**
 * Vues du groupe « suivi » de l'administration (ADR 0419) : accès, fiche, paramètres d'adresse.
 * L'onglet et la fiche ouverte de « À traiter » ne changent que l'affichage : l'écran les lit.
 */
export const suiviSpecs = {
  accueil: { access: true },
  "a-traiter": { access: true },
  "a-traiter-demande": { access: ["clients"], param: "id" },
  recherche: { access: true, search: ["q"] },
  tickets: { access: ["clients"], search: ["file", "q", "page"] },
  "tickets-fiche": { access: ["clients"], param: "id" },
  demandes: { access: ["clients"], search: ["filtre", "q", "page"] },
  "demandes-fiche": { access: ["clients"], param: "id" },
  chantiers: { access: ["clients"], search: ["etape", "q", "page"] },
  "chantiers-fiche": { access: ["clients"], param: "id" },
  personnes: { access: ["clients"], search: ["role", "q", "page"] },
  "personnes-fiche": { access: ["clients"], param: "id" },
  // Suivi des pilotes de la secrétaire (F-278, ADR 0474).
  secretaire: { access: ["artisans"] },
} as const satisfies Record<string, AdminViewSpec>;
