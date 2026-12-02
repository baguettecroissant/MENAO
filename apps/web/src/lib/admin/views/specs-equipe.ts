import type { AdminViewSpec } from "./access";

/**
 * Vues du groupe « equipe » de l'administration (ADR 0419) : commerciaux (liste, fiche, carte,
 * pilotage) et candidats conseillers (liste, fiche, test de vente, réunions). Réservées aux admins.
 */
export const equipeSpecs = {
  // `candidat` remplit l'invitation (ADR 0380) ; `mois` choisit les relevés (ADR 0397).
  commerciaux: { access: "admin", search: ["candidat", "mois"] },
  "commerciaux-carte": { access: "admin" },
  "commerciaux-pilotage": { access: "admin", search: ["periode"] },
  // `fait` et `n` (message après une action) : lus par l'écran.
  "commerciaux-fiche": { access: "admin", param: "id" },
  candidats: { access: "admin", search: ["etape"] },
  "candidats-reunions": { access: "admin" },
  "candidats-fiche": { access: "admin", param: "id" },
  "candidats-fiche-test": { access: "admin", param: "id" },
} as const satisfies Record<string, AdminViewSpec>;
