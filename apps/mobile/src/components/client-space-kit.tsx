import { CLIENT_GAUGE_STEPS, tradeDomain } from "@menao/core";
import { CLIENT_HOME_BLUE, tradeColor } from "@menao/ui-tokens";
import type { LucideIcon } from "lucide-react-native";
import { useId, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";
import { AvatarImage } from "@/components/avatar";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";

const { colors, font, radius, spacing } = theme;
const t = fr.clientSpace;

/**
 * Briques de l'espace du particulier « vivant » (F-237, lot 96) : pastille du métier, avatar de
 * l'artisan, bouton rond, jauge en quatre étapes et fonds en dégradé (SVG, sans dépendance).
 */

/** Pastille du métier : nom du domaine (« Chauffage »), couleur du métier, point devant. */
export function TradePill({
  code,
  label,
  small = false,
}: {
  code: string | null;
  /** Libellé du métier, si le code n'a pas de domaine connu. */
  label?: string | null;
  small?: boolean;
}) {
  const text = tradeDomain(code) ?? label;
  if (!text) return null;
  const { fg, bg } = tradeColor(code);
  return (
    <View style={[styles.pill, small && styles.pillSmall, { backgroundColor: bg }]}>
      <View style={[styles.pillDot, { backgroundColor: fg }]} />
      <Text style={[styles.pillText, small && styles.pillTextSmall, { color: fg }]}>{text}</Text>
    </View>
  );
}

/** Photo de l'artisan, ou ses initiales en blanc sur bleu nuit (maquette du lot 96). */
export function ArtisanAvatar({
  name,
  url,
  size = 34,
}: {
  name: string;
  url: string | null;
  size?: number;
}) {
  const shape = { width: size, height: size, borderRadius: size / 2 };
  if (url) return <AvatarImage uri={url} style={shape} />;
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join("")
    .toUpperCase();
  return (
    <View style={[shape, styles.initialsFrame]}>
      <Text style={[styles.initials, { fontSize: Math.round(size * 0.34) }]}>{initials}</Text>
    </View>
  );
}

/** Bouton rond bordé (« Écrire », photo) : 44 points, icône au centre. */
export function RoundButton({
  icon: Icon,
  label,
  onPress,
  filled = false,
  size = 44,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  /** Fond bleu de la marque (micro de la saisie). */
  filled?: boolean;
  size?: number;
}) {
  return (
    <Pressable
      role="button"
      aria-label={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.round,
        { width: size, height: size, borderRadius: size / 2 },
        filled && styles.roundFilled,
        pressed && styles.pressed,
      ]}
    >
      <Icon
        size={Math.round(size * 0.45)}
        strokeWidth={2.1}
        color={filled ? colors["primary-foreground"] : colors.foreground}
      />
    </Pressable>
  );
}

/**
 * Jauge Devis / Signé / Travaux / Réception (`clientChantierGauge`) : segments franchis pleins,
 * segment en cours à moitié, libellé de l'étape en cours en gras. `step` 4 : tout est fait.
 */
export function ClientGauge({ step }: { step: number }) {
  const total = CLIENT_GAUGE_STEPS.length;
  const current = CLIENT_GAUGE_STEPS[step];
  return (
    <View
      accessible
      role="progressbar"
      aria-label={current ? t.gaugeLabel(t.gauge[current], step + 1) : t.gaugeDone}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={step}
      style={styles.gauge}
    >
      <View style={styles.gaugeRow}>
        {CLIENT_GAUGE_STEPS.map((s, i) => (
          <View
            key={s}
            style={[
              styles.segment,
              i < step && styles.segmentDone,
              i === step && styles.segmentCurrent,
            ]}
          >
            {i === step ? <View style={styles.segmentHalf} /> : null}
          </View>
        ))}
      </View>
      <View style={styles.gaugeRow}>
        {CLIENT_GAUGE_STEPS.map((s, i) => (
          <Text
            key={s}
            numberOfLines={1}
            style={[
              styles.gaugeLabel,
              i <= step && styles.gaugeLabelReached,
              i === step && styles.gaugeLabelCurrent,
            ]}
          >
            {t.gauge[s]}
          </Text>
        ))}
      </View>
    </View>
  );
}

/**
 * Taille du cadre d'un fond, mesurée. Un `Svg` en « 100 % » garde sur iOS la taille de son premier
 * affichage quand la carte grandit ensuite (polices, texte sur deux lignes) : le dégradé ne
 * couvrait plus qu'un rectangle dans le haut de la carte. On dessine donc à la taille mesurée.
 */
function useFrameSize() {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((s) => (s && s.width === width && s.height === height ? s : { width, height }));
  };
  return { size, onLayout };
}

/** Dégradé linéaire en fond (vertical, horizontal ou en diagonale), sous le contenu de son cadre. */
export function LinearFill({
  stops,
  horizontal = false,
  diagonal = false,
  style,
}: {
  stops: readonly (readonly [offset: number, color: string, opacity?: number])[];
  horizontal?: boolean;
  diagonal?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const id = `lin${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const { size, onLayout } = useFrameSize();
  return (
    <View
      style={[StyleSheet.absoluteFill, style]}
      onLayout={onLayout}
      aria-hidden
      pointerEvents="none"
    >
      {size ? (
        <Svg width={size.width} height={size.height}>
          <Defs>
            <LinearGradient
              id={id}
              x1="0"
              y1="0"
              x2={horizontal || diagonal ? "1" : "0"}
              y2={horizontal ? "0" : "1"}
            >
              {stops.map(([offset, color, opacity = 1]) => (
                <Stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity} />
              ))}
            </LinearGradient>
          </Defs>
          <Rect width={size.width} height={size.height} fill={`url(#${id})`} />
        </Svg>
      ) : null}
    </View>
  );
}

/**
 * Lavis bleu du haut de l'accueil et de « Mon compte » (F-239, lots 98-99) : #dbe3ff → #e9edfb →
 * transparent sur 430 points, lueur ronde en haut à droite, même bleu au-dessus quand on tire la
 * page vers le bas. Se place en premier dans son conteneur, en position absolue.
 */
export function BlueWash() {
  const id = `glow${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View style={styles.wash} aria-hidden pointerEvents="none">
      <View style={styles.washOverscroll} />
      <LinearFill
        stops={[
          [0, CLIENT_HOME_BLUE.washTop],
          [0.45, CLIENT_HOME_BLUE.washMid],
          [1, colors.background, 0],
        ]}
      />
      <Svg width={260} height={260} style={styles.glow}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset={0} stopColor={CLIENT_HOME_BLUE.glow} stopOpacity={0.35} />
            <Stop offset={1} stopColor={CLIENT_HOME_BLUE.glow} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/**
 * `radial-gradient(120% 140% at 100% 0%, a 0%, b 38%, c 100%)` du site : bandeau d'accueil du
 * nouveau particulier (`CLIENT_HERO_GRADIENT`).
 */
export function HeroFill({ colors: [a, b, c] }: { colors: readonly [string, string, string] }) {
  const id = `hero${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const { size, onLayout } = useFrameSize();
  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: c }]}
      onLayout={onLayout}
      aria-hidden
      pointerEvents="none"
    >
      {size ? (
        <Svg width={size.width} height={size.height}>
          <Defs>
            <RadialGradient id={id} cx="100%" cy="0%" fx="100%" fy="0%" rx="120%" ry="140%">
              <Stop offset={0} stopColor={a} />
              <Stop offset={0.38} stopColor={b} />
              <Stop offset={1} stopColor={c} />
            </RadialGradient>
          </Defs>
          <Rect width={size.width} height={size.height} fill={`url(#${id})`} />
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wash: { position: "absolute", top: 0, left: 0, right: 0, height: 430 },
  washOverscroll: {
    position: "absolute",
    top: -1000,
    left: 0,
    right: 0,
    height: 1000,
    backgroundColor: CLIENT_HOME_BLUE.washTop,
  },
  glow: { position: "absolute", top: 40, right: -40, width: 260, height: 260 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  pillSmall: { paddingHorizontal: 8, paddingVertical: 3 },
  pillDot: { width: 7, height: 7, borderRadius: 4 },
  pillText: { fontFamily: font.bold, fontSize: 12.5 },
  pillTextSmall: { fontSize: 11.5 },
  initialsFrame: {
    backgroundColor: colors.foreground,
    alignItems: "center",
    justifyContent: "center",
  },
  initials: { fontFamily: font.bold, color: colors["primary-foreground"] },
  round: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  roundFilled: { borderWidth: 0, backgroundColor: colors.primary },
  pressed: { opacity: 0.75 },
  gauge: { gap: spacing(1.5) },
  gaugeRow: { flexDirection: "row", gap: 4 },
  segment: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
    backgroundColor: colors.border,
  },
  segmentDone: { backgroundColor: colors.primary },
  // Étape en cours : moitié bleue sur fond bleu clair.
  segmentCurrent: { backgroundColor: colors["primary-soft"] },
  segmentHalf: { width: "50%", height: 6, backgroundColor: colors.primary },
  gaugeLabel: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 12,
    color: colors["muted-foreground"],
  },
  gaugeLabelReached: { color: colors.foreground },
  gaugeLabelCurrent: { fontFamily: font.bold },
});
