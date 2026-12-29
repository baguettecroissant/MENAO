import { useSession } from "@/lib/session";
import { theme } from "@/ui/theme";

/**
 * Couleur des aplats pleins (case cochée, choix retenu, ma bulle de message) : le bleu nuit de
 * l'espace artisan, comme sur le site (`bg-ink` de `.wk`, ADR 0614) ; le noir ailleurs. À utiliser
 * dans les pièces communes aux deux espaces ; un écran d'artisan prend `colors.ink`.
 */
export function useInk(): string {
  return useSession().space === "artisan" ? theme.colors.ink : theme.colors.foreground;
}

/** Carte des pièces communes : arrondi et ombre du site dans l'espace artisan, sans ombre ailleurs. */
export function useSheet(): typeof theme.sheet | null {
  return useSession().space === "artisan" ? theme.sheet : null;
}
