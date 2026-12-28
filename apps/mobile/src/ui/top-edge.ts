import { createContext, useContext } from "react";

/**
 * Onglets de l'artisan : la barre du haut (menu, logo, Manon, messages, cloche) est fixe et couvre
 * déjà la barre d'état du téléphone (F-455). Un écran placé dessous n'a plus à lui laisser de place.
 */
export const UnderTopBar = createContext(false);
export const useUnderTopBar = () => useContext(UnderTopBar);

const FULL = ["top", "left", "right"] as const;
const SIDES = ["left", "right"] as const;
/** Bords à protéger d'un écran, selon qu'une barre fixe est posée au-dessus ou non. */
export const useScreenEdges = () => (useUnderTopBar() ? SIDES : FULL);
