"use client";

import type { DayFree, Route as TravelRoute } from "@menao/core";
import { Headset, Navigation } from "lucide-react";
import type { DragEvent, ReactNode } from "react";
import { fr } from "@/i18n/fr";
import type { AgendaItem } from "@/lib/artisan/agenda";
import { formatClock, formatTime, formatWeekdayDayMonth } from "@/lib/format";
import { ConfirmationMark } from "./confirmation-mark";
import { cardStyle, colorOf, kindLabel, titleOf } from "./look";

const t = fr.pro.agenda;
const tb = t.board;

export const endOf = (item: AgendaItem) =>
  new Date(new Date(item.start).getTime() + item.durationMinutes * 60_000).toISOString();

/** « Visite · 14h00 – 15h30 · Terrasse bois », pour le lecteur d'écran. */
export const itemLabel = (item: AgendaItem) =>
  `${kindLabel(item)} · ${formatTime(item.start)} – ${formatTime(endOf(item))} · ${titleOf(item)}${
    item.workDay ? ` · ${tb.workDayLong(item.workDay.index, item.workDay.count)}` : ""
  }`;

/** « Journée libre », « Matin libre », « Libre 14h30 – 17h30 ». */
export const freeText = (free: DayFree) =>
  free.kind === "plages"
    ? tb.free.ranges(
        free.ranges.map((r) => `${formatClock(r.start)}\u00a0–\u00a0${formatClock(r.end)}`),
      )
    : tb.free[free.kind];

/** « Ajouter le mardi 29 décembre ». */
export const addLabel = (date: string) => tb.addOn(formatWeekdayDayMonth(date).toLowerCase());

/** Adresse de l'itinéraire vers un lieu (Google Maps). */
export const routeHref = (where: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(where)}`;

/** Départ conseillé et itinéraire du prochain rendez-vous du jour. */
export type NextUp = { travel: TravelRoute | null; where: string | null };

/**
 * Carte d'un rendez-vous (F-450) : heure et type en couleur, titre, lieu. La même dans la colonne
 * d'un jour (`compact`) et dans la liste du téléphone. Le prochain rendez-vous du jour porte en
 * plus l'heure de départ et l'itinéraire.
 */
export function ItemCard({
  item,
  detail = null,
  compact = false,
  thumb = null,
  next = null,
  onOpen,
  onDragStart,
  onDragEnd,
}: {
  item: AgendaItem;
  /** Client, ville et, dans une équipe, la personne : « Camille Martin · Nice ». */
  detail?: string | null;
  compact?: boolean;
  /** Photo du chantier, à droite. */
  thumb?: ReactNode;
  next?: NextUp | null;
  onOpen: () => void;
  onDragStart?: (event: DragEvent) => void;
  onDragEnd?: () => void;
}) {
  const c = colorOf(item);
  return (
    <div
      className={`relative flex flex-col rounded-xl transition-shadow hover:shadow-raised ${compact ? "p-2.5" : "p-3.5"} ${onDragStart ? "cursor-grab active:cursor-grabbing" : ""}`}
      style={cardStyle(item)}
      draggable={Boolean(onDragStart)}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={itemLabel(item)}
        className="absolute inset-0 rounded-xl focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:outline-none"
      />
      <span className="flex items-start gap-3">
        <span className={`flex min-w-0 flex-1 flex-col ${compact ? "gap-0.5" : "gap-1"}`}>
          <span className="flex items-center gap-1.5 text-[0.8125rem] leading-tight font-semibold">
            <span className={`min-w-0 ${compact ? "truncate" : ""}`} style={{ color: c.fg }}>
              <b className="font-bold">
                {formatTime(item.start)}
                {!compact && ` – ${formatTime(endOf(item))}`}
              </b>{" "}
              · {kindLabel(item)}
              {!compact &&
                item.workDay &&
                item.workDay.count > 1 &&
                `, ${tb.workDayLong(item.workDay.index, item.workDay.count)}`}
            </span>
            {item.confirmation && (
              <ConfirmationMark value={item.confirmation} className="ml-auto" />
            )}
          </span>
          <span
            className={`line-clamp-2 leading-snug font-semibold break-words text-foreground ${compact ? "text-sm" : "text-base"}`}
          >
            {titleOf(item)}
          </span>
          {detail && (
            <span className="truncate text-[0.8125rem] leading-snug text-muted-foreground">
              {detail}
            </span>
          )}
          {item.secretary && (
            <span className="flex items-center gap-1 text-[0.8125rem] leading-snug text-muted-foreground">
              <Headset aria-hidden="true" className="size-3.5 shrink-0" />
              {tb.byManon}
            </span>
          )}
        </span>
        {thumb}
      </span>
      {next && (next.travel || next.where) && (
        <span
          className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t ${compact ? "mt-2 pt-2 text-[0.8125rem]" : "mt-3 pt-3 text-[0.9375rem]"}`}
          style={{ borderColor: c.edge }}
        >
          {next.travel && (
            <span className="min-w-0 flex-1 font-semibold text-foreground">
              {tb.travel.leave(formatTime(next.travel.departAt), next.travel.minutes)}
            </span>
          )}
          {next.where && (
            <a
              href={routeHref(next.where)}
              target="_blank"
              rel="noreferrer"
              className={`relative inline-flex items-center gap-1.5 rounded-pill bg-primary font-semibold text-white hover:bg-primary-strong focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none ${compact ? "h-8 px-3" : "h-10 px-4 text-sm"}`}
            >
              <Navigation aria-hidden="true" className="size-4" />
              {tb.panel.route}
            </a>
          )}
        </span>
      )}
    </div>
  );
}
