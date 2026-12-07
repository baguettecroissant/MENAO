import { StorefrontFicheScreen } from "@/components/pro/storefront";
import { withTeamPermission } from "@/components/team-gate";

/** Ma vitrine › Ma fiche (lot 105, ADR 0449). Réservé selon la place dans l'entreprise. */
export default withTeamPermission("storefront", StorefrontFicheScreen);
