"use client";

import { parisDateTime } from "@menao/core";
import { ChevronRight, MapPin } from "lucide-react";
import { fr } from "@/i18n/fr";
import type { AgendaItem } from "@/lib/artisan/agenda";
import { formatDayLong, formatTime } from "@/lib/format";
import { ConfirmationMark } from "./legend";
import { kindLabel, lookOf, placeOf, titleOf } from "./look";

const tb = fr.pro.agenda.board;

/** Liste de l'agenda (F-201) : 30 jours, jour par jour, comme une liste de l'iPhone. */
export function ListView({
  days,
  today,
  items,
  onSelect,
}: {
  days: readonly string[];
  today: string;
  items: readonly AgendaItem[];
  onSelect: (item: AgendaItem) => void;
}) {
  const groups = days
    .map((date) => ({
      date,
      list: items.filter((i) => parisDateTime(new Date(i.start)).date === date),
    }))
    .filter((g) => g.list.length > 0);
  if (groups.length === 0) {
    return (
      <p className="rounded-card border border-border bg-surface p-6 text-sm text-muted-foreground">
        {tb.listEmpty}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      {groups.map(({ date, list }) => (
        <section key={date} className="flex flex-col gap-2">
          <h3
            className={`font-sans text-sm font-bold ${date === today ? "text-danger" : "text-label"}`}
          >
            {formatDayLong(date)}
            {date === today ? ` · ${tb.today}` : ""}
          </h3>
          <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-card border border-border bg-surface">
            {list.map((item) => {
              const look = lookOf(item);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(item)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-background focus-visible:bg-background focus-visible:outline-none"
                  >
                    <span className="w-14 shrink-0 font-display font-bold tabular-nums">
                      {formatTime(item.start)}
                    </span>
                    <span
                      aria-hidden="true"
                      className="flex size-8 shrink-0 items-center justify-center rounded-lg"
                      style={look.block}
                    >
                      <look.icon className="size-4" />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate font-semibold">
                        {titleOf(item)}
                        {item.workDay
                          ? ` · ${tb.workDay(item.workDay.index, item.workDay.count)}`
                          : ""}
                      </span>
                      <span className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
                        {item.confirmation && (
                          <ConfirmationMark value={item.confirmation} withText className="mr-1" />
                        )}
                        {kindLabel(item)}
                        {placeOf(item) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
                            <span className="truncate">{placeOf(item)}</span>
                          </>
                        )}
                      </span>
                    </span>
                    <ChevronRight
                      aria-hidden="true"
                      className="size-5 shrink-0 text-muted-foreground"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
