"use client";

import { addDays, planningWeeks, type HoursRange, type PlanningDay } from "@menao/core";
import { ChevronUp, Plus } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { Thumb } from "@/components/pro/live/live-kit";
import { DayWeather } from "@/components/pro/live/weather-line";
import { fr } from "@/i18n/fr";
import type { AgendaAbsence, AgendaItem } from "@/lib/artisan/agenda";
import { formatDayMonth, formatWeekdayDayMonth } from "@/lib/format";
import { ItemCard, addLabel, freeText, itemLabel, type NextUp } from "./item-card";
import { AGENDA_WORK, cardStyle, titleOf, type AgendaChantierLook } from "./look";

const t = fr.pro.agenda;
const tb = t.board;

export type DayRowProps = {
  today: string;
  looks?: Record<string, AgendaChantierLook>;
  /** « Camille Martin · Nice ». */
  detailOf: (item: AgendaItem) => string | null;
  nextId: string | null;
  next: NextUp | null;
  canEdit: boolean;
  onOpen: (item: AgendaItem) => void;
  onAdd: (date: string) => void;
};

/** « 11 – 17 janvier », « 28 décembre – 3 janvier ». */
export function periodText(first: string, last: string): string {
  return first.slice(0, 7) === last.slice(0, 7)
    ? `${Number(first.slice(8, 10))} – ${formatDayMonth(last)}`
    : `${formatDayMonth(first)} – ${formatDayMonth(last)}`;
}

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
  detailOf,
  nextId,
  next,
  canEdit,
  onOpen,
  onAdd,
}: DayRowProps & { day: PlanningDay<AgendaItem, AgendaAbsence> }) {
  const isToday = day.date === today;
  const weekday = t.weekdaysShort[(new Date(`${day.date}T12:00:00Z`).getUTCDay() + 6) % 7];
  const free = day.free ? freeText(day.free) : null;
  return (
    <li
      aria-label={formatWeekdayDayMonth(day.date)}
      className="grid grid-cols-[3rem_minmax(0,1fr)] gap-x-3 py-2.5"
    >
      <span
        aria-hidden="true"
        className={`flex flex-col items-center gap-0.5 pt-1 ${day.past ? "text-muted-foreground" : ""}`}
      >
        <span
          className={`text-[0.8125rem] leading-none font-semibold ${isToday ? "text-primary-strong" : "text-muted-foreground"}`}
        >
          {weekday}
        </span>
        <span
          className={`flex size-9 items-center justify-center rounded-full text-xl font-bold ${isToday ? "bg-primary text-white" : ""}`}
        >
          {Number(day.date.slice(8, 10))}
        </span>
        <DayWeather date={day.date} />
      </span>
      <div className="flex min-w-0 flex-col gap-2">
        {day.absence && (
          <p className="rounded-xl bg-background p-3.5 text-[0.9375rem] font-semibold text-muted-foreground">
            {absentText(day.absence, day.date, day.entries.length === 0)}
          </p>
        )}
        {day.entries.map((item) => {
          if (item.continued && item.workDay) {
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpen(item)}
                aria-label={itemLabel(item)}
                className="flex min-h-11 items-center gap-2 rounded-xl px-3.5 py-2 text-left text-[0.9375rem] focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:outline-none"
                style={cardStyle(item)}
              >
                <span className="min-w-0 flex-1 truncate font-semibold">{titleOf(item)}</span>
                <span
                  className="shrink-0 text-[0.8125rem] font-semibold"
                  style={{ color: AGENDA_WORK.fg }}
                >
                  {tb.workDayLong(item.workDay.index, item.workDay.count)}
                </span>
              </button>
            );
          }
          const look = item.chantierId ? looks?.[item.chantierId] : undefined;
          return (
            <ItemCard
              key={item.id}
              item={item}
              detail={detailOf(item)}
              thumb={
                item.kind === "chantier" && item.chantierId ? (
                  <Thumb
                    url={look?.photo}
                    trade={look?.trade}
                    seed={item.chantierId}
                    className="size-14 rounded-lg"
                  />
                ) : null
              }
              next={item.id === nextId ? next : null}
              onOpen={() => onOpen(item)}
            />
          );
        })}
        {canEdit && free ? (
          <button
            type="button"
            onClick={() => onAdd(day.date)}
            aria-label={`${addLabel(day.date)} · ${free}`}
            className="flex min-h-11 items-center justify-between gap-3 rounded-xl px-3.5 text-left text-[0.9375rem] font-medium text-muted-foreground hover:bg-background focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
          >
            <span>{free}</span>
            <Plus aria-hidden="true" className="size-5 shrink-0 text-primary-strong" />
          </button>
        ) : (
          free && (
            <p className="flex min-h-11 items-center px-3.5 text-[0.9375rem] font-medium text-muted-foreground">
              {free}
            </p>
          )
        )}
      </div>
    </li>
  );
}

/**
 * Planning sur téléphone et tablette (F-450, ADR 0612) : une seule liste qui défile, à partir du
 * jour demandé, semaine après semaine. La suite se lit toute seule en descendant.
 */
export function PlanningList({
  days,
  from,
  items,
  hours,
  absences,
  now,
  onMore,
  onEarlier,
  ...row
}: DayRowProps & {
  /** Jours lus, dans l'ordre, par semaines entières. */
  days: readonly string[];
  /** Premier jour montré. */
  from: string;
  items: readonly AgendaItem[];
  hours: readonly HoursRange[];
  absences: readonly AgendaAbsence[];
  now: Date;
  /** Lire les semaines suivantes ; null : fin de la liste. */
  onMore: (() => void) | null;
  /** Montrer les jours d'avant ; null : rien de plus à montrer. */
  onEarlier: (() => void) | null;
}) {
  const weeks = useMemo(
    () => planningWeeks({ days: days.filter((d) => d >= from), items, hours, absences, now }),
    [days, from, items, hours, absences, now],
  );
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = end.current;
    if (!el || !onMore) return;
    const seen = new IntersectionObserver((entries) => entries[0]?.isIntersecting && onMore(), {
      rootMargin: "600px",
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, [onMore, days.length]);

  return (
    <div className="flex flex-col">
      {onEarlier && (
        <button
          type="button"
          onClick={onEarlier}
          className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-pill px-2 text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
        >
          <ChevronUp aria-hidden="true" className="size-4" />
          {tb.earlier}
        </button>
      )}
      {weeks.map((week) => (
        <section key={week.monday} aria-labelledby={`semaine-${week.monday}`} className="pb-3">
          <h2
            id={`semaine-${week.monday}`}
            className="border-b border-border pt-3 pb-2 text-[1.0625rem] first-letter:uppercase"
          >
            {week.when === "autre"
              ? periodText(week.monday, addDays(week.monday, 6))
              : tb.weeks[week.when]}
          </h2>
          {week.empty ? (
            <div className="flex min-h-14 items-center justify-between gap-3 text-[0.9375rem] text-muted-foreground">
              {week.days.length > 0 && week.last >= row.today ? tb.weekFree : tb.weekEmpty}
              {row.canEdit && week.days[0] && !week.days[0].past && (
                <button
                  type="button"
                  onClick={() => row.onAdd(week.days[0]?.date ?? from)}
                  aria-label={addLabel(week.days[0].date)}
                  className="flex size-11 shrink-0 items-center justify-center rounded-full text-primary-strong hover:bg-background focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                >
                  <Plus aria-hidden="true" className="size-5" />
                </button>
              )}
            </div>
          ) : (
            <ol className="flex flex-col divide-y divide-border/60">
              {week.days.map((day) => (
                <DayRow key={day.date} day={day} {...row} />
              ))}
            </ol>
          )}
        </section>
      ))}
      <div ref={end} aria-hidden="true" className="h-px" />
    </div>
  );
}
