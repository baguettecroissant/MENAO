/**
 * Pourquoi on se connecte, d'après la page demandée (`?next=`) : sert au message et au panneau
 * de la page de connexion (F-228, ADR 0426). Présentation seulement, aucun droit n'en dépend.
 */
export type AuthAudience = "client" | "demande" | "pro" | "neutre";

export function authAudience(next: string | null | undefined): AuthAudience {
  if (!next) return "neutre";
  if (next === "/pro" || next.startsWith("/pro/")) return "pro";
  if (next.startsWith("/recherche") || next.startsWith("/mes-demandes")) return "demande";
  if (next.startsWith("/admin") || next.startsWith("/commercial")) return "neutre";
  return "client";
}
