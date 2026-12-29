import { RequestsScreen } from "@/components/pro/requests-screen";
import { withTeamPermission } from "@/components/team-gate";

/**
 * Toutes les demandes de l'artisan (F-16, F-17), ouvertes depuis le bas de Chantiers ou un lien
 * (F-456) : celles à traiter, déjà en tête de Chantiers, puis celles déjà traitées.
 */
function RequestsPage() {
  return <RequestsScreen />;
}

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("requests", RequestsPage);
