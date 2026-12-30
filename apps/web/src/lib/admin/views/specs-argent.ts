import type { AdminViewSpec } from "./access";

/** Vues du groupe « argent » de l'administration (ADR 0419) : accès, fiche, paramètres d'adresse. */
export const argentSpecs = {
  paiements: { access: ["argent"], search: ["file", "q", "page"] },
  abonnements: { access: ["argent"], search: ["file", "q", "page"] },
  "abonnements-recharges": { access: ["argent"] },
  "abonnements-factures": { access: ["argent"], search: ["vue", "mois"] },
  "a-verser": { access: ["argent"], search: ["mois"] },
  parrainages: { access: ["commerciaux"], search: ["statut", "page"] },
  partenaires: { access: ["commerciaux"], search: ["page"] },
  "partenaires-fiche": { access: ["commerciaux"], param: "id", search: ["page"] },
  objectifs: { access: ["artisans", "croissance"], search: ["statut", "mois", "q"] },
  marche: { access: ["croissance"], search: ["periode"] },
} as const satisfies Record<string, AdminViewSpec>;
