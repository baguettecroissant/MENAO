import { agentToConfirm } from "@menao/core";
import { Plus } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { CENTER_SIZE, centerTab } from "@/components/center-tab-button";
import { LinearFill } from "@/components/client-space-kit";
import { AssistantFace, useOpenAgent } from "@/components/pro/agent/agent-bell";
import { fr } from "@/i18n/fr";
import { useAgent } from "@/lib/agent";
import { useAssistant } from "@/lib/assistant";
import { haptic } from "@/lib/haptics";
import { theme } from "@/ui/theme";

const t = fr.proAgent;
const { colors, font, radius } = theme;
const LONG_PRESS_MS = 350;
/** Dégradé du rond « + », comme sur le site. */
const BLUE = [
  [0, "#5b79fb"],
  [1, "#3451d1"],
] as const;

/**
 * Au milieu de la barre du bas de l'artisan (F-456, ADR 0619) : le portrait de l'assistant
 * choisi (F-459) et un petit « + ». Un toucher ouvre « Que voulez-vous faire ? », où il est en tête ;
 * le doigt gardé dessus, il écoute aussitôt. Une onde bleue en part tant qu'il travaille, et le
 * nombre de choses qui attendent s'y lit. Le grand « + » seul quand il n'est pas en service.
 */
export function AssistantTabButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { working, thread } = useAgent();
  const { name } = useAssistant();
  const ask = useOpenAgent();
  // `undefined` : pas encore lu. Le portrait paraît tout de suite, sans passer par le « + ».
  const reachable = thread !== null;
  const confirms = working ? 0 : agentToConfirm(thread?.messages.at(-1));
  return (
    <View style={centerTab.slot}>
      <Pressable
        role="button"
        aria-label={[label, working && t.working(name), confirms && t.toast.waiting(confirms)]
          .filter(Boolean)
          .join(", ")}
        accessibilityHint={reachable ? t.bellHint : undefined}
        onPress={() => {
          haptic.tap();
          onPress();
        }}
        onLongPress={thread ? () => ask(true) : undefined}
        delayLongPress={LONG_PRESS_MS}
        style={({ pressed }) => [centerTab.button, pressed && centerTab.pressed]}
      >
        <View pointerEvents="none" style={centerTab.inner}>
          {reachable ? (
            <AssistantFace size={CENTER_SIZE} working={working} />
          ) : (
            <>
              <LinearFill stops={BLUE} style={styles.round} />
              <Plus size={28} strokeWidth={2.4} color={colors["primary-foreground"]} />
            </>
          )}
        </View>
        {reachable ? (
          <View pointerEvents="none" style={styles.plus}>
            <Plus size={15} strokeWidth={3} color={colors["primary-foreground"]} />
          </View>
        ) : null}
        {confirms > 0 ? (
          <View pointerEvents="none" style={styles.count}>
            <Text allowFontScaling={false} style={styles.countText}>
              {confirms}
            </Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  round: { overflow: "hidden", borderRadius: radius.pill },
  plus: {
    position: "absolute",
    right: -3,
    bottom: -1,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.surface,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  count: {
    position: "absolute",
    top: -4,
    right: -5,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 5,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.surface,
    backgroundColor: colors.danger,
    alignItems: "center",
    justifyContent: "center",
  },
  countText: { fontFamily: font.bold, fontSize: 12, lineHeight: 15, color: "#ffffff" },
});
