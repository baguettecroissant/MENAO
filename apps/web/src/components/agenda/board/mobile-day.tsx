"use client";

import { dayHeadline, parisDateTime, type AgendaView } from "@menao/core";
import { ChevronLeft, ChevronRight, Settings2 } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { NavLink } from "./nav";
import type { ReactNode } from "react";
import { fr } from "@/i18n/fr";
import type { AgendaItem } from "@/lib/artisan/agenda";
import { formatDay, formatDayLong, formatWeekdayDayMonth } from "@/lib/format";
import { LOOKS, layerOf } from "./look";

const t = fr.pro.agenda;
const tb = t.board;
const WEEKDAYS = ["LUN", "MAR", "MER", "JEU", "VEN", "SAM", "DIM"];

const circle =
  "inline-flex size-10 items-center justify-center rounded-full border border-border bg-surface hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

/**
 * Vue Jour sur téléphone (F-204), sur le modèle demandé le 29/11 : une seule carte avec la semaine
 * et son résumé, les flèches, « Aujourd'hui », Jour / Mois / Liste, la bande des 7 jours (jour choisi
 * en pastille, un point par rendez-vous), le titre et le résumé du jour, puis sa grille horaire.
 */
export function MobileDay({
  week,
  selected,
  onSelect,
  today,
  items,
  weekSummary,
  daySummary,
  hrefFor,
  previousWeek,
  nextWeek,
  availabilityHref,
  children,
}: {
  week: readonly string[];
  selected: string;
  onSelect: (date: string) => void;
  today: string;
  items: readonly AgendaItem[];
  /** « 7 RDV · 1 h 15 de route ». */
  weekSummary: string;
  /** « 2 RDV · Chantier · 25 min de route · départ 07h50 ». */
  daySummary: string;
  hrefFor: (view: AgendaView, date: string) => string;
  previousWeek: string;
  nextWeek: string;
  /** Lien « Mes disponibilités » (roue), pour le patron et le chef. */
  availabilityHref: string | null;
  /** Grille horaire du jour choisi. */
  children: ReactNode;
}) {
  const first = week[0] ?? selected;
  const last = week[6] ?? selected;
  const range =
    first.slice(0, 7) === last.slice(0, 7)
      ? `${Number(first.slice(8, 10))} – ${formatDay(last)}`
      : `${formatDay(first).replace(/ \d{4}$/, "")} – ${formatDay(last)}`;
  return (
    <section className="flex flex-col gap-4 rounded-[1.375rem] border border-border bg-surface p-4 shadow-card">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-[1.5rem] leading-tight">{range}</h2>
        <p className="text-[0.875rem] text-muted-foreground">{weekSummary}</p>
      </div>

      <div className="flex items-center gap-2">
        <NavLink
          href={hrefFor("jour", previousWeek)}
          scroll={false}
          aria-label={t.previousWeek}
          className={circle}
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
        </NavLink>
        <NavLink
          href={hrefFor("jour", nextWeek)}
          scroll={false}
          aria-label={t.nextWeek}
          className={circle}
        >
          <ChevronRight aria-hidden="true" className="size-5" />
        </NavLink>
        <NavLink
          href={hrefFor("jour", today)}
          scroll={false}
          className="inline-flex h-10 items-center rounded-pill border border-border bg-surface px-4 text-[0.9375rem] font-semibold hover:bg-background"
        >
          {tb.today}
        </NavLink>
      </div>

      <div className="flex items-center justify-end gap-2">
        <nav aria-label={tb.viewsLabel} className="flex gap-0.5 rounded-pill bg-background p-1">
          {(["jour", "mois", "liste"] as const).map((v) => (
            <NavLink
              key={v}
              href={hrefFor(v, selected)}
              scroll={false}
              aria-current={v === "jour" ? "page" : undefined}
              className={`inline-flex h-9 items-center rounded-pill px-4 text-[0.9375rem] font-medium ${
                v === "jour" ? "bg-surface font-semibold shadow-card" : "text-muted-foreground"
              }`}
            >
              {tb.views[v]}
            </NavLink>
          ))}
        </nav>
        {availabilityHref && (
          <Link href={availabilityHref as Route} aria-label={tb.availability} className={circle}>
            <Settings2 aria-hidden="true" className="size-[1.125rem]" />
          </Link>
        )}
      </div>

      <div role="tablist" aria-label={t.daysLabel} className="grid grid-cols-7 gap-1">
        {week.map((d, i) => {
          const on = d === selected;
          const dots = items
            .filter((x) => parisDateTime(new Date(x.start)).date === d)
            .map((x) => LOOKS[layerOf(x)].dot)
            .slice(0, 3);
          const h = dayHeadline(items, d);
          return (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={on}
              aria-label={`${formatDayLong(d)}, ${tb.summary(h.visits, h.chantiers)}`}
              onClick={() => onSelect(d)}
              className={`flex flex-col items-center gap-1 rounded-[0.875rem] py-2.5 transition-colors ${
                on ? "bg-primary text-white shadow-raised" : "hover:bg-background"
              }`}
            >
              <span
                className={`text-[0.6875rem] font-semibold ${on ? "text-white/85" : "text-muted-foreground"}`}
              >
                {WEEKDAYS[i]}
              </span>
              <span
                className={`font-display text-lg leading-none font-bold ${
                  !on && d === today ? "text-danger" : ""
                }`}
              >
                {Number(d.slice(8, 10))}
              </span>
              <span className="flex h-1.5 gap-0.5">
                {dots.map((c, k) => (
                  <span
                    key={k}
                    className={`size-1.5 rounded-full ${on ? "bg-white" : ""}`}
                    style={on ? undefined : c}
                  />
                ))}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-0.5">
        <h3 className="font-sans text-[1.0625rem] font-bold first-letter:uppercase">
          {formatWeekdayDayMonth(selected)}
        </h3>
        <p className="text-[0.9375rem] text-muted-foreground">{daySummary}</p>
      </div>

      {children}
    </section>
  );
}
