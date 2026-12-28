import { STAGE_COLORS } from "@menao/ui-tokens";
import {
  ARTISAN_STAGES,
  RESPONSE_URGENT_HOURS,
  responseWindow,
  type ArtisanStage,
} from "@menao/core";
import { useEffect, useState } from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { TradeTools } from "@/components/trade-tools";
import { fr } from "@/i18n/fr";
import { formatCents, formatMonthName, formatMonthShort } from "@/lib/format";
import { theme } from "@/ui/theme";

/**
 * Espace artisan « vivant » (lot 101, F-245, ADR 0443) : couleurs des étapes du chantier, vignettes
 * (photo ou outil du métier), anneau du délai de réponse et barres des encaissements. Partagés par
 * l'accueil, les demandes, les chantiers et Argent : la même couleur d'étape partout.
 */

const t = fr.proLive;
const { colors, font, spacing } = theme;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Une couleur par étape, la même dans la liste, la fiche, l'accueil et l'agenda. */
export const STAGE_TONES: Record<ArtisanStage, { fg: string; bg: string }> = STAGE_COLORS;

/** Pastille d'étape : point et nom, dans la couleur de l'étape. */
export function StageTag({ stage, status }: { stage: ArtisanStage; status?: string }) {
  const c = STAGE_TONES[stage];
  // Nom précis selon l'état (« Acompte reçu », « Date fixée »), comme la fiche (F-268, P2-30).
  const name = (status ? t.stageNow[status] : undefined) ?? t.stages[stage];
  return (
    <View style={[styles.tag, { backgroundColor: c.bg }]}>
      <View style={[styles.tagDot, { backgroundColor: c.fg }]} />
      <Text style={[styles.tagText, { color: c.fg }]}>{name}</Text>
    </View>
  );
}

/** « Étape 4 sur 6 ». */
export function stageOf(index: number): string {
  return t.stageOf(index + 1, ARTISAN_STAGES.length);
}

/**
 * Frise compacte des cartes : une barre par étape, celles passées dans leur couleur pâle, l'étape
 * en cours dans sa couleur pleine, la suite en gris.
 */
export function StageBars({ index, style }: { index: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.bars, style]} aria-hidden>
      {ARTISAN_STAGES.map((stage, i) => {
        const c = STAGE_TONES[stage];
        const color = i < index ? c.fg : i === index ? c.fg : colors.border;
        return (
          <View
            key={stage}
            style={[styles.bar, { backgroundColor: color, opacity: i < index ? 0.45 : 1 }]}
          />
        );
      })}
    </View>
  );
}

/** Six petits traits (F-455) : étapes faites en bleu nuit, celle en cours en bleu, la suite en gris. */
export function StageDots({ index, done = false }: { index: number; done?: boolean }) {
  return (
    <View style={styles.dots} aria-hidden>
      {ARTISAN_STAGES.map((stage, i) => (
        <View
          key={stage}
          style={[
            styles.dot,
            (i < index || done) && styles.dotDone,
            i === index && !done && styles.dotNow,
          ]}
        />
      ))}
    </View>
  );
}

/** Vignette d'une demande ou d'un chantier : la photo, sinon un outil du métier (F-376). */
export function Thumb({
  url,
  code,
  seed,
  size = 56,
  radius = 14,
}: {
  url: string | null | undefined;
  code: string | null | undefined;
  /** Identifiant du chantier ou de la demande : toujours le même outil. */
  seed: string;
  size?: number;
  radius?: number;
}) {
  if (!url) {
    return <TradeTools trade={code} seed={seed} size={size} style={{ borderRadius: radius }} />;
  }
  return (
    <Image
      source={{ uri: url }}
      accessibilityIgnoresInvertColors
      aria-hidden
      resizeMode="cover"
      style={{ width: size, height: size, borderRadius: radius, backgroundColor: colors.border }}
    />
  );
}

/**
 * Anneau du délai de réponse d'une demande : il se vide avec le temps et rougit sous 24 h. Le
 * chiffre au centre donne les heures restantes.
 */
export function DeadlineRing({
  createdAt,
  expiresAt,
  size = 52,
  stroke = 4,
  track = colors.border,
}: {
  createdAt: string;
  expiresAt: string;
  size?: number;
  stroke?: number;
  track?: string;
}) {
  const reduced = useReducedMotion();
  const { left, hours } = responseWindow(createdAt, expiresAt, new Date());
  const urgent = hours <= RESPONSE_URGENT_HOURS;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = useSharedValue(reduced ? left : 1);
  useEffect(() => {
    progress.value = reduced
      ? left
      : withDelay(200, withTiming(left, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [left, reduced, progress]);
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }));
  const color = urgent ? colors.danger : colors.primary;
  return (
    <View style={{ width: size, height: size }} aria-label={t.hoursLeftLabel(hours)} role="img">
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={track}
          strokeWidth={stroke}
          fill="none"
        />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          animatedProps={animatedProps}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.ringCenter]}>
        <Text
          style={[
            styles.ringText,
            { color, fontSize: hours > 0 ? Math.round(size * 0.27) : Math.round(size * 0.18) },
          ]}
        >
          {hours > 0 ? t.hoursLeft(hours) : t.expired}
        </Text>
      </View>
    </View>
  );
}

/** Une barre qui monte à l'ouverture, en cascade avec ses voisines. */
function RisingBar({
  ratio,
  index,
  current,
  selected,
  height,
}: {
  ratio: number;
  index: number;
  current: boolean;
  selected: boolean;
  height: number;
}) {
  const reduced = useReducedMotion();
  const target = Math.max(ratio > 0 ? 6 : 3, Math.round(height * ratio));
  const h = useSharedValue(reduced ? target : 0);
  useEffect(() => {
    h.value = reduced
      ? target
      : withDelay(
          120 + index * 60,
          withTiming(target, { duration: 520, easing: Easing.out(Easing.cubic) }),
        );
  }, [target, index, reduced, h]);
  const style = useAnimatedStyle(() => ({ height: h.value }));
  return (
    <Animated.View
      style={[
        styles.monthBar,
        current || selected ? styles.monthBarCurrent : null,
        selected && !current ? styles.monthBarSelected : null,
        style,
      ]}
    />
  );
}

/**
 * Encaissements des derniers mois en barres (accueil et Argent) : le mois en cours en bleu plein,
 * les autres en bleu pâle ; un toucher sur une barre affiche le mois et son montant.
 */
export function MonthBars({
  bars,
  height = 72,
}: {
  bars: readonly { month: string; cents: number; current: boolean }[];
  height?: number;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const max = Math.max(1, ...bars.map((b) => b.cents));
  const shown = selected === null ? null : bars[selected];
  return (
    <View style={styles.monthBars}>
      <Text style={styles.monthHint} aria-live="polite">
        {shown ? t.barLabel(formatMonthName(shown.month), formatCents(shown.cents)) : " "}
      </Text>
      <View style={[styles.monthRow, { height: height + 20 }]}>
        {bars.map((b, i) => (
          <Pressable
            key={b.month}
            role="button"
            aria-label={t.barLabel(formatMonthName(b.month), formatCents(b.cents))}
            onPress={() => setSelected(selected === i ? null : i)}
            style={styles.monthCol}
          >
            <RisingBar
              ratio={b.cents / max}
              index={i}
              current={b.current}
              selected={selected === i}
              height={height}
            />
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1}
              style={[styles.monthLabel, b.current && styles.monthLabelCurrent]}
            >
              {formatMonthShort(b.month)}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  tagDot: { width: 6, height: 6, borderRadius: 3 },
  tagText: { fontFamily: font.semibold, fontSize: 12 },
  bars: { flexDirection: "row", gap: 4 },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  dots: { width: 84, flexDirection: "row", gap: 5 },
  dot: { flex: 1, height: 6, borderRadius: 3, backgroundColor: "#e5e8f0" },
  dotDone: { backgroundColor: colors.ink },
  dotNow: { backgroundColor: colors.primary },
  ringCenter: { alignItems: "center", justifyContent: "center" },
  ringText: { fontFamily: font.bold },
  monthBars: { gap: spacing(1) },
  monthHint: {
    fontFamily: font.semibold,
    fontSize: 12,
    color: colors["primary-strong"],
    minHeight: 16,
  },
  monthRow: { flexDirection: "row", alignItems: "flex-end", gap: spacing(2) },
  monthCol: { flex: 1, alignItems: "center", justifyContent: "flex-end", gap: 6 },
  monthBar: {
    width: "100%",
    maxWidth: 32,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: colors["primary-soft"],
  },
  monthBarCurrent: { backgroundColor: colors.primary },
  monthBarSelected: { backgroundColor: colors["primary-strong"] },
  monthLabel: { fontFamily: font.medium, fontSize: 11, color: colors["muted-foreground"] },
  monthLabelCurrent: { fontFamily: font.bold, color: colors.foreground },
});
