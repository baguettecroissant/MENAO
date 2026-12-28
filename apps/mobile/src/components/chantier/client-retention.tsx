import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ActionCard } from "@/components/chantier/action-card";
import { FicheButton, FicheRow } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { formatCents, formatDay } from "@/lib/format";
import { openHostedPage } from "@/lib/hosted";
import { reportRetentionReserve, startRetentionPayment } from "@/lib/reception";
import {
  RETENTION_RESERVE_MAX,
  retentionReserveValid,
  type ClientRetention,
} from "@/lib/retention-view";
import { LinkText, Notice, TextField } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.chantier.fiche.retention;
const { colors, font, radius, spacing } = theme;

/**
 * Retenue de garantie côté client (lot 114 F-299, finitions F-308), comme le site : une fois
 * réclamée par l'artisan, carte « Prochaine étape » avec le montant et « Payer la retenue de
 * garantie » (Stripe sur le compte de l'artisan, règle 12) ; tant qu'elle n'est pas payée,
 * « Une réserve n'est pas levée ? » pour la bloquer, ou la réserve déjà signalée.
 * `processing` : retour du paiement, confirmé par webhook (le chantier se relit).
 */
export function ClientRetentionCard({
  chantierId,
  retention,
  company,
  processing,
  onPaid,
  onChanged,
}: {
  chantierId: string;
  retention: ClientRetention;
  /** Entreprise de l'artisan, prévenue de la réserve. */
  company: string;
  processing: boolean;
  onPaid: () => void;
  onChanged: () => void | Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const reserve = (
    <RetentionReserve
      chantierId={chantierId}
      reserveAt={retention.reserveAt}
      canReport={retention.canReport}
      company={company}
      onChanged={onChanged}
    />
  );
  if (!retention.claimed) return reserve;

  async function pay() {
    setFailure(null);
    setPending(true);
    const opened = await startRetentionPayment(chantierId);
    if ("error" in opened) {
      setPending(false);
      setFailure(opened.error);
      return;
    }
    const result = await openHostedPage(opened.url);
    setPending(false);
    if (result === "paiement") onPaid();
  }

  return (
    <ActionCard object="terminal" title={t.payTitle} text={t.payHint}>
      <View>
        <FicheRow label={t.dueNow} value={formatCents(retention.amountCents)} />
      </View>
      {processing ? (
        <Notice tone="info">{t.processing}</Notice>
      ) : retention.inProgress ? (
        <Notice tone="info">{t.inProgress}</Notice>
      ) : retention.canPay ? (
        <FicheButton tall label={t.pay} loading={pending} onPress={() => void pay()} />
      ) : null}
      {failure ? <Notice tone="error">{failure}</Notice> : null}
      {reserve}
    </ActionCard>
  );
}

/** « Une réserve n'est pas levée ? » (maquette P114Alerte), ou la réserve déjà signalée. */
function RetentionReserve({
  chantierId,
  reserveAt,
  canReport,
  company,
  onChanged,
}: {
  chantierId: string;
  reserveAt: string | null;
  canReport: boolean;
  company: string;
  onChanged: () => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (reserveAt) {
    return (
      <View style={styles.box}>
        <Text style={styles.text}>{t.reserveSent(formatDay(reserveAt))}</Text>
      </View>
    );
  }
  if (!canReport) return null;

  async function send() {
    if (!retentionReserveValid(text)) return;
    setError(null);
    setSending(true);
    const failed = await reportRetentionReserve(chantierId, text);
    setSending(false);
    if (failed) {
      setError(failed);
      return;
    }
    setOpen(false);
    setText("");
    await onChanged();
  }

  return (
    <View style={styles.box}>
      <Text role="heading" style={styles.title}>
        {t.reserveTitle}
      </Text>
      <Text style={styles.text}>{t.reserveText(company)}</Text>
      {open ? (
        <View style={styles.form}>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <TextField
            label={t.reserveLabel}
            value={text}
            onChangeText={setText}
            multiline
            maxLength={RETENTION_RESERVE_MAX}
            textAlignVertical="top"
            autoFocus
          />
          <View style={styles.buttons}>
            <FicheButton
              grow
              label={t.reserveSend}
              loading={sending}
              disabled={!retentionReserveValid(text)}
              onPress={() => void send()}
            />
            <FicheButton
              grow
              variant="secondary"
              label={t.reserveCancel}
              onPress={() => {
                setOpen(false);
                setError(null);
              }}
            />
          </View>
        </View>
      ) : (
        <LinkText label={t.reserveOpen} onPress={() => setOpen(true)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: spacing(1),
    paddingHorizontal: spacing(3.5),
    paddingVertical: spacing(3),
    borderRadius: radius.card,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.border,
  },
  title: { fontFamily: font.bold, fontSize: 14, color: colors.foreground },
  text: { fontFamily: font.regular, fontSize: 13, lineHeight: 19, color: colors.label },
  form: { gap: spacing(2), paddingTop: spacing(1.5) },
  buttons: { flexDirection: "row", gap: spacing(2) },
});
