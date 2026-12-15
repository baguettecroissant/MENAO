import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { ConsentList, type ConsentItem } from "@/components/consents";
import { ActionScreen, ActionSubmit } from "@/components/pro/action-kit";
import { FicheCard, FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { loadClientAmendments, startAmendmentSignature } from "@/lib/amendments";
import { providerLinks } from "@/lib/env";
import { formatSignedCents } from "@/lib/format";
import { openHostedPage } from "@/lib/hosted";
import { sharePdf } from "@/lib/pdf";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.amendment;
const ts = fr.quote.signature;
const { colors, font, spacing } = theme;
type Consent = "document" | "cgu_prestataire";
const CONSENTS: readonly Consent[] = ["document", "cgu_prestataire"];

/**
 * Signature d'un avenant par le particulier (F-295), comme celle du devis : rappel du montant,
 * cases à cocher, puis signature chez DocuSeal (code à usage unique) dans la fenêtre sécurisée ;
 * retour sur la fiche du chantier.
 */
export default function AmendmentSignatureScreen() {
  const { id, avenant } = useLocalSearchParams<{ id: string; avenant: string }>();
  const load = useCallback(
    () => loadClientAmendments(id).then((list) => list.find((a) => a.id === avenant) ?? null),
    [id, avenant],
  );
  const [amendment] = useFocusData(load, undefined, `avenant-signature:${avenant}`);
  const [checked, setChecked] = useState<Partial<Record<Consent, boolean>>>({});
  const [errors, setErrors] = useState<Partial<Record<Consent, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [pdfFailed, setPdfFailed] = useState(false);

  if (amendment === undefined) return <FicheSkeleton title={t.signature.title} />;
  if (amendment === null) {
    return (
      <FicheScreen title={t.signature.title}>
        <Notice tone="error">{fr.chantier.notFound}</Notice>
      </FicheScreen>
    );
  }
  // Avenant déjà signé, refusé ou annulé : retour au chantier.
  if (amendment.status !== "envoye") return <Redirect href={`/chantier/${id}`} />;

  const items: ConsentItem<Consent>[] = [
    { name: "document", label: t.signature.consents.document, links: [] },
    {
      name: "cgu_prestataire",
      label: ts.consents.cgu_prestataire,
      links: [{ label: ts.links.provider, url: providerLinks.docusealTerms }],
    },
  ];

  async function submit() {
    const missing = CONSENTS.filter((c) => !checked[c]);
    if (missing.length) {
      setErrors(Object.fromEntries(missing.map((c) => [c, fr.proOnsiteSignature.checkAll])));
      return;
    }
    setErrors({});
    setFailure(null);
    setPending(true);
    const opened = await startAmendmentSignature(avenant);
    if ("error" in opened) {
      setPending(false);
      setFailure(opened.error);
      return;
    }
    const result = await openHostedPage(opened.url);
    setPending(false);
    // Retour de la page de fin (état « avenant ») : la signature s'enregistre par webhook.
    if (result !== "fermee") {
      router.dismissTo({ pathname: "/chantier/[id]", params: { id, retour: "avenant" } });
    }
  }

  return (
    <ActionScreen
      bar={t.signature.title}
      title={t.signature.title}
      lead={t.signature.intro}
      footer={
        <ActionSubmit label={t.sign} onPress={submit} loading={pending} footnote={ts.provider} />
      }
    >
      <FicheCard padding={4.5} gap={1}>
        {amendment.number ? <Text style={styles.number}>{t.number(amendment.number)}</Text> : null}
        <Text style={styles.total} numberOfLines={1} adjustsFontSizeToFit>
          {formatSignedCents(amendment.totalTtcCents)}
        </Text>
        <Pressable
          role="link"
          hitSlop={8}
          style={styles.reread}
          onPress={async () => {
            setPdfFailed(false);
            setPdfFailed(
              !(await sharePdf(
                { amendmentId: amendment.id },
                amendment.number ? `avenant-${amendment.number}` : "avenant",
              )),
            );
          }}
        >
          <Text style={styles.link}>{t.readPdf}</Text>
        </Pressable>
      </FicheCard>
      {pdfFailed ? <Notice tone="error">{fr.pdf.failed}</Notice> : null}
      <ConsentList
        items={items}
        checked={checked}
        onChange={(name, value) => {
          setChecked((prev) => ({ ...prev, [name]: value }));
          setErrors((prev) => ({ ...prev, [name]: undefined }));
        }}
        errors={errors}
      />
      {failure ? <Notice tone="error">{failure}</Notice> : null}
      <Text style={styles.small}>{ts.otp}</Text>
    </ActionScreen>
  );
}

const styles = StyleSheet.create({
  number: { fontFamily: font.semibold, fontSize: 13, color: colors["muted-foreground"] },
  total: {
    fontFamily: font.display,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -1,
    color: colors.foreground,
  },
  small: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  reread: { alignSelf: "flex-start", marginTop: spacing(1.5) },
  link: {
    fontFamily: font.semibold,
    fontSize: 14,
    color: colors["primary-strong"],
    textDecorationLine: "underline",
  },
});
