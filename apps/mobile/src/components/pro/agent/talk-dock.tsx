import {
  createTalk,
  type AgentStep,
  type AssistantCall,
  type Talk,
  type TalkView,
} from "@menao/core";
import { useKeepAwake } from "expo-keep-awake";
import { useFocusEffect } from "expo-router";
import { Keyboard, Phone } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import type { Agent } from "@/lib/agent";
import { useAssistant } from "@/lib/assistant";
import { haptic } from "@/lib/haptics";
import { useTalkDevices } from "@/lib/talk-device";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";
import { AssistantFace } from "./agent-bell";

const t = fr.proAgent.talk;
const tc = fr.proAgent.call;
const { colors, font, spacing } = theme;
const PAUSED: TalkView = { state: "pause", trouble: null };
const NEVER = () => () => undefined;
/** En dessous, c'est un téléphone : il est peut-être au volant. */
const PHONE = 640;

/**
 * Ils se parlent (F-485, ADR 0646), à la place de la saisie, comme sur le site : elle écoute, envoie
 * seule quand la phrase est finie, répond à voix haute, puis réécoute. Son portrait se
 * touche pour lui couper la parole, envoyer tout de suite ou reprendre. `call` : c'est elle qui
 * appelle (F-510), elle parle la première et raccroche quand il lui dit au revoir.
 */
export function TalkDock({
  agent,
  call,
  ask,
  stepText,
  onWrite,
  onEnd,
  onBye,
}: {
  agent: Agent;
  call: AssistantCall | null;
  ask: (text: string) => Promise<void>;
  stepText: (step: AgentStep | null) => string;
  onWrite: () => void;
  onEnd: () => void;
  /** Appel fini ; `quiet` : il ne répondait plus. */
  onBye: (quiet: boolean) => void;
}) {
  useKeepAwake(undefined, { suppressDeactivateWarnings: true });
  const { name, voice } = useAssistant();
  const phone = useWindowDimensions().width < PHONE;
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const level = useSharedValue(0);
  const wave = useSharedValue(0);
  const devices = useTalkDevices((now) => {
    level.set(withTiming(now, { duration: 90 }));
  }, voice.key);
  const latest = useRef({ agent, call, ask, stepText, devices, onBye });
  useEffect(() => {
    latest.current = { agent, call, ask, stepText, devices, onBye };
  });
  const [talk, setTalk] = useState<Talk | null>(null);
  useEffect(() => {
    const calling = latest.current.call;
    const mine = createTalk({
      device: latest.current.devices.talk,
      chat: latest.current.agent.source,
      ask: (text) => latest.current.ask(text),
      stepWords: (step) => (step ? latest.current.stepText(step) : t.wait),
      rest: t.rest,
      ...(calling && {
        opening: calling.ouverture || undefined,
        silence: tc.silence,
        onBye: (quiet: boolean) => latest.current.onBye(quiet),
      }),
    });
    setTalk(mine);
    // Après l'arrivée de l'écran : le micro ne démarre pas pendant l'animation.
    const timer = setTimeout(() => mine.touch(), 350);
    const app = AppState.addEventListener("change", (state) => {
      if (state === "background") mine.rest();
    });
    return () => {
      clearTimeout(timer);
      app.remove();
      mine.close();
    };
  }, []);
  // Un autre écran par-dessus : le micro est rendu.
  useFocusEffect(useCallback(() => () => talk?.rest(), [talk]));
  const { state, trouble } = useSyncExternalStore(
    talk?.subscribe ?? NEVER,
    () => talk?.view() ?? PAUSED,
  );
  const speaking = state === "parle" && !reduced;
  useEffect(() => {
    if (!speaking) return;
    wave.set(
      withRepeat(withTiming(1, { duration: 450, easing: Easing.inOut(Easing.quad) }), -1, true),
    );
    return () => {
      cancelAnimation(wave);
      wave.set(0);
    };
  }, [speaking, wave]);
  const listens = state === "ecoute";
  const halo = useAnimatedStyle(() => ({
    opacity: listens ? 0.22 : speaking ? 0.26 - 0.12 * wave.get() : 0,
    transform: [{ scale: listens ? 1.06 + 0.42 * level.get() : 1.08 + 0.22 * wave.get() }],
  }));
  const far = useAnimatedStyle(() => ({
    opacity: listens ? 0.1 : speaking ? 0.12 * wave.get() : 0,
    transform: [{ scale: listens ? 1.14 + 0.72 * level.get() : 1.1 + 0.35 * wave.get() }],
  }));
  const busy = state === "reflechit" || state === "ecrit";
  const locked = trouble === "formule";
  return (
    <Animated.View
      entering={FadeInDown.duration(260).reduceMotion(ReduceMotion.System)}
      aria-label={(call ? tc.talk : t.title)(name)}
      style={[styles.dock, { paddingBottom: insets.bottom + spacing(3) }]}
    >
      <Pressable
        role="button"
        aria-label={t.touch[state]}
        disabled={busy || locked}
        onPress={() => {
          haptic.tap();
          talk?.touch();
        }}
        style={styles.face}
      >
        <Animated.View style={[styles.halo, far]} />
        <Animated.View style={[styles.halo, halo]} />
        <View style={state === "pause" ? styles.resting : null}>
          <AssistantFace size={FACE} working={busy} />
        </View>
      </Pressable>
      <Text role="status" aria-live="polite" style={styles.title}>
        {locked
          ? t.locked(name)
          : state === "reflechit" && agent.step
            ? stepText(agent.step)
            : t.states[state]}
      </Text>
      <Text role={trouble ? "alert" : undefined} style={styles.hint}>
        {trouble ? t.troubles[trouble] : call && phone ? tc.eyes : t.hints[state]}
      </Text>
      <View style={styles.foot}>
        <View style={styles.half}>
          <FicheButton label={t.write} icon={Keyboard} variant="secondary" onPress={onWrite} />
        </View>
        <View style={styles.half}>
          {call ? (
            <Tappable role="button" scaleTo={0.98} onPress={onEnd} style={styles.hangUp}>
              <Phone size={18} color="#ffffff" fill="#ffffff" strokeWidth={0} style={styles.hung} />
              <Text numberOfLines={1} style={styles.hangUpText}>
                {tc.hangUp}
              </Text>
            </Tappable>
          ) : (
            <FicheButton label={t.end} onPress={onEnd} />
          )}
        </View>
      </View>
    </Animated.View>
  );
}

const FACE = 104;
const styles = StyleSheet.create({
  dock: {
    alignItems: "center",
    gap: spacing(1),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(4),
    paddingTop: spacing(8),
  },
  face: { width: FACE, height: FACE, marginBottom: spacing(4) },
  halo: {
    ...StyleSheet.absoluteFill,
    borderRadius: FACE / 2,
    backgroundColor: colors.primary,
  },
  resting: { opacity: 0.55 },
  title: { fontFamily: font.bold, fontSize: 20, lineHeight: 26, color: colors.foreground },
  hint: {
    minHeight: 22,
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    textAlign: "center",
    color: colors["muted-foreground"],
  },
  foot: {
    alignSelf: "stretch",
    flexDirection: "row",
    gap: spacing(2.5),
    paddingTop: spacing(3),
  },
  half: { flex: 1 },
  hangUp: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(2),
    height: theme.touchTarget,
    borderRadius: theme.radius.pill,
    backgroundColor: "#d93a31",
  },
  hung: { transform: [{ rotate: "135deg" }] },
  hangUpText: { fontFamily: font.semibold, fontSize: 14, color: "#ffffff" },
});
