import type { AdminViewSpec } from "./access";

/**
 * Vues du groupe « pilotage » de l'administration (ADR 0419) : accès, fiche, paramètres d'adresse.
 * Lancement, réglages, listes, suivi technique, activité et journal : réservés aux admins. Les
 * retours d'enregistrement (`fait`, `erreur`), le filtre du tableau d'un membre (`vue`), les
 * retards dépliés (`retards`) et le responsable proposé d'une nouvelle tâche (`membre`) ne
 * changent pas les données lues : l'écran les lit lui-même.
 */
export const pilotageSpecs = {
  lancement: { access: "admin" },
  "lancement-chiffres": { access: "admin" },
  "lancement-codes": { access: "admin" },
  "lancement-codes-fiche": { access: "admin", param: "id" },
  "lancement-rythme": { access: "admin" },
  "lancement-rythme-reglages": { access: "admin" },
  "lancement-taches-nouvelle": { access: "admin" },
  "lancement-taches-fiche": { access: "admin", param: "id" },
  "lancement-fiche": { access: "admin", param: "id" },
  // Tour de contrôle des demandes (ADR 0420) : la case, la vue et la campagne ouvertes sont lues
  // par l'écran ; seul le mois change les données.
  "tour-de-controle": { access: "admin", search: ["mois"] },
  reglages: { access: "admin" },
  "reglages-equipe": { access: "admin" },
  referentiels: { access: "admin" },
  technique: { access: "admin", search: ["periode"] },
  "technique-notifications": { access: "admin", search: ["file", "page"] },
  // Entreprises reliées à SUPER PDP (lot 120, ADR 0504).
  "technique-factures": { access: "admin" },
  activite: { access: "admin", search: ["categorie", "page"] },
  journal: { access: "admin", search: ["file", "q", "page"] },
} as const satisfies Record<string, AdminViewSpec>;
