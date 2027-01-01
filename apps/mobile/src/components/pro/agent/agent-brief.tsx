import { agentStarters, EXAMPLE_AGENT_IDEAS, readyWaiting, todoForPosition } from "@menao/core";
import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, ReduceMotion } from "react-native-reanimated";
import { line, LineObject } from "@/components/pro/todo-list";
import { fr } from "@/i18n/fr";
import { openBoard } from "@/lib/board-route";
import { useExamplesActive } from "@/lib/examples";
import { haptic } from "@/lib/haptics";
import { loadDashboard } from "@/lib/pro-dashboard";
import { useReadyPile } from "@/lib/calls";
import { useBoard } from "@/lib/preparations";
import { useTeamPosition } from "@/lib/team";
import { useFocusData } from "@/lib/use-focus-data";
import { theme } from "@/ui/theme";
import { ReadyBand } from "./ready-band";

const t = fr.proAgent;
const { colors, font, spacing } = theme;

/** Ce qui est montré avant « Et 3 autres ». */
const SHOWN = 3;
/** Demandes d'exemple montrées à l'ouverture ; les autres viennent au fil des réponses. */
const FIRST_IDEAS = 4;

/** Demandes toutes prêtes, en pastilles bleu clair. */
export function Chips({
  items,
  onPick,
}: {
  items: readonly string[];
  onPick: (item: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <View style={styles.chips}>
      {items.map((item) => (
        <Pressable
          key={item}
          role="button"
          onPress={() => {
            haptic.select();
            onPick(item);
          }}
          style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
        >
          <Text style={styles.chipText}>{item}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/**
 * Le point du jour : bonjour, les lignes « À faire » de l'accueil, déjà lues, et des demandes à
 * toucher. `onAsk` : `null` une fois la discussion reprise, les demandes toutes prêtes s'effacent.
 */
export function AgentBrief({ onAsk }: { onAsk: ((text: string) => void) | null }) {
  const [data] = useFocusData(loadDashboard, undefined, "tab:accueil");
  const position = useTeamPosition() ?? "patron";
  const examples = useExamplesActive();
  const board = useBoard();
  const pile = useReadyPile();
  const ready = (board?.pretes.length ?? 0) + readyWaiting(pile).length;
  if (data === undefined) return null;
  // Accueil illisible, ou ouvrier : elle dit bonjour quand même.
  const todo = data && position !== "ouvrier" ? todoForPosition(data.todo, position) : null;
  const rest = (todo?.length ?? 0) - SHOWN;
  const ideas = examples
    ? EXAMPLE_AGENT_IDEAS.slice(0, FIRST_IDEAS)
    : agentStarters(position, todo ?? []).map((key) => t.starters[key]);
  return (
    <Animated.View
      entering={FadeInDown.duration(260).reduceMotion(ReduceMotion.System)}
      style={styles.brief}
    >
      <View style={styles.hello}>
        <Text style={styles.name}>{t.brief.hello(data?.firstName ?? null)}</Text>
        <Text style={styles.lead}>
          {todo ? (todo.length > 0 ? t.brief.waiting(todo.length) : t.brief.clear) : t.brief.ask}
        </Text>
      </View>
      {ready > 0 ? (
        <ReadyBand rounded count={ready} onPress={() => openBoard("pile", { replace: true })} />
      ) : null}
      {todo && todo.length > 0 ? (
        <View style={styles.list}>
          {todo.slice(0, SHOWN).map((item, at) => {
            const l = line(item);
            return (
              <Pressable
                key={l.key}
                role="link"
                onPress={() => router.push(l.href)}
                style={({ pressed }) => [
                  styles.row,
                  at > 0 && styles.rowBorder,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.object}>
                  <LineObject line={l} size={34} />
                </View>
                <View style={styles.texts}>
                  <Text numberOfLines={1} style={styles.title}>
                    {l.title}
                  </Text>
                  <Text numberOfLines={1} style={styles.detail}>
                    {l.detail}
                  </Text>
                </View>
                <ChevronRight size={17} color={colors["subtle-foreground"]} />
              </Pressable>
            );
          })}
          {rest > 0 ? (
            <Pressable
              role="link"
              onPress={() => router.dismissTo("/pro")}
              style={({ pressed }) => [styles.more, styles.rowBorder, pressed && styles.pressed]}
            >
              <Text style={styles.moreText}>{t.brief.more(rest)}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {onAsk ? <Chips items={ideas} onPick={onAsk} /> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  brief: { gap: spacing(4) },
  hello: { gap: 2 },
  name: { fontFamily: font.display, fontSize: 22, letterSpacing: -0.4, color: colors.foreground },
  lead: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
  list: {
    overflow: "hidden",
    ...theme.sheet,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    minHeight: 58,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  object: { width: 34, alignItems: "center" },
  texts: { flex: 1, gap: 1 },
  title: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  detail: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  more: { minHeight: theme.touchTarget, justifyContent: "center", paddingHorizontal: 14 },
  moreText: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  pressed: { backgroundColor: colors.background },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  chip: {
    maxWidth: "100%",
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: spacing(2),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(72, 105, 246, 0.25)",
    backgroundColor: colors["primary-soft"],
  },
  chipPressed: { opacity: 0.7 },
  chipText: {
    fontFamily: font.semibold,
    fontSize: 14,
    lineHeight: 19,
    color: colors["primary-strong"],
  },
});
