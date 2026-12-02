import type { AdminViews } from "../views";
import type { AdminViewKind } from "../views/specs";
import type { AdminInput } from "../views/types";

/**
 * Vues de démonstration (ADR 0423) : pour une vue, la fonction qui rend ses données fictives, à la
 * forme exacte de la vraie lecture (`AdminViews[K]`), avec le `[id]` et les paramètres d'adresse.
 */
export type AdminDemoViews = { [K in AdminViewKind]?: (input: AdminInput) => AdminViews[K] };
