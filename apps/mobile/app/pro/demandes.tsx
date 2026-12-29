import { RequestsScreen } from "@/components/pro/requests-screen";
import { withTeamPermission } from "@/components/team-gate";

/**
 * Onglet « Demandes » du chef d'équipe, qui n'a pas l'argent (F-16, F-17, ADR 0619). Le patron les a
 * en tête de Chantiers, et toutes dans `/pro-demandes`.
 */
function DemandesTab() {
  return <RequestsScreen tab />;
}

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("requests", DemandesTab);
