import { frenchSpacing, type ChantierQuestion } from "@menao/core";
import { StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import { useAssistant } from "@/lib/assistant";
import { formatDateNumeric } from "@/lib/format";
import { theme } from "@/ui/theme";

const t = fr.chantierQuestion;
const { colors, font } = theme;

/** Questions du client et réponses de l'assistante (F-488), relues par l'artisan. */
export function ClientQuestions({ questions }: { questions: readonly ChantierQuestion[] }) {
  const { name } = useAssistant();
  return (
    <View>
      <Text style={styles.muted}>{t.foldNote(name)}</Text>
      {questions.map((q, at) => (
        <View key={q.id} style={[styles.item, at > 0 && styles.border]}>
          <Text style={styles.question}>{frenchSpacing(q.question)}</Text>
          <Text style={[styles.answer, q.answer === null && styles.none]}>
            {q.answer ? frenchSpacing(q.answer) : q.forwarded ? t.foldForwarded : t.foldUnknown}
          </Text>
          <Text style={styles.muted}>{formatDateNumeric(q.at)}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  item: { gap: 4, paddingVertical: 14 },
  border: { borderTopWidth: 1, borderTopColor: colors.border },
  question: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22, color: colors.foreground },
  answer: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.label },
  none: { fontFamily: font.medium, color: colors.warning },
  muted: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
});
