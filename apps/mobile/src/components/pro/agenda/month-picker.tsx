import {
  absenceOn,
  canPickDay,
  monthWeeks,
  parisDateTime,
  planningWeeks,
  type HoursRange,
} from "@menao/core";
import { CalendarOff } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import type { AgendaAbsence, AgendaEntry } from "@/lib/pro-agenda";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";
import { capitalize, dayName } from "./item-card";
import { colorOf } from "./look";
import { DayRow, type DayRowProps } from "./planning-list";

const { colors, font } = theme;
const t = fr.proAgenda;
const tb = t.board;

/**
 * Mois de l'appli (F-451, ADR 0613), comme sur le site : un petit calendrier, un point par couleur
 * et par jour, puis le jour touché en dessous.
 */
export function MonthPicker({
  date,
  items,
  hours,
  absences,
  now,
  loaded,
  onSelect,
  picked,
  onBlock,
  onFree,
  bar,
  ...row
}: DayRowProps & {
  /** Jour choisi ; son mois est affiché. */
  date: string;
  items: readonly AgendaEntry[];
  hours: readonly HoursRange[];
  absences: readonly AgendaAbsence[];
  now: Date;
  /** Le jour choisi est lu : sans quoi il paraîtrait libre. */
  loaded: boolean;
  /** Jour touché : montré, ou ajouté aux jours choisis. */
  onSelect: (date: string) => void;
  /** Jours choisis pour les bloquer ou les libérer (F-469) ; null : on consulte. */
  picked: readonly string[] | null;
  onBlock: (date: string) => void;
  onFree: (date: string) => void;
  /** Choix des jours en cours : remplace le jour touché. */
  bar: ReactNode;
}) {
  const month = date.slice(0, 7);
  const byDay = new Map<string, AgendaEntry[]>();
  for (const item of items) {
    const { date: d } = parisDateTime(new Date(item.start));
    const list = byDay.get(d);
    if (list) list.push(item);
    else byDay.set(d, [item]);
  }
  const [week] = planningWeeks({ days: [date], items, hours, absences, now });
  const day = week?.days[0];
  const away = absenceOn(absences, date) !== null;
  return (
    <View style={styles.month}>
      <View style={styles.card}>
        <View style={styles.row}>
          {t.weekdayInitials.map((d, i) => (
            <Text key={`${d}-${i}`} aria-hidden style={styles.head}>
              {d}
            </Text>
          ))}
        </View>
        {monthWeeks(date).map((days) => (
          <View key={days[0]} style={styles.row}>
            {days.map((d) => {
              const list = byDay.get(d) ?? [];
              const on = picked ? picked.includes(d) : d === date;
              const absent = absenceOn(absences, d);
              const label = [t.dayOption(dayName(d), list.length), absent && tb.absent]
                .filter(Boolean)
                .join(", ");
              const off = picked !== null && !canPickDay(d, row.today);
              const dots = [...new Set(list.map((i) => colorOf(i)))].slice(0, 3);
              return (
                <Pressable
                  key={d}
                  role="button"
                  aria-label={picked ? tb.daysOff.pick(label) : label}
                  aria-pressed={on}
                  aria-disabled={off}
                  disabled={off}
                  onPress={() => onSelect(d)}
                  style={({ pressed }) => [
                    styles.cell,
                    absent && styles.absent,
                    off && styles.off,
                    on && styles.selected,
                    pressed && !on && styles.pressed,
                  ]}
                >
                  <Text
                    maxFontSizeMultiplier={1.2}
                    style={[
                      styles.number,
                      !d.startsWith(month) && styles.outside,
                      d === row.today && styles.today,
                      absent && styles.absentText,
                      on && styles.onText,
                    ]}
                  >
                    {Number(d.slice(8, 10))}
                  </Text>
                  <View style={styles.dots}>
                    {dots.map((c) => (
                      <View
                        key={c.edge}
                        style={[
                          styles.dot,
                          on
                            ? { backgroundColor: colors.surface }
                            : { backgroundColor: c.dot, borderColor: c.fg },
                          !on && c.dot === c.bg ? styles.ring : null,
                        ]}
                      />
                    ))}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      {picked ? (
        bar
      ) : !loaded ? null : (
        <>
          {day ? (
            <DayRow day={day} first {...row} />
          ) : (
            <View style={styles.empty}>
              <Text style={styles.emptyDay}>{capitalize(dayName(date))}</Text>
              <Text style={styles.emptyText}>{t.emptyDay}</Text>
            </View>
          )}
          {row.canEdit && canPickDay(date, row.today) ? (
            <Tappable
              role="button"
              onPress={() => (away ? onFree(date) : onBlock(date))}
              style={styles.block}
            >
              <CalendarOff size={18} color={colors.foreground} />
              <Text style={styles.blockText}>{away ? tb.daysOff.free : tb.daysOff.startDay}</Text>
            </Tappable>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  month: { gap: 8 },
  card: {
    padding: 8,
    gap: 2,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  row: { flexDirection: "row", gap: 2 },
  head: {
    flex: 1,
    paddingVertical: 5,
    textAlign: "center",
    fontFamily: font.semibold,
    fontSize: 13,
    color: colors["muted-foreground"],
  },
  cell: {
    flex: 1,
    height: 50,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    borderRadius: 14,
  },
  selected: { backgroundColor: colors.primary },
  pressed: { backgroundColor: colors["primary-soft"] },
  absent: { backgroundColor: colors.background },
  absentText: { color: colors["muted-foreground"], textDecorationLine: "line-through" },
  off: { opacity: 0.35 },
  block: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  blockText: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  number: { fontFamily: font.semibold, fontSize: 17, lineHeight: 20, color: colors.foreground },
  outside: { color: colors["subtle-foreground"] },
  today: { fontFamily: font.bold, color: colors["primary-strong"] },
  onText: { fontFamily: font.bold, color: colors.surface },
  dots: { flexDirection: "row", gap: 3, height: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  ring: { borderWidth: 1.2 },
  empty: { gap: 2, paddingVertical: 12, paddingHorizontal: 4 },
  emptyDay: { fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
  emptyText: { fontFamily: font.regular, fontSize: 15, color: colors["muted-foreground"] },
});
