import { STAGE_COLORS } from "@menao/ui-tokens";
import {
  ARTISAN_STAGES,
  RESPONSE_URGENT_HOURS,
  responseWindow,
  type ArtisanStage,
} from "@menao/core";
import { useEffect } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { TradeTools } from "@/components/trade-tools";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";

/**
 * Espace artisan « vivant » (lot 101, F-245, ADR 0443) : couleurs des étapes du chantier, vignettes
 * (photo ou outil du métier), anneau du délai de réponse et barres des encaissements. Partagés par
 * l'accueil, les demandes, les chantiers et Argent : la même couleur d'étape partout.
 */

const t = fr.proLive;
const { colors, font } = theme;

/** L'anneau dit en mots : « Encore 21 heures pour répondre ». */
export const deadlineText = (createdAt: string, expiresAt: string) =>
  t.hoursLeftLabel(responseWindow(createdAt, expiresAt, new Date()).hours);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Une couleur par étape, la même dans la liste, la fiche, l'accueil et l'agenda. */
export const STAGE_TONES: Record<ArtisanStage, { fg: string; bg: string }> = STAGE_COLORS;

/** « Étape 4 sur 6 ». */
export function stageOf(index: number): string {
  return t.stageOf(index + 1, ARTISAN_STAGES.length);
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

const styles = StyleSheet.create({
  dots: { width: 84, flexDirection: "row", gap: 5 },
  dot: { flex: 1, height: 6, borderRadius: 3, backgroundColor: "#e5e8f0" },
  dotDone: { backgroundColor: colors.ink },
  dotNow: { backgroundColor: colors.primary },
  ringCenter: { alignItems: "center", justifyContent: "center" },
  ringText: { fontFamily: font.bold },
});
