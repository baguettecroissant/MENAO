"use client";

import {
  WORKS_GROUPS,
  worksBar,
  worksGroups,
  worksWindow,
  type WorksGroup,
  type WorksRow,
  type WorksSource,
  type WorksWindow,
} from "@menao/core";
import { CalendarPlus, Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useMemo, useState } from "react";
import { TradeTools } from "@/components/objects/trade-tools";
import { fr } from "@/i18n/fr";
import { formatDayMonthAbbr, formatMonthName, formatMonthShort } from "@/lib/format";
import type { AgendaChantierLook } from "./look";
import { NavLink } from "./nav";

const tw = fr.pro.agenda.board.works;
/** Chantiers terminés montrés d'emblée. */
const DONE_SHOWN = 4;

/** Couleur de chaque groupe : fond, trait et texte. */
const TONE: Record<WorksGroup, { soft: string; strong: string; ink: string }> = {
  en_cours: { soft: "#fbdcc4", strong: "#e0701f", ink: "#9a3f0b" },
  a_venir: { soft: "#bccaff", strong: "#4869f6", ink: "#2746c9" },
  a_planifier: { soft: "#fdf0c8", strong: "#b45309", ink: "#92400e" },
  termines: { soft: "#cdeedd", strong: "#17784e", ink: "#12633f" },
};

const COLUMNS = "xl:grid-cols-[var(--infos)_minmax(0,1fr)]";
const share = (n: number) => `${n * 100}%`;

const datesOf = (row: WorksRow): string | null =>
  !row.first
    ? null
    : !row.last
      ? tw.since(formatDayMonthAbbr(row.first))
      : row.first === row.last
        ? formatDayMonthAbbr(row.first)
        : `${formatDayMonthAbbr(row.first)} → ${formatDayMonthAbbr(row.last)}`;

/** Où en est le chantier, en quelques mots : « Dans 14 jours », « Encore 10 jours ». */
function noteOf(group: WorksGroup, row: WorksRow): string | null {
  if (row.left === null) return null;
  if (group === "a_venir") return tw.startsIn(row.left);
  return row.left < 0 ? tw.late(-row.left) : tw.endsIn(row.left);
}

/**
 * Vue « Chantiers » (F-450, ADR 0612) : en cours, à venir, à planifier et terminés. Sur ordinateur,
 * une frise de seize semaines ; sur téléphone et tablette, les mêmes groupes en cartes.
 */
export function WorksView({
  sources,
  date,
  today,
  looks,
  base,
  canEdit,
  plannable,
  onPlan,
  hrefFor,
}: {
  sources: readonly WorksSource[];
  date: string;
  today: string;
  looks?: Record<string, AgendaChantierLook>;
  base: string;
  canEdit: boolean;
  /** Chantiers dont les jours de travaux peuvent être posés. */
  plannable: ReadonlySet<string>;
  onPlan: (chantierId: string) => void;
  hrefFor: (date: string) => string;
}) {
  const [allDone, setAllDone] = useState(false);
  const groups = useMemo(() => worksGroups(sources, today), [sources, today]);
  const frame = useMemo(() => worksWindow(date), [date]);
  const now = worksBar({ first: today, last: today }, frame);
  const shown = WORKS_GROUPS.filter((g) => groups[g].length > 0);

  if (shown.length === 0) {
    return (
      <p className="rounded-card border border-border bg-surface px-5 py-10 text-center text-muted-foreground">
        {tw.empty}
      </p>
    );
  }
  return (
    <div className="relative [--infos:21rem] 3xl:[--infos:30rem] xl:overflow-hidden xl:rounded-card xl:border xl:border-border xl:bg-surface">
      {/* Repères de la frise : un trait par mois, un trait bleu pour aujourd'hui. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 left-(--infos) max-xl:hidden"
      >
        {frame.months.map((m) => (
          <span
            key={m.month}
            className="absolute inset-y-0 border-l border-border"
            style={{ left: share(m.at) }}
          />
        ))}
        {now?.side === "in" && (
          <span
            className="absolute top-12 bottom-0 z-10 w-0.5 -translate-x-1/2 bg-primary"
            style={{ left: share(now.at + now.size / 2) }}
          />
        )}
      </div>

      <div aria-hidden="true" className={`hidden h-14 xl:grid ${COLUMNS}`}>
        <span />
        <span className="relative">
          {frame.months.map((m) => (
            <span
              key={m.month}
              className="absolute top-2 truncate pl-2.5 text-sm font-semibold first-letter:uppercase"
              style={{ left: share(m.at), width: share(m.size) }}
            >
              {m.size > 0.14
                ? formatMonthName(m.month)
                : m.size > 0.05
                  ? formatMonthShort(m.month)
                  : ""}
            </span>
          ))}
          {now?.side === "in" && (
            <span
              className="absolute bottom-0 z-10 -translate-x-1/2 rounded-pill bg-primary px-2 py-0.5 text-xs font-semibold text-white"
              style={{ left: share(now.at + now.size / 2) }}
            >
              {fr.pro.agenda.board.today}
            </span>
          )}
        </span>
      </div>

      <div className="flex flex-col gap-8 xl:gap-0">
        {shown.map((group) => {
          const rows = groups[group];
          const visible = group === "termines" && !allDone ? rows.slice(0, DONE_SHOWN) : rows;
          return (
            <section key={group} aria-labelledby={`chantiers-${group}`}>
              <h2
                id={`chantiers-${group}`}
                className="flex items-center gap-2 pb-3 text-base font-semibold xl:px-5 xl:pt-5 xl:pb-2"
              >
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: TONE[group].strong }}
                />
                {tw.groups[group]}
                <span className="font-medium text-muted-foreground tabular-nums">
                  {rows.length}
                </span>
              </h2>
              <ul className="flex flex-col gap-2.5 xl:gap-0">
                {visible.map((row) => (
                  <WorksLine
                    key={row.chantierId}
                    row={row}
                    group={group}
                    today={today}
                    frame={frame}
                    look={looks?.[row.chantierId]}
                    href={`${base}/chantiers/${row.chantierId}`}
                    onPlan={
                      canEdit && group === "a_planifier" && plannable.has(row.chantierId)
                        ? () => onPlan(row.chantierId)
                        : null
                    }
                    hrefFor={hrefFor}
                  />
                ))}
              </ul>
              {visible.length < rows.length && (
                <button
                  type="button"
                  onClick={() => setAllDone(true)}
                  className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-pill px-3 text-[0.9375rem] font-semibold text-primary-strong hover:bg-primary-soft focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none xl:mx-3"
                >
                  <ChevronDown aria-hidden="true" className="size-4" />
                  {tw.more(rows.length - visible.length)}
                </button>
              )}
            </section>
          );
        })}
      </div>
      <div className="h-4 max-xl:hidden" />
    </div>
  );
}

function WorksLine({
  row,
  group,
  today,
  frame,
  look,
  href,
  onPlan,
  hrefFor,
}: {
  row: WorksRow;
  group: WorksGroup;
  today: string;
  frame: WorksWindow;
  look?: AgendaChantierLook;
  href: string;
  onPlan: (() => void) | null;
  hrefFor: (date: string) => string;
}) {
  const tone = TONE[group];
  const dates = datesOf(row);
  const note = noteOf(group, row);
  return (
    <li
      className={`relative grid items-center gap-y-3 rounded-xl max-xl:border max-xl:border-border max-xl:bg-surface max-xl:p-3.5 xl:hover:bg-background/60 ${COLUMNS}`}
    >
      <span className="flex min-w-0 items-center gap-3 xl:px-5 xl:py-2">
        {look?.photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- photo privée signée (spec §4.4)
          <img
            src={look.photo}
            alt=""
            loading="lazy"
            className="size-14 shrink-0 rounded-xl object-cover xl:size-11 xl:rounded-lg"
          />
        ) : (
          <TradeTools
            trade={look?.trade}
            seed={row.chantierId}
            className="size-14 shrink-0 rounded-xl xl:size-11 xl:rounded-lg"
          />
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          {/* Toute la ligne ouvre le chantier ; le bouton de dates reste au-dessus. */}
          <Link
            href={href as Route}
            className="line-clamp-2 text-base leading-snug font-semibold after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-primary xl:line-clamp-1 xl:text-[0.9375rem]"
          >
            {row.title}
          </Link>
          <span className="truncate text-sm text-muted-foreground">
            {[row.client, row.town].filter(Boolean).join(" · ")}
          </span>
          {(dates || note) && (
            <span className="mt-1 text-sm font-semibold xl:sr-only" style={{ color: tone.ink }}>
              {[dates, note].filter(Boolean).join(" · ")}
            </span>
          )}
        </span>
      </span>
      <Track
        row={row}
        group={group}
        today={today}
        frame={frame}
        dates={dates}
        note={note}
        onPlan={onPlan}
        hrefFor={hrefFor}
      />
    </li>
  );
}

/** Place du chantier sur la frise (ordinateur), ou bouton pour choisir ses dates. */
function Track({
  row,
  group,
  today,
  frame,
  dates,
  note,
  onPlan,
  hrefFor,
}: {
  row: WorksRow;
  group: WorksGroup;
  today: string;
  frame: WorksWindow;
  dates: string | null;
  note: string | null;
  onPlan: (() => void) | null;
  hrefFor: (date: string) => string;
}) {
  const tone = TONE[group];
  const running = group === "en_cours";
  const bar = worksBar(row, frame, running ? today : null);
  if (!bar) {
    return (
      <span className="flex items-center xl:h-14 xl:pl-4">
        {onPlan ? (
          <button
            type="button"
            onClick={onPlan}
            className="relative z-10 inline-flex min-h-11 items-center gap-2 rounded-pill bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-strong focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none max-xl:w-full max-xl:justify-center xl:min-h-9"
          >
            <CalendarPlus aria-hidden="true" className="size-4" />
            {tw.plan}
          </button>
        ) : (
          <span className="text-sm text-muted-foreground max-xl:hidden">{tw.noDates}</span>
        )}
      </span>
    );
  }
  if (bar.side !== "in") {
    const before = bar.side === "before";
    const Icon = before ? ChevronLeft : ChevronRight;
    return (
      <span className={`flex h-14 items-center px-2 max-xl:hidden ${before ? "" : "justify-end"}`}>
        <NavLink
          href={hrefFor(row.first ?? today)}
          scroll={false}
          className="relative z-10 inline-flex h-8 items-center gap-1 rounded-pill bg-surface px-2 text-[0.8125rem] font-semibold hover:bg-background focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
          style={{ color: tone.ink }}
        >
          {before && <Icon aria-hidden="true" className="size-4" />}
          {dates}
          {!before && <Icon aria-hidden="true" className="size-4" />}
        </NavLink>
      </span>
    );
  }
  const edge = `${bar.cutLeft ? "" : "rounded-l-lg"} ${bar.cutRight ? "" : "rounded-r-lg"}`;
  // Part déjà faite d'un chantier en cours : du premier jour à aujourd'hui.
  const spent = running ? worksBar({ first: row.first, last: today }, frame) : null;
  const done = spent?.side === "in" ? Math.min(1, spent.size / bar.size) : 0;
  const toLeft = bar.at + bar.size > 0.72;
  return (
    <span aria-hidden="true" className="relative h-14 max-xl:hidden">
      <span
        className={`absolute top-1/2 h-7 min-w-2.5 -translate-y-1/2 overflow-hidden ${edge}`}
        style={{ left: share(bar.at), width: share(bar.size), backgroundColor: tone.soft }}
      >
        {running && (
          <span
            className="absolute inset-y-0 left-0"
            style={{ width: share(done), backgroundColor: tone.strong }}
          />
        )}
      </span>
      <span
        className="absolute top-1/2 z-10 flex -translate-y-1/2 items-center gap-1.5 bg-surface/85 px-2 py-0.5 text-[0.8125rem] leading-tight whitespace-nowrap"
        style={
          toLeft
            ? { right: share(1 - bar.at) }
            : { left: `calc(${share(bar.at + bar.size)} + 2px)` }
        }
      >
        {group === "termines" && <Check className="size-3.5" style={{ color: tone.strong }} />}
        <b className="font-semibold">{dates}</b>
        {note && <span className="text-muted-foreground">{note}</span>}
      </span>
    </span>
  );
}
