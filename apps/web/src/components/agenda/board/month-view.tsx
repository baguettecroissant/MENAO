"use client";

import { absenceOn, parisDateTime, weekdayOf } from "@menao/core";
import { Palmtree } from "lucide-react";
import { fr } from "@/i18n/fr";
import type { AgendaAbsence, AgendaItem } from "@/lib/artisan/agenda";
import { formatDayInline, formatTime } from "@/lib/format";
import { LOOKS, lookOf, titleOf } from "./look";

const tb = fr.pro.agenda.board;
const MAX_PER_DAY = 3;

/**
 * Mois de l'agenda (F-201) : chaque jour avec ses premiers éléments (étiquette orange pleine pour
 * un jour de chantier, point de couleur franche sinon, F-333), absences rayées, jours libres
 * repérés en vert. Un clic sur un jour ouvre la vue Jour.
 */
export function MonthView({
  weeks,
  month,
  today,
  items,
  absences,
  freeDays,
  selectedDate,
  onOpenDay,
  onSelect,
  weekdayLabels,
}: {
  weeks: readonly (readonly string[])[];
  /** AAAA-MM du mois affiché. */
  month: string;
  today: string;
  items: readonly AgendaItem[];
  absences: readonly AgendaAbsence[];
  freeDays: ReadonlySet<string>;
  selectedDate: string;
  onOpenDay: (date: string) => void;
  onSelect: (item: AgendaItem) => void;
  weekdayLabels: readonly string[];
}) {
  const byDay = new Map<string, AgendaItem[]>();
  for (const item of items) {
    const date = parisDateTime(new Date(item.start)).date;
    byDay.set(date, [...(byDay.get(date) ?? []), item]);
  }
  return (
    <div className="overflow-hidden rounded-card border border-border bg-surface">
      <div className="grid grid-cols-7 border-b border-border">
        {weekdayLabels.map((d) => (
          <div
            key={d}
            className="border-r border-border px-2.5 py-2.5 text-xs font-bold tracking-wide text-muted-foreground uppercase last:border-r-0"
          >
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {weeks.flat().map((date) => {
          const inMonth = date.startsWith(month);
          const list = byDay.get(date) ?? [];
          const absence = absenceOn(absences, date);
          const isToday = date === today;
          const weekend = weekdayOf(date) >= 6;
          return (
            <div
              key={date}
              className={`flex min-h-28 flex-col gap-1 border-r border-b border-border p-1.5 last:border-r-0 sm:min-h-32 sm:p-2 [&:nth-child(7n)]:border-r-0 ${
                inMonth ? (weekend ? "bg-background/50" : "bg-surface") : "bg-background/70"
              } ${date === selectedDate ? "ring-2 ring-foreground ring-inset" : ""}`}
              style={
                absence
                  ? {
                      backgroundImage:
                        "repeating-linear-gradient(135deg, var(--color-warning-soft) 0 7px, transparent 7px 14px)",
                    }
                  : undefined
              }
            >
              <button
                type="button"
                onClick={() => onOpenDay(date)}
                aria-label={formatDayInline(date)}
                className={`inline-flex size-7 items-center justify-center self-start rounded-full text-[0.8125rem] font-bold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
                  isToday
                    ? "bg-danger text-white hover:bg-danger"
                    : inMonth
                      ? ""
                      : "text-subtle-foreground"
                }`}
              >
                {Number(date.slice(8, 10))}
              </button>
              {absence && (
                <span className="flex items-center gap-1 truncate text-[0.6875rem] font-bold text-warning">
                  <Palmtree aria-hidden="true" className="size-3 shrink-0" />
                  {absence.label || fr.pro.agenda.kinds.absence}
                </span>
              )}
              {!absence && inMonth && freeDays.has(date) && (
                <span className="self-start rounded-[0.3125rem] bg-success-soft px-1.5 py-px text-[0.6875rem] font-bold text-success">
                  {tb.freeDay}
                </span>
              )}
              {list.slice(0, MAX_PER_DAY).map((item) =>
                item.kind === "chantier" ? (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelect(item)}
                    className="truncate rounded-[0.3125rem] px-1.5 py-0.5 text-left text-[0.6875rem] font-bold focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-1 focus-visible:outline-none"
                    style={LOOKS.chantier.block}
                  >
                    {titleOf(item)}
                  </button>
                ) : (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelect(item)}
                    className={`flex min-w-0 items-center gap-1.5 rounded-[0.3125rem] px-1 text-left text-[0.6875rem] text-label hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
                      item.kind === "propose"
                        ? "border border-dashed border-primary text-primary-strong"
                        : ""
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 rounded-full"
                      style={lookOf(item).dot}
                    />
                    <span className="truncate">
                      <span className="tabular-nums">{formatTime(item.start)}</span> {titleOf(item)}
                    </span>
                  </button>
                ),
              )}
              {list.length > MAX_PER_DAY && (
                <button
                  type="button"
                  onClick={() => onOpenDay(date)}
                  className="self-start px-1 text-[0.6875rem] font-bold text-muted-foreground hover:underline"
                >
                  {tb.more(list.length - MAX_PER_DAY)}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
