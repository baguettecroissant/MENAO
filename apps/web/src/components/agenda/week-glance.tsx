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
import { fr } from "@/i18n/fr";

const t = fr.pro.agenda.availability.hours;
const days = fr.pro.agenda.weekdays;
const shortDays = fr.pro.agenda.weekdaysShort;

/** « 8 h », « 13 h 30 ». */
function hour(time: string): string {
  const [h, m] = time.split(":");
  return `${Number(h)}\u00a0h${m === "00" ? "" : `\u00a0${m}`}`;
}

const rangesText = (ranges: readonly DayRange[]) =>
  ranges.map((r) => `${hour(r.start)} – ${hour(r.end)}`).join(t.and);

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
  return hour(`${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`);
}

/**
 * La semaine d'un coup d'œil (F-454) : une colonne par jour, les heures travaillées en bleu, les
 * jours fermés hachurés. Un lecteur d'écran lit les horaires jour par jour.
 */
export function WeekGlance({ week }: { week: WeekHours }) {
  const { start, end } = hoursSpan(hoursOfWeek(week));
  const at = (minutes: number) => ((minutes - start) / (end - start)) * 100;
  // Repères à gauche : les heures du rythme le plus courant, sans se chevaucher.
  const main = [...hoursGroups(week)].sort((a, b) => b.to - b.from - (a.to - a.from))[0];
  const marks = (main?.ranges ?? [])
    .flatMap((r) => [r.start, r.end])
    .filter((time, i, all) => {
      const before = all[i - 1];
      return !before || at(timeToMinutes(time)) - at(timeToMinutes(before)) >= 9;
    });
  return (
    <>
      <ul className="sr-only">
        {WEEKDAYS.map((day) => (
          <li key={day}>
            {days[day - 1]} : {week[day].length > 0 ? rangesText(week[day]) : t.closed}
          </li>
        ))}
      </ul>
      <div
        aria-hidden="true"
        className="grid grid-cols-[2.75rem_repeat(7,minmax(0,1fr))] gap-x-1.5 gap-y-2.5 text-center sm:grid-cols-[3.5rem_repeat(7,minmax(0,1fr))] sm:gap-x-2.5"
      >
        <span />
        {WEEKDAYS.map((day) => (
          <span
            key={day}
            className={`text-[0.8125rem] font-medium sm:text-sm ${week[day].length > 0 ? "" : "text-muted-foreground"}`}
          >
            {(shortDays[day - 1] ?? "").replace(".", "")}
          </span>
        ))}
        <span className="relative h-52 text-left text-xs text-muted-foreground tabular-nums sm:h-80 sm:text-[0.8125rem]">
          {marks.map((time) => (
            <span
              key={time}
              className="absolute left-0 -translate-y-1/2 whitespace-nowrap"
              style={{ top: `${at(timeToMinutes(time))}%` }}
            >
              {hour(time)}
            </span>
          ))}
        </span>
        {WEEKDAYS.map((day) =>
          week[day].length > 0 ? (
            <span key={day} className="relative overflow-hidden rounded-xl bg-[#f3efe6]">
              {week[day].map((r) => (
                <span
                  key={r.start}
                  className="absolute inset-x-0 rounded-[0.625rem] bg-linear-to-b from-[#5b79fb] to-primary"
                  style={{
                    top: `${at(timeToMinutes(r.start))}%`,
                    bottom: `${100 - at(timeToMinutes(r.end))}%`,
                  }}
                />
              ))}
            </span>
          ) : (
            <span
              key={day}
              className="grid place-items-center rounded-xl bg-[#f3efe6] bg-[repeating-linear-gradient(-45deg,transparent_0_8px,rgb(221_213_196/0.55)_8px_10px)]"
            >
              <span className="rounded-md bg-surface/90 px-0.5 text-[0.6875rem] text-muted-foreground sm:px-2 sm:py-0.5 sm:text-[0.8125rem]">
                {t.closed}
              </span>
            </span>
          ),
        )}
      </div>
    </>
  );
}
