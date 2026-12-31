import {
  type ConnectBalance,
  maskedIban,
  PAYOUT_INTERVALS,
  type PayoutInterval,
} from "@menao/core";

import { CircleCheck, Landmark, Lock } from "lucide-react-native";
import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { savePayoutInterval, sendPayout } from "@/lib/balance";
import { dayOf, weekday } from "@/lib/balance-text";
import { formatCentsMinus } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { uploadId } from "@/lib/uploads";
import { Notice, Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proBalance;
const { colors, font, radius, spacing } = theme;
const failure = (code: string) => t.errors[code] ?? t.errors.failed!;

/** « Gérer mes virements » : virer maintenant, choisir le rythme, changer de compte bancaire. */
export function BalanceManage({
  balance,
  open,
  onClose,
  onChanged,
  onBank,
}: {
  balance: ConnectBalance;
  open: boolean;
  onClose: () => void;
  /** Solde ou rythme changé : relire chez Stripe. */
  onChanged: () => Promise<unknown>;
  onBank: () => void;
}) {
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ amountCents: number; arrivesOn: string } | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  // La même clé tant que la demande n'a pas abouti : un réseau qui coupe ne vire pas deux fois.
  const key = useRef<string | null>(null);
  const [choice, setChoice] = useState<PayoutInterval | null>(null);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const { schedule, bank } = balance;
  const interval = choice ?? schedule?.interval ?? null;
  const ready = balance.availableCents > 0 && balance.payoutsEnabled;

  function close() {
    setSent(null);
    setSendError(null);
    setScheduleError(null);
    onClose();
  }

  async function send() {
    setSending(true);
    setSendError(null);
    const demand = (key.current ??= uploadId());
    const result = await sendPayout(balance.availableCents, demand);
    setSending(false);
    if ("error" in result) {
      // Réponse claire de Stripe : la prochaine demande est une nouvelle demande.
      if (result.error !== "failed" && result.error !== "unavailable") key.current = null;
      if (result.error === "changed") void onChanged();
      setSendError(failure(result.error!));
      haptic.error();
      return;
    }
    key.current = null;
    setSent(result);
    haptic.success();
    void onChanged();
  }

  async function choose(next: PayoutInterval) {
    if (choice || next === interval) return;
    haptic.select();
    setChoice(next);
    setScheduleError(null);
    const result = await savePayoutInterval(next);
    if ("error" in result) {
      setScheduleError(failure(result.error!));
      haptic.error();
    } else await onChanged();
    setChoice(null);
  }

  const detail = (value: PayoutInterval) =>
    value !== schedule?.interval || value !== interval
      ? null
      : value === "weekly"
        ? t.on.weekly(weekday(schedule.weeklyAnchor))
        : value === "monthly"
          ? t.on.monthly(schedule.monthlyAnchor ?? 1)
          : null;

  return (
    <BottomSheet visible={open} onClose={close} title={t.manage} closeLabel={t.close}>
      <View style={styles.body}>
        <View style={styles.now}>
          <View>
            <Text style={styles.nowLabel}>{t.now}</Text>
            <Text style={styles.nowAmount}>{formatCentsMinus(balance.availableCents)}</Text>
          </View>
          {sent ? (
            <View role="status" style={styles.sent}>
              <CircleCheck size={20} color={colors.success} />
              <Text style={styles.sentText}>
                {t.sent(formatCentsMinus(sent.amountCents), dayOf(sent.arrivesOn))}
              </Text>
            </View>
          ) : (
            <FicheButton
              label={sending ? t.sending : t.send}
              onPress={() => void send()}
              loading={sending}
              disabled={!ready}
              tall
            />
          )}
          {!sent && !ready ? (
            <Text style={styles.small}>
              {balance.availableCents > 0 ? t.availableStep.arrete : t.nothingToSend}
            </Text>
          ) : null}
          {sendError ? <Notice tone="error">{sendError}</Notice> : null}
        </View>
        <View role="radiogroup" aria-label={t.auto} style={styles.block}>
          <Text role="heading" style={styles.heading}>
            {t.auto}
          </Text>
          {PAYOUT_INTERVALS.map((value) => {
            const chosen = value === interval;
            return (
              <Tappable
                key={value}
                role="radio"
                aria-checked={chosen}
                aria-label={[t.interval[value], detail(value)].filter(Boolean).join(", ")}
                onPress={() => void choose(value)}
                scaleTo={0.985}
                style={[styles.choice, chosen && styles.chosen]}
              >
                <View style={[styles.dot, chosen && styles.dotOn]} />
                <Text style={[styles.choiceText, chosen && styles.choiceOn]}>
                  {t.interval[value]}
                </Text>
                {detail(value) ? <Text style={styles.small}>{detail(value)}</Text> : null}
              </Tappable>
            );
          })}
          {scheduleError ? <Notice tone="error">{scheduleError}</Notice> : null}
        </View>
        <View style={styles.block}>
          <Text role="heading" style={styles.heading}>
            {t.bank}
          </Text>
          <View style={styles.bank}>
            <Landmark size={20} color={colors.ink} />
            <View style={styles.bankTexts}>
              <Text style={styles.heading}>{bank?.name ?? t.noBank}</Text>
              {bank ? <Text style={styles.iban}>{maskedIban(bank)}</Text> : null}
            </View>
            <FicheButton label={t.change} variant="secondary" onPress={onBank} />
          </View>
        </View>
        <View style={styles.secure}>
          <Lock size={16} color={colors["muted-foreground"]} />
          <Text style={styles.secureText}>{t.secure}</Text>
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing(6), paddingBottom: spacing(2) },
  now: {
    gap: spacing(3),
    padding: spacing(5),
    borderRadius: 20,
    backgroundColor: colors["primary-softer"],
  },
  nowLabel: { fontFamily: font.regular, fontSize: 15, color: colors.label },
  nowAmount: {
    fontFamily: font.display,
    fontSize: 32,
    lineHeight: 40,
    letterSpacing: -0.9,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  sent: { flexDirection: "row", gap: spacing(2) },
  sentText: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: 16,
    lineHeight: 21,
    color: colors.success,
  },
  small: { fontFamily: font.regular, fontSize: 14, lineHeight: 19, color: colors.label },
  block: { gap: spacing(2.5) },
  heading: { fontFamily: font.semibold, fontSize: 16, lineHeight: 21, color: colors.foreground },
  choice: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  chosen: { borderColor: colors.primary, backgroundColor: colors["primary-softer"] },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors["border-strong"],
  },
  dotOn: { borderWidth: 6, borderColor: colors.primary },
  choiceText: { flex: 1, fontFamily: font.regular, fontSize: 16, color: colors.foreground },
  choiceOn: { fontFamily: font.semibold },
  bank: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3),
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.input,
    backgroundColor: colors.surface,
  },
  bankTexts: { flex: 1, minWidth: 0 },
  iban: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    fontVariant: ["tabular-nums"],
    color: colors["muted-foreground"],
  },
  secure: { flexDirection: "row", gap: spacing(2) },
  secureText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
});
