import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { RealObject, type ObjectName } from "@/components/real-object";
import { theme } from "@/ui/theme";

const { colors, font, radius, spacing } = theme;

/**
 * « Prochaine étape » du particulier, comme sur le site (F-353, F-444) : une carte blanche bordée
 * de bleu, l'objet de l'action à gauche (terminal, devis et stylo, clés), ce qu'il y a à faire, le
 * montant en grand, puis les boutons.
 */
export function ActionCard({
  object,
  media,
  chip,
  title,
  text,
  amount,
  quiet = false,
  children,
}: {
  object?: ObjectName;
  /** À la place de l'objet : la feuille d'éphéméride d'un rendez-vous. */
  media?: ReactNode;
  chip?: string;
  title: string;
  text?: string | null | false;
  amount?: string | null;
  /** Rien à faire pour l'instant : la bordure reste grise. */
  quiet?: boolean;
  children?: ReactNode;
}) {
  return (
    <View style={[styles.card, quiet && styles.quiet]}>
      <View style={styles.head}>
        {object ? <RealObject name={object} width={64} height={64} /> : media}
        <View style={styles.texts}>
          {chip ? <Text style={styles.chip}>{chip}</Text> : null}
          <Text role="heading" style={styles.title}>
            {title}
          </Text>
          {text ? <Text style={styles.text}>{text}</Text> : null}
          {amount ? <Text style={styles.amount}>{amount}</Text> : null}
        </View>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing(4),
    padding: spacing(4),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: "rgba(72, 105, 246, 0.45)",
    backgroundColor: colors.surface,
    boxShadow: "0 2px 4px rgba(17, 23, 40, 0.04), 0 10px 24px rgba(17, 23, 40, 0.08)",
  },
  quiet: { borderColor: colors.border, boxShadow: "none" },
  head: { flexDirection: "row", alignItems: "center", gap: spacing(4) },
  texts: { flex: 1, minWidth: 0, gap: spacing(1) },
  title: { fontFamily: font.display, fontSize: 18, lineHeight: 23, color: colors.foreground },
  text: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  chip: {
    alignSelf: "flex-start",
    overflow: "hidden",
    marginBottom: spacing(0.5),
    borderRadius: 999,
    backgroundColor: colors["primary-soft"],
    paddingHorizontal: spacing(2.5),
    paddingVertical: spacing(1),
    fontFamily: font.semibold,
    fontSize: 12,
    color: colors["primary-strong"],
  },
  amount: {
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.5,
    color: colors.foreground,
  },
});
