import { router, useLocalSearchParams } from "expo-router";
import { Check } from "lucide-react-native";
import { useCallback, useEffect } from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearFill } from "@/components/client-space-kit";
import { FicheButton } from "@/components/pro/fiche-kit";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { formatCents, formatMonthName } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import {
  firstMomentView,
  isMomentType,
  loadPaymentMomentExtras,
  type PaymentMomentType,
} from "@/lib/payment-moment";
import { useFocusData } from "@/lib/use-focus-data";
import { theme } from "@/ui/theme";

const t = fr.proLiveMoney.received;
const { colors, font, radius, spacing } = theme;

/** Confettis légers : positions et couleurs fixes, une seule chute douce à l'ouverture. */
const CONFETTI = [
  { x: 0.12, y: 0.1, color: "#22c55e", r: -20 },
  { x: 0.3, y: 0.05, color: "#4f6bff", r: 15 },
  { x: 0.55, y: 0.08, color: "#f472b6", r: 40 },
  { x: 0.78, y: 0.04, color: "#f59e0b", r: -35 },
  { x: 0.9, y: 0.15, color: "#22c55e", r: 10 },
  { x: 0.2, y: 0.22, color: "#f59e0b", r: 25 },
  { x: 0.68, y: 0.2, color: "#4f6bff", r: -15 },
  { x: 0.42, y: 0.16, color: "#22c55e", r: 55 },
  { x: 0.06, y: 0.3, color: "#f472b6", r: -45 },
  { x: 0.86, y: 0.3, color: "#4f6bff", r: 30 },
] as const;

function Confetto({ index, x, y, color, r }: (typeof CONFETTI)[number] & { index: number }) {
  const fall = useSharedValue(-40);
  const opacity = useSharedValue(0);
  useEffect(() => {
    opacity.value = withDelay(index * 50, withTiming(1, { duration: 200 }));
    fall.value = withDelay(
      index * 50,
      withTiming(0, { duration: 1100, easing: Easing.out(Easing.cubic) }),
    );
  }, [index, fall, opacity]);
  const style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: fall.value }, { rotate: `${r}deg` }],
  }));
  return (
    <Animated.View
      style={[
        styles.confetto,
        { left: `${x * 100}%`, top: `${y * 100}%`, backgroundColor: color },
        style,
      ]}
    />
  );
}

/**
 * Moment « paiement reçu » (lot 101, F-245, ADR 0443), en plein écran à l'ouverture de la
 * notification : coche verte, confettis légers, montant, qui a payé quoi, facture et encaissé du
 * mois. Vibration de réussite une seule fois par paiement. Aucun délai de versement promis :
 * Stripe le fixe, MENAO ne le connaît pas.
 */
function PaymentReceived() {
  const p = useLocalSearchParams<{
    id?: string;
    type?: string;
    montant?: string;
    chantier?: string;
    titre?: string;
    client?: string;
  }>();
  const reduced = useReducedMotion();
  const type: PaymentMomentType | null = isMomentType(p.type) ? p.type : null;
  const cents = Number(p.montant);
  const valid = type !== null && Number.isInteger(cents) && cents > 0 && !!p.chantier;
  const chantier = valid ? (p.chantier ?? null) : null;
  const load = useCallback(
    () => (chantier && type ? loadPaymentMomentExtras(chantier, type) : Promise.resolve(null)),
    [chantier, type],
  );
  const [extras] = useFocusData(load, undefined, `paiement-recu:${p.id ?? ""}`);
  const amount = valid ? formatCents(cents) : "";

  useEffect(() => {
    if (!valid || !p.id) return;
    void firstMomentView(p.id).then((first) => {
      if (first) haptic.success();
    });
    AccessibilityInfo.announceForAccessibility(`${t.title}, ${amount}`);
  }, [valid, p.id, amount]);

  const pulse = useSharedValue(reduced ? 1 : 0.6);
  useEffect(() => {
    if (!reduced) pulse.value = withDelay(150, withSpring(1, { damping: 9, stiffness: 120 }));
  }, [reduced, pulse]);
  const halo = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

  const close = () => (router.canGoBack() ? router.back() : router.replace("/pro"));

  return (
    <View style={styles.root}>
      <LinearFill
        stops={[
          [0, colors["success-soft"]],
          [0.55, colors.background],
        ]}
      />
      {reduced || !valid ? null : CONFETTI.map((c, i) => <Confetto key={i} index={i} {...c} />)}
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          {valid ? (
            <>
              <Animated.View style={[styles.halo, halo]}>
                <Animated.View
                  entering={reduced ? undefined : ZoomIn.delay(120).springify()}
                  style={styles.check}
                >
                  <Check size={44} color={colors["primary-foreground"]} strokeWidth={3} />
                </Animated.View>
              </Animated.View>
              <Animated.View
                entering={reduced ? undefined : FadeIn.delay(250)}
                style={styles.texts}
              >
                <Text role="heading" style={styles.title}>
                  {t.title}
                </Text>
                <Text style={styles.amount} numberOfLines={1} adjustsFontSizeToFit>
                  {t.amount(amount)}
                </Text>
                <Text style={styles.text}>
                  {t.text(p.client || t.someone, t.what[type], p.titre || "")}
                </Text>
              </Animated.View>
              {extras ? (
                <Animated.View
                  entering={reduced ? undefined : FadeIn.delay(400)}
                  style={styles.card}
                >
                  {extras.invoice ? (
                    <View style={styles.line}>
                      <Text style={styles.lineLabel}>{t.invoice}</Text>
                      <Text style={styles.lineValue}>{t.invoiceSent(extras.invoice)}</Text>
                    </View>
                  ) : null}
                  <View style={[styles.line, extras.invoice ? styles.lineBorder : null]}>
                    <Text style={styles.lineLabel}>
                      {t.monthTotal(formatMonthName(extras.month))}
                    </Text>
                    <Text style={styles.lineValue}>{formatCents(extras.monthCents)}</Text>
                  </View>
                </Animated.View>
              ) : null}
            </>
          ) : (
            <Text style={styles.title}>{t.title}</Text>
          )}
        </View>
        <View style={styles.actions}>
          {valid && p.chantier ? (
            <FicheButton
              label={t.openChantier}
              tall
              onPress={() => router.replace(`/pro-chantier/${p.chantier}`)}
            />
          ) : null}
          <FicheButton label={t.close} variant="secondary" tall onPress={close} />
        </View>
      </SafeAreaView>
    </View>
  );
}

export default withTeamPermission("money", PaymentReceived);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  safe: { flex: 1, padding: spacing(5), justifyContent: "space-between" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing(5) },
  confetto: { position: "absolute", width: 8, height: 14, borderRadius: 2 },
  halo: {
    width: 128,
    height: 128,
    borderRadius: 64,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(21, 128, 61, 0.14)",
  },
  check: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.success,
  },
  texts: { alignItems: "center", gap: spacing(2) },
  title: { fontFamily: font.semibold, fontSize: 16, color: colors.success },
  amount: {
    fontFamily: font.display,
    fontSize: 48,
    lineHeight: 54,
    letterSpacing: -1.5,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  text: {
    textAlign: "center",
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 23,
    color: colors.label,
    paddingHorizontal: spacing(2),
  },
  card: {
    alignSelf: "stretch",
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(4),
  },
  line: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing(3),
    paddingVertical: spacing(3),
  },
  lineBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  lineLabel: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  lineValue: { flexShrink: 1, fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  actions: { gap: spacing(3) },
});
