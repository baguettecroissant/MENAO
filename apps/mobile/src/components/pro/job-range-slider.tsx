import { useRef, useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  type AccessibilityActionEvent,
  type LayoutChangeEvent,
} from "react-native";
import { DragSurface, type DragPoint } from "@/components/drag-surface";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import {
  JOB_STEPS,
  UNLIMITED_INDEX,
  jobRangeLabel,
  rangeOf,
  stepCents,
  tickLabel,
} from "@/lib/job-range";
import { theme } from "@/ui/theme";

const t = fr.proTrades.jobRange;
const { colors, font } = theme;

/** Nombre de positions : chaque montant, puis « sans limite ». */
const POSITIONS = JOB_STEPS.length + 1;
/** Marge de chaque côté de la piste : la poignée tient entière dans la carte. */
const EDGE = 13;
const THUMB = 26;
/** Zone tactile autour de chaque poignée (cible ≥ 44 px). */
const HIT = 44;
// Couleurs de la maquette validée (« Curseur taille de chantiers ») : piste et crans hors plage.
const TRACK = "#e4e2dc";
const TICK_OFF = "#d6d3cb";
const LABEL_OFF = "#8a909b";

/**
 * Curseur « Taille de chantiers » à deux poignées (F-334, ADR 0517), à crans : 0, 300, 1 000…
 * 100 k, puis « sans limite ». Glisser une poignée (la plus proche du doigt) ou toucher la piste ;
 * vibration légère à chaque cran. VoiceOver et TalkBack : deux réglages « ajustables » (balayer
 * vers le haut ou le bas), la fourchette entière lue en valeur (« De 1 000 € à sans limite »).
 */
export function JobRangeSlider({
  minIndex,
  maxIndex,
  onChange,
}: {
  minIndex: number;
  maxIndex: number;
  onChange: (minIndex: number, maxIndex: number) => void;
}) {
  const [width, setWidth] = useState(0);
  // Glissé en cours : poignée tenue et dernière fourchette envoyée (plusieurs mouvements peuvent
  // arriver avant que l'écran ne renvoie les nouvelles positions).
  const drag = useRef<{ thumb: "min" | "max"; lo: number; hi: number } | null>(null);

  const step = (w: number) => (w - 2 * EDGE) / (POSITIONS - 1);
  const xOf = (index: number, w: number) => EDGE + index * step(w);

  /** Pose la poignée tenue sur le cran le plus proche du doigt, sans croiser l'autre. */
  const follow = ({ x }: DragPoint) => {
    const current = drag.current;
    if (!current || width <= 0) return;
    const index = Math.round((x - EDGE) / step(width));
    const { thumb, lo, hi } = current;
    const next =
      thumb === "min"
        ? Math.max(0, Math.min(index, hi - 1))
        : Math.min(UNLIMITED_INDEX, Math.max(index, lo + 1));
    if (thumb === "min" ? next === lo : next === hi) return;
    haptic.select();
    drag.current = thumb === "min" ? { thumb, lo: next, hi } : { thumb, lo, hi: next };
    onChange(drag.current.lo, drag.current.hi);
  };

  /** Prend la poignée la plus proche du doigt. */
  const take = (point: DragPoint) => {
    const dLo = Math.abs(point.x - xOf(minIndex, width));
    const dHi = Math.abs(point.x - xOf(maxIndex, width));
    // À égalité (poignées voisines), celle du côté où se trouve le doigt.
    const thumb = dLo < dHi || (dLo === dHi && point.x < xOf(minIndex, width)) ? "min" : "max";
    drag.current = { thumb, lo: minIndex, hi: maxIndex };
    follow(point);
  };

  const spoken = jobRangeLabel(rangeOf(minIndex, maxIndex));
  const adjust = (thumb: "min" | "max") => (event: AccessibilityActionEvent) => {
    const delta = event.nativeEvent.actionName === "increment" ? 1 : -1;
    if (thumb === "min") {
      const next = Math.max(0, Math.min(minIndex + delta, maxIndex - 1));
      if (next !== minIndex) onChange(next, maxIndex);
    } else {
      const next = Math.min(UNLIMITED_INDEX, Math.max(maxIndex + delta, minIndex + 1));
      if (next !== maxIndex) onChange(minIndex, next);
    }
  };
  const actions = [
    { name: "increment" as const, label: "+" },
    { name: "decrement" as const, label: "-" },
  ];

  return (
    <DragSurface
      side
      style={styles.root}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      onDragStart={take}
      onDrag={follow}
    >
      {width > 0 ? (
        <>
          <View pointerEvents="none" style={[styles.track, { left: EDGE, right: EDGE }]} />
          <View
            pointerEvents="none"
            style={[
              styles.track,
              styles.fill,
              { left: xOf(minIndex, width), width: xOf(maxIndex, width) - xOf(minIndex, width) },
            ]}
          />
          {Array.from({ length: POSITIONS }, (_, i) => {
            const inside = i >= minIndex && i <= maxIndex;
            const atThumb = i === minIndex || i === maxIndex;
            return (
              <View key={i} pointerEvents="none">
                <View
                  style={[
                    styles.tick,
                    {
                      left: xOf(i, width) - 1,
                      backgroundColor: inside ? colors.primary : TICK_OFF,
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.tickLabel,
                    { left: xOf(i, width) - 20 },
                    { color: inside ? colors.foreground : LABEL_OFF },
                    atThumb && styles.tickLabelOn,
                  ]}
                  importantForAccessibility="no"
                  accessibilityElementsHidden
                >
                  {tickLabel(stepCents(i))}
                </Text>
              </View>
            );
          })}
          {(["min", "max"] as const).map((thumb) => (
            <View
              key={thumb}
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel={thumb === "min" ? t.min : t.max}
              accessibilityValue={{ text: spoken }}
              accessibilityActions={actions}
              onAccessibilityAction={adjust(thumb)}
              style={[
                styles.hit,
                { left: xOf(thumb === "min" ? minIndex : maxIndex, width) - HIT / 2 },
              ]}
            >
              <View style={styles.thumb} />
            </View>
          ))}
        </>
      ) : null}
    </DragSurface>
  );
}

const styles = StyleSheet.create({
  root: { height: 64, width: "100%" },
  track: { position: "absolute", top: 22, height: 6, borderRadius: 3, backgroundColor: TRACK },
  fill: { backgroundColor: colors.primary },
  tick: { position: "absolute", top: 30, width: 2, height: 8 },
  tickLabel: {
    position: "absolute",
    top: 42,
    width: 40,
    textAlign: "center",
    fontFamily: font.medium,
    fontSize: 10.5,
  },
  tickLabelOn: { fontFamily: font.bold },
  hit: {
    position: "absolute",
    top: 25 - HIT / 2,
    width: HIT,
    height: HIT,
    alignItems: "center",
    justifyContent: "center",
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    backgroundColor: colors.surface,
    borderWidth: 3,
    borderColor: colors.primary,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
});
