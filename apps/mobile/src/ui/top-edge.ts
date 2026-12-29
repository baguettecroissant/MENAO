import { createContext, useContext } from "react";
import { useExamplesActive } from "@/lib/examples";

/** Ouvre la feuille « le reste » depuis la ligne du titre d'un onglet. Null hors des onglets. */
export const OpenMore = createContext<(() => void) | null>(null);
/** Écran affiché dans un onglet de l'artisan : son titre et ses icônes sont dans la page. */
export const useInTab = () => useContext(OpenMore) !== null;

const FULL = ["top", "left", "right"] as const;
const SIDES = ["left", "right"] as const;
/**
 * Bords à protéger d'un écran : le bandeau orange des exemples, posé au-dessus, couvre déjà la
 * barre d'état.
 */
export function useScreenEdges() {
  return useExamplesActive() ? SIDES : FULL;
}
