import {
  QUOTE_SECTION_MAX_LENGTH,
  type QuoteRow,
  dropQuoteRow,
  moveQuoteLine,
  quoteRows,
} from "@menao/core";
import type { QuoteLineInput } from "@menao/validation";
import { GripVertical, Pencil } from "lucide-react-native";
import { type ReactNode, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  type SharedValue,
  scrollTo,
  useAnimatedRef,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useScrollOffset,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { FicheButton } from "@/components/pro/fiche-kit";
import { quantityText } from "@/components/pro/quote-line-card";
import { fr } from "@/i18n/fr";
import { formatCents } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { FramedInput } from "@/ui/framed-input";
import { theme } from "@/ui/theme";

const t = fr.proQuote;
const te = t.elite;
const { colors, font, radius, spacing } = theme;

/** Hauteur d'une rangée : la même partout, pour que le doigt sache où il pose la ligne. */
const ROW = 60;
/** Près du haut ou du bas, la liste défile d'elle-même (points par image). */
const EDGE = 72;
const SPEED = 7;

type Row = { id: string; row: QuoteRow };

/** Rangées avec un nom stable : la clé de la ligne, ou la partie et son rang. */
function rowsOf(lines: readonly { key: string; section?: string }[]): Row[] {
  const seen = new Map<string, number>();
  return quoteRows(lines).map((row) => {
    if (row.kind === "line") return { id: lines[row.index]?.key ?? "", row };
    const title = row.title ?? "";
    const rank = seen.get(title) ?? 0;
    seen.set(title, rank + 1);
    return { id: `partie-${title}-${rank}`, row };
  });
}

/**
 * « Ranger » (F-377) : l'ordre du devis se change à part, des lignes toutes de la même hauteur. On
 * glisse une ligne par sa poignée, la liste défile au bord ; posée sous un autre titre, elle change
 * de partie. Un titre se touche pour le renommer. Les lecteurs d'écran montent et descendent la
 * ligne.
 */
export function QuoteArrange<L extends QuoteLineInput & { key: string }>({
  lines,
  onChange,
  onDone,
}: {
  lines: readonly L[];
  onChange: (lines: L[]) => void;
  onDone: () => void;
}) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const rows = rowsOf(lines);
  const scroller = useAnimatedRef<Animated.ScrollView>();
  const offset = useScrollOffset(scroller);
  const order = useSharedValue<Record<string, number>>(orderOf(rows));
  const active = useSharedValue<string | null>(null);
  /** Haut de la ligne tenue, dans la liste. */
  const top = useSharedValue(0);
  const viewport = useSharedValue(0);
  const push = useSharedValue(0);
  const total = rows.length;
  const signature = JSON.stringify(rows.map((r) => r.id));

  // Ordre enregistré : chaque rangée rejoint sa place (une partie vidée disparaît).
  useEffect(() => {
    const ids = JSON.parse(signature) as string[];
    order.set(Object.fromEntries(ids.map((id, i) => [id, i])));
  }, [order, signature]);

  /** La ligne tenue passe devant celles qu'elle dépasse. */
  function settle(id: string) {
    "worklet";
    const from = order.get()[id];
    if (from === undefined) return;
    const to = Math.min(total - 1, Math.max(0, Math.round(top.get() / ROW)));
    if (to === from) return;
    const next: Record<string, number> = {};
    for (const [key, place] of Object.entries(order.get())) {
      next[key] =
        key === id
          ? to
          : from < to && place > from && place <= to
            ? place - 1
            : from > to && place >= to && place < from
              ? place + 1
              : place;
    }
    order.set(next);
    scheduleOnRN(haptic.select);
  }

  useFrameCallback(() => {
    const id = active.get();
    if (id === null || push.get() === 0) return;
    const limit = Math.max(0, total * ROW + spacing(8) - viewport.get());
    const next = Math.min(limit, Math.max(0, offset.get() + push.get() * SPEED));
    const moved = next - offset.get();
    if (moved === 0) return;
    scrollTo(scroller, 0, next, false);
    top.set(Math.min((total - 1) * ROW, Math.max(0, top.get() + moved)));
    settle(id);
  });

  function drop(id: string, to: number) {
    const from = rows.findIndex((r) => r.id === id);
    if (from < 0 || from === to) return;
    onChange(dropQuoteRow(lines, from, to));
  }

  function rename(title: string, next: string) {
    const section = next.trim() || undefined;
    onChange(lines.map((l) => (l.section?.trim() === title ? { ...l, section } : l)));
  }

  return (
    <SafeAreaView style={styles.screen} edges={["top", "left", "right"]}>
      <View style={styles.bar}>
        <Text role="heading" style={styles.barTitle}>
          {te.arrange}
        </Text>
      </View>
      <Animated.ScrollView
        ref={scroller}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        onLayout={(event) => {
          viewport.set(event.nativeEvent.layout.height);
        }}
      >
        <View style={[styles.list, { height: total * ROW }]}>
          {rows.map(({ id, row }) => {
            if (row.kind === "section") {
              return (
                <Slot key={id} id={id} order={order} active={active} top={top} reduced={reduced}>
                  <SectionTitle
                    title={row.title}
                    onRename={row.title ? (next) => rename(row.title ?? "", next) : undefined}
                  />
                </Slot>
              );
            }
            const line = lines[row.index];
            if (!line) return null;
            const move = (direction: -1 | 1) =>
              onChange(moveQuoteLine(lines, row.index, direction));
            const drag = Gesture.Pan()
              // Dès le premier point, avant le défilement de la page.
              .minDistance(1)
              .onStart(() => {
                active.set(id);
                top.set((order.get()[id] ?? 0) * ROW);
                scheduleOnRN(haptic.tap);
              })
              .onChange((event) => {
                top.set(Math.min((total - 1) * ROW, Math.max(0, top.get() + event.changeY)));
                const seen = top.get() - offset.get();
                push.set(seen < EDGE - ROW ? -1 : seen > viewport.get() - EDGE - ROW ? 1 : 0);
                settle(id);
              })
              .onFinalize(() => {
                if (active.get() !== id) return;
                active.set(null);
                push.set(0);
                scheduleOnRN(drop, id, order.get()[id] ?? 0);
              });
            return (
              <Slot key={id} id={id} order={order} active={active} top={top} reduced={reduced}>
                <View
                  style={styles.line}
                  accessible
                  aria-label={line.designation}
                  accessibilityActions={[
                    { name: "increment", label: te.moveUp(line.designation) },
                    { name: "decrement", label: te.moveDown(line.designation) },
                  ]}
                  onAccessibilityAction={(event) =>
                    move(event.nativeEvent.actionName === "increment" ? -1 : 1)
                  }
                >
                  <View style={styles.lineText}>
                    <Text style={styles.designation} numberOfLines={1}>
                      {line.designation}
                    </Text>
                    <Text style={styles.amount} numberOfLines={1}>
                      {t.lineAmount(quantityText(line), formatCents(line.unitPriceHtCents))}
                    </Text>
                  </View>
                  <GestureDetector gesture={drag}>
                    <View style={styles.handle} aria-label={te.drag(line.designation)}>
                      <GripVertical size={22} color={colors["muted-foreground"]} />
                    </View>
                  </GestureDetector>
                </View>
              </Slot>
            );
          })}
        </View>
      </Animated.ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing(3) }]}>
        <FicheButton label={te.arrangeDone} tall onPress={onDone} />
      </View>
    </SafeAreaView>
  );
}

const orderOf = (rows: readonly Row[]) => Object.fromEntries(rows.map((r, i) => [r.id, i]));

/** Une rangée à sa place : elle glisse vers la suivante, ou suit le doigt quand on la tient. */
function Slot({
  id,
  order,
  active,
  top,
  reduced,
  children,
}: {
  id: string;
  order: SharedValue<Record<string, number>>;
  active: SharedValue<string | null>;
  top: SharedValue<number>;
  reduced: boolean;
  children: ReactNode;
}) {
  const place = useAnimatedStyle(() => {
    const held = active.get() === id;
    const y = (order.get()[id] ?? 0) * ROW;
    const lift = held ? 1 : 0;
    return {
      zIndex: held ? 2 : 0,
      shadowOpacity: withTiming(lift * 0.16, { duration: 140 }),
      transform: [
        { translateY: held ? top.get() : reduced ? y : withTiming(y, { duration: 180 }) },
        { scale: reduced ? 1 : withTiming(1 + lift * 0.02, { duration: 140 }) },
      ],
    };
  });
  return <Animated.View style={[styles.slot, place]}>{children}</Animated.View>;
}

function SectionTitle({
  title,
  onRename,
}: {
  title: string | null;
  onRename?: (title: string) => void;
}) {
  const [name, setName] = useState<string | null>(null);
  if (name !== null) {
    const end = () => {
      if (name.trim() !== title) onRename?.(name);
      setName(null);
    };
    return (
      <View style={styles.section}>
        <FramedInput
          aria-label={te.sectionName}
          value={name}
          onChangeText={setName}
          maxLength={QUOTE_SECTION_MAX_LENGTH}
          autoFocus
          returnKeyType="done"
          onBlur={end}
          frame={styles.sectionFrame}
          style={styles.sectionInput}
        />
      </View>
    );
  }
  return (
    <Pressable
      role="button"
      aria-label={title ? te.sectionRename(title) : te.noSection}
      disabled={!onRename}
      onPress={() => setName(title ?? "")}
      style={styles.section}
    >
      <Text style={[styles.sectionText, !title && styles.noSection]} numberOfLines={1}>
        {title ?? te.noSection}
      </Text>
      {onRename ? <Pencil size={15} color={colors["muted-foreground"]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  bar: { alignItems: "center", justifyContent: "center", height: 52 },
  barTitle: { fontFamily: font.semibold, fontSize: 17, color: colors.foreground },
  scroll: { flex: 1 },
  content: { paddingHorizontal: spacing(4), paddingBottom: spacing(8) },
  list: { position: "relative" },
  slot: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: ROW,
    shadowColor: colors.foreground,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  line: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: spacing(1.5),
    paddingLeft: spacing(4),
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  lineText: { flex: 1, minWidth: 0 },
  designation: {
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.foreground,
  },
  amount: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    fontVariant: ["tabular-nums"],
    color: colors["muted-foreground"],
  },
  handle: { width: 56, height: "100%", alignItems: "center", justifyContent: "center" },
  section: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    paddingHorizontal: spacing(1),
    paddingTop: spacing(3),
  },
  sectionText: { flexShrink: 1, fontFamily: font.display, fontSize: 17, color: colors.foreground },
  noSection: { color: colors["muted-foreground"] },
  sectionFrame: {
    flex: 1,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  sectionInput: {
    height: 42,
    paddingVertical: 0,
    paddingHorizontal: spacing(3),
    fontFamily: font.semibold,
    fontSize: 16,
    color: colors.foreground,
  },
  footer: {
    paddingTop: spacing(3),
    paddingHorizontal: spacing(4),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
});
