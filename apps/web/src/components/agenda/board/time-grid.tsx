"use client";

import {
  absenceOn,
  agendaItemMovable,
  chantierSpans,
  dayHeadline,
  dayTravel,
  gridSpan,
  layoutDay,
  minutesToTime,
  parisDateTime,
  rangesOn,
  snapMinutes,
  timeToMinutes,
  weekdayOf,
  type HoursRange,
  type Route,
} from "@menao/core";
import { Car, MapPin, Palmtree } from "lucide-react";
import {
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { fr } from "@/i18n/fr";
import type { AgendaAbsence, AgendaItem } from "@/lib/artisan/agenda";
import { formatClock } from "@/lib/format";
import { Thumb } from "@/components/pro/live/live-kit";
import { ConfirmationMark } from "./legend";
import {
  LOOKS,
  confirmationLabel,
  kindLabel,
  lookOf,
  placeOf,
  titleOf,
  type AgendaChantierLook,
} from "./look";

const t = fr.pro.agenda;
const tb = t.board;
/** Hauteur d'une heure, en pixels. */
const HOUR = 56;
/** Mouvement minimal (pixels) avant qu'un appui devienne un glisser. */
const DRAG_THRESHOLD = 4;

type Placed = AgendaItem & { date: string; startMinutes: number; endMinutes: number };
type Draft = { col: number; start: number; end: number };
type Drag = {
  item: Placed;
  mode: "move" | "resize";
  x: number;
  y: number;
  moved: boolean;
  col: number;
  start: number;
  end: number;
};

const HATCH: CSSProperties = {
  backgroundImage:
    "repeating-linear-gradient(135deg, var(--color-background) 0 6px, var(--color-border) 6px 12px)",
};
/** Week-end hachuré (lot 103). */
const WEEKEND: CSSProperties = {
  backgroundImage:
    "repeating-linear-gradient(135deg, rgb(17 23 40 / 0.03) 0 8px, transparent 8px 16px)",
};
const ABSENCE: CSSProperties = {
  backgroundImage:
    "repeating-linear-gradient(135deg, var(--color-warning-soft) 0 7px, transparent 7px 14px)",
};

function place(items: readonly AgendaItem[]): Placed[] {
  return items.map((item) => {
    const { date, minutes } = parisDateTime(new Date(item.start));
    return {
      ...item,
      date,
      startMinutes: minutes,
      endMinutes: Math.min(24 * 60, minutes + Math.max(item.durationMinutes, 15)),
    };
  });
}

const clock = (minutes: number) => formatClock(minutesToTime(Math.min(minutes, 23 * 60 + 59)));

/**
 * Grille horaire d'un ou plusieurs jours (F-201) : horaires de travail en clair, absences rayées,
 * chantiers sur plusieurs jours en barre « Journée », heure actuelle en rouge. Glisser dans le vide
 * pour créer, glisser un élément pour le déplacer, tirer son bas pour l'allonger.
 */
export function TimeGrid({
  days,
  hours,
  absences,
  items,
  today,
  now,
  canEdit,
  selectedId,
  onSelect,
  onCreate,
  onMove,
  weekdayLabels,
  routes,
  lanes,
  bare = false,
  chantiers,
}: {
  days: readonly string[];
  hours: readonly HoursRange[];
  absences: readonly AgendaAbsence[];
  items: readonly AgendaItem[];
  today: string;
  now: Date;
  canEdit: boolean;
  selectedId: string | null;
  onSelect: (item: AgendaItem) => void;
  onCreate: (draft: { date: string; startMinutes: number; endMinutes: number }) => void;
  onMove: (
    item: AgendaItem,
    to: { date: string; startMinutes: number; durationMinutes: number },
  ) => void;
  weekdayLabels: readonly string[];
  /** Trajet estimé avant chaque visite ou jour de travaux (F-203). */
  routes?: ReadonlyMap<string, Route>;
  /** Vue « Équipe » d'une journée : une colonne par personne, avec ses éléments (F-203). */
  lanes?: readonly {
    key: string;
    title: string;
    subtitle?: string;
    itemIds: ReadonlySet<string>;
  }[];
  /** Dans une carte (téléphone, F-204) : sans cadre ni en-tête du jour. */
  bare?: boolean;
  /** Métier et photo des chantiers (lot 103) : vignette des bandes. */
  chantiers?: Readonly<Record<string, AgendaChantierLook>>;
}) {
  // Semaine (lot 103) : un chantier de plusieurs jours n'occupe que sa bande en haut, la grille
  // garde la place pour les rendez-vous.
  const banded = days.length > 1 && !lanes && !bare;
  const placed = place(items).filter(
    (p) => days.includes(p.date) && !(banded && p.kind === "chantier" && p.chantierId),
  );
  // Colonnes : un jour chacune, ou une personne chacune (même jour) en vue « Équipe ».
  const cols = lanes
    ? lanes.map((l) => ({ key: l.key, date: days[0] ?? "", lane: l }))
    : days.map((d) => ({ key: d, date: d, lane: null }));
  const itemsOf = (col: (typeof cols)[number]) =>
    placed.filter((p) => p.date === col.date && (!col.lane || col.lane.itemIds.has(p.id)));
  const span = gridSpan(
    hours,
    placed.map((p) => ({ startMinutes: p.startMinutes, endMinutes: p.endMinutes })),
  );
  const height = ((span.end - span.start) / 60) * HOUR;
  const yOf = (minutes: number) => ((minutes - span.start) / 60) * HOUR;
  const columns = useRef<(HTMLDivElement | null)[]>([]);
  // État du geste : la référence fait foi (lue au relâcher, même si l'écran n'a pas encore suivi),
  // l'état ne sert qu'à dessiner l'aperçu.
  const [draft, setDraftState] = useState<Draft | null>(null);
  const [drag, setDragState] = useState<Drag | null>(null);
  const draftRef = useRef<Draft | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const setDraft = (next: Draft | null) => {
    draftRef.current = next;
    setDraftState(next);
  };
  const setDrag = (next: Drag | null) => {
    dragRef.current = next;
    setDragState(next);
  };
  const nowAt = parisDateTime(now);
  const spans = chantierSpans(items, days);
  const absentCols = days.map((d) => absenceOn(absences, d));
  const multi = days.length > 1;

  /** Minutes (arrondies) sous le pointeur dans une colonne. */
  const minutesAt = (col: number, clientY: number) => {
    const rect = columns.current[col]?.getBoundingClientRect();
    if (!rect) return span.start;
    return snapMinutes(span.start + ((clientY - rect.top) / HOUR) * 60);
  };
  /** Colonne sous le pointeur (la plus proche). */
  const colAt = (clientX: number, fallback: number) => {
    const found = columns.current.findIndex((el) => {
      const r = el?.getBoundingClientRect();
      return r ? clientX >= r.left && clientX < r.right : false;
    });
    return found === -1 ? fallback : found;
  };

  function startCreate(event: ReactPointerEvent<HTMLDivElement>, col: number) {
    if (!canEdit || event.button !== 0 || event.target !== event.currentTarget) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const start = minutesAt(col, event.clientY);
    setDraft({ col, start, end: start });
  }
  function moveCreate(event: ReactPointerEvent<HTMLDivElement>) {
    const current = draftRef.current;
    if (!current) return;
    setDraft({ ...current, end: minutesAt(current.col, event.clientY) });
  }
  function endCreate() {
    const current = draftRef.current;
    if (!current) return;
    const [a, b] = [Math.min(current.start, current.end), Math.max(current.start, current.end)];
    const end = b - a < 15 ? Math.min(a + 60, 24 * 60) : b;
    setDraft(null);
    const date = cols[current.col]?.date;
    if (date) onCreate({ date, startMinutes: a, endMinutes: end });
  }

  function startDrag(
    event: ReactPointerEvent<HTMLElement>,
    item: Placed,
    mode: Drag["mode"],
    col: number,
  ) {
    if (event.button !== 0) return;
    event.stopPropagation();
    if (!canEdit || !agendaItemMovable(item)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({
      item,
      mode,
      x: event.clientX,
      y: event.clientY,
      moved: false,
      col,
      start: item.startMinutes,
      end: item.endMinutes,
    });
  }
  function moveDrag(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    const moved = drag.moved || Math.hypot(dx, dy) > DRAG_THRESHOLD;
    // Décalage en minutes, au quart d'heure (vers le haut ou vers le bas).
    const delta = Math.round((dy / HOUR) * 4) * 15;
    if (drag.mode === "resize") {
      const end = Math.max(
        drag.item.startMinutes + 15,
        Math.min(24 * 60, drag.item.endMinutes + delta),
      );
      setDrag({ ...drag, moved, end });
      return;
    }
    const length = drag.item.endMinutes - drag.item.startMinutes;
    const start = Math.max(0, Math.min(24 * 60 - length, drag.item.startMinutes + delta));
    setDrag({ ...drag, moved, start, end: start + length, col: colAt(event.clientX, drag.col) });
  }
  function endDrag() {
    const current = dragRef.current;
    if (!current) return;
    setDrag(null);
    const date = cols[current.col]?.date;
    const changed =
      current.moved &&
      (current.start !== current.item.startMinutes ||
        current.end !== current.item.endMinutes ||
        date !== current.item.date);
    if (!changed || !date) {
      if (!current.moved) onSelect(current.item);
      return;
    }
    onMove(current.item, {
      date,
      startMinutes: current.start,
      durationMinutes: current.end - current.start,
    });
  }

  return (
    <div
      className={`flex min-w-0 flex-col overflow-hidden bg-surface select-none ${
        bare ? "-mx-1" : "rounded-card border border-border"
      }`}
    >
      {/* En-têtes des jours : date, résumé. */}
      <div className={`flex border-b border-border ${bare ? "hidden" : ""}`}>
        <div className="w-14 shrink-0" />
        {cols.map(({ key, date, lane }, col) => {
          const h = dayHeadline(items, date);
          if (lane) {
            return (
              <div
                key={key}
                className="flex min-w-0 flex-1 flex-col gap-0.5 border-l border-border px-2.5 py-2"
              >
                <span className="truncate text-sm font-bold">{lane.title}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {lane.subtitle || "\u00a0"}
                </span>
              </div>
            );
          }
          const travel = routes
            ? dayTravel(
                routes,
                placed.filter((p) => p.date === date).map((p) => p.id),
              ).minutes
            : 0;
          const isToday = date === today;
          const summary = absentCols[col]
            ? tb.absent
            : [
                tb.daySummary(h.visits, h.chantiers, h.proposed),
                travel > 0 ? tb.travel.block(travel) : "",
              ]
                .filter(Boolean)
                .join(" · ");
          return (
            <div
              key={date}
              className="flex min-w-0 flex-1 flex-col gap-0.5 border-l border-border px-2.5 py-2"
            >
              <span className="flex items-center gap-1.5">
                <span className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                  {weekdayLabels[weekdayOf(date) - 1]}
                </span>
                <span
                  className={`inline-flex size-8 items-center justify-center rounded-full font-display text-lg font-extrabold ${isToday ? "bg-foreground text-surface" : ""}`}
                >
                  {Number(date.slice(8, 10))}
                </span>
              </span>
              <span className="truncate text-xs text-muted-foreground">{summary || " "}</span>
            </div>
          );
        })}
      </div>

      {/* Journée : chantiers sur plusieurs jours et absences. */}
      {!lanes && !bare && (spans.length > 0 || absentCols.some(Boolean)) && (
        <div className="flex border-b border-border">
          <div className="w-14 shrink-0 pt-2.5 pr-1.5 text-right text-[0.6875rem] font-semibold text-muted-foreground">
            {tb.allDay}
          </div>
          <div
            className="relative flex-1 border-l border-border"
            style={{
              minHeight: 10 + 38 * spans.length + (absentCols.some(Boolean) ? 30 : 0) || 38,
            }}
          >
            {spans.map((s, i) => {
              const look = chantiers?.[s.chantierId];
              // Jour montré : celui d'aujourd'hui s'il est dans la bande, sinon le premier visible.
              const shown = items
                .filter((it) => it.kind === "chantier" && it.chantierId === s.chantierId)
                .map((it) => ({ it, date: parisDateTime(new Date(it.start)).date }))
                .filter(({ date }) => days.includes(date))
                .sort((x, y) => x.it.start.localeCompare(y.it.start));
              const pick = (shown.find(({ date }) => date === today) ?? shown[0])?.it;
              const day = pick?.workDay
                ? tb.workDayLong(pick.workDay.index, pick.workDay.count)
                : tb.daysCount(s.days);
              const label = [s.title, s.place, day].filter(Boolean).join(" · ");
              return (
                <button
                  key={`${s.chantierId}-${s.from}`}
                  type="button"
                  aria-label={label}
                  title={label}
                  onClick={() => pick && onSelect(pick)}
                  className={`absolute flex h-[2.125rem] items-center gap-2 overflow-hidden rounded-[0.625rem] pr-2.5 pl-1 text-left text-[0.8125rem] whitespace-nowrap focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:outline-none ${
                    pick && selectedId === pick.id
                      ? "shadow-raised ring-2 ring-foreground ring-offset-2"
                      : "hover:shadow-raised"
                  }`}
                  style={{
                    left: `calc(${(s.from / days.length) * 100}% + 4px)`,
                    width: `calc(${((s.to - s.from + 1) / days.length) * 100}% - 8px)`,
                    top: 5 + i * 38,
                    ...LOOKS.chantier.block,
                  }}
                >
                  <Thumb
                    url={look?.photo}
                    trade={look?.trade}
                    seed={s.chantierId}
                    className="size-[1.625rem] rounded-lg"
                  />
                  <b className="truncate">{s.title}</b>
                  <span className="truncate opacity-90">
                    {[s.place, multi ? day : null].filter(Boolean).join(" · ")}
                  </span>
                </button>
              );
            })}
            {absentCols.map((a, col) => {
              // Une absence de plusieurs jours : une seule barre, son motif se lit en entier.
              if (!a || (col > 0 && absentCols[col - 1]?.label === a.label)) return null;
              const next = absentCols.findIndex((x, i) => i > col && x?.label !== a.label);
              const length = (next < 0 ? days.length : next) - col;
              return (
                <div
                  key={`absence-${days[col]}`}
                  className="absolute flex h-6 items-center gap-1.5 overflow-hidden rounded-[0.4375rem] bg-warning-soft px-2.5 text-xs font-bold text-warning"
                  style={{
                    left: `calc(${(col / days.length) * 100}% + 4px)`,
                    width: `calc(${(length / days.length) * 100}% - 8px)`,
                    top: 5 + spans.length * 38,
                  }}
                >
                  <Palmtree aria-hidden="true" className="size-3.5 shrink-0" />
                  <span className="truncate">{a.label || t.kinds.absence}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Grille horaire. */}
      <div className="flex">
        <div className="relative w-14 shrink-0" style={{ height }}>
          {Array.from({ length: (span.end - span.start) / 60 }, (_, i) => span.start / 60 + i)
            .slice(1)
            .map((h) => (
              <span
                key={h}
                className="absolute right-2 -translate-y-1/2 text-[0.6875rem] font-semibold text-muted-foreground tabular-nums"
                style={{ top: yOf(h * 60) }}
              >
                {formatClock(`${String(h).padStart(2, "0")}:00`)}
              </span>
            ))}
        </div>
        {cols.map((c, col) => {
          const { date } = c;
          const ranges = rangesOn(hours, weekdayOf(date));
          const dayItems = layoutDay(itemsOf(c));
          const showNow =
            date === today && nowAt.minutes >= span.start && nowAt.minutes <= span.end;
          return (
            <div
              key={c.key}
              ref={(el) => {
                columns.current[col] = el;
              }}
              role="presentation"
              onPointerDown={(e) => startCreate(e, col)}
              onPointerMove={moveCreate}
              onPointerUp={endCreate}
              className={`relative min-w-0 flex-1 border-l border-border ${canEdit ? "cursor-crosshair" : ""} ${hours.length > 0 ? "bg-background/70" : ""}`}
              style={{
                height,
                backgroundImage:
                  "linear-gradient(to bottom, var(--color-border) 1px, transparent 1px)",
                backgroundSize: `100% ${HOUR}px`,
                backgroundPositionY: `${yOf(Math.ceil(span.start / 60) * 60)}px`,
              }}
            >
              {date === today && multi && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-primary/[0.05]"
                />
              )}
              {weekdayOf(date) >= 6 && multi && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={WEEKEND}
                />
              )}
              {/* Horaires de travail en clair. */}
              {ranges.map((r) => (
                <div
                  key={r.start}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bg-surface/90"
                  style={{
                    top: yOf(timeToMinutes(r.start)),
                    height: yOf(timeToMinutes(r.end)) - yOf(timeToMinutes(r.start)),
                  }}
                />
              ))}
              {absentCols[days.indexOf(date)] && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-90"
                  style={ABSENCE}
                />
              )}
              {/* Trajet estimé avant le rendez-vous (F-203). */}
              {routes &&
                dayItems.map(({ item, column, columns: n }) => {
                  const r = routes.get(item.id);
                  if (!r) return null;
                  const top = Math.max(0, yOf(item.startMinutes - r.minutes));
                  const h = yOf(item.startMinutes) - top - 2;
                  if (h < 10) return null;
                  return (
                    <div
                      key={`trajet-${item.id}`}
                      aria-hidden="true"
                      className="pointer-events-none absolute flex items-center gap-1 overflow-hidden rounded-md px-1 text-[0.6875rem] font-semibold text-muted-foreground"
                      style={{
                        top,
                        height: h,
                        left: `calc(${(column / n) * 100}% + 3px)`,
                        width: `calc(${100 / n}% - 6px)`,
                        ...HATCH,
                      }}
                    >
                      <Car aria-hidden="true" className="size-3 shrink-0" />
                      <span className="truncate">{tb.travel.block(r.minutes)}</span>
                    </div>
                  );
                })}
              {dayItems.map(({ item, column, columns: n }) => {
                const isDragged = drag?.item.id === item.id;
                const look = lookOf(item);
                const Icon = look.icon;
                const top = yOf(item.startMinutes);
                const h = Math.max(yOf(item.endMinutes) - top - 2, 20);
                const movable = canEdit && agendaItemMovable(item);
                const label = [
                  kindLabel(item),
                  `${clock(item.startMinutes)} – ${clock(item.endMinutes)}`,
                  titleOf(item),
                  placeOf(item),
                  item.confirmation ? confirmationLabel(item.confirmation) : null,
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={label}
                    title={label}
                    onPointerDown={(e) => startDrag(e, item, "move", col)}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                    onClick={(e) => {
                      // Élément fixe, ou clavier (Entrée, Espace) : la fiche. Un élément qui se
                      // déplace s'ouvre au relâcher du pointeur, s'il n'a pas bougé.
                      if (!movable || e.detail === 0) onSelect(item);
                    }}
                    className={`@container absolute z-[1] flex flex-col gap-px overflow-hidden rounded-lg px-1.5 py-1 text-left text-xs leading-4 transition-shadow focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:outline-none ${
                      selectedId === item.id
                        ? "shadow-raised ring-2 ring-foreground ring-offset-2"
                        : "hover:shadow-raised"
                    } ${movable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"} ${isDragged ? "opacity-40" : ""}`}
                    style={{
                      top,
                      height: h,
                      left: `calc(${(column / n) * 100}% + 3px)`,
                      width: `calc(${100 / n}% - 6px)`,
                      ...look.block,
                    }}
                  >
                    {/* Case étroite (semaine sur iPad) : le nom sur deux lignes, sans icône. */}
                    <span className="flex min-w-0 items-center gap-1 font-bold">
                      <Icon aria-hidden="true" className="size-3 shrink-0 @max-[8rem]:hidden" />
                      <span
                        className={`truncate ${h >= 50 ? "@max-[8rem]:line-clamp-2 @max-[8rem]:whitespace-normal" : ""}`}
                      >
                        {titleOf(item)}
                      </span>
                      {item.workDay && n === 1 && (
                        <span className="ml-auto shrink-0 text-[0.65rem] opacity-90">
                          {tb.workDay(item.workDay.index, item.workDay.count)}
                        </span>
                      )}
                      {item.confirmation && (
                        <ConfirmationMark
                          value={item.confirmation}
                          className={`${h >= 34 ? "@max-[8rem]:hidden" : ""} ${item.workDay && n === 1 ? "" : "ml-auto"}`}
                        />
                      )}
                    </span>
                    {h >= 34 && (
                      <span className="flex min-w-0 items-center gap-1">
                        <span className="truncate opacity-90 tabular-nums">
                          {clock(item.startMinutes)}
                          <span className="@max-[8rem]:hidden"> – {clock(item.endMinutes)}</span>
                        </span>
                        {item.confirmation && (
                          <ConfirmationMark
                            value={item.confirmation}
                            className="ml-auto hidden @max-[8rem]:flex"
                          />
                        )}
                      </span>
                    )}
                    {h >= 50 && placeOf(item) && (
                      <span
                        className={`flex min-w-0 items-center gap-1 opacity-90 ${h < 82 ? "@max-[8rem]:hidden" : ""}`}
                      >
                        <MapPin aria-hidden="true" className="size-3 shrink-0" />
                        <span className="truncate">{placeOf(item)}</span>
                      </span>
                    )}
                    {movable && (
                      <span
                        aria-hidden="true"
                        onPointerDown={(e) => startDrag(e, item, "resize", col)}
                        className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize"
                      />
                    )}
                  </button>
                );
              })}
              {/* Aperçu du déplacement ou de l'allongement. */}
              {drag?.moved && drag.col === col && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-1 z-[2] rounded-lg px-2 py-1 text-xs font-bold shadow-raised"
                  style={{
                    ...lookOf(drag.item).block,
                    top: yOf(drag.start),
                    height: Math.max(yOf(drag.end) - yOf(drag.start) - 2, 20),
                  }}
                >
                  {clock(drag.start)} – {clock(drag.end)}
                  <span className="block truncate font-medium">{titleOf(drag.item)}</span>
                </div>
              )}
              {/* Création en glissant. */}
              {draft && draft.col === col && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-1 z-[2] rounded-lg bg-primary px-2 py-1 text-xs font-bold text-white"
                  style={{
                    top: yOf(Math.min(draft.start, draft.end)),
                    height: Math.max(Math.abs(yOf(draft.end) - yOf(draft.start)), HOUR / 4),
                  }}
                >
                  {clock(Math.min(draft.start, draft.end))} –{" "}
                  {clock(Math.max(draft.start, draft.end, Math.min(draft.start, draft.end) + 15))}
                </div>
              )}
              {showNow && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 z-[3] h-0.5 bg-danger"
                  style={{ top: yOf(nowAt.minutes) }}
                >
                  <span className="absolute -top-1 -left-1 size-2.5 rounded-full bg-danger" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
