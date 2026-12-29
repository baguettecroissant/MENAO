import { PageHead, PrivacyNote } from "@/components/pro/dossier-kit";
import { CompanyPapersList } from "@/components/pro/company-papers";
import { DocumentList } from "@/components/pro/document-list";
import { FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { SignupHelpButton } from "@/components/pro/signup-help";
import { fr } from "@/i18n/fr";
import { loadMyDocuments } from "@/lib/artisan-documents";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { withDesk } from "@/components/scene/desk";
import { withTeamPermission } from "@/components/team-gate";

const t = fr.proDocuments;
const d = fr.proDossier;
const p = fr.proCompanyPage.papers;

/**
 * Pendant l'inscription, « Mes documents » (ADR 0123) : les pièces à déposer et leur état. Une fois
 * l'entreprise validée, « Mes papiers » comme sur le site (F-455, ADR 0616) : tout est à jour ou
 * non, puis une ligne par pièce.
 */
function MyDocumentsScreen() {
  const [data, reload] = useFocusData(loadMyDocuments);
  if (data === undefined) return <FicheSkeleton />;
  if (data === null) {
    return (
      <FicheScreen title={t.title} onRefresh={reload}>
        <Notice tone="error">{t.error}</Notice>
      </FicheScreen>
    );
  }
  if (data.papers) {
    return (
      <FicheScreen title={p.pageTitle} onRefresh={reload}>
        <CompanyPapersList papers={data.papers} />
        <PrivacyNote text={p.privacy} />
      </FicheScreen>
    );
  }
  return (
    <FicheScreen right={<SignupHelpButton />} onRefresh={reload}>
      <PageHead title={t.title} lead={t.signupLead} />
      <DocumentList rows={data.rows} validated={false} />
      <PrivacyNote text={d.privacy} />
    </FicheScreen>
  );
}

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withDesk(withTeamPermission("dossier", MyDocumentsScreen));
