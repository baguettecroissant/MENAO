import { router } from "expo-router";
import { ChevronRight, FileText } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import type { ChantierDocument } from "@/lib/chantiers";
import { formatDateNumeric } from "@/lib/format";
import { sharePdf } from "@/lib/pdf";
import { CardHeading, FicheCard } from "@/components/pro/fiche-kit";
import { Body, Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.chantier;
const { colors, font, radius, spacing } = theme;

/** Documents du chantier (devis, factures, PV) : aperçu, puis PDF à télécharger ou partager. */
export function DocumentsCard({
  documents,
  title = t.dossier.documents,
}: {
  documents: ChantierDocument[];
  /** Titre de la carte : « Documents liés », ou le chantier dans « Mes documents ». */
  title?: string;
}) {
  // Même carte et même titre que « Argent du chantier » juste au-dessus.
  return (
    <FicheCard gap={3}>
      <CardHeading title={title} size={17} />
      {documents.length === 0 ? (
        <Body muted>{t.dossier.noDocuments}</Body>
      ) : (
        documents.map((d) => <DocumentRow key={`${d.kind}-${d.id}`} document={d} />)
      )}
    </FicheCard>
  );
}

/**
 * Titre, type d'aperçu (`/document/<type>/<id>`) et ligne « numéro · date » d'un document du
 * chantier, partagés avec « Mes documents ».
 */
export function documentInfo(d: ChantierDocument) {
  const title =
    d.kind === "devis"
      ? d.signed
        ? t.dossier.signedQuote
        : t.dossier.quote
      : d.kind === "avenant"
        ? fr.amendment.number(d.amendmentNumber ?? 0)
        : d.kind === "pv"
          ? t.reception.pvDocument
          : d.amendmentNumber
            ? t.dossier.invoiceOfAmendment(
                t.dossier.invoice[d.kind === "acompte_avenant" ? "acompte" : d.kind],
                d.amendmentNumber,
              )
            : t.dossier.invoice[d.kind];
  const type: "devis" | "avenant" | "pv" | "facture" =
    d.kind === "devis" || d.kind === "avenant" || d.kind === "pv" ? d.kind : "facture";
  // Avenant signé (lot 112 F1) : sans numéro propre, daté de la signature, comme sur le site.
  const meta =
    d.kind === "avenant"
      ? formatDateNumeric(d.date)
      : t.dossier.meta(d.numero, formatDateNumeric(d.date));
  return { title, type, meta };
}

/**
 * Ouvre un document du chantier : son aperçu (devis, facture, PV), ou, pour un avenant signé qui
 * n'a pas d'aperçu dans l'appli, son PDF signé proposé au partage (comme « Lire le PDF »). Faux si
 * le PDF n'a pas pu être produit.
 */
export async function openChantierDocument(d: ChantierDocument): Promise<boolean> {
  const { type } = documentInfo(d);
  if (type === "avenant") {
    return sharePdf(
      { amendmentId: d.id },
      d.amendmentNumber ? `avenant-${d.amendmentNumber}` : "avenant",
    );
  }
  router.push(`/document/${type}/${d.id}`);
  return true;
}

/** Document du chantier : un appui ouvre son aperçu, d'où il se télécharge en PDF. */
function DocumentRow({ document: d }: { document: ChantierDocument }) {
  const { title, meta } = documentInfo(d);
  const [failed, setFailed] = useState(false);
  return (
    <>
      <Pressable
        role="link"
        aria-label={fr.documentPreview.open(title, meta)}
        style={({ pressed }) => [styles.document, pressed && styles.pressed]}
        onPress={async () => {
          setFailed(false);
          setFailed(!(await openChantierDocument(d)));
        }}
      >
        <View style={styles.docIcon}>
          <FileText size={20} color={colors.primary} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.docTitle}>{title}</Text>
          <Text style={styles.meta}>{meta}</Text>
        </View>
        <ChevronRight size={18} color={colors["muted-foreground"]} />
      </Pressable>
      {failed ? <Notice tone="error">{fr.pdf.failed}</Notice> : null}
    </>
  );
}

const styles = StyleSheet.create({
  meta: {
    flexShrink: 1,
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  pressed: { opacity: 0.85 },
  document: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing(3),
  },
  docIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors["primary-soft"],
    alignItems: "center",
    justifyContent: "center",
  },
  docTitle: { fontFamily: font.medium, fontSize: 15, color: colors.foreground },
  flex: { flex: 1, gap: 2 },
});
