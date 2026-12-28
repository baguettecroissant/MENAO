import {
  WORKS_GROUPS,
  worksGroups,
  type WorksGroup,
  type WorksRow,
  type WorksSource,
} from "@menao/core";
import { WORKS_COLORS, type WorksColor } from "@menao/ui-tokens";
import { router } from "expo-router";
import { CalendarPlus, ChevronDown, ChevronRight } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Thumb } from "@/components/pro/live-kit";
import { fr } from "@/i18n/fr";
import { formatDayMonthAbbr, keepTogether } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import type { ArtisanChantierRow } from "@/lib/pro-chantiers";
import { theme } from "@/ui/theme";
import type { ChantierLook } from "./planning-list";

const { colors, font } = theme;
const tw = fr.proAgenda.board.works;
const TONE: Record<WorksGroup, WorksColor> = WORKS_COLORS;
/** Chantiers terminés montrés d'emblée. */
const DONE_SHOWN = 4;

const datesOf = (row: WorksRow): string | null =>
  !row.first
    ? null
    : !row.last
      ? tw.since(formatDayMonthAbbr(row.first))
      : row.first === row.last
        ? formatDayMonthAbbr(row.first)
        : `${formatDayMonthAbbr(row.first)} → ${formatDayMonthAbbr(row.last)}`;

/** Où en est le chantier, en quelques mots : « Dans 14 jours », « Encore 10 jours ». */
function noteOf(group: WorksGroup, row: WorksRow): string | null {
  if (row.left === null) return null;
  if (group === "a_venir") return tw.startsIn(row.left);
  return row.left < 0 ? tw.late(-row.left) : tw.endsIn(row.left);
}

/**
 * Vue « Chantiers » de l'appli (F-451, ADR 0613), comme sur le site : en cours, à venir, à planifier
 * et terminés.
 */
export function WorksView({
  sources,
  today,
  looks,
  canEdit,
  plannable,
  onPlan,
}: {
  sources: readonly (ArtisanChantierRow & Pick<WorksSource, "works_start_at">)[];
  today: string;
  looks: Readonly<Record<string, ChantierLook>>;
  canEdit: boolean;
  /** Chantiers dont les jours de travaux peuvent être posés. */
  plannable: ReadonlySet<string>;
  onPlan: (chantierId: string) => void;
}) {
  const [allDone, setAllDone] = useState(false);
  const groups = useMemo(() => worksGroups(sources, today), [sources, today]);
  const shown = WORKS_GROUPS.filter((g) => groups[g].length > 0);
  if (shown.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>{tw.empty}</Text>
      </View>
    );
  }
  return (
    <View style={styles.groups}>
      {shown.map((group) => {
        const rows = groups[group];
        const visible = group === "termines" && !allDone ? rows.slice(0, DONE_SHOWN) : rows;
        const tone = TONE[group];
        return (
          <View key={group} style={styles.group}>
            <View accessible role="heading" style={styles.head}>
              <View style={[styles.dot, { backgroundColor: tone.strong }]} />
              <Text style={styles.headText}>{tw.groups[group]}</Text>
              <Text style={styles.count}>{rows.length}</Text>
            </View>
            {visible.map((row) => {
              const look = looks[row.chantierId];
              const dates = datesOf(row);
              const note = noteOf(group, row);
              const place = [row.client, row.town].filter(Boolean).join(" · ");
              return (
                <View key={row.chantierId} style={styles.card}>
                  <Pressable
                    role="button"
                    onPress={() => router.push(`/pro-chantier/${row.chantierId}`)}
                    style={({ pressed }) => [styles.main, pressed && styles.pressed]}
                  >
                    <Thumb
                      url={look?.photo}
                      code={look?.trade}
                      seed={row.chantierId}
                      size={60}
                      radius={14}
                    />
                    <View style={styles.texts}>
                      <Text numberOfLines={2} style={styles.title}>
                        {keepTogether(row.title)}
                      </Text>
                      {place ? (
                        <Text numberOfLines={1} style={styles.place}>
                          {place}
                        </Text>
                      ) : null}
                      {dates || note ? (
                        <View style={styles.when}>
                          {dates ? (
                            <Text style={[styles.dates, { color: tone.ink }]}>{dates}</Text>
                          ) : null}
                          {note ? <Text style={styles.note}>{note}</Text> : null}
                        </View>
                      ) : null}
                    </View>
                    <ChevronRight size={20} color={colors["subtle-foreground"]} />
                  </Pressable>
                  {canEdit && group === "a_planifier" && plannable.has(row.chantierId) ? (
                    <Pressable
                      role="button"
                      onPress={() => {
                        haptic.select();
                        onPlan(row.chantierId);
                      }}
                      style={({ pressed }) => [styles.plan, pressed && styles.pressed]}
                    >
                      <CalendarPlus size={18} color={colors.surface} />
                      <Text style={styles.planText}>{tw.plan}</Text>
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
            {visible.length < rows.length ? (
              <Pressable
                role="button"
                onPress={() => setAllDone(true)}
                style={({ pressed }) => [styles.more, pressed && styles.pressed]}
              >
                <ChevronDown size={18} color={colors["primary-strong"]} />
                <Text style={styles.moreText}>{tw.more(rows.length - visible.length)}</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  groups: { gap: 26 },
  group: { gap: 10 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 11, height: 11, borderRadius: 6 },
  headText: { fontFamily: font.bold, fontSize: 18, color: colors.foreground },
  count: { fontFamily: font.medium, fontSize: 16, color: colors["muted-foreground"] },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  main: { flexDirection: "row", alignItems: "center", gap: 13, padding: 13 },
  pressed: { opacity: 0.7 },
  texts: { flex: 1, gap: 2 },
  title: { fontFamily: font.semibold, fontSize: 16.5, lineHeight: 22, color: colors.foreground },
  place: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  when: { marginTop: 2, flexDirection: "row", flexWrap: "wrap", columnGap: 8 },
  dates: { fontFamily: font.semibold, fontSize: 14, lineHeight: 19 },
  note: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  plan: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 46,
    marginHorizontal: 13,
    marginBottom: 13,
    borderRadius: 23,
    backgroundColor: colors.primary,
  },
  planText: { fontFamily: font.semibold, fontSize: 15, color: colors.surface },
  more: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minHeight: 44,
    paddingHorizontal: 4,
  },
  moreText: { fontFamily: font.semibold, fontSize: 15, color: colors["primary-strong"] },
  empty: {
    paddingVertical: 36,
    paddingHorizontal: 20,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  emptyText: {
    textAlign: "center",
    fontFamily: font.regular,
    fontSize: 15.5,
    lineHeight: 22,
    color: colors["muted-foreground"],
  },
});
