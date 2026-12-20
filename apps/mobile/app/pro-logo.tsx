import { FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { LogoCard } from "@/components/pro/logo-card";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { loadCompany } from "@/lib/my-company";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";

const title = fr.proCompanyPage.identity.logo;

/**
 * « Logo de l'entreprise » (lot 5, F-332), ouvert depuis Mon entreprise › Identité, comme sur le
 * site : le logo des devis et factures, à un seul endroit pour un artisan validé.
 */
function LogoScreen() {
  const [company, reload] = useFocusData(loadCompany);
  if (company === undefined) return <FicheSkeleton title={title} />;
  return (
    <FicheScreen title={title} onRefresh={reload}>
      {company === null ? (
        <Notice tone="error">{fr.proCompany.loadError}</Notice>
      ) : (
        <LogoCard logoUrl={company.logoUrl} onChange={reload} />
      )}
    </FicheScreen>
  );
}

// Même droit que la carte logo d'« Entreprise et SIRET » (ADR 0241).
export default withTeamPermission("storefront", LogoScreen);
