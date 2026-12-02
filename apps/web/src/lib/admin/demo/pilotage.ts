import { lancementDemo } from "./pilotage-lancement";
import { reglagesDemo } from "./pilotage-reglages";
import { suiviTechniqueDemo } from "./pilotage-suivi";
import type { AdminDemoViews } from "./types";

/**
 * Vues de démonstration du groupe « pilotage » de l'administration (ADR 0423) : lancement
 * (planning, tableau d'un membre, chiffres, codes de suivi, rythme, tâches), réglages, équipe
 * MENAO, listes, suivi technique, activité et journal d'audit. La tour de contrôle a son propre
 * exemple (`tower.ts`).
 */
export const pilotageDemo: AdminDemoViews = {
  ...lancementDemo,
  ...reglagesDemo,
  ...suiviTechniqueDemo,
};
