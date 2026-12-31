import { balanceTotalCents, type ConnectBalance } from "@menao/core";
import { router, type Href } from "expo-router";
import { ArrowRight } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { RealObject } from "@/components/real-object";
import { fr } from "@/i18n/fr";
import { dayOf } from "@/lib/balance-text";
import { formatCentsMinus } from "@/lib/format";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proBalance;
const { colors, font, spacing } = theme;

/** Ce qui arrive ensuite, en une ligne : un refus d'abord, puis le prochain virement. */
function next(b: ConnectBalance): [amount: string | null, text: string] {
  if (b.refused) return [null, t.card.refused];
  if (b.arrivesOn && b.nextCents > 0) {
    return [formatCentsMinus(b.nextCents), t.card.arrives(dayOf(b.arrivesOn))];
  }
  if (b.availableCents > 0) return [formatCentsMinus(b.availableCents), t.card.ready];
  if (b.pendingCents > 0 && b.pendingOn) {
    return [formatCentsMinus(b.pendingCents), t.card.waiting(dayOf(b.pendingOn))];
  }
  return [null, t.card.empty];
}

/** « Mon solde » en haut de la vue d'ensemble d'Argent (F-498). `null` : le solde se charge. */
export function BalanceCard({ balance }: { balance: ConnectBalance | null }) {
  if (!balance) {
    return (
      <View role="progressbar" aria-label={t.card.loading} aria-busy style={styles.card}>
        <View style={styles.wait}>
          <Text style={styles.label}>{t.title}</Text>
          <View style={[styles.bar, { width: 170, height: 32 }]} />
        </View>
        <View style={styles.bottom}>
          <View style={[styles.bar, { width: 220, height: 21 }]} />
        </View>
      </View>
    );
  }
  const total = formatCentsMinus(balanceTotalCents(balance));
  const [amount, text] = next(balance);
  return (
    <Tappable
      role="link"
      aria-label={`${t.title}, ${total}. ${amount ?? ""}${text}`}
      onPress={() => router.push("/pro-solde" as Href)}
      scaleTo={0.985}
      style={styles.card}
    >
      <View style={styles.top}>
        <View style={styles.texts}>
          <Text style={styles.label}>{t.title}</Text>
          <Text style={styles.total} numberOfLines={1} adjustsFontSizeToFit>
            {total}
          </Text>
        </View>
        <RealObject name="recu" width={56} height={56} style={styles.object} />
      </View>
      <View style={styles.bottom}>
        <Text style={styles.next}>
          {amount ? <Text style={styles.amount}>{amount}</Text> : null}
          {text}
        </Text>
        <ArrowRight size={20} color={colors.surface} />
      </View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing(4),
    padding: spacing(5),
    borderRadius: 20,
    backgroundColor: colors.ink,
    boxShadow: theme.cardShadow,
  },
  top: { flexDirection: "row", justifyContent: "space-between", gap: spacing(3) },
  wait: { height: 63, justifyContent: "space-between" },
  bar: { borderRadius: 8, backgroundColor: "#ffffff33" },
  texts: { flex: 1, minWidth: 0 },
  label: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: "#ffffffd9" },
  total: {
    fontFamily: font.display,
    fontSize: 34,
    lineHeight: 42,
    letterSpacing: -1,
    fontVariant: ["tabular-nums"],
    color: colors.surface,
  },
  object: { transform: [{ rotate: "6deg" }] },
  bottom: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingTop: spacing(3.5),
    borderTopWidth: 1,
    borderTopColor: "#ffffff33",
  },
  next: { flex: 1, fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.surface },
  amount: { fontFamily: font.bold, fontVariant: ["tabular-nums"] },
});
