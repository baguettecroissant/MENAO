import type { TeamAccess } from "@menao/core";
import type { AdminViews } from "../views";
import type { AdminViewKind } from "../views/specs";
import type { AdminInput } from "../views/types";

/**
 * Vues de démonstration (ADR 0423) : pour une vue, la fonction qui rend ses données fictives, à la
 * forme exacte de la vraie lecture (`AdminViews[K]`), avec le `[id]`, les
 * paramètres d'adresse et les droits du membre (ADR 0640).
 */
export type AdminDemoViews = {
  [K in AdminViewKind]?: (input: AdminInput, access: TeamAccess) => AdminViews[K];
};
