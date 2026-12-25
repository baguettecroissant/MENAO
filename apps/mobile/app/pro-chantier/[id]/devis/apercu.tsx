import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Download } from "lucide-react-native";
import { useCallback, useState } from "react";
import { QuotePaper } from "@/components/documents/quote-paper";
import { PageHead } from "@/components/pro/dossier-kit";
import { FicheButton, FicheLink, FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { QuoteSteps } from "@/components/pro/quote-kit";
import { fr } from "@/i18n/fr";
import { sharePdf } from "@/lib/pdf";
import { loadQuoteSendContext } from "@/lib/pro-quotes";
import { useFocusData, useLastLoaded } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { withTeamPermission } from "@/components/team-gate";

const t = fr.proQuote;

/**
 * Aperçu du devis (F-20), comme sur le site : le devis tel qu'il sera envoyé, puis l'envoi. Barre
 * du haut et étapes « Nette » (lot 2), comme l'éditeur ; grand titre et lien du PDF (lot 10).
 */
function QuotePreviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const load = useCallback(() => loadQuoteSendContext(id), [id]);
  const [loaded] = useFocusData(load);
  const context = useLastLoaded(loaded);
  const [pdfFailed, setPdfFailed] = useState(false);

  if (context === undefined) return <FicheSkeleton title={t.barTitle} />;
  // Pas encore de ligne enregistrée : retour à l'éditeur.
  if (context === null) return <Redirect href={`/pro-chantier/${id}/devis`} />;
  // Devis déjà envoyé (depuis le site, par exemple) : retour à la fiche du chantier (F-263).
  if (context === "envoye") return <Redirect href={`/pro-chantier/${id}`} />;

  return (
    <FicheScreen
      title={t.barTitle}
      footer={
        <FicheButton
          label={t.next}
          tall
          onPress={() => router.push(`/pro-chantier/${id}/devis/envoi`)}
        />
      }
    >
      <QuoteSteps current="preview" />
      <PageHead title={t.preview.ready} lead={t.preview.check(context.client.firstName)} />
      <QuotePaper model={context.model} logoUrl={context.logoUrl} />
      <FicheLink
        icon={Download}
        label={t.preview.pdf}
        onPress={async () => {
          setPdfFailed(false);
          setPdfFailed(!(await sharePdf({ quoteId: context.quoteId }, "devis")));
        }}
      />
      {pdfFailed ? <Notice tone="error">{fr.pdf.failed}</Notice> : null}
    </FicheScreen>
  );
}

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("money", QuotePreviewScreen);
