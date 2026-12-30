import type { AdminViewSpec } from "./access";

/**
 * Vues du groupe « pilotage » de l'administration (ADR 0419) : accès, fiche, paramètres d'adresse.
 * Lancement, réglages, listes, suivi technique, activité et journal : réservés aux admins. Les
 * retours d'enregistrement (`fait`, `erreur`), le filtre du tableau d'un membre (`vue`), les
 * retards dépliés (`retards`) et le responsable proposé d'une nouvelle tâche (`membre`) ne
 * changent pas les données lues : l'écran les lit lui-même.
 */
export const pilotageSpecs = {
  lancement: { access: ["croissance"] },
  "lancement-chiffres": { access: ["croissance"] },
  "lancement-codes": { access: ["croissance"] },
  "lancement-codes-fiche": { access: ["croissance"], param: "id" },
  "lancement-rythme": { access: ["croissance"] },
  "lancement-rythme-reglages": { access: ["croissance"] },
  "lancement-taches-nouvelle": { access: ["croissance"] },
  "lancement-taches-fiche": { access: ["croissance"], param: "id" },
  "lancement-fiche": { access: ["croissance"], param: "id" },
  // Tour de contrôle des demandes (ADR 0420) : la case, la vue et la campagne ouvertes sont lues
  // par l'écran ; seul le mois change les données.
  "tour-de-controle": { access: ["croissance"], search: ["mois"] },
  reglages: { access: ["reglages"] },
  "reglages-equipe": { access: "direction" },
  referentiels: { access: ["reglages"] },
  technique: { access: ["reglages"], search: ["periode"] },
  "technique-notifications": { access: ["reglages"], search: ["file", "page"] },
  // Entreprises reliées à SUPER PDP (lot 120, ADR 0504).
  "technique-factures": { access: ["reglages"] },
  activite: { access: true, search: ["categorie", "page"] },
  journal: { access: ["reglages"], search: ["file", "q", "page"] },
} as const satisfies Record<string, AdminViewSpec>;
