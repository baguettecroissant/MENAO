import { quoteReminderState } from "@menao/core";
import { Check } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { loadQuoteReminders, remindQuote } from "@/lib/quote-reminders";
import { useFocusData } from "@/lib/use-focus-data";
import { toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proQuoteReminder;
const { colors, font, spacing } = theme;

/** Dernières relances des devis en attente, partagées par les fiches et l'onglet Argent. */
export const useQuoteReminders = () =>
  useFocusData(loadQuoteReminders, undefined, "relances-devis")[0];

/**
 * « Relancer » un devis envoyé, d'un toucher (F-454, ADR 0616), comme sur le site : le client reçoit
 * l'e-mail de relance, avec le mot de l'artisan. Au plus une fois tous les 3 jours, jamais le jour
 * de l'envoi. Rien ne s'affiche tant que la base ne sait pas quand ce devis a été relancé.
 */
export function QuoteRemindButton({
  quoteId,
  sentAt,
  remindedAt,
  primary = false,
  tall = false,
}: {
  quoteId: string;
  sentAt: string | null;
  /** Dernière relance ; null : aucune ; undefined : inconnue ou devis qui n'attend plus rien. */
  remindedAt: string | null | undefined;
  primary?: boolean;
  tall?: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  if (remindedAt === undefined) return null;
  const state = quoteReminderState({ sentAt, remindedAt });
  if (state === "trop_tot") return null;
  if (sent || state === "deja_relance") {
    return (
      <View accessible aria-label={sent ? t.sent : t.tooSoon} style={styles.done}>
        <Check size={17} color={colors.success} strokeWidth={2.6} />
        <Text style={styles.doneText}>{t.done}</Text>
      </View>
    );
  }
  async function send() {
    setPending(true);
    const error = await remindQuote(quoteId);
    setPending(false);
    if (error) {
      toast.error(error);
      return;
    }
    setSent(true);
    toast.success(t.sent);
  }
  return (
    <FicheButton
      label={t.action}
      variant={primary ? "primary" : "secondary"}
      tall={tall}
      loading={pending}
      onPress={() => void send()}
    />
  );
}

const styles = StyleSheet.create({
  done: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(1.5),
  },
  doneText: { fontFamily: font.semibold, fontSize: 16, color: colors.success },
});
