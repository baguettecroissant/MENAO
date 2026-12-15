import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { ConsentList, type ConsentItem } from "@/components/consents";
import { ActionScreen, ActionSubmit } from "@/components/pro/action-kit";
import {
  FicheButton,
  FicheCard,
  FicheRow,
  FicheScreen,
  FicheSkeleton,
  FicheTag,
} from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import {
  loadAmendmentOnsiteUntil,
  loadClientAmendments,
  startAmendmentDeposit,
  startAmendmentSignature,
  type AmendmentDeposit,
  type ClientAmendment,
} from "@/lib/amendments";
import { providerLinks } from "@/lib/env";
import { formatCents, formatCivilDay, formatSignedCents } from "@/lib/format";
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
 * retour sur la fiche du chantier. Une fois signé avec un acompte (lot 112 F2, maquette
 * P112F2Acompte) : « Acompte de l'avenant » et « Payer par carte » (Stripe, sur le compte de
 * l'artisan, règle 12 ; fermé avant le lancement comme l'acompte du devis) ou par virement.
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
  // Avenant signé avec un acompte encore à payer : son paiement (lot 112 F2).
  const deposit = amendment.state?.deposit ?? null;
  if (
    amendment.status === "signe" &&
    deposit &&
    (deposit.canPay || deposit.status === "en_cours")
  ) {
    return <DepositPayment chantierId={id} amendment={amendment} deposit={deposit} />;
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

/** Acompte d'un avenant signé, payé par le particulier (maquette P112F2Acompte, écran 1). */
function DepositPayment({
  chantierId,
  amendment: a,
  deposit,
}: {
  chantierId: string;
  amendment: ClientAmendment;
  deposit: AmendmentDeposit;
}) {
  const td = t.deposit;
  const company = a.company ?? td.yourArtisan;
  const [onsiteUntil] = useFocusData(
    useCallback(() => loadAmendmentOnsiteUntil(a.id), [a.id]),
    undefined,
    `avenant-sur-place:${a.id}`,
  );
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const percent = a.state?.depositPercent ?? a.depositPercent ?? 0;
  const inProgress = deposit.status === "en_cours";

  async function pay() {
    setFailure(null);
    setPending(true);
    const opened = await startAmendmentDeposit(a.id);
    if ("error" in opened) {
      setPending(false);
      setFailure(opened.error);
      return;
    }
    const result = await openHostedPage(opened.url);
    setPending(false);
    if (result === "paiement") {
      router.dismissTo({
        pathname: "/chantier/[id]",
        params: { id: chantierId, retour: "acompte-avenant" },
      });
    }
  }

  function transfer() {
    Alert.alert(td.payTransfer, td.transferText(company), [
      { text: td.transferKeep, style: "cancel" },
      {
        text: td.transferWrite(company),
        onPress: () => router.push(`/conversation/${chantierId}`),
      },
    ]);
  }

  return (
    <FicheScreen title={a.chantierTitle ?? td.title}>
      <View style={styles.depositHead}>
        <FicheTag text={td.signedTag(a.number)} tone="success" dot />
        <Text role="heading" style={styles.depositTitle}>
          {td.title}
        </Text>
        <Text style={styles.lead}>{td.lead(percent, a.number)}</Text>
      </View>
      <FicheCard padding={4} gap={2}>
        <FicheRow label={td.amendmentTtc(a.number)} value={formatCents(a.totalTtcCents)} />
        <FicheRow label={td.line(percent)} value={formatCents(deposit.amountCents)} />
        <FicheRow
          label={td.withBalance}
          value={formatCents(a.state?.toBalanceCents ?? a.toBalanceCents)}
        />
      </FicheCard>
      {onsiteUntil ? (
        <Notice tone="info">{td.onsiteWait(formatCivilDay(onsiteUntil))}</Notice>
      ) : null}
      <View style={styles.payNow}>
        <Text style={styles.payNowLabel}>{td.payNow}</Text>
        <Text style={styles.payNowAmount} numberOfLines={1} adjustsFontSizeToFit>
          {formatCents(deposit.amountCents)}
        </Text>
      </View>
      {inProgress ? <Notice tone="info">{td.inProgress}</Notice> : null}
      {failure ? <Notice tone="error">{failure}</Notice> : null}
      {inProgress ? null : (
        <>
          <FicheButton label={td.payCard} tall loading={pending} onPress={() => void pay()} />
          <Pressable role="button" hitSlop={8} style={styles.transfer} onPress={transfer}>
            <Text style={styles.transferText}>{td.payTransfer}</Text>
          </Pressable>
        </>
      )}
      <Text style={styles.direct}>{td.direct(company)}</Text>
    </FicheScreen>
  );
}

const styles = StyleSheet.create({
  depositHead: { gap: spacing(2), alignItems: "flex-start" },
  depositTitle: {
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.6,
    color: colors.foreground,
  },
  lead: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  payNow: {
    alignItems: "center",
    gap: spacing(1),
    padding: spacing(4),
    borderRadius: 18,
    backgroundColor: colors.foreground,
  },
  payNowLabel: { fontFamily: font.regular, fontSize: 13, color: "#c7cbe0" },
  payNowAmount: {
    fontFamily: font.display,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -1,
    color: "#ffffff",
  },
  transfer: { alignSelf: "center", paddingVertical: spacing(1) },
  transferText: { fontFamily: font.medium, fontSize: 14, color: colors.label },
  direct: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: "center",
    color: colors["muted-foreground"],
  },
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
