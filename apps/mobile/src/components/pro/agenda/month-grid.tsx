import { absenceOn, monthWeeks, parisDateTime, type Absence } from "@menao/core";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import { formatCivilDay } from "@/lib/format";
import type { AgendaEntry } from "@/lib/pro-agenda";
import { theme } from "@/ui/theme";
import { lookOf } from "./look";

const { colors, font } = theme;
const INITIALS = fr.proAgenda.weekdayInitials;

/**
 * Mois de l'agenda sur téléphone (F-202) : un point de couleur par élément, absences en orange,
 * jours libres en vert ; toucher un jour affiche sa liste en dessous.
 */
export function MonthGrid({
  date,
  selected,
  today,
  items,
  absences,
  freeDays,
  onSelectDay,
}: {
  date: string;
  selected: string;
  today: string;
  items: readonly AgendaEntry[];
  absences: readonly Absence[];
  freeDays: ReadonlySet<string>;
  onSelectDay: (date: string) => void;
}) {
  const month = date.slice(0, 7);
  const dots = new Map<string, string[]>();
  for (const item of items) {
    const d = parisDateTime(new Date(item.start)).date;
    dots.set(d, [...(dots.get(d) ?? []), lookOf(item).bar]);
  }
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        {INITIALS.map((d, i) => (
          <Text key={`${d}-${i}`} style={styles.head}>
            {d}
          </Text>
        ))}
      </View>
      {monthWeeks(date).map((week) => (
        <View key={week[0]} style={styles.row}>
          {week.map((d) => {
            const inMonth = d.startsWith(month);
            const on = d === selected;
            const absent = absenceOn(absences, d) !== null;
            const free = inMonth && !absent && freeDays.has(d);
            return (
              <Pressable
                key={d}
                role="button"
                aria-label={formatCivilDay(d)}
                aria-selected={on}
                onPress={() => onSelectDay(d)}
                style={[
                  styles.cell,
                  absent && styles.absent,
                  free && styles.free,
                  on && styles.selected,
                ]}
              >
                <Text
                  style={[
                    styles.number,
                    !inMonth && styles.outside,
                    d === today && !on && styles.today,
                    on && styles.selectedText,
                  ]}
                >
                  {Number(d.slice(8, 10))}
                </Text>
                <View style={styles.dots}>
                  {(dots.get(d) ?? []).slice(0, 3).map((c, i) => (
                    <View
                      key={i}
                      style={[styles.dot, { backgroundColor: on ? colors.surface : c }]}
                    />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 8,
    gap: 3,
  },
  row: { flexDirection: "row", gap: 3 },
  head: {
    flex: 1,
    textAlign: "center",
    fontFamily: font.bold,
    fontSize: 11.5,
    color: colors["muted-foreground"],
    paddingBottom: 4,
  },
  cell: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  absent: { backgroundColor: colors["warning-soft"] },
  free: { backgroundColor: colors["success-soft"] },
  selected: { backgroundColor: colors.foreground },
  number: { fontFamily: font.medium, fontSize: 15, color: colors.foreground },
  outside: { color: colors["border-strong"] },
  today: { fontFamily: font.bold, color: colors.danger },
  selectedText: { fontFamily: font.bold, color: colors.surface },
  dots: { flexDirection: "row", gap: 2, height: 5 },
  dot: { width: 5, height: 5, borderRadius: 3 },
});
