import type { AdminViewSpec } from "./access";

/** Vues du groupe « argent » de l'administration (ADR 0419) : accès, fiche, paramètres d'adresse. */
export const argentSpecs = {
  paiements: { access: "admin", search: ["file", "q", "page"] },
  abonnements: { access: "admin", search: ["file", "q", "page"] },
  "abonnements-recharges": { access: "admin" },
  "abonnements-factures": { access: "admin", search: ["vue", "mois"] },
  parrainages: { access: "admin", search: ["statut", "page"] },
  partenaires: { access: "admin", search: ["page"] },
  "partenaires-fiche": { access: "admin", param: "id", search: ["page"] },
  objectifs: { access: "admin", search: ["statut", "mois", "q"] },
  marche: { access: "admin", search: ["periode"] },
} as const satisfies Record<string, AdminViewSpec>;
