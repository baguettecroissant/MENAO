"use client";

import {
  absenceOn,
  canPickDay,
  daysBetweenIncluded,
  monthWeeks,
  parisDateTime,
  planningWeeks,
  togglePickedDay,
  type HoursRange,
} from "@menao/core";
import { CalendarOff } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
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

const dayLabel = (date: string, n: number, absence: AgendaAbsence | null) =>
  [t.dayLabel(formatWeekdayDayMonth(date), n), absence && absentText(absence)]
    .filter(Boolean)
    .join(", ");
const absentText = (a: AgendaAbsence) => [tb.absent, a.label].filter(Boolean).join(" · ");

/** Jours choisis pour les bloquer ou les libérer (F-469) ; null : on consulte. */
export type Picking = {
  picked: readonly string[] | null;
  /** Null : agenda en lecture. */
  onPick: ((days: string[]) => void) | null;
};

/**
 * Mois sur ordinateur (F-450) : une case par jour, qui ouvre la semaine de ce jour. Glisser sur
 * plusieurs jours les choisit, pour s'y rendre indisponible (F-469).
 */
export function MonthGrid({
  date,
  today,
  items,
  absences,
  hrefFor,
  picked,
  onPick,
}: Picking & {
  date: string;
  today: string;
  items: readonly AgendaItem[];
  absences: readonly AgendaAbsence[];
  hrefFor: (date: string) => string;
}) {
  const month = date.slice(0, 7);
  const days = byDay(items);
  const weeks = monthWeeks(date);
  // Glisser à la souris : jour de départ, jours déjà choisis avant ce geste.
  const drag = useRef<{ from: string; before: readonly string[]; moved: boolean } | null>(null);
  useEffect(() => {
    // Après le clic qui suit éventuellement le relâchement.
    const end = () => window.setTimeout(() => (drag.current = null), 0);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    return () => {
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
  }, []);
  function enter(d: string) {
    const from = drag.current;
    if (!from || !onPick || (d === from.from && !from.moved)) return;
    from.moved = true;
    const range = daysBetweenIncluded(from.from, d).filter((x) => canPickDay(x, today));
    onPick([...new Set([...from.before, ...range])].sort());
  }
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
          const on = picked?.includes(d) ?? false;
          const pickable = onPick !== null && canPickDay(d, today);
          const className = `flex min-w-0 flex-col gap-1 border-border p-1.5 text-left select-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none focus-visible:ring-inset ${i % 7 > 0 ? "border-l" : ""} ${i >= 7 ? "border-t" : ""} ${other ? "opacity-45" : ""} ${on ? "bg-primary-softer ring-2 ring-primary ring-inset" : absence ? "bg-background" : "hover:bg-background"}`;
          const gesture = {
            onPointerDown: (e: PointerEvent) => {
              if (pickable && e.button === 0 && e.pointerType === "mouse")
                drag.current = { from: d, before: picked ?? [], moved: false };
            },
            onPointerEnter: () => enter(d),
          };
          const content = (
            <>
              <span
                className={`flex size-7 items-center justify-center rounded-full text-sm font-bold ${d === today ? "bg-primary text-white" : ""}`}
              >
                {Number(d.slice(8, 10))}
              </span>
              {absence && (
                <span className="truncate rounded-md bg-border/60 px-1.5 py-0.5 text-[0.8125rem] font-medium text-muted-foreground">
                  {absentText(absence)}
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
            </>
          );
          return picked && onPick ? (
            <button
              key={d}
              type="button"
              disabled={!pickable}
              aria-pressed={on}
              aria-label={tb.daysOff.pick(dayLabel(d, list.length, absence))}
              onClick={() => {
                if (!drag.current?.moved) onPick(togglePickedDay(picked, d));
              }}
              {...gesture}
              className={`${className} disabled:cursor-not-allowed disabled:opacity-45`}
            >
              {content}
            </button>
          ) : (
            <NavLink
              key={d}
              href={hrefFor(d)}
              scroll={false}
              draggable={false}
              aria-label={dayLabel(d, list.length, absence)}
              aria-current={d === today ? "date" : undefined}
              onClick={(e) => {
                if (drag.current?.moved) e.preventDefault();
              }}
              {...gesture}
              className={className}
            >
              {content}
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
  picked,
  onPick,
  onFree,
  bar,
  ...row
}: DayRowProps &
  Picking & {
    date: string;
    items: readonly AgendaItem[];
    hours: readonly HoursRange[];
    absences: readonly AgendaAbsence[];
    now: Date;
    onFree: (days: string[]) => void;
    /** Choix des jours en cours : remplace le jour touché. */
    bar: ReactNode;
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
            const absence = absenceOn(absences, d);
            const on = picked ? picked.includes(d) : d === selected;
            const pickable = canPickDay(d, row.today);
            const dots = [...new Set(list.map((i) => colorOf(i).dot))].slice(0, 3);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                aria-label={
                  picked
                    ? tb.daysOff.pick(dayLabel(d, list.length, absence))
                    : dayLabel(d, list.length, absence)
                }
                disabled={picked !== null && !pickable}
                onClick={() =>
                  picked && onPick ? onPick(togglePickedDay(picked, d)) : setPick({ month, day: d })
                }
                className={`mx-auto flex h-12 w-full max-w-14 flex-col items-center justify-center gap-1 rounded-xl text-base font-semibold focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none disabled:opacity-35 ${
                  on ? "" : absence ? "bg-border/60 line-through" : ""
                } ${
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
      {picked ? (
        bar
      ) : (
        <section aria-live="polite">
          <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border pb-2">
            <h2 className="text-[1.0625rem]">{formatWeekdayDayMonth(selected)}</h2>
            {onPick && canPickDay(selected, row.today) && (
              <button
                type="button"
                onClick={() =>
                  absenceOn(absences, selected) ? onFree([selected]) : onPick([selected])
                }
                className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-border bg-surface px-4 text-[0.9375rem] font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              >
                <CalendarOff aria-hidden="true" className="size-4.5" />
                {absenceOn(absences, selected) ? tb.daysOff.free : tb.daysOff.startDay}
              </button>
            )}
          </div>
          {day ? (
            <ol>
              <DayRow day={day} {...row} />
            </ol>
          ) : (
            <p className="py-4 text-[0.9375rem] text-muted-foreground">{t.emptyDay}</p>
          )}
        </section>
      )}
    </div>
  );
}
