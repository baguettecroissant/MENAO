import type { AgentCallMoment, AssistantCall } from "@menao/core";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { useKeepAwake } from "expo-keep-awake";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Phone } from "lucide-react-native";
import { useCallback, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import {
  AccessibilityInfo,
  BackHandler,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  Vibration,
  View,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { fr } from "@/i18n/fr";
import { useAgent } from "@/lib/agent";
import { allowAi } from "@/lib/ai-consent";
import { useAssistant } from "@/lib/assistant";
import { callScreenLeft, refuseCall, setDesk, useCallDesk } from "@/lib/call-desk";
import { answerCall, endCall, useIncomingCall } from "@/lib/calls";
import { haptic } from "@/lib/haptics";
import { goBack } from "@/lib/navigation";
import { clearCallNotifications } from "@/lib/push";
import { theme } from "@/ui/theme";
import { AGENT_PATH, AssistantFace } from "./agent-bell";

const t = fr.proAgent.call;
const { font, spacing } = theme;
const RINGTONE = require("../../../../assets/audio/appel_manon.wav") as number;
/** Android : attente, vibration, pause… ; iPhone : une vibration à chaque tour. */
const BUZZ = Platform.OS === "android" ? [0, 400, 200, 400, 2000] : [0, 3000];

/** Sonnerie et vibration, le temps qu'elle appelle ; un téléphone en silencieux vibre seulement. */
function useRing(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const player = createAudioPlayer(RINGTONE);
    player.loop = true;
    let over = false;
    void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: false })
      .catch(() => undefined)
      .then(() => {
        if (!over) player.play();
      });
    Vibration.vibrate(BUZZ, true);
    return () => {
      over = true;
      player.pause();
      player.remove();
      Vibration.cancel();
    };
  }, [on]);
}

/** `radial-gradient(120% 70% at 50% 18%, …)` du site. */
function CallFill() {
  const id = `appel${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const { width, height } = useWindowDimensions();
  return (
    <View aria-hidden pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="18%" fx="50%" fy="18%" rx="120%" ry="70%">
            <Stop offset={0} stopColor="#3b5ae0" />
            <Stop offset={0.55} stopColor="#1b2f93" />
            <Stop offset={1} stopColor="#0c1646" />
          </RadialGradient>
        </Defs>
        <Rect width={width} height={height} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const FACE = 168;
const FACE_SMALL = 112;

/** Son portrait, une onde blanche qui en part à chaque sonnerie. */
function Portrait({ size }: { size: number }) {
  const reduced = useReducedMotion();
  const wave = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    wave.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 1200, easing: Easing.out(Easing.quad) }),
          withDelay(300, withTiming(0, { duration: 0 })),
        ),
        -1,
      ),
    );
    return () => cancelAnimation(wave);
  }, [reduced, wave]);
  const spreading = useAnimatedStyle(() => ({
    opacity: wave.get() === 0 ? 0 : 0.38 * (1 - wave.get()),
    transform: [{ scale: 1 + (72 / size) * wave.get() }],
  }));
  return (
    <View aria-hidden style={{ width: size, height: size }}>
      <Animated.View style={[styles.wave, { borderRadius: size / 2 }, spreading]} />
      <AssistantFace size={size} />
    </View>
  );
}

const turn = (to: number) => withTiming(to, { duration: 120, easing: Easing.inOut(Easing.quad) });

function Round({
  label,
  yes = false,
  disabled,
  onPress,
}: {
  label: string;
  yes?: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const reduced = useReducedMotion();
  const tilt = useSharedValue(0);
  const shakes = yes && !reduced && !disabled;
  useEffect(() => {
    if (!shakes) return;
    tilt.set(
      withRepeat(withSequence(turn(-9), turn(9), turn(-9), turn(9), withDelay(900, turn(0))), -1),
    );
    return () => {
      cancelAnimation(tilt);
      tilt.set(0);
    };
  }, [shakes, tilt]);
  const shaking = useAnimatedStyle(() => ({ transform: [{ rotate: `${tilt.get()}deg` }] }));
  return (
    <Pressable
      role="button"
      aria-label={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.choice, (pressed || disabled) && styles.pressed]}
    >
      <Animated.View style={[styles.round, yes && styles.yes, shaking]}>
        <Phone
          size={32}
          color="#ffffff"
          fill="#ffffff"
          strokeWidth={0}
          style={yes ? undefined : styles.hungUp}
        />
      </Animated.View>
      <Text maxFontSizeMultiplier={1.4} style={styles.choiceText}>
        {label}
      </Text>
    </Pressable>
  );
}

/** L'écran d'appel : refuser ou répondre, rien d'autre. */
function Ringing({
  moment,
  busy,
  onAnswer,
  onDecline,
}: {
  moment: AgentCallMoment | undefined;
  busy: boolean;
  onAnswer: () => void;
  onDecline: () => void;
}) {
  const { name } = useAssistant();
  const { height } = useWindowDimensions();
  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <CallFill />
      <SafeAreaView style={[styles.body, height < 620 && styles.bodySmall]}>
        <Text style={styles.quiet}>{t.from}</Text>
        <View style={height < 620 ? styles.faceSmall : styles.face}>
          <Portrait size={height < 620 ? FACE_SMALL : FACE} />
        </View>
        <Text role="heading" maxFontSizeMultiplier={1.3} style={styles.name}>
          {name}
        </Text>
        <Text style={[styles.quiet, styles.moment]}>{moment ? t.moments[moment] : " "}</Text>
        <View style={styles.choices}>
          <Round label={t.decline} disabled={busy} onPress={onDecline} />
          <Round label={t.answer} yes disabled={busy} onPress={onAnswer} />
        </View>
      </SafeAreaView>
    </View>
  );
}

/**
 * Elle appelle (F-510, ADR 0669), comme sur le site : elle sonne une fois, sur tous ses appareils ;
 * répondu ou refusé sur l'un, les autres se taisent. Ouvert aussi par la notification, la conversation
 * commencée ailleurs y reprend. La base décide de tout.
 */
export function CallScreen() {
  const { name } = useAssistant();
  const { reload } = useAgent();
  const { answer } = useCallDesk();
  const { data: call, refresh } = useIncomingCall(true);
  const [busy, setBusy] = useState(false);
  // Ouvert par la notification : ce qui a été lu avant la sonnerie ne compte pas.
  const [read, setRead] = useState(false);
  useEffect(() => {
    void refresh().then(() => setRead(true));
  }, [refresh]);
  const left = useRef(false);
  const rang = useRef(false);
  const ringing = call?.statut === "sonne" ? call : null;
  useKeepAwake(undefined, { suppressDeactivateWarnings: true });
  useRing(!!ringing && !busy);

  useEffect(() => {
    Keyboard.dismiss();
    AccessibilityInfo.announceForAccessibility(t.label(name));
    return callScreenLeft;
  }, [name]);

  const leave = (go: () => void) => {
    if (left.current) return;
    left.current = true;
    void clearCallNotifications();
    go();
  };
  /** La discussion déjà ouverte dessous, ou à la place de l'appel. */
  const toTalk = () => leave(() => router.dismissTo(AGENT_PATH));
  const talk = (answered: AssistantCall) => {
    setDesk({ call: answered, notice: null, settled: answered.id });
    void reload();
    toTalk();
  };
  const missed = () => {
    void reload();
    toTalk();
  };
  const pickUp = async (id: string) => {
    if (busy || left.current) return;
    haptic.success();
    setBusy(true);
    const got = await answerCall(id).catch(() => null);
    setDesk({ settled: id, answer: false });
    if (got?.statut !== "repondu") return missed();
    // Sans son accord pour l'IA, elle ne peut pas parler : le point s'écrit.
    if (await allowAi()) return talk(got);
    await endCall(id, true).catch(() => null);
    missed();
  };
  const decline = useCallback(() => {
    if (!ringing || left.current) return;
    haptic.tap();
    setDesk({ notice: { text: t.declined, waiting: false } });
    void refuseCall(ringing.id).then(reload);
    left.current = true;
    void clearCallNotifications();
    goBack();
  }, [ringing, reload]);

  // Retour d'Android : refuser.
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      decline();
      return true;
    });
    return () => back.remove();
  }, [decline]);

  const follow = useEffectEvent(() => {
    if (busy || left.current) return;
    if (ringing) {
      rang.current = true;
      if (answer) void pickUp(ringing.id);
      return;
    }
    if (!read) return;
    // Répondu sur un autre appareil : ici, l'écran d'avant.
    if (rang.current) {
      void reload();
      return leave(goBack);
    }
    if (call?.statut === "repondu") talk({ ...call, ouverture: "" });
    else missed();
  });
  useEffect(() => follow(), [call, read, answer]);

  return (
    <Ringing
      moment={call?.moment}
      busy={busy || !ringing}
      onAnswer={() => ringing && void pickUp(ringing.id)}
      onDecline={decline}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#0c1646" },
  body: {
    flex: 1,
    alignItems: "center",
    width: "100%",
    paddingHorizontal: spacing(6),
    paddingTop: 72,
    paddingBottom: 52,
  },
  bodySmall: { paddingTop: spacing(5), paddingBottom: spacing(5) },
  quiet: {
    fontFamily: font.regular,
    fontSize: 17,
    lineHeight: 24,
    textAlign: "center",
    color: "#dfe6ff",
  },
  face: { marginTop: 28, marginBottom: 24 },
  faceSmall: { marginVertical: spacing(3) },
  wave: { ...StyleSheet.absoluteFill, backgroundColor: "#ffffff" },
  name: {
    fontFamily: font.semibold,
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -1.2,
    textAlign: "center",
    color: "#ffffff",
  },
  moment: { marginTop: 6 },
  choices: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
    maxWidth: 352,
    marginTop: "auto",
    paddingHorizontal: 20,
  },
  choice: { alignItems: "center", gap: 10, minWidth: 76 },
  choiceText: { fontFamily: font.regular, fontSize: 15, lineHeight: 20, color: "#ffffff" },
  pressed: { opacity: 0.65 },
  round: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#e5453b",
  },
  yes: { backgroundColor: "#2fb457" },
  hungUp: { transform: [{ rotate: "135deg" }] },
});
