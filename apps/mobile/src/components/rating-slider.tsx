import { useNavigation } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { theme } from "@/ui/theme";

const { colors, font, radius, spacing } = theme;
const STEP = 5;
const THUMB = 28;

/**
 * Curseur de note de 0 à 100 %, par pas de 5 (avis du client, F-28), comme sur le site : rien
 * n'est choisi tant que le client n'y a pas touché. On le fait glisser ou on touche la piste ;
 * avec un lecteur d'écran, on l'ajuste en balayant vers le haut ou le bas. `nette` : présentation
 * de la refonte (avis du client, lot 11) : libellé de la tranche en vert à droite (« Très soigné ·
 * 85 % ») et barre verte plus épaisse.
 */
export function RatingSlider({
  label,
  value,
  onChange,
  valueText,
  caption,
  error,
  nette = false,
}: {
  label: string;
  value: number | null;
  onChange: (value: number) => void;
  /** « 75 % », ou « -- % » tant que rien n'est choisi. */
  valueText: string;
  /** Libellé de la tranche (« Très soigné »), ou l'invitation à noter. */
  caption: string;
  error?: string;
  nette?: boolean;
}) {
  const [width, setWidth] = useState(0);
  // Pendant qu'on fait glisser le curseur, le geste « retour » de l'écran est coupé : sur iPhone,
  // il se déclenche de n'importe où sur l'écran et ramenait en arrière (F-268, P2-53).
  const navigation = useNavigation();
  const holdBack = useCallback(
    (held: boolean) => navigation.setOptions({ gestureEnabled: !held }),
    [navigation],
  );
  useEffect(() => () => holdBack(false), [holdBack]);

  // La piste reste la cible du toucher (enfants sans événements) : locationX lui est relatif.
  function pick(event: GestureResponderEvent) {
    // Le centre du bouton va d'un demi-bouton à l'autre bout de la piste.
    const usable = width - THUMB;
    if (usable <= 0) return;
    const ratio = Math.min(1, Math.max(0, (event.nativeEvent.locationX - THUMB / 2) / usable));
    const next = Math.round((ratio * 100) / STEP) * STEP;
    if (next !== value) onChange(next);
  }

  const position = value ?? 50;
  return (
    <View style={styles.field}>
      <View style={styles.head}>
        <Text style={[styles.label, nette && styles.labelNette]}>{label}</Text>
        {nette && value !== null ? (
          <Text style={styles.valueNette}>{`${caption} · ${valueText}`}</Text>
        ) : (
          <Text style={styles.value}>{valueText}</Text>
        )}
      </View>
      <View
        role="slider"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value ?? undefined}
        aria-valuetext={value === null ? caption : `${valueText}, ${caption}`}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(event) => {
          const base = value ?? 50;
          if (event.nativeEvent.actionName === "increment") onChange(Math.min(100, base + STEP));
          if (event.nativeEvent.actionName === "decrement") onChange(Math.max(0, base - STEP));
        }}
        style={styles.touchArea}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onTouchStart={() => holdBack(true)}
        onTouchEnd={() => holdBack(false)}
        onTouchCancel={() => holdBack(false)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={pick}
        onResponderMove={pick}
      >
        <View style={[styles.track, nette && styles.trackNette]} pointerEvents="none">
          <View style={[styles.fill, nette && styles.fillNette, { width: `${value ?? 0}%` }]} />
        </View>
        <View
          pointerEvents="none"
          style={[
            styles.thumb,
            nette && styles.thumbNette,
            value === null && styles.thumbUnset,
            { left: Math.max(0, (width - THUMB) * (position / 100)) },
          ]}
        />
      </View>
      {nette && value !== null ? null : (
        <Text style={[styles.caption, value === null && styles.captionUnset]}>{caption}</Text>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing(2) },
  head: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: spacing(3),
  },
  label: { fontFamily: font.medium, fontSize: 15, color: colors.foreground },
  value: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  labelNette: { flexShrink: 1, fontFamily: font.semibold, fontSize: 14 },
  valueNette: { fontFamily: font.bold, fontSize: 14, color: colors.success },
  touchArea: { height: theme.touchTarget, justifyContent: "center" },
  track: {
    height: 6,
    marginHorizontal: THUMB / 2,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    overflow: "hidden",
  },
  fill: { height: "100%", backgroundColor: colors.primary },
  trackNette: { height: 10 },
  fillNette: { backgroundColor: colors.success },
  thumbNette: { borderColor: colors.success },
  thumb: {
    position: "absolute",
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  thumbUnset: { borderColor: colors["border-strong"] },
  caption: { fontFamily: font.medium, fontSize: 13, color: colors["primary-strong"] },
  captionUnset: { fontFamily: font.regular, color: colors["muted-foreground"] },
  error: { fontFamily: font.regular, fontSize: 13, color: colors.danger },
});
