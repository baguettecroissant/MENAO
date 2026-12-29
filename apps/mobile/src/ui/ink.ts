import { useSession } from "@/lib/session";
import { theme } from "@/ui/theme";

/**
 * Couleur des aplats pleins (case cochée, choix retenu, ma bulle de message) : le bleu nuit, comme
 * sur le site (`bg-ink` de `.wk`, ADR 0614), chez l'artisan et chez le particulier (F-461).
 */
export function useInk(): string {
  return theme.colors.ink;
}

/** Carte des pièces communes : arrondi et ombre du site dans l'espace artisan, sans ombre ailleurs. */
export function useSheet(): typeof theme.sheet | null {
  return useSession().space === "artisan" ? theme.sheet : null;
}
