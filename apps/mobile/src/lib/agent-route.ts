import { agentRouteUrl, type AgentLink, type AgentScreen } from "@menao/core";

/**
 * Écran de l'application pour chaque écran que l'assistante propose (F-427, ADR 0595). `null` :
 * les appels d'offres n'existent que sur le site, et la formule ne s'ouvre jamais d'ici (aucun achat
 * dans l'application, CLAUDE.md règle 10).
 */
const SCREENS: Record<AgentScreen, string | null> = {
  accueil: "/pro",
  demandes: "/pro-demandes",
  appels_offres: null,
  chantiers: "/pro/chantiers",
  agenda: "/pro-agenda",
  disponibilites: "/pro-disponibilites",
  messages: "/pro-messages",
  notes: "/pro-notes",
  courriers: "/pro-courriers",
  secretaire: "/pro-secretaire",
  argent: "/pro/argent",
  devis: "/pro/argent?vue=devis",
  factures: "/pro/argent?vue=factures",
  depenses: "/pro/argent?vue=depenses",
  clients: "/pro/argent?vue=clients",
  bibliotheque: "/pro/argent?vue=bibliotheque",
  comptable: "/pro-comptable",
  fiche: "/pro-vitrine",
  avis: "/pro-avis",
  grade: "/pro-grade",
  partager: "/pro-partager",
  entreprise: "/pro-mon-entreprise",
  documents: "/pro-documents",
  zone: "/pro-zone",
  metiers: "/pro-metiers",
  paiements: "/pro-paiements",
  formule: null,
  equipe: "/pro-equipe",
  aide: "/aide",
};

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
      return SCREENS[ecran];
  }
}

/** Chantier sous les yeux de l'artisan : « préviens-le » parle de lui. */
export const chantierOnScreen = (pathname: string): string | undefined =>
  /^\/(?:pro-chantier|conversation)\/([0-9a-f]{8}-[0-9a-f-]{27})/.exec(pathname)?.[1];
