"use client";

import {
  dayHeadline,
  dayRoutes,
  dayTravel,
  isoWeek,
  minutesToTime,
  monthWeeks,
  movedItem,
  parisDateTime,
  parisLocalToDate,
  searchAgenda,
  shiftAgendaDate,
  weekDates,
  type AgendaMove,
  type Route as TravelRoute,
  type AgendaView,
  type AvailabilityStatus,
  type HoursRange,
} from "@menao/core";
import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { Drawer } from "@/components/drawer";
import { SlotsPicker } from "@/components/messages/rich";
import { Alert, Button, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type {
  AgendaAbsence,
  AgendaChantierInfo,
  AgendaChoice,
  AgendaItem,
  AgendaPending,
  AgendaPoint,
  AgendaTeam,
} from "@/lib/artisan/agenda";
import { moveAgendaItem } from "@/lib/artisan/agenda-board-actions";
import {
  formatDayLong,
  formatDayMonth,
  formatDuration,
  formatMonthName,
  formatTime,
} from "@/lib/format";
import { ItemEditor, type EditorOpen } from "./item-editor";
import { ItemPanel } from "./item-panel";
import { ListView } from "./list-view";
import { AgendaLegend } from "./legend";
import { LAYERS, layerOf, type AgendaChantierLook, type Layer } from "./look";
import { MobileDay } from "./mobile-day";
import { MonthView } from "./month-view";
import { NavLink, useAgendaNavigate } from "./nav";
import { SideColumn } from "./side-column";
import { TimeGrid } from "./time-grid";

const t = fr.pro.agenda;
const tb = t.board;
const LAYERS_KEY = "menao.agenda.calques";
const UNDO_MS = 10_000;

/** Statistiques du mois (vue Mois) : chiffres, remplissage par semaine, jours libres. */
export type MonthStats = {
  visits: number;
  chantiers: number;
  workDays: number;
  freeDays: string[];
  fills: { monday: string; percent: number }[];
  nextFree: string | null;
};

type Toast = { text: string; undo?: () => Promise<void> };
type Placement = { start: string; durationMinutes: number };
type PendingMove = {
  item: AgendaItem;
  move: AgendaMove;
  undo: AgendaMove | null;
  to: Placement;
};

const wide = (query: string) => ({
  subscribe: (callback: () => void) => {
    const media = window.matchMedia(query);
    media.addEventListener("change", callback);
    return () => media.removeEventListener("change", callback);
  },
  get: () => window.matchMedia(query).matches,
});
const XL = wide("(min-width: 1280px)");

/** Calques retenus sur cet appareil (confort seulement) : brut du stockage, null sans choix. */
const LAYERS_EVENT = "menao-agenda-calques";
const layersStore = {
  subscribe: (callback: () => void) => {
    window.addEventListener("storage", callback);
    window.addEventListener(LAYERS_EVENT, callback);
    return () => {
      window.removeEventListener("storage", callback);
      window.removeEventListener(LAYERS_EVENT, callback);
    };
  },
  get: (): string | null => {
    try {
      return window.localStorage.getItem(LAYERS_KEY);
    } catch {
      return null;
    }
  },
};

function parseLayers(raw: string | null): Set<Layer> {
  try {
    const list = raw ? (JSON.parse(raw) as unknown) : null;
    if (Array.isArray(list)) return new Set(LAYERS.filter((l) => list.includes(l)));
  } catch {
    // Valeur illisible : tout est affiché.
  }
  return new Set(LAYERS);
}

/**
 * Écran « Agenda » de l'artisan (F-201, maquette lot 89) : vues Jour, Semaine, Mois et Liste,
 * colonne de gauche, création en glissant ou au clavier (N), glisser-déposer, fiche à droite.
 */
export function AgendaBoard({
  view,
  date,
  today,
  now,
  days,
  hours,
  absences,
  items: loadedItems,
  pending,
  requests,
  chantiers,
  chantierInfo,
  chantierLooks,
  monthStats,
  availability,
  canEdit,
  example = false,
  base = "/pro",
  travel = null,
  team = null,
  busy = false,
}: {
  view: AgendaView;
  date: string;
  today: string;
  now: Date;
  days: string[];
  hours: HoursRange[];
  absences: AgendaAbsence[];
  items: AgendaItem[];
  pending: AgendaPending[];
  requests: AgendaChoice[];
  chantiers: AgendaChoice[];
  chantierInfo: Record<string, AgendaChantierInfo>;
  /** Étape, métier et photo des chantiers (lot 103) : couleurs et bandes de la semaine. */
  chantierLooks?: Record<string, AgendaChantierLook>;
  monthStats: MonthStats | null;
  availability: AvailabilityStatus;
  /** Patron et chef d'équipe (ADR 0241) ; l'ouvrier voit, en lecture. */
  canEdit: boolean;
  /** Pages d'exemple (ADR 0184) : tout se voit, rien ne s'enregistre. */
  example?: boolean;
  base?: string;
  /** Point de départ et lieux des chantiers : temps de route estimés (F-203). */
  travel?: { home: AgendaPoint | null; points: Record<string, AgendaPoint> } | null;
  /** Membres et chantiers attribués : vue « Équipe » du jour (F-203). */
  team?: AgendaTeam | null;
  /** Période en cours de lecture (mode appli) : fine barre en haut de l'agenda. */
  busy?: boolean;
}) {
  const router = useRouter();
  const editable = canEdit && !example;
  const isWide = useSyncExternalStore(XL.subscribe, XL.get, () => true);
  const rawLayers = useSyncExternalStore(layersStore.subscribe, layersStore.get, () => null);
  const layers = useMemo(() => parseLayers(rawLayers), [rawLayers]);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorOpen | null>(null);
  const [confirm, setConfirm] = useState<(PendingMove & { notify: boolean }) | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  // Créneaux à proposer tout de suite après une visite annulée ou à décaler (F-333).
  const [slotsFor, setSlotsFor] = useState<string | null>(null);
  const slotsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (slotsFor) slotsRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [slotsFor]);
  const [error, setError] = useState<string | null>(null);
  // Jour choisi dans la bande des jours (semaine sur téléphone), propre à la semaine affichée.
  const weekKey = `${view}|${date}`;
  const [mobilePick, setMobilePick] = useState<{ key: string; day: string } | null>(null);
  const mobileDay = mobilePick?.key === weekKey ? mobilePick.day : date;
  const setMobileDay = (day: string) => setMobilePick({ key: weekKey, day });
  const [, startTransition] = useTransition();
  // Déplacements affichés tout de suite, sans attendre l'enregistrement (ADR 0405) ; oubliés dès
  // que des données fraîches arrivent.
  const [placed, setPlaced] = useState<{ base: AgendaItem[]; byId: Record<string, Placement> }>({
    base: loadedItems,
    byId: {},
  });
  const items = useMemo(() => {
    const byId = placed.base === loadedItems ? placed.byId : {};
    return Object.keys(byId).length === 0
      ? loadedItems
      : loadedItems.map((i) => (byId[i.id] ? { ...i, ...byId[i.id] } : i));
  }, [loadedItems, placed]);
  const place = (id: string, at: Placement | null) =>
    setPlaced((p) => {
      const byId = p.base === loadedItems ? { ...p.byId } : {};
      if (at) byId[id] = at;
      else delete byId[id];
      return { base: loadedItems, byId };
    });

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), UNDO_MS);
    return () => window.clearTimeout(id);
  }, [toast]);

  const hrefFor = (v: AgendaView, d: string) => `${base}/agenda?vue=${v}&date=${d}`;
  const navigate = useAgendaNavigate();
  const go = (v: AgendaView, d: string) =>
    navigate ? navigate(hrefFor(v, d)) : router.push(hrefFor(v, d) as Route, { scroll: false });

  const visible = useMemo(
    () =>
      searchAgenda(
        items.filter((i) => layers.has(layerOf(i))),
        query,
      ),
    [items, layers, query],
  );
  const selected = items.find((i) => i.id === selectedId) ?? null;
  const [teamView, setTeamView] = useState(false);
  // Équipe : le patron (ce qui n'est attribué à personne), puis chaque membre (ses chantiers).
  const people = useMemo(() => {
    if (!team) return null;
    const assignedTo = (i: AgendaItem) => (i.chantierId && team.assignments[i.chantierId]) || [];
    const isWork = (i: AgendaItem) =>
      i.kind === "chantier" || i.kind === "demarrage" || i.kind === "visite";
    return [
      {
        key: team.patron.userId,
        title: team.patron.name || (tb.team.roles.patron ?? ""),
        subtitle: tb.team.roles.patron,
        has: (i: AgendaItem) => !isWork(i) || assignedTo(i).length === 0,
      },
      ...team.members.map((m) => ({
        key: m.userId,
        title: m.name || (tb.team.roles[m.role] ?? m.role),
        subtitle: tb.team.roles[m.role] ?? m.role,
        has: (i: AgendaItem) => isWork(i) && assignedTo(i).includes(m.userId),
      })),
    ];
  }, [team]);
  // Trajets : personne par personne (chacun enchaîne ses propres rendez-vous).
  const routes = useMemo(() => {
    const all = new Map<string, TravelRoute>();
    if (!travel) return all;
    const groups = people ? people.map((p) => items.filter(p.has)) : [items];
    for (const group of groups) {
      for (const [id, r] of dayRoutes(group, travel.points, travel.home)) all.set(id, r);
    }
    return all;
  }, [items, travel, people]);
  // Trajet du jour affiché dans le résumé : celui du patron quand il y a une équipe.
  const mine = people?.[0]?.has ?? (() => true);
  const lanes =
    people && teamView && view === "jour"
      ? people.map((p) => ({
          key: p.key,
          title: p.title,
          subtitle: p.subtitle,
          itemIds: new Set(visible.filter(p.has).map((i) => i.id)),
        }))
      : undefined;

  function toggleLayer(layer: Layer) {
    const next = new Set(layers);
    if (next.has(layer)) next.delete(layer);
    else next.add(layer);
    try {
      window.localStorage.setItem(LAYERS_KEY, JSON.stringify([...next]));
      window.dispatchEvent(new Event(LAYERS_EVENT));
    } catch {
      // Sans stockage, rien n'est retenu.
    }
  }

  function openNew(d = view === "jour" ? date : days.includes(today) ? today : date) {
    if (!editable) return;
    const nextHour = Math.min(Math.max(parisDateTime(new Date()).minutes + 60, 8 * 60), 21 * 60);
    const start = Math.floor(nextHour / 60) * 60;
    setEditor({ mode: "create", date: d, startMinutes: start, endMinutes: start + 60 });
  }

  // Raccourcis clavier : J, S, M, L (vues), T (aujourd'hui), N (nouveau), ← → (période).
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (event.metaKey || event.ctrlKey || event.altKey || editor || confirm) return;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)))
        return;
      const key = event.key.toLowerCase();
      const views: Record<string, AgendaView> = { j: "jour", s: "semaine", m: "mois", l: "liste" };
      if (views[key]) go(views[key], date);
      else if (key === "t") go(view, today);
      else if (key === "n") openNew();
      else if (event.key === "ArrowLeft") go(view, shiftAgendaDate(view, date, -1));
      else if (event.key === "ArrowRight") go(view, shiftAgendaDate(view, date, 1));
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  async function save({ item, move, undo, to }: PendingMove, notify: boolean) {
    setError(null);
    place(item.id, to);
    const result = await moveAgendaItem(move, notify);
    if (result.error) {
      place(item.id, null);
      setError(result.error);
      return;
    }
    setToast({
      text: tb.move.moved,
      undo: undo
        ? async () => {
            place(item.id, { start: item.start, durationMinutes: item.durationMinutes });
            const back = await moveAgendaItem(undo, notify);
            setToast(back.error ? null : { text: tb.move.undone });
            if (back.error) {
              place(item.id, to);
              setError(back.error);
            }
          }
        : undefined,
    });
  }

  function onMove(
    item: AgendaItem,
    to: { date: string; startMinutes: number; durationMinutes: number },
  ) {
    const move = movedItem(item, to);
    if (!move || !editable) return;
    const at = parisDateTime(new Date(item.start));
    const undo = movedItem(item, {
      date: at.date,
      startMinutes: at.minutes,
      durationMinutes: item.durationMinutes,
    });
    const placement = {
      start: parisLocalToDate(to.date, minutesToTime(to.startMinutes)).toISOString(),
      durationMinutes: to.durationMinutes,
    };
    if (item.kind === "visite" || item.kind === "chantier") {
      setConfirm({ item, move, undo, to: placement, notify: true });
      return;
    }
    startTransition(() => save({ item, move, undo, to: placement }, false));
  }

  const title = (() => {
    if (view === "jour") return formatDayLong(date);
    const month = (view === "semaine" ? (days[3] ?? date) : date).slice(0, 7);
    const name = formatMonthName(month);
    return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${month.slice(0, 4)}`;
  })();
  const subtitle = (() => {
    if (view === "jour") {
      const h = dayHeadline(items, date);
      const trip = dayTravel(
        routes,
        items
          .filter((i) => mine(i) && parisDateTime(new Date(i.start)).date === date)
          .map((i) => i.id),
      );
      return [
        date === today ? tb.today : null,
        tb.summary(h.visits, h.chantiers),
        trip.minutes > 0 && trip.firstDepart
          ? tb.travel.day(formatDuration(trip.minutes), formatTime(trip.firstDepart))
          : h.first
            ? tb.firstAt(h.first.replace(":", "h"))
            : null,
      ]
        .filter(Boolean)
        .join(" · ");
    }
    if (view === "semaine") {
      const visits = items.filter((i) => i.kind === "visite").length;
      const work = items.filter((i) => i.kind === "chantier").length;
      return `${tb.weekNumber(isoWeek(date))} · ${formatDayMonth(days[0] ?? date)} – ${formatDayMonth(days[6] ?? date)} · ${tb.summary(visits, work)}`;
    }
    if (view === "liste")
      return `${formatDayMonth(days[0] ?? date)} – ${formatDayMonth(days.at(-1) ?? date)}`;
    return tb.summary(
      items.filter((i) => i.kind === "visite" && i.start.slice(0, 7) === date.slice(0, 7)).length,
      items.filter((i) => i.kind === "chantier" && i.start.slice(0, 7) === date.slice(0, 7)).length,
    );
  })();

  // Téléphone (F-204) : semaine du jour choisi, résumés de la semaine et du jour.
  const week = view === "semaine" ? days : weekDates(date);
  const ofDay = (d: string) => items.filter((i) => parisDateTime(new Date(i.start)).date === d);
  const mobileSummary = (d: string) => {
    const h = dayHeadline(items, d);
    const trip = dayTravel(
      routes,
      ofDay(d)
        .filter(mine)
        .map((i) => i.id),
    );
    return (
      [
        tb.daySummary(h.visits, h.chantiers, h.proposed),
        trip.minutes > 0 && trip.firstDepart
          ? tb.travel.day(formatDuration(trip.minutes), formatTime(trip.firstDepart))
          : h.first
            ? tb.firstAt(h.first.replace(":", "h"))
            : "",
      ]
        .filter(Boolean)
        .join(" · ") || tb.summary(0, 0)
    );
  };
  const weekItems = items.filter((i) => week.includes(parisDateTime(new Date(i.start)).date));
  const weekTrip = dayTravel(
    routes,
    weekItems.filter(mine).map((i) => i.id),
  );
  const weekSummary = [
    tb.summary(
      weekItems.filter((i) => i.kind === "visite").length,
      weekItems.filter((i) => i.kind === "chantier").length,
    ),
    weekTrip.minutes > 0 ? tb.travel.week(formatDuration(weekTrip.minutes)) : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const dayViews = view === "jour" || view === "semaine";

  const grid = (gridDays: readonly string[], bare = false) => (
    <TimeGrid
      days={gridDays}
      hours={hours}
      absences={absences}
      items={visible}
      today={today}
      now={now}
      canEdit={editable}
      selectedId={selectedId}
      onSelect={(item) => setSelectedId(item.id)}
      onCreate={(d) => editable && setEditor({ mode: "create", ...d })}
      onMove={onMove}
      weekdayLabels={t.weekdaysShort}
      routes={routes}
      chantiers={chantierLooks}
      lanes={gridDays.length === 1 && !bare ? lanes : undefined}
      bare={bare}
    />
  );

  const panel = selected && (
    <ItemPanel
      key={selected.id}
      item={selected}
      info={selected.chantierId ? (chantierInfo[selected.chantierId] ?? null) : null}
      base={base}
      canEdit={editable}
      onEdit={(item) => {
        setSelectedId(null);
        setEditor({ mode: "edit", item, repeatUntil: item.repeatUntil ?? null });
      }}
      onDeleted={(text) => {
        setSelectedId(null);
        setToast({ text });
      }}
      onClose={() => setSelectedId(null)}
      inline={isWide}
      travel={routes.get(selected.id) ?? null}
      canNotify={!example && parisDateTime(new Date(selected.start)).date === today}
      example={example}
      onNotified={(text) => setToast({ text })}
      now={now}
      onVisitCancelled={(text, proposeFor) => {
        setSelectedId(null);
        if (text) setToast({ text });
        setSlotsFor(proposeFor);
      }}
    />
  );

  return (
    <main className="relative flex-1" aria-busy={busy || undefined}>
      {busy && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-0.5 animate-pulse bg-primary/70"
        />
      )}
      <h1 className="sr-only">{t.title}</h1>
      <div className="mx-auto flex w-full max-w-[110rem] gap-6 px-4 py-6 sm:px-6 lg:py-8">
        <SideColumn
          date={date}
          today={today}
          rangeDays={days}
          items={items}
          layers={layers}
          onToggleLayer={toggleLayer}
          pending={pending}
          hrefFor={hrefFor}
          canEdit={canEdit}
          example={example}
          availability={availability}
          onNew={() => openNew()}
          weekdayInitials={t.weekdayInitials}
          narrow={Boolean(isWide && selected)}
        />

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {/* Barre d'outils (sur téléphone, la vue Jour a la sienne). */}
          <div className={`flex flex-wrap items-center gap-3 ${dayViews ? "max-lg:hidden" : ""}`}>
            <NavLink
              href={hrefFor(view, today)}
              scroll={false}
              className="inline-flex min-h-9 items-center rounded-pill border border-border-strong bg-surface px-3.5 text-sm font-semibold hover:bg-background"
            >
              {tb.today}
            </NavLink>
            <span className="flex">
              <NavLink
                href={hrefFor(view, shiftAgendaDate(view, date, -1))}
                scroll={false}
                aria-label={tb.previous}
                className="inline-flex size-9 items-center justify-center rounded-full hover:bg-background"
              >
                <ChevronLeft aria-hidden="true" className="size-5" />
              </NavLink>
              <NavLink
                href={hrefFor(view, shiftAgendaDate(view, date, 1))}
                scroll={false}
                aria-label={tb.next}
                className="inline-flex size-9 items-center justify-center rounded-full hover:bg-background"
              >
                <ChevronRight aria-hidden="true" className="size-5" />
              </NavLink>
            </span>
            <div className="flex min-w-0 flex-col">
              <h2 className="truncate text-[1.375rem] leading-tight first-letter:uppercase sm:text-2xl">
                {title}
              </h2>
              <p className="truncate text-[0.8125rem] text-muted-foreground">{subtitle}</p>
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <label className="relative max-sm:hidden">
                <span className="sr-only">{tb.searchLabel}</span>
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={tb.searchPlaceholder}
                  className="h-9 w-52 rounded-pill border border-border bg-surface pr-3 pl-9 text-base sm:text-sm"
                />
              </label>
              <nav
                aria-label={tb.viewsLabel}
                className="flex gap-0.5 rounded-pill border border-border bg-surface p-0.5"
              >
                {(["jour", "semaine", "mois", "liste"] as const).map((v) => (
                  <NavLink
                    key={v}
                    href={hrefFor(v, date)}
                    scroll={false}
                    aria-current={v === view ? "page" : undefined}
                    className={`inline-flex h-8 items-center rounded-pill px-3.5 text-sm font-medium ${v === "semaine" ? "max-lg:hidden" : ""} ${
                      v === view
                        ? "bg-foreground font-semibold text-surface"
                        : "hover:bg-background"
                    }`}
                  >
                    {tb.views[v]}
                  </NavLink>
                ))}
              </nav>
              {canEdit && (
                <Link
                  href={(example ? "#" : "/pro/agenda/disponibilites") as Route}
                  className="inline-flex h-9 items-center rounded-pill border border-border bg-surface px-3.5 text-sm font-medium hover:bg-background xl:hidden"
                >
                  {tb.availability}
                </Link>
              )}
              {editable && (
                <button
                  type="button"
                  onClick={() => openNew()}
                  aria-label={tb.newItem}
                  className="inline-flex size-9 items-center justify-center rounded-full bg-primary text-white shadow-raised max-lg:hidden xl:hidden"
                >
                  <Plus aria-hidden="true" className="size-5" />
                </button>
              )}
            </div>
          </div>

          {/* Légende des couleurs franches (F-333). */}
          <AgendaLegend hidden={new Set(LAYERS.filter((l) => !layers.has(l)))} />

          {slotsFor && (
            <div ref={slotsRef} className="scroll-mt-24">
              <SlotsPicker
                key={slotsFor}
                chantierId={slotsFor}
                onDone={() => {
                  setSlotsFor(null);
                  setToast({ text: tb.panel.proposed });
                }}
                onClose={() => setSlotsFor(null)}
              />
            </div>
          )}

          {canEdit && hours.length === 0 && (
            <Alert tone="info">
              {t.hoursMissing}{" "}
              <TextLink href="/pro/agenda/disponibilites#horaires">{t.setHours}</TextLink>
            </Alert>
          )}
          {error && <Alert tone="error">{error}</Alert>}
          {query && visible.length === 0 && (
            <p className="text-sm text-muted-foreground">{tb.searchEmpty}</p>
          )}

          <div className="flex min-w-0 gap-6">
            <div className="min-w-0 flex-1">
              {dayViews && (
                <div className="lg:hidden">
                  <MobileDay
                    week={week}
                    selected={week.includes(mobileDay) ? mobileDay : (week[0] ?? date)}
                    onSelect={setMobileDay}
                    today={today}
                    items={visible}
                    weekSummary={weekSummary}
                    daySummary={mobileSummary(
                      week.includes(mobileDay) ? mobileDay : (week[0] ?? date),
                    )}
                    hrefFor={hrefFor}
                    previousWeek={shiftAgendaDate("semaine", date, -1)}
                    nextWeek={shiftAgendaDate("semaine", date, 1)}
                    availabilityHref={
                      canEdit ? (example ? "#" : "/pro/agenda/disponibilites") : null
                    }
                  >
                    {grid([week.includes(mobileDay) ? mobileDay : (week[0] ?? date)], true)}
                  </MobileDay>
                </div>
              )}
              {view === "jour" && (
                <div className="max-lg:hidden">
                  {team && (
                    <div
                      role="group"
                      aria-label={tb.team.label}
                      className="mb-3 flex w-fit gap-0.5 rounded-pill border border-border bg-surface p-0.5"
                    >
                      {([false, true] as const).map((on) => (
                        <button
                          key={String(on)}
                          type="button"
                          aria-pressed={teamView === on}
                          onClick={() => setTeamView(on)}
                          className={`inline-flex h-8 items-center rounded-pill px-3.5 text-sm font-medium ${
                            teamView === on
                              ? "bg-foreground font-semibold text-surface"
                              : "hover:bg-background"
                          }`}
                        >
                          {on ? tb.team.all : tb.team.me}
                        </button>
                      ))}
                    </div>
                  )}
                  {grid([date])}
                </div>
              )}
              {view === "semaine" && <div className="max-lg:hidden">{grid(days)}</div>}
              {view === "mois" && (
                <MonthView
                  weeks={monthWeeks(date)}
                  month={date.slice(0, 7)}
                  today={today}
                  items={visible}
                  absences={absences}
                  freeDays={new Set(monthStats?.freeDays ?? [])}
                  selectedDate={date}
                  onOpenDay={(d) => go("jour", d)}
                  onSelect={(item) => setSelectedId(item.id)}
                  weekdayLabels={t.weekdaysShort}
                />
              )}
              {view === "liste" && (
                <ListView
                  days={days}
                  today={today}
                  items={visible}
                  onSelect={(item) => setSelectedId(item.id)}
                />
              )}
              {editable && (view === "jour" || view === "semaine") && (
                <p className="mt-3 text-[0.8125rem] text-muted-foreground max-lg:hidden">
                  {tb.hint.create} {tb.hint.move}
                </p>
              )}
            </div>

            {/* Fiche à droite (grand écran) ou résumé du mois. */}
            {isWide && panel ? (
              <aside className="w-[24rem] shrink-0 self-start rounded-card border border-border bg-surface">
                {panel}
              </aside>
            ) : (
              view === "mois" &&
              monthStats && (
                <aside className="flex w-72 shrink-0 flex-col gap-4 self-start rounded-card border border-border bg-surface p-5 max-xl:hidden">
                  <h2 className="text-lg">
                    {tb.monthTitle(
                      formatMonthName(date.slice(0, 7)).replace(/^./, (c) => c.toUpperCase()),
                    )}
                  </h2>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(
                      [
                        [monthStats.visits, tb.monthStats.visits],
                        [monthStats.chantiers, tb.monthStats.chantiers],
                        [`${monthStats.workDays} j`, tb.monthStats.workDays],
                        [
                          monthStats.freeDays.filter((d) => d.startsWith(date.slice(0, 7))).length,
                          tb.monthStats.freeDays,
                        ],
                      ] as const
                    ).map(([v, l]) => (
                      <div key={l} className="flex flex-col rounded-xl bg-background p-3">
                        <span className="font-display text-2xl font-bold">{v}</span>
                        <span className="text-[0.8125rem] text-muted-foreground">{l}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-col gap-2.5">
                    <h3 className="font-sans text-sm font-bold">{tb.fillTitle}</h3>
                    {monthStats.fills.map((f) => (
                      <div key={f.monday} className="flex flex-col gap-1">
                        <span className="flex justify-between text-[0.8125rem]">
                          <span>{tb.fillWeek(isoWeek(f.monday))}</span>
                          <b>{f.percent} %</b>
                        </span>
                        <span className="block h-2 overflow-hidden rounded-full bg-border/60">
                          <span
                            className={`block h-full rounded-full ${f.percent >= 85 ? "bg-warning" : "bg-success"}`}
                            style={{ width: `${f.percent}%` }}
                          />
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-col gap-1 rounded-card bg-success-soft p-3.5">
                    <b className="text-sm text-success">
                      {monthStats.nextFree
                        ? tb.nextFree(formatDayLong(monthStats.nextFree))
                        : tb.noFreeDay}
                    </b>
                    {monthStats.nextFree && (
                      <span className="text-[0.8125rem] text-label">{tb.nextFreeText}</span>
                    )}
                  </div>
                </aside>
              )
            )}
          </div>
        </div>
      </div>

      {/* Fiche en tiroir (téléphone, tablette). */}
      {!isWide && selected && (
        <Drawer
          open
          onClose={() => setSelectedId(null)}
          title={titleOfDrawer(selected)}
          backLabel={tb.panel.close}
        >
          {panel}
        </Drawer>
      )}

      {editor && (
        <ItemEditor
          open={editor}
          onClose={() => setEditor(null)}
          onSaved={(text) => {
            setEditor(null);
            setToast({ text });
          }}
          requests={requests}
          chantiers={chantiers}
          hours={hours}
          absences={absences}
          items={items}
        />
      )}

      {confirm && (
        <Drawer
          open
          onClose={() => setConfirm(null)}
          title={
            confirm.item.kind === "visite"
              ? tb.move.titleVisit(clientOf(confirm.item, chantierInfo))
              : tb.move.titleWorkDay
          }
          backLabel={tb.move.cancel}
        >
          <MoveSummary move={confirm.move} item={confirm.item} />
          {confirm.item.kind === "chantier" ? (
            <label className="flex items-center gap-2.5 text-sm font-medium">
              <input
                type="checkbox"
                checked={confirm.notify}
                onChange={(e) => setConfirm({ ...confirm, notify: e.target.checked })}
                className="size-4 accent-primary"
              />
              {tb.move.notify(clientOf(confirm.item, chantierInfo))}
            </label>
          ) : (
            <p className="text-sm text-muted-foreground">
              {tb.move.notifyVisit(clientOf(confirm.item, chantierInfo))}
            </p>
          )}
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={() => setConfirm(null)}>
              {tb.move.cancel}
            </Button>
            <Button
              type="button"
              onClick={() => {
                const c = confirm;
                setConfirm(null);
                startTransition(() => save(c, c.item.kind === "chantier" && c.notify));
              }}
            >
              {confirm.item.kind === "visite" || confirm.notify
                ? tb.move.confirmNotify
                : tb.move.confirm}
            </Button>
          </div>
        </Drawer>
      )}

      {/* Ajouter (téléphone) : bouton rond flottant. */}
      {editable && (
        <button
          type="button"
          onClick={() =>
            openNew(dayViews ? (week.includes(mobileDay) ? mobileDay : date) : undefined)
          }
          aria-label={tb.newItem}
          className="fixed right-5 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-30 inline-flex size-14 items-center justify-center rounded-full bg-primary text-white shadow-raised focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none lg:hidden"
        >
          <Plus aria-hidden="true" className="size-6" />
        </button>
      )}

      {toast && (
        <div role="status" className="fixed inset-x-0 bottom-6 z-50 flex justify-center px-4">
          <div className="flex items-center gap-4 rounded-pill bg-foreground px-5 py-3 text-sm font-medium text-surface shadow-raised">
            {toast.text}
            {toast.undo && (
              <button
                type="button"
                onClick={() => {
                  const undo = toast.undo;
                  setToast(null);
                  if (undo) startTransition(undo);
                }}
                className="font-bold text-primary-softer underline-offset-2 hover:underline"
              >
                {tb.move.undo}
              </button>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

const clientOf = (item: AgendaItem, info: Record<string, AgendaChantierInfo>) =>
  (item.chantierId && info[item.chantierId]?.client) || "";

const titleOfDrawer = (item: AgendaItem) =>
  item.secretary ? t.details.secretaryKind : (t.kinds[item.kind] ?? "");

/** « Lun. 30 nov. · 13h00 → jeu. 3 déc. · 15h30 ». */
function MoveSummary({ move, item }: { move: AgendaMove; item: AgendaItem }) {
  const before = parisDateTime(new Date(item.start));
  const time = move.kind === "visite" ? move.time : move.start;
  return (
    <p className="flex flex-wrap items-center gap-2 text-[0.9375rem]">
      <span className="text-muted-foreground line-through first-letter:uppercase">
        {formatDayLong(before.date)} · {minutesToTime(before.minutes).replace(":", "h")}
      </span>
      <ChevronRight aria-hidden="true" className="size-4" />
      <b className="first-letter:uppercase">
        {formatDayLong(move.date)} · {time.replace(":", "h")}
      </b>
    </p>
  );
}
