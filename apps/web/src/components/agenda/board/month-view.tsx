"use client";

import { absenceOn, monthWeeks, parisDateTime, planningWeeks, type HoursRange } from "@menao/core";
import { useState } from "react";
import { fr } from "@/i18n/fr";
import type { AgendaAbsence, AgendaItem } from "@/lib/artisan/agenda";
import { formatTime, formatWeekdayDayMonth } from "@/lib/format";
import { cardStyle, colorOf, titleOf } from "./look";
import { NavLink } from "./nav";
import { DayRow, type DayRowProps } from "./planning-list";

const t = fr.pro.agenda;
const tb = t.board;
const SHOWN = 3;

const byDay = (items: readonly AgendaItem[]) => {
  const map = new Map<string, AgendaItem[]>();
  for (const item of [...items].sort((a, b) => a.start.localeCompare(b.start))) {
    const { date } = parisDateTime(new Date(item.start));
    map.set(date, [...(map.get(date) ?? []), item]);
  }
  return map;
};

const dayLabel = (date: string, n: number) => t.dayLabel(formatWeekdayDayMonth(date), n);

/** Mois sur ordinateur (F-450) : une case par jour, qui ouvre la semaine de ce jour. */
export function MonthGrid({
  date,
  today,
  items,
  absences,
  hrefFor,
}: {
  date: string;
  today: string;
  items: readonly AgendaItem[];
  absences: readonly AgendaAbsence[];
  hrefFor: (date: string) => string;
}) {
  const month = date.slice(0, 7);
  const days = byDay(items);
  const weeks = monthWeeks(date);
  return (
    <div className="overflow-hidden rounded-card border border-border bg-surface">
      <div aria-hidden="true" className="grid grid-cols-7 border-b border-border">
        {t.weekdaysShort.map((d) => (
          <span
            key={d}
            className="py-2.5 text-center text-[0.8125rem] font-semibold text-muted-foreground"
          >
            {d}
          </span>
        ))}
      </div>
      <div
        className="grid min-h-[calc(100dvh-18rem)] grid-cols-7"
        style={{ gridTemplateRows: `repeat(${weeks.length}, minmax(7rem, 1fr))` }}
      >
        {weeks.flat().map((d, i) => {
          const list = days.get(d) ?? [];
          const absence = absenceOn(absences, d);
          const other = !d.startsWith(month);
          return (
            <NavLink
              key={d}
              href={hrefFor(d)}
              scroll={false}
              aria-label={dayLabel(d, list.length)}
              aria-current={d === today ? "date" : undefined}
              className={`flex min-w-0 flex-col gap-1 border-border p-1.5 hover:bg-background focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none focus-visible:ring-inset ${i % 7 > 0 ? "border-l" : ""} ${i >= 7 ? "border-t" : ""} ${other ? "opacity-45" : ""}`}
            >
              <span
                className={`flex size-7 items-center justify-center rounded-full text-sm font-bold ${d === today ? "bg-primary text-white" : ""}`}
              >
                {Number(d.slice(8, 10))}
              </span>
              {absence && (
                <span className="truncate rounded-md bg-background px-1.5 py-0.5 text-[0.8125rem] font-medium text-muted-foreground">
                  {tb.absent}
                </span>
              )}
              {list.slice(0, SHOWN).map((item) => (
                <span
                  key={item.id}
                  className="truncate rounded-md px-1.5 py-0.5 text-[0.8125rem] leading-snug font-medium"
                  style={cardStyle(item)}
                >
                  {item.kind !== "chantier" && (
                    <b style={{ color: colorOf(item).fg }}>{formatTime(item.start)} </b>
                  )}
                  {titleOf(item)}
                </span>
              ))}
              {list.length > SHOWN && (
                <span className="px-1.5 text-[0.8125rem] font-medium text-muted-foreground">
                  {tb.more(list.length - SHOWN)}
                </span>
              )}
            </NavLink>
          );
        })}
      </div>
    </div>
  );
}

/** Mois sur téléphone et tablette (F-450) : un petit calendrier à points, puis le jour touché. */
export function MonthPicker({
  date,
  items,
  hours,
  absences,
  now,
  ...row
}: DayRowProps & {
  date: string;
  items: readonly AgendaItem[];
  hours: readonly HoursRange[];
  absences: readonly AgendaAbsence[];
  now: Date;
}) {
  const month = date.slice(0, 7);
  const [pick, setPick] = useState<{ month: string; day: string } | null>(null);
  const selected =
    pick?.month === month ? pick.day : row.today.startsWith(month) ? row.today : date;
  const days = byDay(items);
  const [week] = planningWeeks({ days: [selected], items, hours, absences, now });
  const day = week?.days[0];
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-7 gap-y-1 rounded-card border border-border bg-surface p-2">
        {t.weekdayInitials.map((d, i) => (
          <span
            key={`${d}-${i}`}
            aria-hidden="true"
            className="py-1 text-center text-[0.8125rem] font-semibold text-muted-foreground"
          >
            {d}
          </span>
        ))}
        {monthWeeks(date)
          .flat()
          .map((d) => {
            const list = days.get(d) ?? [];
            const on = d === selected;
            const dots = [...new Set(list.map((i) => colorOf(i).dot))].slice(0, 3);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                aria-label={dayLabel(d, list.length)}
                onClick={() => setPick({ month, day: d })}
                className={`mx-auto flex h-12 w-full max-w-14 flex-col items-center justify-center gap-1 rounded-xl text-base font-semibold focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                  on
                    ? "bg-primary text-white"
                    : d === row.today
                      ? "text-primary-strong"
                      : d.startsWith(month)
                        ? ""
                        : "text-subtle-foreground"
                }`}
              >
                <span className="leading-none">{Number(d.slice(8, 10))}</span>
                <span aria-hidden="true" className="flex h-1.5 gap-0.5">
                  {dots.map((c) => (
                    <span
                      key={c}
                      className="size-1.5 rounded-full"
                      style={{ backgroundColor: on ? "#ffffff" : c }}
                    />
                  ))}
                </span>
              </button>
            );
          })}
      </div>
      <section aria-live="polite">
        <h2 className="border-b border-border pb-2 text-[1.0625rem]">
          {formatWeekdayDayMonth(selected)}
        </h2>
        {day ? (
          <ol>
            <DayRow day={day} {...row} />
          </ol>
        ) : (
          <p className="py-4 text-[0.9375rem] text-muted-foreground">{t.emptyDay}</p>
        )}
      </section>
    </div>
  );
}
