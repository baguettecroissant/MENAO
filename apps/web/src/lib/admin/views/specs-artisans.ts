import type { AdminViewSpec } from "./access";

/** Vues du groupe « artisans » de l'administration (ADR 0419) : accès, fiche, paramètres d'adresse. */
export const artisansSpecs = {
  // « À appeler » (F-338, ADR 0521) : demandes d'aide et inscriptions bloquées.
  appels: { access: ["artisans"] },
  // Dossiers artisans (ADR 0283) : un onglet par statut, 50 dossiers par page (ADR 0146).
  artisans: { access: ["artisans"], search: ["statut", "q", "page"] },
  "artisans-inscriptions": { access: ["artisans"] },
  // Fiche d'un artisan (ADR 0285) : `onglet` et `rge` ne changent que l'affichage.
  "artisans-fiche": { access: ["artisans"], param: "id" },
  // Conformité (ADR 0283) : renouvellements, échéances, contrôles du mois (`tirage` : message).
  conformite: { access: ["artisans"] },
  "conformite-echeances": { access: ["artisans"] },
  "conformite-controles": { access: ["artisans"], search: ["page"] },
} as const satisfies Record<string, AdminViewSpec>;
