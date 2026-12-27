import { agentToConfirm, type AgentMessage } from "@menao/core";
import { router, useGlobalSearchParams, usePathname } from "expo-router";
import { useEffect, useEffectEvent, useState } from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  ZoomIn,
  ReduceMotion,
} from "react-native-reanimated";
import { RealObject } from "@/components/real-object";
import { fr } from "@/i18n/fr";
import { useAgent, useAgentAvailable, type Agent } from "@/lib/agent";
import { chantierOnScreen } from "@/lib/agent-route";
import { haptic } from "@/lib/haptics";
import { Tappable, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proAgent;
const { colors, font, radius, spacing } = theme;

export const AGENT_PATH = "/pro-assistante";

/** Place laissée en bas des onglets : la sonnette ne couvre pas la dernière ligne. */
const DOCK_SPACE = 44;
export const useDockSpace = () => (useAgentAvailable() ? DOCK_SPACE : 0);

/** La sonnette de comptoir ; elle tinte tant que l'assistante travaille. */
export function Bell({ size, ringing = false }: { size: number; ringing?: boolean }) {
  const reduced = useReducedMotion();
  const angle = useSharedValue(0);
  const moving = ringing && !reduced;
  useEffect(() => {
    if (!moving) return;
    const swing = (to: number) => withTiming(to, { duration: 112 });
    angle.set(
      withRepeat(
        withSequence(
          ...[-7, 7, -7, 7, -7, 7].map(swing),
          swing(0),
          withDelay(616, withTiming(0, { duration: 1 })),
        ),
        -1,
      ),
    );
    return () => {
      cancelAnimation(angle);
      angle.set(0);
    };
  }, [moving, angle]);
  const swinging = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.get()}deg` }] }));
  return (
    <Animated.View style={[styles.swing, swinging]}>
      <RealObject name="sonnette" width={size} height={size} />
    </Animated.View>
  );
}

/** Ouvre la discussion, le chantier affiché en tête ; `dicter` : elle écoute aussitôt. */
export function useOpenAgent() {
  const pathname = usePathname();
  return (dicter: boolean) => {
    haptic.tap();
    const chantier = chantierOnScreen(pathname);
    router.push({
      pathname: AGENT_PATH,
      params: { ...(chantier && { chantier }), ...(dicter && { dicter: "1" }) },
    });
  };
}

const LONG_PRESS_MS = 350;

/** « dock » : au-dessus des onglets ; « photo » : rond blanc sur une photo ; « bar » : en-tête. */
type Place = "dock" | "photo" | "bar";
const BELL_SIZE = { dock: 40, photo: 30, bar: 30 } as const;

function BellButton({ place }: { place: Place }) {
  const { working, thread } = useAgent();
  const open = useOpenAgent();
  const confirms = working ? 0 : agentToConfirm(thread?.messages.at(-1));
  return (
    <Tappable
      role="button"
      aria-label={[
        working ? `${t.bell} (${t.working})` : t.bell,
        confirms && t.toast.waiting(confirms),
      ]
        .filter(Boolean)
        .join(", ")}
      accessibilityHint={t.bellHint}
      onPress={() => open(false)}
      onLongPress={() => open(true)}
      delayLongPress={LONG_PRESS_MS}
      scaleTo={0.92}
      style={[styles.button, styles[place]]}
    >
      <Bell size={BELL_SIZE[place]} ringing={working} />
      {confirms > 0 ? (
        <View style={[styles.count, place === "bar" ? styles.countBar : styles.countRound]}>
          <Text allowFontScaling={false} style={styles.countText}>
            {confirms}
          </Text>
        </View>
      ) : null}
    </Tappable>
  );
}

/**
 * L'assistante à portée de main sur chaque écran (F-427, ADR 0595) : en haut à droite des écrans
 * ouverts par-dessus les onglets. Rien tant qu'elle n'est pas en service, ni hors de l'espace artisan.
 */
export function AgentBell({ place = "bar" }: { place?: "photo" | "bar" }) {
  return useAgentAvailable() ? <BellButton place={place} /> : null;
}

/** La même, posée au-dessus de la barre d'onglets, sous le pouce. */
export function AgentDock({ bottom }: { bottom: number }) {
  if (!useAgentAvailable()) return null;
  return (
    <Animated.View
      entering={ZoomIn.duration(260).reduceMotion(ReduceMotion.System)}
      style={[styles.dockPlace, { bottom: bottom + spacing(3) }]}
    >
      <BellButton place="dock" />
    </Animated.View>
  );
}

const stamp = (m: AgentMessage | undefined) => (m ? `${m.id}:${m.status}` : null);

/**
 * À la racine de l'application : tient la discussion à jour au retour au premier plan, et annonce
 * une réponse arrivée pendant que l'artisan regardait autre chose.
 */
export function AgentNews() {
  const agent = useAgent();
  const open = usePathname() === AGENT_PATH;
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
  swing: { transformOrigin: "50% 90%" },
  dockPlace: { position: "absolute", right: spacing(4) },
  button: { alignItems: "center", justifyContent: "center" },
  dock: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: "0 1px 2px rgba(17, 23, 40, 0.08), 0 12px 24px -8px rgba(17, 23, 40, 0.3)",
  },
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
