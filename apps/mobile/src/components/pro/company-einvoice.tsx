import {
  einvoiceBlockState,
  ereportingBlockState,
  parisToday,
  type EInvoiceBlockState,
  type EInvoiceConnectionView,
} from "@menao/core";
import { router, useLocalSearchParams } from "expo-router";
import { CalendarCheck, Check, Inbox, Link2, Plug, ReceiptEuro, X } from "lucide-react-native";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { FicheButton, FicheTag, type FicheTone } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import {
  connectEInvoice,
  disconnectEInvoice,
  keepEInvoiceElsewhere,
  loadEInvoiceConnection,
  receiveEInvoiceHere,
  setEReporting,
} from "@/lib/einvoice";
import { formatAgo, formatDay } from "@/lib/format";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Tappable } from "@/ui";
import { theme } from "@/ui/theme";
import { toast } from "@/ui/toast";

const t = fr.proCompanyPage.einvoice;
const { colors, font, radius, spacing } = theme;

const BADGE_TONE: Record<EInvoiceBlockState, FicheTone> = {
  bientot: "neutral",
  a_relier: "warning",
  en_cours: "primary",
  transfert: "primary",
  reliee: "success",
  ailleurs: "warning",
  refusee: "danger",
  a_reconnecter: "danger",
};

/**
 * Bloc « Facture électronique » de Mon entreprise (lot 120, F-313, ADR 0504, maquette P120Relier),
 * comme sur le site : même bouton, mêmes états. « Relier » ouvre SUPER PDP dans la fenêtre
 * sécurisée du téléphone, puis l'appli reprend la main et relit l'état. Responsable seulement
 * (la base renvoie null pour l'équipe : rien n'est affiché).
 */
export function CompanyEInvoice() {
  const [einvoice, reload] = useFocusData(loadEInvoiceConnection, undefined, "entreprise:fe");
  const { retour } = useLocalSearchParams<{ retour?: string }>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const before = useRef<string | null>(null);

  // Retour par le lien de l'appli (fenêtre fermée par le système) : l'état est relu.
  useEffect(() => {
    if (retour === "facture_electronique") void reload();
  }, [retour, reload]);

  if (!einvoice) return null;
  const state = einvoiceBlockState(einvoice);
  // Retour par le lien de l'appli avec un autre SIREN que celui de la fiche : rien n'est relié.
  const shownError =
    error ?? (retour === "facture_electronique_siren" ? t.errors.other_siren : null);

  const run = async (action: () => Promise<{ error?: string }>) => {
    setPending(true);
    setError(null);
    try {
      const result = await action();
      if (result.error) setError(result.error);
    } catch {
      setError(t.errors.unavailable);
    }
    await reload();
    setPending(false);
  };

  const start = () => {
    before.current = einvoice.status;
    void run(async () => {
      const result = await connectEInvoice();
      // Reliée au retour : le dire, comme le site.
      const next = await loadEInvoiceConnection();
      if (!result.error && next?.status === "reliee" && before.current !== "reliee") {
        toast.success(t.done);
      }
      return result;
    });
  };

  const disconnect = () =>
    Alert.alert(t.linked.disconnectTitle, t.linked.disconnectConfirm, [
      { text: t.linked.cancel, style: "cancel" },
      {
        text: t.linked.disconnect,
        style: "destructive",
        onPress: () => void run(disconnectEInvoice),
      },
    ]);

  let body: ReactNode;
  switch (state) {
    case "bientot":
      body = <Text style={styles.text}>{t.soon}</Text>;
      break;
    case "a_relier":
      body = (
        <>
          {t.points.map((point) => (
            <Tick key={point.title} title={point.title} text={point.text} />
          ))}
          <FicheButton label={t.connect} icon={Link2} loading={pending} onPress={start} />
          <Text style={styles.hint}>{t.connectHint}</Text>
          <Text style={styles.hint}>{t.browserHint}</Text>
        </>
      );
      break;
    case "en_cours":
    case "transfert":
    case "refusee":
      body = (
        <>
          <Text style={styles.text}>
            {state === "en_cours" ? t.pending : state === "transfert" ? t.transfer : t.refused}
          </Text>
          {state !== "transfert" ? (
            <FicheButton
              label={t.resume}
              icon={Link2}
              variant="secondary"
              loading={pending}
              onPress={start}
            />
          ) : null}
        </>
      );
      break;
    case "a_reconnecter":
      body = (
        <>
          <Text style={styles.text}>{t.reconnectText}</Text>
          <FicheButton label={t.reconnect} icon={Link2} loading={pending} onPress={start} />
        </>
      );
      break;
    case "ailleurs":
      body = einvoice.keepElsewhere ? (
        <>
          <Text style={styles.text}>{t.elsewhere.kept}</Text>
          <Tappable
            role="button"
            disabled={pending}
            onPress={() => void run(receiveEInvoiceHere)}
            style={styles.linkRow}
          >
            <Text style={styles.link}>{t.elsewhere.receiveHere}</Text>
          </Tappable>
        </>
      ) : (
        <>
          <Text style={styles.text}>{t.elsewhere.text}</Text>
          <View style={styles.buttons}>
            <FicheButton
              label={t.elsewhere.receiveHere}
              grow
              loading={pending}
              onPress={() => void run(receiveEInvoiceHere)}
            />
            <FicheButton
              label={t.elsewhere.keep}
              variant="secondary"
              grow
              disabled={pending}
              onPress={() => void run(() => keepEInvoiceElsewhere(true))}
            />
          </View>
          <Text style={styles.hint}>{t.elsewhere.help}</Text>
        </>
      );
      break;
    case "reliee": {
      const l = t.linked;
      body = (
        <>
          {einvoice.directoryIdentifier ? (
            <Row
              label={l.address}
              value={
                einvoice.env === "production"
                  ? l.siren(einvoice.directoryIdentifier)
                  : einvoice.directoryIdentifier
              }
            />
          ) : null}
          <Row
            label={l.lastSync}
            value={einvoice.lastSyncAt ? formatAgo(einvoice.lastSyncAt) : l.noSync}
          />
          <Row label={l.received} value={String(einvoice.receivedThisMonth)} />
          <Text style={styles.hint}>{l.help}</Text>
          <EReporting einvoice={einvoice} pending={pending} run={run} />
          <View style={styles.buttons}>
            <FicheButton
              label={l.see}
              icon={Inbox}
              variant="secondary"
              grow
              onPress={() => router.push("/pro/argent?vue=depenses")}
            />
            <FicheButton
              label={l.disconnect}
              icon={X}
              variant="secondary"
              disabled={pending}
              onPress={disconnect}
            />
          </View>
        </>
      );
      break;
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.tile}>
          <Plug size={19} color="#7c3aed" />
        </View>
        <View style={styles.headText}>
          <Text role="heading" style={styles.title}>
            {t.title}
          </Text>
          <Text style={styles.platform}>{t.platform}</Text>
        </View>
        <FicheTag text={t.badges[state]} tone={BADGE_TONE[state]} dot />
      </View>
      {body}
      {shownError ? <Notice tone="error">{shownError}</Notice> : null}
    </View>
  );
}

/**
 * « Ventes aux particuliers » (lot 121, F-315, ADR 0505, maquette P121Declarer), comme sur le
 * site : la question posée une fois au responsable, puis qui déclare et où en est la déclaration.
 */
function EReporting({
  einvoice,
  pending,
  run,
}: {
  einvoice: EInvoiceConnectionView;
  pending: boolean;
  run: (action: () => Promise<{ error?: string }>) => Promise<void>;
}) {
  const e = t.ereporting;
  const state = ereportingBlockState(einvoice, parisToday());
  if (!state) return null;
  const choose = (by: "menao" | "autre") => {
    if (by === "autre" && state !== "question") {
      Alert.alert(e.toOtherTitle, e.toOtherConfirm, [
        { text: e.cancel, style: "cancel" },
        { text: e.confirm, onPress: () => void run(() => setEReporting("autre")) },
      ]);
      return;
    }
    void run(() => setEReporting(by));
  };
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <ReceiptEuro size={16} color="#7c3aed" />
        <Text role="heading" style={styles.sectionTitle}>
          {e.title}
        </Text>
      </View>
      {state === "question" ? (
        <>
          <Text style={styles.tickTitle}>{e.question}</Text>
          <Text style={styles.hint}>{e.questionHelp}</Text>
          {(
            [
              ["menao", e.menao, e.menaoHint],
              ["autre", e.other, e.otherHint],
            ] as const
          ).map(([by, title, hint]) => (
            <Tappable
              key={by}
              accessibilityRole="button"
              accessibilityLabel={title}
              disabled={pending}
              onPress={() => choose(by)}
              style={styles.choice}
            >
              <Text style={styles.tickTitle}>{title}</Text>
              <Text style={styles.hint}>{hint}</Text>
            </Tappable>
          ))}
        </>
      ) : (
        <>
          <Row label={e.by} value={state === "autre" ? e.byOther : e.byMenao} />
          {state === "pret" ? <Row label={e.firstSend} value={e.firstSendValue} /> : null}
          {state === "actif" ? (
            <>
              <Row
                label={e.lastDeclaration}
                value={
                  einvoice.lastDeclarationStatus && einvoice.lastDeclarationPeriodEnd
                    ? e.declaration[einvoice.lastDeclarationStatus](
                        formatDay(einvoice.lastDeclarationPeriodEnd),
                      )
                    : e.noDeclaration
                }
              />
              <Row
                label={e.thisMonth}
                value={e.thisMonthValue(
                  einvoice.reportedTransactionsThisMonth,
                  einvoice.reportedPaymentsThisMonth,
                )}
              />
            </>
          ) : null}
          {state === "pret" ? (
            <View style={styles.ready}>
              <CalendarCheck size={16} color={colors.primary} />
              <Text style={[styles.hint, styles.readyText]}>{e.ready}</Text>
            </View>
          ) : null}
          {state === "actif" && einvoice.reportsInCorrection > 0 ? (
            <Notice tone="info">{e.correction}</Notice>
          ) : null}
          <Text style={styles.hint}>{state === "autre" ? e.otherHelp : e.outside}</Text>
          <View style={styles.linkRow}>
            <FicheButton
              label={state === "autre" ? e.toMenao : e.toOther}
              variant="secondary"
              disabled={pending}
              onPress={() => choose(state === "autre" ? "menao" : "autre")}
            />
          </View>
        </>
      )}
    </View>
  );
}

function Tick({ title, text }: { title: string; text: string }) {
  return (
    <View style={styles.tick}>
      <Check size={16} color={colors.success} strokeWidth={2.4} />
      <View style={styles.headText}>
        <Text style={styles.tickTitle}>{title}</Text>
        <Text style={styles.hint}>{text}</Text>
      </View>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing(3),
    padding: spacing(4),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  head: { flexDirection: "row", alignItems: "center", gap: spacing(2.5) },
  tile: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#efe8ff",
    alignItems: "center",
    justifyContent: "center",
  },
  headText: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontFamily: font.display, fontSize: 17, color: colors.foreground },
  platform: { fontFamily: font.regular, fontSize: 12.5, color: colors.label },
  text: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  hint: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors["muted-foreground"],
  },
  tick: { flexDirection: "row", alignItems: "flex-start", gap: spacing(2.5) },
  tickTitle: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  row: { flexDirection: "row", justifyContent: "space-between", gap: spacing(3) },
  rowLabel: { fontFamily: font.regular, fontSize: 14, color: colors.label },
  rowValue: {
    flexShrink: 1,
    textAlign: "right",
    fontFamily: font.semibold,
    fontSize: 14,
    color: colors.foreground,
  },
  buttons: { flexDirection: "row", gap: spacing(2) },
  section: {
    gap: spacing(2.5),
    paddingTop: spacing(3),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  sectionTitle: { fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  choice: {
    gap: 2,
    paddingHorizontal: spacing(3.5),
    paddingVertical: spacing(2.5),
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  ready: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing(2.5),
    padding: spacing(3),
    borderRadius: 12,
    backgroundColor: "#f3f4ff",
  },
  readyText: { flex: 1, color: colors.foreground },
  linkRow: { alignSelf: "flex-start" },
  link: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
});
