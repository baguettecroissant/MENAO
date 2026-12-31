"use client";

import {
  absenceOn,
  chantierSpans,
  dayFree,
  parisDateTime,
  quietDays,
  type HoursRange,
} from "@menao/core";
import { Plus } from "lucide-react";
import { useState } from "react";
import { Thumb } from "@/components/pro/live/live-kit";
import { DayWeather } from "@/components/pro/live/weather-line";
import { fr } from "@/i18n/fr";
import type { AgendaAbsence, AgendaItem } from "@/lib/artisan/agenda";
import { formatWeekdayDayMonth } from "@/lib/format";
import { ItemCard, addLabel, freeText, itemLabel, type NextUp } from "./item-card";
import { colorOf, type AgendaChantierLook } from "./look";

const t = fr.pro.agenda;
const tb = t.board;

/**
 * Planning sur ordinateur (F-450, ADR 0612) : une colonne par jour, sans grille d'heures. Un
 * chantier de plusieurs jours est une seule bande au-dessus des jours ; dessous, les rendez-vous
 * dans l'ordre, puis ce qui reste libre, à toucher pour ajouter. Une carte se glisse d'un jour à
 * l'autre, à la même heure.
 */
export function WeekColumns({
  days,
  today,
  now,
  items,
  hours,
  absences,
  looks,
  detailOf,
  nextId,
  next,
  canEdit,
  onOpen,
  onAdd,
  canMove,
  onMoveDay,
}: {
  days: readonly string[];
  today: string;
  now: Date;
  items: readonly AgendaItem[];
  hours: readonly HoursRange[];
  absences: readonly AgendaAbsence[];
  looks?: Record<string, AgendaChantierLook>;
  /** « Camille Martin · Nice ». */
  detailOf: (item: AgendaItem) => string | null;
  /** Prochain rendez-vous du jour, avec son départ et son itinéraire. */
  nextId: string | null;
  next: NextUp | null;
  canEdit: boolean;
  onOpen: (item: AgendaItem) => void;
  onAdd: (date: string) => void;
  /** Visite dont le devis est parti ou déjà passée : elle ne se glisse pas (F-491). */
  canMove: (item: AgendaItem) => boolean;
  onMoveDay: (item: AgendaItem, date: string) => void;
}) {
  const [dragged, setDragged] = useState<AgendaItem | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const quiet = quietDays({ days, items, hours });
  const dayOf = (i: AgendaItem) => parisDateTime(new Date(i.start)).date;
  // Bandes : les chantiers de plusieurs jours ; un seul jour cette semaine reste une bande courte.
  const spans = chantierSpans(items, days).filter((s) => s.days > 1);
  const banded = new Set(
    items
      .filter((i) => i.kind === "chantier" && spans.some((s) => s.chantierId === i.chantierId))
      .map((i) => i.id),
  );
  // Rangées de bandes : chacune se pose sur la première rangée libre de ses jours.
  const rows: { from: number; to: number }[][] = [];
  const placed = spans.map((span) => {
    let row = rows.findIndex((r) => r.every((s) => s.to < span.from || s.from > span.to));
    if (row < 0) row = rows.push([]) - 1;
    rows[row]?.push(span);
    return { span, row };
  });
  const columns = days.map((d) => (quiet.has(d) ? "minmax(0,0.4fr)" : "minmax(0,1fr)")).join(" ");
  const dragProps = (item: AgendaItem) =>
    canEdit && canMove(item) && !item.seriesId
      ? {
          onDragStart: (event: { dataTransfer: DataTransfer }) => {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", item.id);
            setDragged(item);
          },
          onDragEnd: () => {
            setDragged(null);
            setOver(null);
          },
        }
      : {};
  const bandsAt = 2;
  const lastRow = bandsAt + rows.length;

  return (
    <div
      className="grid min-h-[calc(100dvh-15rem)] overflow-hidden rounded-card border border-border bg-surface"
      style={{
        gridTemplateColumns: columns,
        gridTemplateRows: `auto ${rows.length > 0 ? `repeat(${rows.length}, auto) ` : ""}1fr`,
      }}
    >
      {days.map((date, i) => {
        const isToday = date === today;
        const list = items
          .filter((item) => dayOf(item) === date && !banded.has(item.id))
          .sort((a, b) => a.start.localeCompare(b.start));
        const absence = absenceOn(absences, date);
        const free = dayFree({ date, hours, absences, items, now });
        const target = dragged && over === date && dayOf(dragged) !== date;
        const drop = dragged
          ? {
              onDragOver: (event: { preventDefault: () => void }) => {
                event.preventDefault();
                if (over !== date) setOver(date);
              },
              onDrop: (event: { preventDefault: () => void }) => {
                event.preventDefault();
                if (dayOf(dragged) !== date) onMoveDay(dragged, date);
                setDragged(null);
                setOver(null);
              },
            }
          : {};
        return (
          <section
            key={date}
            aria-label={formatWeekdayDayMonth(date)}
            {...drop}
            className={`row-span-full grid grid-rows-subgrid border-border ${i > 0 ? "border-l" : ""} ${
              target ? "bg-primary-soft" : isToday ? "bg-primary-soft/35" : ""
            }`}
            style={{ gridColumn: i + 1 }}
          >
            <h3
              aria-current={isToday ? "date" : undefined}
              className={`flex flex-col items-center gap-0.5 pt-3.5 pb-3 font-sans ${date < today || quiet.has(date) ? "text-muted-foreground" : ""}`}
            >
              <span className="text-[0.8125rem] font-semibold text-muted-foreground">
                {t.weekdaysShort[i]}
              </span>
              <span
                className={`flex size-9 items-center justify-center rounded-full text-xl font-bold ${isToday ? "bg-primary text-white" : ""}`}
              >
                {Number(date.slice(8, 10))}
              </span>
              <DayWeather date={date} />
            </h3>
            <div
              className="flex min-w-0 flex-col gap-1.5 px-1.5 pb-1.5"
              style={{ gridRow: lastRow }}
            >
              {absence && (
                <p className="rounded-xl bg-background p-2.5 text-sm font-semibold text-muted-foreground">
                  {[tb.absent, absence.label].filter(Boolean).join(" · ")}
                </p>
              )}
              {list.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  compact
                  detail={detailOf(item)}
                  next={item.id === nextId ? next : null}
                  onOpen={() => onOpen(item)}
                  {...dragProps(item)}
                />
              ))}
              {canEdit && date >= today ? (
                <button
                  type="button"
                  onClick={() => onAdd(date)}
                  aria-label={[addLabel(date), free ? freeText(free) : ""]
                    .filter(Boolean)
                    .join(" · ")}
                  className="group flex min-h-16 flex-1 flex-col items-center gap-1.5 rounded-xl px-1 pt-3 text-center text-[0.8125rem] leading-snug font-medium text-muted-foreground hover:bg-background focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none focus-visible:ring-inset"
                >
                  {free && !quiet.has(date) && <span>{freeText(free)}</span>}
                  <span className="flex size-8 items-center justify-center rounded-full bg-primary text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                    <Plus aria-hidden="true" className="size-4" />
                  </span>
                </button>
              ) : (
                free && (
                  <p className="pt-3 text-center text-[0.8125rem] font-medium text-muted-foreground">
                    {freeText(free)}
                  </p>
                )
              )}
            </div>
          </section>
        );
      })}

      {placed.map(({ span, row }) => {
        const own = items.filter(
          (i) => i.kind === "chantier" && i.chantierId === span.chantierId && banded.has(i.id),
        );
        const first = own.find((i) => dayOf(i) === days[span.from]);
        if (!first) return null;
        const look = looks?.[span.chantierId];
        const wide = span.to > span.from;
        const detail = detailOf(first);
        return (
          <div
            key={`${span.chantierId}-${span.from}`}
            className="relative mx-1.5 mb-1.5 flex min-w-0 items-center gap-2.5 overflow-hidden rounded-xl p-2"
            style={{
              gridColumn: `${span.from + 1} / ${span.to + 2}`,
              gridRow: bandsAt + row,
              backgroundColor: colorOf(first).bg,
            }}
          >
            <Thumb
              url={look?.photo}
              trade={look?.trade}
              seed={span.chantierId}
              className={`size-9 rounded-lg ${wide ? "" : "max-3xl:hidden"}`}
            />
            <span className="flex min-w-0 flex-col">
              <span
                className="truncate text-[0.8125rem] leading-tight font-semibold"
                style={{ color: colorOf(first).fg }}
              >
                {t.kinds.chantier}
                {first.workDay && ` · ${tb.workDays(first.workDay, span.to - span.from + 1)}`}
              </span>
              <span className="truncate text-sm leading-snug font-semibold">{span.title}</span>
              {wide && detail && (
                <span className="truncate text-[0.8125rem] leading-snug text-muted-foreground">
                  {detail}
                </span>
              )}
            </span>
            {/* Chaque jour de la bande s'ouvre et se déplace à part. */}
            <span
              className="absolute inset-0 grid"
              style={{
                gridTemplateColumns: columns
                  .split(" ")
                  .slice(span.from, span.to + 1)
                  .join(" "),
              }}
            >
              {days.slice(span.from, span.to + 1).map((d) => {
                const item = own.find((i) => dayOf(i) === d);
                return item ? (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onOpen(item)}
                    aria-label={`${itemLabel(item)} · ${formatWeekdayDayMonth(d)}`}
                    draggable={Boolean(dragProps(item).onDragStart)}
                    {...dragProps(item)}
                    className="rounded-lg hover:bg-white/35 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none focus-visible:ring-inset"
                  />
                ) : (
                  <span key={d} />
                );
              })}
            </span>
          </div>
        );
      })}
    </div>
  );
}
