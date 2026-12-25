import { useWindowDimensions } from "react-native";

/**
 * Téléphone étroit (360 points, courant sur Android) : textes et marges un peu resserrés.
 * `limit` : largeur à partir de laquelle tout tient (430 : seuls les grands modèles y échappent).
 */
export function useNarrow(limit = 380): boolean {
  return useWindowDimensions().width < limit;
}
