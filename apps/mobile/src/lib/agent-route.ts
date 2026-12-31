import { agentRouteUrl, spacePlace, type AgentLink } from "@menao/core";

/**
 * Écran de l'application pour chaque écran que l'assistante propose (F-427, ADR 0595), lu sur le plan
 * de l'espace. `null` : absent de l'application, ou formule (aucun achat ici, CLAUDE.md règle 10).
 */
export function agentRoute(
  { ecran, id, adresse }: AgentLink,
  maps: "apple" | "google" = "apple",
): string | null {
  switch (ecran) {
    case "chantier":
      return id ? `/pro-chantier/${id}` : null;
    case "preparer_devis":
      return id ? `/pro-chantier/${id}/devis` : null;
    case "note_technique":
      return id ? `/pro-chantier/${id}/note` : null;
    case "demande":
      return id ? `/opportunite/${id}` : null;
    case "conversation":
      return id ? `/conversation/${id}` : null;
    case "appel":
      return id ? `/pro-secretaire-appel?id=${id}` : null;
    case "appel_offres":
      return null;
    case "facture":
      return id ? `/document/facture/${id}` : null;
    case "courrier":
      return id ? `/pro-courrier?id=${id}` : null;
    case "itineraire":
      return adresse ? agentRouteUrl(adresse, maps) : null;
    default:
      return spacePlace(ecran)?.route ?? null;
  }
}

/** Chantier sous les yeux de l'artisan : « préviens-le » parle de lui. */
export const chantierOnScreen = (pathname: string): string | undefined =>
  /^\/(?:pro-chantier|conversation)\/([0-9a-f]{8}-[0-9a-f-]{27})/.exec(pathname)?.[1];
