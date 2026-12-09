import { router, type Href } from "expo-router";
import { FileSignature } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import { formatCents, formatDayMonth } from "@/lib/format";
import type { ThreadQuote } from "@/lib/messages";
import { theme } from "@/ui/theme";

const t = fr.messages;
const { colors, font, radius, spacing } = theme;

/** Devis du chantier dans le fil de la conversation, comme sur le site (F-263). */
export function QuoteInThread({
  quote,
  href,
  client,
}: {
  quote: ThreadQuote;
  href: Href | null;
  /** Vu par le client : « Lire et signer » tant que le devis attend sa signature. */
  client: boolean;
}) {
  const amount = formatCents(quote.totalCents);
  const sign = client && !quote.signed;
  return (
    <View style={styles.card}>
      <View style={styles.icon}>
        <FileSignature size={20} color={colors["primary-strong"]} />
      </View>
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1}>
          {t.quoteTitle(quote.numero)}
        </Text>
        <Text style={styles.detail} numberOfLines={1}>
          {quote.signed
            ? t.quoteSigned(amount)
            : t.quoteDetail(amount, quote.validUntil ? formatDayMonth(quote.validUntil) : null)}
        </Text>
      </View>
      <Pressable
        role="link"
        disabled={href === null}
        onPress={() => (href ? router.push(href) : undefined)}
        style={({ pressed }) => [
          styles.button,
          sign ? styles.buttonStrong : styles.buttonQuiet,
          pressed && styles.pressed,
        ]}
      >
        <Text style={sign ? styles.buttonStrongText : styles.buttonQuietText}>
          {sign ? t.quoteOpen : t.quoteSee}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    alignSelf: "center",
    width: "100%",
    maxWidth: 420,
    marginVertical: spacing(2),
    padding: spacing(3.5),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  icon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.input,
    backgroundColor: colors["primary-soft"],
  },
  text: { flex: 1, minWidth: 0 },
  title: { fontFamily: font.bold, fontSize: 14, color: colors.foreground },
  detail: { fontFamily: font.regular, fontSize: 12, color: colors["muted-foreground"] },
  button: {
    minHeight: 40,
    justifyContent: "center",
    borderRadius: 999,
    paddingHorizontal: spacing(4),
  },
  buttonStrong: { backgroundColor: colors.primary },
  buttonQuiet: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  buttonStrongText: {
    fontFamily: font.semibold,
    fontSize: 14,
    color: colors["primary-foreground"],
  },
  buttonQuietText: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  pressed: { opacity: 0.85 },
});
