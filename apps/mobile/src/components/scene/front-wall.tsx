import { companyInitials, tradeImageOf } from "@menao/core";
import { tradeWallHex } from "@menao/ui-tokens";
import { useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState, type ReactNode } from "react";
import {
  Image,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ImageSourcePropType,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { fr } from "@/i18n/fr";
import { theme } from "@/ui/theme";
import { EnamelPlate } from "./enamel-plate";
import { ScrollSpyProvider, useScrollSpy } from "./in-view";
import { BAR, SceneBack, SceneFooter, SceneShade, SHEET_ROUND } from "./scene-screen";

const { colors, font, spacing } = theme;
const PLASTER: ImageSourcePropType = require("../../../assets/scene/wall-plaster.webp");
const OLIVE: ImageSourcePropType = require("../../../assets/scene/wall-olive.webp");
const FRAMES = {
  portrait: require("../../../assets/scene/frame-portrait.webp") as ImageSourcePropType,
  logo: require("../../../assets/scene/frame-logo.webp") as ImageSourcePropType,
  work: require("../../../assets/scene/frame-work.webp") as ImageSourcePropType,
  small: require("../../../assets/scene/frame-work-small.webp") as ImageSourcePropType,
};

/**
 * Le mur d'enduit au soleil devant chez l'artisan (F-358 sur le site), à la couleur de son métier :
 * ses photos encadrées et son nom ; la suite de sa fiche est une feuille qui glisse dessus.
 */
export function WallScreen({
  trade,
  wall,
  footer,
  children,
}: {
  /** Code du métier : la couleur du mur. */
  trade: string | null | undefined;
  wall: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const color = tradeWallHex(trade);
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const spy = useScrollSpy();
  const [height, setHeight] = useState(0);
  // Ce qui passe sous l'heure : rien, le mur, puis la feuille.
  const [under, setUnder] = useState<"rien" | "mur" | "feuille">("rien");
  const y = useSharedValue(0);
  const edge = height - insets.top - BAR;
  const onScroll = useAnimatedScrollHandler((event) => {
    y.set(event.contentOffset.y);
  });
  useAnimatedReaction(
    () => (y.get() < 6 ? "rien" : y.get() < edge ? "mur" : "feuille"),
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(setUnder, now);
    },
  );
  useAnimatedReaction(
    () => Math.round(y.get() / 40),
    (now, before) => {
      if (before !== null && now !== before) scheduleOnRN(spy.look);
    },
  );
  // Tirée vers le bas, la page découvre un mur plus haut, sans bord.
  const stretch = useAnimatedStyle(() => ({
    transform: [
      { translateY: Math.min(0, y.get()) },
      { scaleY: y.get() < 0 && height ? 1 - y.get() / height : 1 },
    ],
  }));
  return (
    <View style={styles.page}>
      {focused ? <StatusBar style="dark" /> : null}
      <ScrollSpyProvider spy={spy}>
        <Animated.ScrollView
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={styles.content}
        >
          <View
            onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
            style={{ paddingTop: insets.top + BAR + spacing(3) }}
          >
            <Animated.View
              aria-hidden
              pointerEvents="none"
              style={[styles.fill, styles.wall, { backgroundColor: color }, stretch]}
            >
              {height ? <SunnyWall width={window.width} height={height} /> : null}
            </Animated.View>
            <View style={styles.front}>{wall}</View>
          </View>
          <View
            style={[styles.sheet, { paddingBottom: (footer ? 0 : insets.bottom) + spacing(10) }]}
          >
            {children}
          </View>
        </Animated.ScrollView>
      </ScrollSpyProvider>
      {footer ? <SceneFooter>{footer}</SceneFooter> : null}
      {under === "mur" ? <SceneShade key="mur" color={color} /> : null}
      {under === "feuille" ? <SceneShade key="feuille" /> : null}
      <SceneBack />
    </View>
  );
}

/** Relief de l'enduit, lumière du matin et ombre d'un olivier qui bouge à peine. */
function SunnyWall({ width, height }: { width: number; height: number }) {
  const reduced = useReducedMotion();
  const breeze = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    breeze.set(
      withRepeat(withTiming(1, { duration: 13000, easing: Easing.inOut(Easing.quad) }), -1, true),
    );
  }, [reduced, breeze]);
  const branch = useAnimatedStyle(() => ({
    transform: [{ rotate: `${-0.8 + 2.2 * breeze.get()}deg` }, { translateX: -4 * breeze.get() }],
  }));
  return (
    <>
      <Image source={PLASTER} fadeDuration={0} resizeMode="repeat" style={{ width, height }} />
      <Svg width={width} height={height} style={styles.fill}>
        <Defs>
          <RadialGradient id="soleil" cx="8%" cy="0%" rx="80%" ry="90%" fx="8%" fy="0%">
            <Stop offset="0" stopColor="#fff7e2" stopOpacity="0.62" />
            <Stop offset="0.7" stopColor="#fff7e2" stopOpacity="0" />
          </RadialGradient>
          <LinearGradient id="ombre" x1="0.3" y1="0" x2="0" y2="1">
            <Stop offset="0.5" stopColor="#7a5424" stopOpacity="0" />
            <Stop offset="1" stopColor="#7a5424" stopOpacity="0.16" />
          </LinearGradient>
        </Defs>
        <Rect width={width} height={height} fill="url(#soleil)" />
        <Rect width={width} height={height} fill="url(#ombre)" />
      </Svg>
      <Animated.Image source={OLIVE} fadeDuration={0} style={[styles.olive, branch]} />
    </>
  );
}

/**
 * Ce qui est accroché au mur : son portrait dans un cadre de chêne et ses deux premiers chantiers
 * dans des cadres de noyer. Sans photo, une plaque émaillée à ses initiales. Décor : tout est repris
 * plus bas dans la page.
 */
export function HungPhotos({
  name,
  avatar,
  logo,
  photos,
}: {
  name: string;
  avatar: string | null;
  /** Logo : jamais recadré (ADR 0355), sur un carton blanc. */
  logo: boolean;
  photos: readonly string[];
}) {
  const window = useWindowDimensions();
  const full = Math.min(window.width - 2 * spacing(5), 416);
  const works = photos.slice(0, 2);
  const alone = works.length === 0;
  const width = alone ? 240 : full;
  // Une part : un centième de la largeur du mur.
  const u = width / 100;
  const height = alone ? (avatar ? (logo ? 88 : 104) : 64) : 66;
  return (
    <View aria-hidden pointerEvents="none" style={{ width, height: height * u }}>
      {avatar ? (
        <Frame
          u={u}
          source={logo ? FRAMES.logo : FRAMES.portrait}
          uri={avatar}
          contain={logo}
          bar={alone ? 6.2 : 3.4}
          mat={logo ? (alone ? 6 : 3.5) : 0}
          box={
            alone
              ? { x: 0, y: 0, w: 84, h: logo ? 84 : 100 }
              : { x: 1, y: logo ? 10 : 5, w: 45, h: logo ? 45 : 55 }
          }
          order={0}
        />
      ) : (
        <Hung order={0} style={alone ? { left: 0, top: 4 * u } : { left: 2 * u, top: 9 * u }}>
          <EnamelPlate text={companyInitials(name)} width={(alone ? 78 : 42) * u} />
        </Hung>
      )}
      {works.map((uri, i) => (
        <Frame
          key={uri}
          u={u}
          source={i === 0 ? FRAMES.work : FRAMES.small}
          uri={uri}
          bar={2}
          mat={1.6}
          box={
            i === 0
              ? { x: 51, y: works.length === 1 ? 11 : 0, w: 46, h: 34 }
              : { x: 51, y: 38.5, w: 31, h: 26 }
          }
          order={i + 1}
        />
      ))}
    </View>
  );
}

/** On vient de l'accrocher : il se balance un instant sur son clou. */
function Hung({
  order,
  style,
  children,
}: {
  order: number;
  style: { left: number; top: number; width?: number; height?: number };
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const angle = useSharedValue(reduced ? 0 : 2.4);
  useEffect(() => {
    if (reduced) return;
    const time = 1700 - 250 * order;
    const to = (value: number, share: number) =>
      withTiming(value, { duration: time * share, easing: Easing.inOut(Easing.quad) });
    angle.set(
      withDelay(
        150 + 150 * order,
        withSequence(to(-1.4, 0.28), to(0.7, 0.26), to(-0.25, 0.24), to(0, 0.22)),
      ),
    );
  }, [angle, order, reduced]);
  const swing = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.get()}deg` }] }));
  return <Animated.View style={[styles.hung, style, swing]}>{children}</Animated.View>;
}

function Frame({
  u,
  source,
  uri,
  box,
  bar,
  mat,
  contain = false,
  order,
}: {
  u: number;
  source: ImageSourcePropType;
  uri: string;
  box: { x: number; y: number; w: number; h: number };
  /** Largeur de la baguette, puis du passe-partout. */
  bar: number;
  mat: number;
  contain?: boolean;
  order: number;
}) {
  const width = box.w * u;
  const height = box.h * u;
  const inset = (bar + mat) * u - 1;
  return (
    <Hung order={order} style={{ left: box.x * u, top: box.y * u, width, height }}>
      <View style={[styles.fill, styles.frame]} />
      <Image
        source={{ uri }}
        resizeMode={contain ? "contain" : "cover"}
        style={{
          position: "absolute",
          left: inset,
          top: inset,
          width: width - 2 * inset,
          height: height - 2 * inset,
        }}
      />
      <Image source={source} fadeDuration={0} resizeMode="stretch" style={{ width, height }} />
      {tradeImageOf(uri) ? (
        <View style={[styles.mark, { bottom: inset + 6 }]}>
          <Text style={styles.markText}>{fr.proPublicProfile.image.tradeMark}</Text>
        </View>
      ) : null}
    </Hung>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  // Image de son métier (F-471) : jamais prise pour une photo de l'artisan.
  mark: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  markText: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: "hidden",
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    fontFamily: font.semibold,
    fontSize: 10,
    color: "#ffffff",
  },
  content: { flexGrow: 1 },
  fill: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 },
  wall: { overflow: "hidden", transformOrigin: "top" },
  front: {
    gap: spacing(6),
    paddingHorizontal: spacing(5),
    paddingBottom: SHEET_ROUND + spacing(7),
  },
  olive: {
    position: "absolute",
    top: -24,
    right: -208,
    width: 512,
    height: 341,
    opacity: 0.55,
    transformOrigin: "100% 0",
  },
  sheet: {
    flexGrow: 1,
    gap: spacing(11),
    marginTop: -SHEET_ROUND,
    paddingHorizontal: spacing(5),
    paddingTop: spacing(9),
    borderTopLeftRadius: SHEET_ROUND,
    borderTopRightRadius: SHEET_ROUND,
    backgroundColor: colors.background,
  },
  hung: { position: "absolute", transformOrigin: "50% -4%" },
  frame: {
    backgroundColor: "#fffdf8",
    boxShadow: "1px 3px 4px rgba(60, 28, 4, 0.4), 4px 9px 14px rgba(60, 28, 4, 0.34)",
  },
});
