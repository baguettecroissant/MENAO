import {
  hoursGroups,
  hoursOfWeek,
  hoursSpan,
  timeToMinutes,
  WEEKDAYS,
  weeklyMinutes,
  type DayRange,
  type WeekHours,
} from "@menao/core";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { fr } from "@/i18n/fr";
import { formatHour } from "@/lib/format";
import { theme } from "@/ui/theme";

const t = fr.proAvailability.hours;
const days = fr.proAgenda.weekdays;
const { colors, font, spacing } = theme;

/** Hauteur des colonnes : la journée, une heure avant et après les horaires. */
const HEIGHT = 200;

const rangesText = (ranges: readonly DayRange[]) =>
  ranges.map((r) => `${formatHour(r.start)} – ${formatHour(r.end)}`).join(t.and);

/** « Lundi à vendredi, 8 h – 12 h et 13 h 30 – 17 h 30 » ; au-delà de deux rythmes, le nombre de jours. */
export function weekText(week: WeekHours): string {
  const groups = hoursGroups(week);
  if (groups.length > 2) {
    return t.openDays(WEEKDAYS.filter((day) => week[day].length > 0).length);
  }
  return groups
    .map(({ from, to, ranges }, i) => {
      const [first, last] = [days[from - 1] ?? "", (days[to - 1] ?? "").toLowerCase()];
      const span = from === to ? first : t.daySpan(first, last);
      return `${i > 0 ? span.toLowerCase() : span}, ${rangesText(ranges)}`;
    })
    .join("\u00a0; ");
}

/** « 40 h » de travail par semaine. */
export function weekTotal(week: WeekHours): string {
  const total = weeklyMinutes(hoursOfWeek(week));
  return formatHour(
    `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`,
  );
}

/**
 * La semaine d'un coup d'œil (F-455), comme sur le site : une colonne par jour, les heures
 * travaillées en bleu, les jours fermés hachurés. VoiceOver lit les horaires jour par jour.
 */
export function WeekGlance({ week }: { week: WeekHours }) {
  const { start, end } = hoursSpan(hoursOfWeek(week));
  const at = (time: string) => ((timeToMinutes(time) - start) / (end - start)) * HEIGHT;
  // Repères à gauche : les heures du rythme le plus courant, sans se chevaucher.
  const main = [...hoursGroups(week)].sort((a, b) => b.to - b.from - (a.to - a.from))[0];
  const marks = (main?.ranges ?? [])
    .flatMap((r) => [r.start, r.end])
    .filter((time, i, all) => {
      const before = all[i - 1];
      return !before || at(time) - at(before) >= 18;
    });
  return (
    <View style={styles.week}>
      <View aria-hidden style={styles.marks}>
        {marks.map((time) => (
          <Text
            key={time}
            style={[styles.mark, { top: at(time) - 8 }]}
            numberOfLines={1}
            maxFontSizeMultiplier={1}
          >
            {formatHour(time)}
          </Text>
        ))}
      </View>
      {WEEKDAYS.map((day) => {
        const name = days[day - 1] ?? "";
        const ranges = week[day];
        const open = ranges.length > 0;
        return (
          <View
            key={day}
            accessible
            aria-label={`${name}, ${open ? rangesText(ranges) : t.closed}`}
            style={styles.day}
          >
            <Text
              style={[styles.dayName, !open && styles.dayClosed]}
              maxFontSizeMultiplier={1.2}
              numberOfLines={1}
            >
              {name.slice(0, 3)}
            </Text>
            <View style={styles.column}>
              {open ? (
                ranges.map((range) => (
                  <Block
                    key={range.start}
                    id={`h${day}${range.start}`}
                    top={at(range.start)}
                    height={at(range.end) - at(range.start)}
                  />
                ))
              ) : (
                <Closed />
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Une plage de travail, bleue. */
function Block({ id, top, height }: { id: string; top: number; height: number }) {
  return (
    <View style={[styles.block, { top, height }]}>
      <Svg width="100%" height={height}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#5b79fb" />
            <Stop offset="1" stopColor={colors.primary} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** Hachures d'un jour fermé, assez larges pour toutes les colonnes. */
const HATCH = Array.from({ length: Math.ceil((HEIGHT + 120) / 13) }, (_, i) => {
  const y = i * 13;
  return `M0 ${y}L120 ${y - 120}`;
}).join("");

/** Jour fermé : hachures et mot. */
function Closed() {
  return (
    <>
      <Svg width="100%" height={HEIGHT}>
        <Path d={HATCH} stroke="#e4dccb" strokeWidth={1.8} />
      </Svg>
      <View style={styles.closed}>
        <Text style={styles.closedText} numberOfLines={1} maxFontSizeMultiplier={1}>
          {t.closed}
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: "row", gap: 5 },
  marks: { width: 40, marginTop: 28, height: HEIGHT },
  mark: {
    position: "absolute",
    left: 0,
    fontFamily: font.regular,
    fontSize: 11.5,
    lineHeight: 16,
    letterSpacing: -0.3,
    color: colors["muted-foreground"],
  },
  day: { flex: 1, minWidth: 0, gap: spacing(2) },
  dayName: {
    textAlign: "center",
    fontFamily: font.medium,
    fontSize: 13,
    lineHeight: 20,
    color: colors.foreground,
  },
  dayClosed: { color: colors["muted-foreground"] },
  column: { height: HEIGHT, overflow: "hidden", borderRadius: 12, backgroundColor: "#f3efe6" },
  block: { position: "absolute", left: 0, right: 0, overflow: "hidden", borderRadius: 10 },
  closed: {
    position: "absolute",
    top: HEIGHT / 2 - 9,
    left: 0,
    right: 0,
    alignItems: "center",
  },
  closedText: {
    fontFamily: font.regular,
    fontSize: 10.5,
    lineHeight: 18,
    overflow: "hidden",
    borderRadius: 6,
    paddingHorizontal: 2,
    backgroundColor: "rgba(255, 255, 255, 0.92)",
    color: colors["muted-foreground"],
  },
});
