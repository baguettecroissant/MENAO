import { CARD_H, CARD_MODELS, CARD_W, type CardModel } from "@menao/core";
import { useMemo, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { brandQr } from "@/lib/qr";
import { theme } from "@/ui/theme";
import { ArtisanCard, type ArtisanCardData } from "./artisan-card";
import type { CardFaceName } from "./card-kit";
import { TABLE, TABLE_SHADE } from "./card-pictures";

const c = fr.proHub.share.card;
const { colors, font, radius, spacing } = theme;

/** Le recto d'abord, comme une carte qu'on tend ; le QR code en grand est au dos. */
const FACES: readonly CardFaceName[] = ["recto", "verso"];
const RATIO = CARD_H / CARD_W;
/** Marge de table autour de la carte, et largeur au-delà de laquelle elle ne grandit plus (iPad). */
const MARGIN = spacing(4);
const WIDEST = 440;
const SPRING = { damping: 17, stiffness: 130, mass: 0.9 };

/**
 * Carte de visite de l'artisan (F-379, ADR 0549) : les quatre papiers du site, posés sur la même
 * table au soleil. Un glissement du doigt retourne la carte ; un toucher appelle `onExpand` (QR code
 * en plein écran). Rien sur l'impression ni l'achat (règle 10).
 */
export function BusinessCardViewer({
  card,
  pageUrl,
  onExpand,
}: {
  card: ArtisanCardData;
  pageUrl: string;
  onExpand: () => void;
}) {
  const [model, setModel] = useState<CardModel>(CARD_MODELS[0]);
  const [face, setFace] = useState<CardFaceName>("recto");
  const [stage, setStage] = useState(0);
  const reduced = useReducedMotion();
  const qr = useMemo(
    () => ({ full: brandQr(pageUrl), compact: brandQr(pageUrl, { symbol: false }) }),
    [pageUrl],
  );
  /** Demi-tours de la carte : pair, le recto ; impair, le verso. */
  const turn = useSharedValue(0);
  const from = useSharedValue(0);
  /** Tranche de la carte au changement de modèle, en degrés. */
  const swing = useSharedValue(0);
  /** À 1 pendant un glissement et juste après : lâcher la carte n'est pas la toucher. */
  const dragged = useSharedValue(0);

  const width = Math.min(stage - MARGIN * 2, WIDEST);
  const height = width * RATIO;
  const other = face === "recto" ? "verso" : "recto";

  const settle = (side: CardFaceName) => {
    if (side !== face) haptic.select();
    setFace(side);
  };
  const show = (side: CardFaceName) => {
    if (side === face) return;
    settle(side);
    const target = Math.round(turn.get()) + (side === "verso" ? 1 : -1);
    turn.set(reduced ? target : withSpring(target, SPRING));
  };
  const choose = (next: CardModel) => {
    if (next === model) return;
    haptic.select();
    setModel(next);
    if (reduced) return;
    swing.set(-90);
    swing.set(withTiming(0, { duration: 520, easing: Easing.out(Easing.back(1.4)) }));
  };

  // Le doigt fait tourner la carte ; lâchée, elle finit le demi-tour ou revient.
  const drag = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-12, 12])
    .onStart(() => {
      dragged.set(1);
      from.set(Math.round(turn.get()));
    })
    .onUpdate((event) => {
      if (!reduced) turn.set(from.get() - event.translationX / width);
    })
    .onFinalize((event, success) => {
      // Un simple toucher, ou la page qui défile : la carte n'a pas tourné.
      if (dragged.get() === 0) return;
      const far = Math.abs(event.velocityX) > 420 || Math.abs(event.translationX) > width * 0.32;
      const way = event.translationX < 0 ? 1 : -1;
      const target = from.get() + (success && far ? way : 0);
      from.set(target);
      turn.set(reduced ? target : withSpring(target, SPRING));
      dragged.set(withDelay(250, withTiming(0, { duration: 0 }), ReduceMotion.Never));
      scheduleOnRN(settle, target % 2 === 0 ? "recto" : "verso");
    });

  const front = useAnimatedStyle(() => {
    const angle = turn.get() * 180 + swing.get();
    return {
      opacity: Math.cos((angle * Math.PI) / 180) > 0 ? 1 : 0,
      transform: [{ perspective: 1100 }, { rotateY: `${angle}deg` }],
    };
  });
  const back = useAnimatedStyle(() => {
    const angle = turn.get() * 180 + swing.get();
    return {
      opacity: Math.cos((angle * Math.PI) / 180) > 0 ? 0 : 1,
      transform: [{ perspective: 1100 }, { rotateY: `${angle - 180}deg` }],
    };
  });

  const thumb = Math.floor((stage - spacing(2) * (CARD_MODELS.length - 1)) / CARD_MODELS.length);

  return (
    <View
      style={styles.viewer}
      onLayout={(event) => setStage(Math.floor(event.nativeEvent.layout.width))}
    >
      {stage ? (
        <>
          <View style={styles.stage}>
            <Image
              source={TABLE}
              accessibilityIgnoresInvertColors
              resizeMode="cover"
              style={styles.table}
            />
            <GestureDetector gesture={drag}>
              <Pressable
                role="button"
                aria-label={c.cardLabel(c.models[model], c.faces[face])}
                accessibilityHint={c.expandHint}
                onPress={() => {
                  if (dragged.get() === 0) onExpand();
                }}
                style={{ width, height }}
              >
                <Animated.View style={[styles.side, front]}>
                  <ArtisanCard model={model} face="recto" card={card} qr={qr} width={width} />
                </Animated.View>
                <Animated.View style={[styles.side, back]}>
                  <ArtisanCard model={model} face="verso" card={card} qr={qr} width={width} />
                </Animated.View>
              </Pressable>
            </GestureDetector>
            <View style={styles.dots} aria-label={c.facesLabel}>
              {FACES.map((side) => (
                <Pressable
                  key={side}
                  role="button"
                  aria-label={c.showFace(c.faces[side])}
                  aria-selected={side === face}
                  hitSlop={12}
                  onPress={() => show(side)}
                  style={styles.dotHit}
                >
                  <View style={[styles.dot, side === face && styles.dotOn]} />
                </Pressable>
              ))}
            </View>
            {/* L'ombre d'un olivier passe sur la carte comme sur la table. */}
            <View style={styles.shade}>
              <Image
                source={TABLE_SHADE}
                accessibilityIgnoresInvertColors
                resizeMode="cover"
                style={styles.shadePicture}
              />
            </View>
          </View>
          <Text style={styles.hint}>{c.swipe[other]}</Text>
          <View role="radiogroup" aria-label={c.modelLabel} style={styles.models}>
            {CARD_MODELS.map((key) => (
              <Pressable
                key={key}
                role="radio"
                aria-checked={key === model}
                aria-label={c.models[key]}
                onPress={() => choose(key)}
                style={({ pressed }) => [styles.model, pressed && styles.pressed]}
              >
                <View style={[styles.frame, key === model && styles.frameOn]}>
                  <View style={styles.thumb}>
                    <ArtisanCard model={key} face="recto" card={card} qr={qr} width={thumb - 8} />
                  </View>
                </View>
                <Text style={[styles.name, key === model && styles.nameOn]} numberOfLines={1}>
                  {c.models[key]}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  viewer: { gap: spacing(3) },
  stage: {
    alignItems: "center",
    gap: spacing(3.5),
    paddingTop: spacing(6),
    paddingBottom: spacing(3.5),
    borderRadius: radius.card,
    overflow: "hidden",
    backgroundColor: "#ece5d9",
  },
  table: { ...StyleSheet.absoluteFill, width: "100%", height: "100%" },
  side: {
    position: "absolute",
    borderRadius: 3,
    boxShadow:
      "0 1px 2px rgba(60, 48, 25, 0.2), 3px 8px 14px rgba(60, 48, 25, 0.14), 10px 20px 32px rgba(60, 48, 25, 0.18)",
  },
  shade: { ...StyleSheet.absoluteFill, pointerEvents: "none" },
  shadePicture: { position: "absolute", top: "-4%", right: "-4%", width: "112%", height: "112%" },
  dots: { flexDirection: "row", justifyContent: "center", gap: spacing(1) },
  dotHit: { height: 16, justifyContent: "center", paddingHorizontal: 2 },
  dot: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
    backgroundColor: "rgba(60, 48, 25, 0.28)",
  },
  dotOn: { width: 20, backgroundColor: colors.foreground },
  hint: {
    fontFamily: font.regular,
    fontSize: 13,
    textAlign: "center",
    color: colors["muted-foreground"],
  },
  models: { flexDirection: "row", gap: spacing(2) },
  model: { flex: 1, alignItems: "center", gap: spacing(1.5) },
  pressed: { opacity: 0.85 },
  frame: { padding: 2, borderRadius: 7, borderWidth: 2, borderColor: "transparent" },
  frameOn: { borderColor: colors.foreground },
  thumb: {
    borderRadius: 2,
    boxShadow: "0 0 0 1px rgba(17, 23, 40, 0.08), 0 4px 9px -3px rgba(17, 23, 40, 0.28)",
  },
  name: { fontFamily: font.medium, fontSize: 13, color: colors["muted-foreground"] },
  nameOn: { fontFamily: font.semibold, color: colors.foreground },
});
