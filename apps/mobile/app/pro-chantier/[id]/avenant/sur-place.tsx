import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ConsentList, type ConsentItem } from "@/components/consents";
import { FicheButton, FicheCard, FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import {
  loadOnsiteAmendment,
  startOnsiteAmendmentSignature,
  type OnsiteAmendmentSetup,
} from "@/lib/amendments";
import { providerLinks } from "@/lib/env";
import { formatSignedCents } from "@/lib/format";
import { openHostedPage } from "@/lib/hosted";
import { sharePdf } from "@/lib/pdf";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, TextField, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proOnsiteSignature;
const ta = fr.proAmendment;
const to = fr.proAmendment.onsiteScreen;
const { colors, font, spacing } = theme;

/**
 * Signature de l'avenant sur place (F-295), comme celle du devis (lot 111 D, ADR 0484) : le client
 * relit, coche les cases (rétractation pour un particulier), puis signe chez DocuSeal avec un code
 * reçu par e-mail ; retour sur la fiche du chantier. Patron seul (la base revérifie).
 */
function OnsiteAmendmentScreen() {
  const { avenant } = useLocalSearchParams<{ id: string; avenant: string }>();
  const [setup] = useFocusData(
    () => loadOnsiteAmendment(avenant ?? ""),
    undefined,
    `avenant-sur-place-${avenant}`,
  );
  if (setup === undefined) return <FicheSkeleton title={t.title} />;
  if (setup === null) {
    return (
      <FicheScreen title={t.title}>
        <Notice tone="error">{fr.errors.generic}</Notice>
      </FicheScreen>
    );
  }
  return <OnsiteForm setup={setup} />;
}

function OnsiteForm({ setup }: { setup: OnsiteAmendmentSetup }) {
  const names = ["document", ...(setup.retractation ? ["retractation"] : []), "cgu_prestataire"];
  const [checked, setChecked] = useState<Partial<Record<string, boolean>>>({});
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [showWithdrawal, setShowWithdrawal] = useState(false);
  const [pdfFailed, setPdfFailed] = useState(false);

  const items: ConsentItem<string>[] = names.map((name) => ({
    name,
    label: to.consents[name] ?? name,
    links:
      name === "cgu_prestataire"
        ? [{ label: fr.quote.signature.links.provider, url: providerLinks.docusealTerms }]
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
    const opened = await startOnsiteAmendmentSignature({
      amendmentId: setup.amendmentId,
      consents: names,
      email: setup.needEmail ? mail : null,
    });
    if ("error" in opened) {
      setPending(false);
      setFailure(opened.error);
      return;
    }
    const result = await openHostedPage(opened.url);
    setPending(false);
    // Retour de la page de fin (état « avenant ») : la signature s'enregistre par webhook.
    if (result !== "fermee") {
      toast.success(ta.signedReturn);
      router.dismissTo({
        pathname: "/pro-chantier/[id]",
        params: { id: setup.chantierId, retour: "avenant" },
      });
    }
  }

  return (
    <FicheScreen
      title={t.title}
      footer={<FicheButton label={t.submit} onPress={submit} loading={pending} tall />}
    >
      <Text style={styles.lead}>{to.handOver(setup.clientName)}</Text>
      <FicheCard padding={4.5} gap={1}>
        {setup.number ? <Text style={styles.number}>{ta.number(setup.number)}</Text> : null}
        <Text style={styles.total} numberOfLines={1} adjustsFontSizeToFit>
          {formatSignedCents(setup.totalTtcCents)}
        </Text>
        <Pressable
          role="link"
          hitSlop={8}
          style={styles.reread}
          onPress={async () => {
            setPdfFailed(false);
            setPdfFailed(
              !(await sharePdf(
                { amendmentId: setup.amendmentId },
                setup.number ? `avenant-${setup.number}` : "avenant",
              )),
            );
          }}
        >
          <Text style={styles.link}>{to.readAmendment}</Text>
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
      {/* TODO(legal) : délai de rétractation d'un avenant signé hors établissement, à faire valider. */}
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
              <Text style={styles.small}>{to.withdrawalAttached}</Text>
            </View>
          ) : null}
        </FicheCard>
      ) : null}
      {setup.needEmail ? (
        <TextField
          label={t.email}
          hint={to.emailHint}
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

// Patron seul : faire signer un avenant engage l'entreprise (ADR 0488).
export default withTeamPermission("money", OnsiteAmendmentScreen);
