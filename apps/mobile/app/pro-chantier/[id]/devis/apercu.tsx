import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Download, FileCheck2 } from "lucide-react-native";
import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { QuotePaper } from "@/components/documents/quote-paper";
import { FicheButton, FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { QuoteHead, QuoteSteps } from "@/components/pro/quote-kit";
import { fr } from "@/i18n/fr";
import { sharePdf } from "@/lib/pdf";
import { loadQuoteSendContext } from "@/lib/pro-quotes";
import { useFocusData, useLastLoaded } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";
import { withTeamPermission } from "@/components/team-gate";

const t = fr.proQuote;
const { colors, font, spacing } = theme;

/**
 * Aperçu du devis (F-20 ; en simple depuis F-455, comme sur le site) : le devis tel qu'il sera
 * envoyé, puis l'envoi. Même tête que l'éditeur ; « Lignes » y ramène.
 */
function QuotePreviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const load = useCallback(() => loadQuoteSendContext(id), [id]);
  const [loaded] = useFocusData(load);
  const context = useLastLoaded(loaded);
  const [sharing, setSharing] = useState(false);
  const [pdfFailed, setPdfFailed] = useState(false);

  if (context === undefined) return <FicheSkeleton />;
  // Pas encore de ligne enregistrée : retour à l'éditeur.
  if (context === null) return <Redirect href={`/pro-chantier/${id}/devis`} />;
  // Devis déjà envoyé (depuis le site, par exemple) : retour à la fiche du chantier (F-263).
  if (context === "envoye") return <Redirect href={`/pro-chantier/${id}`} />;

  const { quoteId } = context;
  async function share() {
    setPdfFailed(false);
    setSharing(true);
    const shared = await sharePdf({ quoteId }, "devis");
    setSharing(false);
    setPdfFailed(!shared);
  }

  return (
    <FicheScreen
      footer={
        <FicheButton
          label={t.preview.toSend}
          tall
          onPress={() => router.push(`/pro-chantier/${id}/devis/envoi`)}
        />
      }
    >
      <QuoteHead title={context.chantier.title} who={context.clientLine} />
      <QuoteSteps current="preview" onBack={() => router.dismissTo(`/pro-chantier/${id}/devis`)} />
      <View style={styles.ready}>
        <View style={styles.readyIcon}>
          <FileCheck2 size={20} color={colors.success} />
        </View>
        <View style={styles.readyTexts}>
          <Text role="heading" style={styles.readyTitle}>
            {t.preview.ready}
          </Text>
          <Text style={styles.readyText}>{t.preview.check(context.client.firstName)}</Text>
        </View>
      </View>
      <QuotePaper model={context.model} logoUrl={context.logoUrl} />
      <FicheButton
        icon={Download}
        label={t.preview.pdf}
        variant="secondary"
        tall
        loading={sharing}
        onPress={() => void share()}
      />
      {pdfFailed ? <Notice tone="error">{fr.pdf.failed}</Notice> : null}
    </FicheScreen>
  );
}

const styles = StyleSheet.create({
  ready: { flexDirection: "row", alignItems: "flex-start", gap: spacing(3) },
  readyIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["success-soft"],
  },
  readyTexts: { flex: 1, gap: 2 },
  readyTitle: { fontFamily: font.semibold, fontSize: 17, lineHeight: 22, color: colors.foreground },
  readyText: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
});

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("money", QuotePreviewScreen);
