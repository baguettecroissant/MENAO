import { onsiteSignatureConsents } from "@menao/core";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ConsentList, type ConsentItem } from "@/components/consents";
import { FicheButton, FicheCard, FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { providerLinks, siteLinks } from "@/lib/env";
import { formatCents } from "@/lib/format";
import { openHostedPage } from "@/lib/hosted";
import { sharePdf } from "@/lib/pdf";
import { loadOnsiteSignature, startOnsiteSignature, type OnsiteSignatureSetup } from "@/lib/quotes";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, TextField, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proOnsiteSignature;
const tl = fr.quote.signature.links;
const { colors, font, spacing } = theme;

/**
 * Signature du devis sur place (lot 111 D, ADR 0484), comme sur le site : le client relit, coche
 * les cases (rétractation pour un particulier), puis signe chez DocuSeal avec un code reçu par
 * e-mail ; retour sur la fiche du chantier.
 */
export default function OnsiteSignatureScreen() {
  const { devis } = useLocalSearchParams<{ devis: string }>();
  const [setup] = useFocusData(
    () => loadOnsiteSignature(devis ?? ""),
    undefined,
    `signature-sur-place-${devis}`,
  );
  if (setup === undefined) {
    return (
      <FicheScreen title={t.title}>
        <FicheSkeleton />
      </FicheScreen>
    );
  }
  if (setup === null) {
    return (
      <FicheScreen title={t.title}>
        <Notice tone="error">{fr.errors.generic}</Notice>
      </FicheScreen>
    );
  }
  return <OnsiteForm setup={setup} />;
}

function OnsiteForm({ setup }: { setup: OnsiteSignatureSetup }) {
  const names = onsiteSignatureConsents({
    menao: setup.menao,
    retractation: setup.withdrawal !== null,
  });
  const [checked, setChecked] = useState<Partial<Record<string, boolean>>>({});
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [showWithdrawal, setShowWithdrawal] = useState(false);
  const [pdfFailed, setPdfFailed] = useState(false);

  const label = (name: string) => {
    const value = t.consents[name];
    return typeof value === "function" ? value(setup.schedule) : (value ?? name);
  };
  const items: ConsentItem<string>[] = names.map((name) => ({
    name,
    label: label(name),
    links:
      name === "cgu_prestataire"
        ? [{ label: tl.provider, url: providerLinks.docusealTerms }]
        : name === "cgu_menao"
          ? [
              { label: tl.terms, url: siteLinks.terms },
              { label: tl.privacy, url: siteLinks.privacy },
            ]
          : [],
  }));

  async function submit() {
    const missing = names.filter((n) => !checked[n]);
    if (missing.length) {
      setErrors(Object.fromEntries(missing.map((n) => [n, t.checkAll])));
      return;
    }
    const mail = email.trim();
    if (setup.needEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) {
      setEmailError(t.emailError);
      return;
    }
    setErrors({});
    setEmailError(undefined);
    setFailure(null);
    setPending(true);
    const opened = await startOnsiteSignature({
      quoteId: setup.quoteId,
      consents: names,
      email: setup.needEmail ? mail : null,
      menao: setup.menao,
    });
    if ("error" in opened) {
      setPending(false);
      setFailure(opened.error);
      return;
    }
    const result = await openHostedPage(opened.url);
    setPending(false);
    if (result === "signature") {
      toast.success(t.returned);
      router.dismissTo({
        pathname: "/pro-chantier/[id]",
        params: { id: setup.chantierId, retour: "signature" },
      });
    }
  }

  return (
    <FicheScreen
      title={t.title}
      footer={<FicheButton label={t.submit} onPress={submit} loading={pending} tall />}
    >
      <Text style={styles.lead}>{t.handOver(setup.clientName)}</Text>
      <FicheCard padding={4.5} gap={1}>
        {setup.numero ? <Text style={styles.number}>{t.quote(setup.numero)}</Text> : null}
        <Text style={styles.total} numberOfLines={1} adjustsFontSizeToFit>
          {formatCents(setup.totalTtcCents)}
        </Text>
        <Pressable
          role="link"
          hitSlop={8}
          style={styles.reread}
          onPress={async () => {
            setPdfFailed(false);
            setPdfFailed(!(await sharePdf({ quoteId: setup.quoteId }, setup.numero ?? "devis")));
          }}
        >
          <Text style={styles.link}>{t.readQuote}</Text>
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
      {setup.withdrawal ? (
        <FicheCard padding={4} gap={1.5}>
          <Pressable role="button" hitSlop={8} onPress={() => setShowWithdrawal((v) => !v)}>
            <Text style={styles.link}>{showWithdrawal ? t.withdrawalClose : t.withdrawalOpen}</Text>
          </Pressable>
          {showWithdrawal ? (
            <View style={styles.withdrawal}>
              <Text style={styles.strong}>{setup.withdrawal.title}</Text>
              {setup.withdrawal.info.map((p) => (
                <Text key={p} style={styles.small}>
                  {p}
                </Text>
              ))}
              <Text style={styles.strong}>{setup.withdrawal.formTitle}</Text>
              <Text style={styles.small}>{setup.withdrawal.formIntro}</Text>
              {setup.withdrawal.formLines.map((l) => (
                <Text key={l} style={styles.small}>
                  {l}
                </Text>
              ))}
              <Text style={styles.small}>{t.withdrawalAttached}</Text>
            </View>
          ) : null}
        </FicheCard>
      ) : null}
      {setup.needEmail ? (
        <TextField
          label={t.email}
          hint={t.emailHint}
          error={emailError}
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            setEmailError(undefined);
          }}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
        />
      ) : null}
      {failure ? <Notice tone="error">{failure}</Notice> : null}
      <Text style={styles.small}>{t.otp}</Text>
    </FicheScreen>
  );
}

const styles = StyleSheet.create({
  lead: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.label },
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
  strong: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  withdrawal: { gap: spacing(1.5) },
  reread: { alignSelf: "flex-start", marginTop: spacing(1.5) },
  link: {
    fontFamily: font.semibold,
    fontSize: 14,
    color: colors["primary-strong"],
    textDecorationLine: "underline",
  },
});
