"use client";

import { monthWeeks, parisDateTime, shiftMonth, type AvailabilityStatus } from "@menao/core";
import { ChevronLeft, ChevronRight, Clock, Keyboard, Plus } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { NavLink } from "./nav";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AgendaItem, AgendaPending } from "@/lib/artisan/agenda";
import { formatMonthName } from "@/lib/format";
import { availabilityLabel } from "../availability-label";
import { LAYERS, LOOKS, layerOf, type Layer } from "./look";

const tb = fr.pro.agenda.board;
const STATUS_STYLES: Record<AvailabilityStatus["kind"], string> = {
  disponible: "bg-success-soft text-success",
  a_partir_du: "bg-primary-soft text-primary-strong",
  pause: "bg-warning-soft text-warning",
  conges: "bg-warning-soft text-warning",
};

const kbd =
  "inline-flex h-5 min-w-5 items-center justify-center rounded-[0.3125rem] border border-b-2 border-border-strong bg-surface px-1 text-[0.6875rem] font-bold text-label";

/**
 * Colonne de gauche de l'agenda (F-201) : « Nouveau », mini-calendrier, calques à afficher,
 * créneaux en attente du client, disponibilités et raccourcis clavier.
 */
export function SideColumn({
  date,
  today,
  rangeDays,
  items,
  layers,
  onToggleLayer,
  pending,
  hrefFor,
  canEdit,
  example,
  availability,
  onNew,
  weekdayInitials,
  narrow = false,
}: {
  date: string;
  today: string;
  /** Jours affichés : surlignés dans le mini-calendrier. */
  rangeDays: readonly string[];
  items: readonly AgendaItem[];
  layers: ReadonlySet<Layer>;
  onToggleLayer: (layer: Layer) => void;
  pending: readonly AgendaPending[];
  hrefFor: (view: "jour" | "mois", date: string) => string;
  canEdit: boolean;
  example: boolean;
  availability: AvailabilityStatus;
  onNew: () => void;
  weekdayInitials: readonly string[];
  /** Fiche ouverte à droite : la colonne s'efface sous 1 800 px pour laisser la place. */
  narrow?: boolean;
}) {
  const month = date.slice(0, 7);
  const dots = new Map<string, Set<Layer>>();
  const counts = new Map<Layer, number>();
  for (const item of items) {
    const layer = layerOf(item);
    counts.set(layer, (counts.get(layer) ?? 0) + 1);
    const d = parisDateTime(new Date(item.start)).date;
    dots.set(d, (dots.get(d) ?? new Set()).add(layer));
  }
  const shown = LAYERS.filter((l) => l !== "occupe" || counts.has("occupe"));
  return (
    <aside
      className={`flex w-60 shrink-0 flex-col gap-6 max-xl:hidden ${narrow ? "max-[1800px]:hidden" : ""}`}
    >
      {canEdit && !example && (
        <Button type="button" onClick={onNew}>
          <Plus aria-hidden="true" className="size-4" />
          {tb.newItem}
        </Button>
      )}

      <section aria-label={tb.miniMonth} className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="font-sans text-[0.9375rem] font-bold first-letter:uppercase">
            {formatMonthName(month)} {month.slice(0, 4)}
          </h2>
          <span className="flex text-muted-foreground">
            <NavLink
              href={hrefFor("mois", shiftMonth(date, -1))}
              scroll={false}
              aria-label={tb.previousMonth}
              className="rounded-full p-1 hover:bg-background"
            >
              <ChevronLeft aria-hidden="true" className="size-4" />
            </NavLink>
            <NavLink
              href={hrefFor("mois", shiftMonth(date, 1))}
              scroll={false}
              aria-label={tb.nextMonth}
              className="rounded-full p-1 hover:bg-background"
            >
              <ChevronRight aria-hidden="true" className="size-4" />
            </NavLink>
          </span>
        </div>
        <div className="grid grid-cols-7 gap-0.5 text-center">
          {weekdayInitials.map((d, i) => (
            <span key={`${d}-${i}`} className="text-[0.6875rem] font-bold text-muted-foreground">
              {d}
            </span>
          ))}
          {monthWeeks(date)
            .flat()
            .map((d) => {
              const inRange = rangeDays.includes(d);
              const isToday = d === today;
              return (
                <NavLink
                  key={d}
                  href={hrefFor("jour", d)}
                  scroll={false}
                  className={`flex h-8 flex-col items-center justify-center gap-0.5 rounded-lg text-[0.8125rem] hover:bg-background ${
                    d === date
                      ? "bg-foreground font-bold text-surface hover:bg-foreground"
                      : inRange
                        ? "bg-primary-soft font-semibold"
                        : ""
                  } ${!d.startsWith(month) ? "text-subtle-foreground" : ""} ${isToday && d !== date ? "text-danger font-bold" : ""}`}
                >
                  {Number(d.slice(8, 10))}
                  <span className="flex h-1 gap-0.5">
                    {[...(dots.get(d) ?? [])].slice(0, 3).map((layer) => (
                      <span
                        key={layer}
                        className={`size-1 rounded-full ${d === date ? "bg-surface" : ""}`}
                        style={d === date ? undefined : LOOKS[layer].dot}
                      />
                    ))}
                  </span>
                </NavLink>
              );
            })}
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="font-sans text-[0.6875rem] font-bold tracking-[0.08em] text-muted-foreground uppercase">
          {tb.show}
        </h2>
        {shown.map((layer) => {
          const on = layers.has(layer);
          return (
            <label
              key={layer}
              className="flex cursor-pointer items-center gap-2.5 rounded-md text-sm font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-foreground has-[:focus-visible]:ring-offset-2"
            >
              <input
                type="checkbox"
                checked={on}
                onChange={() => onToggleLayer(layer)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className={`flex size-4 items-center justify-center rounded-[0.3125rem] border-[1.5px] ${on ? "" : "bg-surface"} ${
                  on ? "border-transparent" : "border-border-strong"
                }`}
                style={on ? LOOKS[layer].block : undefined}
              >
                {on && (
                  <span className="block h-1.5 w-2.5 -translate-y-px rotate-[-45deg] border-b-2 border-l-2 border-current" />
                )}
              </span>
              {tb.layers[layer]}
              {counts.get(layer) ? (
                <span className="ml-auto text-xs text-muted-foreground">{counts.get(layer)}</span>
              ) : null}
            </label>
          );
        })}
      </section>

      {pending.length > 0 && (
        <section className="flex flex-col gap-2 rounded-card border-[1.5px] border-dashed border-primary bg-primary-soft/40 p-3">
          <h2 className="flex items-center gap-1.5 font-sans text-[0.8125rem] font-bold text-primary-strong">
            <Clock aria-hidden="true" className="size-3.5" />
            {tb.pendingTitle}
          </h2>
          <ul className="flex flex-col gap-2">
            {pending.slice(0, 4).map((p) => (
              <li
                key={p.requestId}
                className="flex flex-col gap-0.5 text-[0.8125rem] leading-snug text-label"
              >
                {tb.pendingText(p.title?.split(" · ")[0] || tb.pendingSomeone, p.slots.length)}
                <Link
                  href={`/pro/demandes/${p.requestId}` as Route}
                  className="font-semibold text-primary-strong hover:underline"
                >
                  {tb.pendingOpen}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {canEdit && (
        <Link
          href={(example ? "#" : "/pro/agenda/disponibilites") as Route}
          className={`inline-flex min-h-9 items-center gap-2 self-start rounded-pill px-3.5 text-[0.8125rem] font-semibold ${STATUS_STYLES[availability.kind]}`}
        >
          <span aria-hidden="true" className="size-2 rounded-full bg-current" />
          {availabilityLabel(availability)} · {tb.availability}
        </Link>
      )}

      <div className="mt-auto flex flex-col gap-1.5 text-xs text-muted-foreground max-[1279px]:hidden">
        <span className="flex items-center gap-1.5">
          <Keyboard aria-hidden="true" className="size-4" />
          {tb.shortcuts}
        </span>
        <span className="flex flex-wrap items-center gap-1">
          <kbd className={kbd}>J</kbd>
          <kbd className={kbd}>S</kbd>
          <kbd className={kbd}>M</kbd> {tb.shortcutViews} · <kbd className={kbd}>N</kbd>{" "}
          {tb.shortcutNew} · <kbd className={kbd}>T</kbd> {tb.shortcutToday}
        </span>
      </div>
    </aside>
  );
}
