import {
  addDays,
  planningWeeks,
  type HoursRange,
  type PlanningDay,
  type PlanningWeek,
  type WeatherDay,
} from "@menao/core";
import { AGENDA_COLORS } from "@menao/ui-tokens";
import { ChevronUp, Plus } from "lucide-react-native";
import { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Thumb } from "@/components/pro/live-kit";
import { DayWeather, weatherText } from "@/components/pro/weather-line";
import { fr } from "@/i18n/fr";
import { formatDayMonth } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import type { AgendaAbsence, AgendaEntry } from "@/lib/pro-agenda";
import { theme } from "@/ui/theme";
import { ItemCard, dayName, freeText, itemLabel, type NextUp } from "./item-card";
import { AGENDA_WORK, cardStyle, titleOf } from "./look";

const { colors, font } = theme;
const t = fr.proAgenda;
const tb = t.board;

/** Métier et photo d'un chantier, pour sa vignette. */
export type ChantierLook = { trade: string | null; photo: string | null };

export type DayRowProps = {
  today: string;
  looks: Readonly<Record<string, ChantierLook>>;
  nextId: string | null;
  next: NextUp | null;
  canEdit: boolean;
  /** Prévisions (F-487) ; rien dans les exemples ni au-delà de quelques jours. */
  weather: readonly WeatherDay[] | null;
  onOpen: (item: AgendaEntry) => void;
  onAdd: (date: string) => void;
};

/** « 11 – 17 janvier », « 28 décembre – 3 janvier ». */
const periodText = (first: string, last: string) =>
  first.slice(0, 7) === last.slice(0, 7)
    ? `${Number(first.slice(8, 10))} – ${formatDayMonth(last)}`
    : `${formatDayMonth(first)} – ${formatDayMonth(last)}`;

/** « Absent jusqu'au 14 février · Congés » : les jours de congés qui suivent ne se répètent pas. */
function absentText(absence: AgendaAbsence, date: string, alone: boolean): string {
  const text =
    alone && absence.endsOn > date ? tb.absentUntil(formatDayMonth(absence.endsOn)) : tb.absent;
  return [text, absence.label].filter(Boolean).join(" · ");
}

/** Un jour de la liste : la date à gauche, ses rendez-vous à droite, puis ce qui reste libre. */
export function DayRow({
  day,
  today,
  looks,
  nextId,
  next,
  canEdit,
  weather,
  onOpen,
  onAdd,
  first = false,
}: DayRowProps & { day: PlanningDay<AgendaEntry, AgendaAbsence>; first?: boolean }) {
  const isToday = day.date === today;
  const weekday = t.weekdaysShort[(new Date(`${day.date}T12:00:00Z`).getUTCDay() + 6) % 7];
  const free = day.free ? freeText(day.free) : null;
  const sky = weather?.find((d) => d.date === day.date);
  return (
    <View style={[styles.day, first ? null : styles.dayLine]}>
      <View
        accessible
        aria-label={[dayName(day.date), sky && weatherText(sky)].filter(Boolean).join(", ")}
        style={styles.date}
      >
        <Text style={[styles.weekday, isToday && styles.weekdayToday]}>{weekday}</Text>
        <View style={[styles.numberBox, isToday && styles.numberToday]}>
          <Text
            maxFontSizeMultiplier={1.2}
            style={[
              styles.number,
              day.past && styles.numberPast,
              isToday && styles.numberTextToday,
            ]}
          >
            {Number(day.date.slice(8, 10))}
          </Text>
        </View>
        {sky ? <DayWeather day={sky} /> : null}
      </View>
      <View style={styles.entries}>
        {day.absence ? (
          <View style={styles.absent}>
            <Text style={styles.absentText}>
              {absentText(day.absence, day.date, day.entries.length === 0)}
            </Text>
          </View>
        ) : null}
        {day.entries.map((item) => {
          if (item.continued && item.workDay) {
            return (
              <Pressable
                key={item.id}
                role="button"
                aria-label={itemLabel(item)}
                onPress={() => onOpen(item)}
                style={({ pressed }) => [
                  styles.continued,
                  cardStyle(item),
                  pressed && styles.pressed,
                ]}
              >
                <Text numberOfLines={1} style={styles.continuedTitle}>
                  {titleOf(item)}
                </Text>
                <Text style={styles.continuedDay}>
                  {tb.workDayLong(item.workDay.index, item.workDay.count)}
                </Text>
              </Pressable>
            );
          }
          const look = item.chantierId ? looks[item.chantierId] : undefined;
          return (
            <ItemCard
              key={item.id}
              item={item}
              thumb={
                item.kind === "chantier" && item.chantierId ? (
                  <Thumb url={look?.photo} code={look?.trade} seed={item.chantierId} radius={12} />
                ) : null
              }
              next={item.id === nextId ? next : null}
              onOpen={() => onOpen(item)}
            />
          );
        })}
        {free ? (
          canEdit ? (
            <Pressable
              role="button"
              aria-label={`${tb.addOn(dayName(day.date))} · ${free}`}
              onPress={() => {
                haptic.select();
                onAdd(day.date);
              }}
              style={({ pressed }) => [styles.free, pressed && styles.freePressed]}
            >
              <Text style={styles.freeText}>{free}</Text>
              <Plus size={20} color={colors["primary-strong"]} />
            </Pressable>
          ) : (
            <View style={styles.free}>
              <Text style={styles.freeText}>{free}</Text>
            </View>
          )
        ) : null}
      </View>
    </View>
  );
}

/**
 * Planning de l'appli (F-451, ADR 0613), comme sur le site : une seule liste qui défile à partir du
 * jour demandé, semaine après semaine. La suite se lit toute seule en descendant.
 */
export function PlanningList({
  days,
  items,
  hours,
  absences,
  now,
  onEarlier,
  ...row
}: DayRowProps & {
  /** Jours à montrer, dans l'ordre. */
  days: readonly string[];
  items: readonly AgendaEntry[];
  hours: readonly HoursRange[];
  absences: readonly AgendaAbsence[];
  now: Date;
  /** Montrer les jours d'avant ; null : rien de plus à montrer. */
  onEarlier: (() => void) | null;
}) {
  const weeks = useMemo(
    () => planningWeeks({ days, items, hours, absences, now }),
    [days, items, hours, absences, now],
  );
  return (
    <View>
      {onEarlier ? (
        <Pressable
          role="button"
          onPress={() => {
            haptic.select();
            onEarlier();
          }}
          style={({ pressed }) => [styles.earlier, pressed && styles.pressed]}
        >
          <ChevronUp size={18} color={colors["muted-foreground"]} />
          <Text style={styles.earlierText}>{tb.earlier}</Text>
        </Pressable>
      ) : null}
      {weeks.map((week) => (
        <Week key={week.monday} week={week} {...row} />
      ))}
    </View>
  );
}

function Week({ week, ...row }: DayRowProps & { week: PlanningWeek<AgendaEntry, AgendaAbsence> }) {
  const open = week.days.find((d) => !d.past);
  return (
    <View style={styles.week}>
      <Text role="heading" style={styles.weekTitle}>
        {week.when === "autre"
          ? periodText(week.monday, addDays(week.monday, 6))
          : tb.weeks[week.when]}
      </Text>
      {week.empty ? (
        <View style={styles.weekEmpty}>
          <Text style={styles.freeText}>
            {week.days.length > 0 && week.last >= row.today ? tb.weekFree : tb.weekEmpty}
          </Text>
          {row.canEdit && open ? (
            <Pressable
              role="button"
              aria-label={tb.addOn(dayName(open.date))}
              onPress={() => row.onAdd(open.date)}
              style={({ pressed }) => [styles.weekAdd, pressed && styles.freePressed]}
            >
              <Plus size={20} color={colors["primary-strong"]} />
            </Pressable>
          ) : null}
        </View>
      ) : (
        week.days.map((day, i) => <DayRow key={day.date} day={day} first={i === 0} {...row} />)
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  earlier: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingRight: 10,
  },
  earlierText: { fontFamily: font.semibold, fontSize: 14.5, color: colors["muted-foreground"] },
  week: { paddingBottom: 14 },
  weekTitle: {
    paddingTop: 8,
    paddingBottom: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    fontFamily: font.bold,
    fontSize: 18,
    color: colors.foreground,
  },
  weekEmpty: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58 },
  weekAdd: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  day: { flexDirection: "row", gap: 12, paddingVertical: 11 },
  dayLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  date: { width: 42, alignItems: "center", gap: 3, paddingTop: 3 },
  weekday: { fontFamily: font.semibold, fontSize: 13, color: colors["muted-foreground"] },
  weekdayToday: { color: colors["primary-strong"] },
  numberBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  numberToday: { backgroundColor: colors.primary },
  number: { fontFamily: font.bold, fontSize: 21, color: colors.foreground },
  numberPast: { color: colors["muted-foreground"] },
  numberTextToday: { color: colors.surface },
  entries: { flex: 1, gap: 8 },
  absent: { padding: 14, borderRadius: 16, backgroundColor: AGENDA_COLORS.perso.bg },
  absentText: { fontFamily: font.semibold, fontSize: 15, color: colors["muted-foreground"] },
  continued: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
  },
  continuedTitle: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: 15,
    color: colors.foreground,
  },
  continuedDay: { fontFamily: font.semibold, fontSize: 13.5, color: AGENDA_WORK.fg },
  pressed: { opacity: 0.7 },
  free: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  freePressed: { backgroundColor: colors["primary-soft"] },
  freeText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
});
