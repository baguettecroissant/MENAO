import { QUOTE_REMINDER_MESSAGE_MAX_LENGTH } from "@menao/validation";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ActionScreen, ActionSubmit } from "@/components/pro/action-kit";
import { FicheCard, FicheSkeleton } from "@/components/pro/fiche-kit";
import { SwitchCard, ToolField } from "@/components/pro/tools-kit";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { loadQuoteReminders, saveQuoteReminders, type QuoteReminders } from "@/lib/pro-clients";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proClients.reminders;
const { colors, font, spacing } = theme;

/**
 * Relances des devis sans réponse (F-306, ADR 0498), comme dans « Mes réglages de devis » du site :
 * délai, relance avant la fin de validité et mot ajouté. Réservé au patron (la base le vérifie).
 */
function QuoteRemindersScreen() {
  const [reminders] = useFocusData(loadQuoteReminders);
  if (reminders === undefined) return <FicheSkeleton title={t.title} />;
  if (reminders === null) {
    return (
      <ActionScreen title={t.title}>
        <Notice tone="error">{t.error}</Notice>
      </ActionScreen>
    );
  }
  return <RemindersForm initial={reminders} />;
}

function RemindersForm({ initial }: { initial: QuoteReminders }) {
  const [days, setDays] = useState(String(initial.days));
  const [beforeEnd, setBeforeEnd] = useState(initial.beforeEnd);
  const [message, setMessage] = useState(initial.message);
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [failed, setFailed] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit() {
    setPending(true);
    setFailed(null);
    const result = await saveQuoteReminders({ days, beforeEnd, message });
    setPending(false);
    if (result.ok) {
      setErrors({});
      toast.success(t.saved);
    } else {
      setErrors(result.fieldErrors ?? {});
      setFailed(result.fieldErrors ? null : (result.error ?? fr.errors.generic));
    }
  }

  const daysError = errors.days?.[0];
  return (
    <ActionScreen
      title={t.title}
      lead={t.intro}
      footer={<ActionSubmit label={t.save} onPress={submit} loading={pending} />}
    >
      {failed ? <Notice tone="error">{failed}</Notice> : null}
      <FicheCard padding={4} gap={3.5}>
        <View style={styles.days}>
          <View style={styles.daysRow}>
            <ToolField
              label={t.days}
              value={days}
              onChangeText={setDays}
              keyboardType="number-pad"
              maxLength={2}
              style={styles.daysField}
            />
            <Text style={styles.unit}>{t.daysUnit}</Text>
          </View>
          <Text style={daysError ? styles.error : styles.hint}>{daysError ?? t.daysHint}</Text>
        </View>
        <SwitchCard label={t.beforeEnd} value={beforeEnd} onChange={setBeforeEnd} soft />
        <ToolField
          label={t.message}
          value={message}
          onChangeText={setMessage}
          error={errors.message?.[0]}
          hint={t.messageHint}
          multiline
          maxLength={QUOTE_REMINDER_MESSAGE_MAX_LENGTH}
        />
      </FicheCard>
    </ActionScreen>
  );
}

const styles = StyleSheet.create({
  days: { gap: spacing(1.5) },
  daysRow: { flexDirection: "row", alignItems: "flex-end", gap: spacing(3) },
  daysField: { width: 96 },
  unit: {
    flexShrink: 1,
    lineHeight: 48,
    fontFamily: font.regular,
    fontSize: 15,
    color: colors["muted-foreground"],
  },
  hint: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  error: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: colors.danger },
});

// Réservé au patron, comme les réglages de devis du site (ADR 0241).
export default withTeamPermission("money", QuoteRemindersScreen);
