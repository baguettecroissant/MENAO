import type { ForgottenLine } from "@menao/core";
import type { QuoteLineInput } from "@menao/validation";
import { Plus } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { CardHeading, FicheCard } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const te = fr.proQuote.elite;
const { colors, font, spacing } = theme;

/**
 * « Oublis possibles » (lot 111), comme sur le site : ce que ses devis semblables contiennent et
 * pas celui-ci. Un toucher ajoute la ligne, à relire.
 */
export function QuoteForgotten({
  lines,
  onAdd,
}: {
  lines: readonly ForgottenLine<QuoteLineInput>[];
  onAdd: (line: ForgottenLine<QuoteLineInput>) => void;
}) {
  return (
    <FicheCard padding={4} gap={1}>
      <CardHeading title={te.forgotten} size={17} />
      <Text style={styles.small}>{te.forgottenHint}</Text>
      {lines.map((forgotten) => (
        <Tappable
          key={forgotten.line.designation}
          role="button"
          aria-label={`${te.forgottenAdd} : ${forgotten.line.designation}`}
          onPress={() => onAdd(forgotten)}
          style={styles.row}
        >
          <View style={styles.text}>
            <Text style={styles.title}>{forgotten.line.designation}</Text>
            <Text style={styles.small}>{te.forgottenCount(forgotten.count, forgotten.of)}</Text>
          </View>
          <Plus size={20} color={colors["primary-strong"]} />
        </Tappable>
      ))}
    </FicheCard>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    minHeight: 56,
    paddingVertical: spacing(1.5),
  },
  text: { flex: 1, minWidth: 0 },
  title: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: colors.foreground },
  small: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
});
