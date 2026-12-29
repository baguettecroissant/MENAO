import { createContext, useContext } from "react";
import { useExamplesActive } from "@/lib/examples";

/**
 * Onglets de l'artisan : la barre du haut (menu, logo, Manon, messages, cloche) est fixe et couvre
 * déjà la barre d'état du téléphone (F-455). Un écran placé dessous n'a plus à lui laisser de place.
 */
export const UnderTopBar = createContext(false);
export const useUnderTopBar = () => useContext(UnderTopBar);

const FULL = ["top", "left", "right"] as const;
const SIDES = ["left", "right"] as const;
/**
 * Bords à protéger d'un écran, selon qu'une barre fixe (onglets de l'artisan) ou le bandeau orange
 * des exemples est posé au-dessus : l'un et l'autre couvrent déjà la barre d'état.
 */
export function useScreenEdges() {
  const under = useUnderTopBar();
  const examples = useExamplesActive();
  return under || examples ? SIDES : FULL;
}
