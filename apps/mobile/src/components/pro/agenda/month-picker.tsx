import { monthWeeks, parisDateTime, planningWeeks, type HoursRange } from "@menao/core";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import type { AgendaAbsence, AgendaEntry } from "@/lib/pro-agenda";
import { theme } from "@/ui/theme";
import { capitalize, dayName } from "./item-card";
import { colorOf } from "./look";
import { DayRow, type DayRowProps } from "./planning-list";

const { colors, font } = theme;
const t = fr.proAgenda;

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
  onSelect: (date: string) => void;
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
              const on = d === date;
              const dots = [...new Set(list.map((i) => colorOf(i)))].slice(0, 3);
              return (
                <Pressable
                  key={d}
                  role="button"
                  aria-label={t.dayOption(dayName(d), list.length)}
                  aria-pressed={on}
                  onPress={() => onSelect(d)}
                  style={({ pressed }) => [
                    styles.cell,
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
      {!loaded ? null : day ? (
        <DayRow day={day} first {...row} />
      ) : (
        <View style={styles.empty}>
          <Text style={styles.emptyDay}>{capitalize(dayName(date))}</Text>
          <Text style={styles.emptyText}>{t.emptyDay}</Text>
        </View>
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
