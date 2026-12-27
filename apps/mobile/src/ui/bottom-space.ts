import { createContext, useContext } from "react";

/**
 * Place à laisser en bas du contenu défilant, quand quelque chose est posé par-dessus (la sonnette
 * de l'assistante au-dessus des onglets, F-427) : la dernière ligne reste lisible.
 */
export const BottomSpace = createContext(0);
export const useBottomSpace = () => useContext(BottomSpace);
