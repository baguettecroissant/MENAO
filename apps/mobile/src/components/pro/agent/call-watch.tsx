import { frenchSpacing, readyWaiting } from "@menao/core";
import { router, usePathname } from "expo-router";
import { X } from "lucide-react-native";
import { useEffect, useEffectEvent } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInUp, FadeOutUp, ReduceMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fr } from "@/i18n/fr";
import { useAgent } from "@/lib/agent";
import { useAssistant } from "@/lib/assistant";
import { BOARD_PATH, openBoard } from "@/lib/board-route";
import { CALL_PATH, setDesk, showCall, useCallDesk } from "@/lib/call-desk";
import { useIncomingCall, useReadyRead } from "@/lib/calls";
import { useExamplesActive } from "@/lib/examples";
import { haptic } from "@/lib/haptics";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";
import { AGENT_PATH, AssistantFace } from "./agent-bell";

const t = fr.proAgent.call;
const { colors, font, radius, spacing } = theme;
const STAY_MS = 30_000;
const PASS_MS = 8_000;

/**
 * À la racine de l'application (F-510, ADR 0669) : montre l'écran d'appel dès qu'elle sonne et, une
 * fois raccroché, dit ce qui attend son accord.
 */
export function CallWatch() {
  const agent = useAgent();
  const example = useExamplesActive();
  const { reglages } = agent.thread ?? {};
  const calls =
    !example &&
    !!reglages?.points &&
    ((reglages.soir && reglages.points.soir_appel) ||
      (reglages.matin && reglages.points.matin_appel));
  const { data: call } = useIncomingCall(calls);
  const ready = useReadyRead();
  const { ended, notice, settled } = useCallDesk();
  const rings = call?.statut === "sonne" && call.id !== settled;
  useEffect(() => {
    if (rings) showCall();
  }, [rings]);

  // Ses dernières notes prises, elle dit ce qui attend.
  const report = useEffectEvent(async () => {
    await ready.refresh();
    const waiting = readyWaiting(ready.view().data ?? null).length;
    setDesk({ ended: false, notice: { text: t.done(waiting), waiting: waiting > 0 } });
  });
  const done = ended && !agent.working;
  useEffect(() => {
    if (done) void report();
  }, [done]);

  const pathname = usePathname();
  // Discussion ou « C'est prêt » ouverts : tout y est, l'annonce ne revient pas derrière.
  const there = pathname === AGENT_PATH || pathname === BOARD_PATH;
  useEffect(() => {
    if (there) setDesk({ notice: null });
  }, [there]);
  const open = there || pathname === CALL_PATH;
  return notice && !open ? (
    <CallNotice key={notice.text} text={notice.text} waiting={notice.waiting} />
  ) : null;
}

/** « 3 choses sont prêtes. Une minute suffit. » : en haut de l'écran, comme une notification. */
function CallNotice({ text, waiting }: { text: string; waiting: boolean }) {
  const { name } = useAssistant();
  const insets = useSafeAreaInsets();
  const close = () => setDesk({ notice: null });
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`${name}. ${text}`);
    const timer = setTimeout(close, waiting ? STAY_MS : PASS_MS);
    return () => clearTimeout(timer);
  }, [name, text, waiting]);
  return (
    <View pointerEvents="box-none" style={[styles.host, { paddingTop: insets.top + 6 }]}>
      <Animated.View
        role="status"
        entering={FadeInUp.duration(400).reduceMotion(ReduceMotion.System)}
        exiting={FadeOutUp.duration(200).reduceMotion(ReduceMotion.System)}
        style={styles.notice}
      >
        <Tappable
          role="button"
          aria-label={`${name}. ${text}`}
          scaleTo={0.985}
          onPress={() => {
            haptic.tap();
            close();
            if (waiting) openBoard("pret");
            else router.push(AGENT_PATH);
          }}
          style={styles.main}
        >
          <AssistantFace size={44} />
          <View style={styles.texts}>
            <Text style={styles.name}>{name}</Text>
            <Text style={styles.text}>{frenchSpacing(text)}</Text>
          </View>
        </Tappable>
        <Pressable
          role="button"
          aria-label={fr.proAgent.board.close}
          onPress={close}
          style={({ pressed }) => [styles.close, pressed && styles.pressed]}
        >
          <X size={18} color={colors["muted-foreground"]} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: "absolute",
    top: 0,
    right: 0,
    left: 0,
    // Au-dessus des écrans de la navigation (nécessaire sur le web).
    zIndex: 1000,
    alignItems: "center",
    paddingHorizontal: 10,
  },
  notice: {
    width: "100%",
    maxWidth: 480,
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 4,
    borderRadius: 22,
    backgroundColor: "#ffffff",
    boxShadow: "0 18px 40px -12px rgba(17, 23, 40, 0.45)",
  },
  main: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: spacing(3),
    paddingLeft: 14,
  },
  texts: { flex: 1, minWidth: 0 },
  name: { fontFamily: font.bold, fontSize: 15, lineHeight: 20, color: colors.foreground },
  text: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  close: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { backgroundColor: colors["primary-soft"] },
});
