import { agentToConfirm, readyLeaving, readyWaiting, type AgentMessage } from "@menao/core";
import { router, useGlobalSearchParams, usePathname } from "expo-router";
import { useEffect, useEffectEvent, useState } from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { VoiceAvatar } from "@/components/pro/voice-avatar";
import { fr } from "@/i18n/fr";
import { useAgent, useAgentAvailable, type Agent } from "@/lib/agent";
import { chantierOnScreen } from "@/lib/agent-route";
import { useAssistant } from "@/lib/assistant";
import { openBoard } from "@/lib/board-route";
import { CALL_PATH, useCallDesk } from "@/lib/call-desk";
import { useReadyPile } from "@/lib/calls";
import { haptic } from "@/lib/haptics";
import { useBoard } from "@/lib/preparations";
import { Tappable, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proAgent;
const { colors, font, radius } = theme;

export const AGENT_PATH = "/pro-assistante";

/** Son portrait ; une onde bleue en part tant que l'assistante travaille. */
export function AssistantFace({ size, working = false }: { size: number; working?: boolean }) {
  const { voice } = useAssistant();
  const reduced = useReducedMotion();
  const wave = useSharedValue(0);
  const moving = working && !reduced;
  useEffect(() => {
    if (!moving) return;
    wave.set(withRepeat(withTiming(1, { duration: 1300, easing: Easing.out(Easing.quad) }), -1));
    return () => {
      cancelAnimation(wave);
      wave.set(0);
    };
  }, [moving, wave]);
  const spreading = useAnimatedStyle(() => ({
    opacity: 0.5 * (1 - wave.get()),
    transform: [{ scale: 1 + 0.4 * wave.get() }],
  }));
  return (
    <View style={{ width: size, height: size }}>
      {working ? <Animated.View style={[styles.wave, spreading]} /> : null}
      <VoiceAvatar voice={voice} size={size} />
    </View>
  );
}

/**
 * Ouvre la discussion, le chantier affiché en tête ; `parler` : elle écoute aussitôt (F-485) ;
 * `journal` : sa journée (F-483).
 */
export function useOpenAgent() {
  const pathname = usePathname();
  return (parler: boolean, journal = false) => {
    haptic.tap();
    const chantier = chantierOnScreen(pathname);
    if (journal) return openBoard("journal", { chantier });
    router.push({
      pathname: AGENT_PATH,
      params: { ...(chantier && { chantier }), ...(parler && { parler: "1" }) },
    });
  };
}

const LONG_PRESS_MS = 350;

/** « photo » : rond blanc sur une photo ; « bar » : barre du haut. */
type Place = "photo" | "bar";
const FACE_SIZE = { photo: 34, bar: 36 } as const;

function BellButton({ place }: { place: Place }) {
  const { name } = useAssistant();
  const { working, thread } = useAgent();
  const open = useOpenAgent();
  const board = useBoard();
  const confirms = working ? 0 : agentToConfirm(thread?.messages.at(-1));
  // Ce qu'elle a préparé ou va envoyer d'abord, sinon la discussion : comme sa carte sur le site.
  const pile = useReadyPile();
  const ready = working ? 0 : (board?.pretes.length ?? 0) + readyWaiting(pile).length;
  const leaving = (board?.partent.length ?? 0) + readyLeaving(pile).length;
  const journal = !!board && (ready > 0 || (!working && leaving > 0));
  const count = confirms || ready;
  return (
    <Tappable
      role="button"
      aria-label={[
        journal
          ? t.board.journal(name)
          : working
            ? `${t.bell(name)} (${t.working(name)})`
            : t.bell(name),
        ready > 0 && t.board.readyShort(ready),
        confirms && t.toast.waiting(confirms),
      ]
        .filter(Boolean)
        .join(", ")}
      accessibilityHint={t.bellHint}
      onPress={() => open(false, journal)}
      onLongPress={() => open(true)}
      delayLongPress={LONG_PRESS_MS}
      scaleTo={0.92}
      style={[styles.button, styles[place]]}
    >
      <AssistantFace size={FACE_SIZE[place]} working={working} />
      {count > 0 ? (
        <View style={[styles.count, place === "bar" ? styles.countBar : styles.countRound]}>
          <Text allowFontScaling={false} style={styles.countText}>
            {count}
          </Text>
        </View>
      ) : null}
    </Tappable>
  );
}

/**
 * L'assistante à portée de main sur chaque écran (F-427, ADR 0595), en haut à droite : dans la barre
 * des onglets (F-455) comme sur les écrans ouverts par-dessus. Rien tant qu'elle n'est pas en service, ni hors de l'espace artisan.
 */
export function AgentBell({ place = "bar" }: { place?: "photo" | "bar" }) {
  return useAgentAvailable() ? <BellButton place={place} /> : null;
}

const stamp = (m: AgentMessage | undefined) => (m ? `${m.id}:${m.status}` : null);

/**
 * À la racine de l'application : tient la discussion à jour au retour au premier plan, et annonce
 * une réponse arrivée pendant que l'artisan regardait autre chose.
 */
export function AgentNews() {
  const agent = useAgent();
  const pathname = usePathname();
  // Un appel vient de finir : l'assistante dit elle-même ce qui attend (F-510).
  const { ended, notice } = useCallDesk();
  const open = pathname === AGENT_PATH || pathname === CALL_PATH || ended || notice !== null;
  const back = useEffectEvent(() => agent.refresh());
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") back();
    });
    return () => subscription.remove();
  }, []);

  const announced = useAnnouncement(agent, open);
  const { chantier } = useGlobalSearchParams<{ chantier?: string }>();
  const announce = useEffectEvent((text: string) =>
    toast.news(text, t.toast.open, () =>
      router.push({ pathname: AGENT_PATH, params: chantier ? { chantier } : {} }),
    ),
  );
  useEffect(() => {
    if (announced) announce(announced);
  }, [announced]);
  return null;
}

/** Texte à annoncer pour la dernière réponse, si elle est arrivée discussion fermée. */
function useAnnouncement(agent: Agent, open: boolean): string | null {
  const last = agent.thread?.messages.at(-1);
  // Vue tant que la discussion est ouverte, et celle d'avant l'ouverture de l'application.
  const [seen, setSeen] = useState<string | null | undefined>(undefined);
  const now = stamp(last);
  if (agent.thread && (open || seen === undefined) && now !== seen) setSeen(now);
  if (open || agent.working || !last || last.role !== "assistante" || now === seen) return null;
  if (seen === undefined) return null;
  const confirms = agentToConfirm(last);
  if (confirms > 0) return t.toast.waiting(confirms);
  return last.status === "echec" ? (t.failures.error ?? null) : last.content;
}

const styles = StyleSheet.create({
  wave: { ...StyleSheet.absoluteFill, borderRadius: radius.pill, backgroundColor: colors.primary },
  button: { alignItems: "center", justifyContent: "center" },
  photo: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    boxShadow: "0 6px 16px -4px rgba(17, 23, 40, 0.22)",
  },
  bar: { width: theme.touchTarget, height: theme.touchTarget },
  count: {
    position: "absolute",
    minWidth: 22,
    height: 22,
    paddingHorizontal: 5,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.surface,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  countRound: { top: -4, right: -2 },
  countBar: { top: 0, right: -2 },
  countText: { fontFamily: font.bold, fontSize: 12, lineHeight: 15, color: "#ffffff" },
});
