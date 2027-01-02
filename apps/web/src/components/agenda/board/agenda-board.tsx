"use client";

import {
  canMoveItem,
  AGENDA_VIEWS,
  absenceOn,
  addressWithPlace,
  blockDays,
  dayRoutes,
  firstFreeStart,
  freeUpDays,
  isEmptyChange,
  minutesToTime,
  movedItem,
  nextAgendaItem,
  parisDateTime,
  parisLocalToDate,
  shiftAgendaDate,
  type AgendaMove,
  type AgendaView,
  type AvailabilityStatus,
  type DayPart,
  type DaysOffChange,
  type HoursRange,
  type Route as TravelRoute,
  type WorksSource,
} from "@menao/core";
import {
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { availabilityLabel } from "@/components/agenda/availability-label";
import { Drawer } from "@/components/drawer";
import { SlotsPicker } from "@/components/messages/rich";
import { Alert, Button, TextLink, buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { reachServer } from "@/lib/reach-server";
import { useArrival } from "@/lib/use-arrival";
import type {
  AgendaAbsence,
  AgendaChantierInfo,
  AgendaChoice,
  AgendaItem,
  AgendaPoint,
  AgendaTeam,
} from "@/lib/artisan/agenda";
import { moveAgendaItem, saveDaysOff } from "@/lib/artisan/agenda-board-actions";
import { formatDayLong, formatMonthName, formatWeekdayDayMonth } from "@/lib/format";
import { DaysOffBar } from "./days-off-bar";
import type { NextUp } from "./item-card";
import { ItemEditor, type CheckedDays, type EditorOpen } from "./item-editor";
import { ItemPanel } from "./item-panel";
import { placeOf, titleOf, townOf, type AgendaChantierLook } from "./look";
import { MonthGrid, MonthPicker } from "./month-view";
import { NavLink, useAgendaNavigate } from "./nav";
import { WeatherSource } from "@/components/pro/live/weather-line";
import type { AnyRoute } from "@/lib/route";
import { PlanningList, periodText } from "./planning-list";
import { SearchDrawer } from "./search-drawer";
import { WeekColumns } from "./week-columns";
import { WorksView } from "./works-view";

const t = fr.pro.agenda;
const tb = t.board;
const UNDO_MS = 10_000;

type Toast = { text: string; undo?: () => Promise<void> };
type Placement = { start: string; durationMinutes: number };
type PendingMove = {
  item: AgendaItem;
  move: AgendaMove;
  undo: AgendaMove | null;
  to: Placement;
};

/** Liste du téléphone et de la tablette : jours lus et suite à la demande. */
export type AgendaFeed = {
  /** Jours lus, dans l'ordre, par semaines entières ; premier jour montré. */
  days: readonly string[];
  from: string;
  onMore: (() => void) | null;
  onEarlier: (() => void) | null;
};

const WIDE = "(min-width: 1280px)";
/** Ordinateur : colonnes ; téléphone et tablette : liste. Null tant que l'écran n'est pas connu. */
export const useWide = () =>
  useSyncExternalStore<boolean | null>(
    (callback) => {
      const media = window.matchMedia(WIDE);
      media.addEventListener("change", callback);
      return () => media.removeEventListener("change", callback);
    },
    () => window.matchMedia(WIDE).matches,
    () => null,
  );

const iconButton =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

/**
 * Agenda de l'artisan (F-450, ADR 0612) : deux vues seulement. « Planning » : la semaine en
 * colonnes sur ordinateur, une liste qui défile sur téléphone et tablette. « Mois » : le
 * calendrier, pour changer de semaine. Toucher un rendez-vous ouvre sa fiche, toucher un jour libre
 * ajoute.
 */
export function AgendaBoard({
  view,
  date,
  today,
  now,
  days,
  feed,
  hours,
  absences,
  items: loadedItems,
  searchItems,
  onSearch,
  checked = null,
  onCheck,
  onChanged,
  requests,
  chantiers,
  chantierInfo,
  chantierLooks,
  works,
  nextFree,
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
  /** Jours de la semaine ou du mois affiché. */
  days: string[];
  feed: AgendaFeed;
  hours: HoursRange[];
  absences: AgendaAbsence[];
  items: AgendaItem[];
  /** Où chercher ; null tant que ça se lit (lecture demandée par `onSearch`). */
  searchItems: readonly AgendaItem[] | null;
  onSearch?: () => void;
  /** Jours choisis dans le formulaire, une fois lus (lecture demandée par `onCheck`). */
  checked?: CheckedDays | null;
  onCheck?: (first: string, last: string) => void;
  /** Après un enregistrement : relire l'agenda. */
  onChanged?: () => void;
  requests: AgendaChoice[];
  chantiers: AgendaChoice[];
  chantierInfo: Record<string, AgendaChantierInfo>;
  /** Métier et photo des chantiers (lot 103). */
  chantierLooks?: Record<string, AgendaChantierLook>;
  /** Chantiers de l'artisan (vue Chantiers). */
  works: readonly WorksSource[];
  /** Prochain jour travaillé sans rien d'inscrit (vue Mois). */
  nextFree: string | null;
  availability: AvailabilityStatus;
  /** Patron et chef d'équipe (ADR 0241) ; l'ouvrier voit, en lecture. */
  canEdit: boolean;
  /** Pages d'exemple (ADR 0184) : tout se voit, rien ne s'enregistre. */
  example?: boolean;
  base?: string;
  /** Point de départ et lieux des chantiers : temps de route estimés (F-203). */
  travel?: { home: AgendaPoint | null; points: Record<string, AgendaPoint> } | null;
  /** Membres et chantiers attribués (F-203). */
  team?: AgendaTeam | null;
  /** Période en cours de lecture (mode appli) : fine barre en haut de l'agenda. */
  busy?: boolean;
}) {
  const router = useRouter();
  const editable = canEdit && !example;
  const wide = useWide();
  const [person, setPerson] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<AgendaItem | null>(null);
  const [editor, setEditor] = useState<EditorOpen | null>(null);
  const [confirm, setConfirm] = useState<(PendingMove & { notify: boolean }) | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  // Créneaux à proposer tout de suite après une visite annulée ou à décaler (F-333).
  const [slotsFor, setSlotsFor] = useState<string | null>(null);
  const slotsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (slotsFor) slotsRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [slotsFor]);
  // Jours choisis dans la vue Mois pour les bloquer ou les libérer (F-469) ; null : on consulte.
  const [pickedDays, setPicked] = useState<string[] | null>(null);
  const [savingDays, setSavingDays] = useState(false);
  const picked = view === "mois" && editable ? pickedDays : null;
  const [error, setError] = useState<string | null>(null);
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
    navigate ? navigate(hrefFor(v, d)) : router.push(hrefFor(v, d) as AnyRoute, { scroll: false });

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
        has: (i: AgendaItem) => !isWork(i) || assignedTo(i).length === 0,
      },
      ...team.members.map((m) => ({
        key: m.userId,
        title: m.name || (tb.team.roles[m.role] ?? m.role),
        has: (i: AgendaItem) => isWork(i) && assignedTo(i).includes(m.userId),
      })),
    ];
  }, [team]);
  const chosen = people?.find((p) => p.key === person) ?? null;
  const visible = useMemo(() => (chosen ? items.filter(chosen.has) : items), [items, chosen]);
  // Client et ville ; dans une équipe, qui s'en charge (sauf quand une seule personne est affichée).
  const detailOf = (item: AgendaItem) => {
    const who = people && !chosen ? people.slice(1).filter((p) => p.has(item)) : [];
    return (
      [clientOf(item, chantierInfo), townOf(item), who.map((p) => p.title).join(", ")]
        .filter(Boolean)
        .join(" · ") || null
    );
  };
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
  // Prochain rendez-vous du jour : celui de la personne affichée, du patron sinon.
  const mine = chosen ?? people?.[0];
  const nextItem = nextAgendaItem(mine ? items.filter(mine.has) : items, now);
  const next: NextUp | null = nextItem && {
    travel: new Date(nextItem.start) > now ? (routes.get(nextItem.id) ?? null) : null,
    where: whereOf(nextItem, chantierInfo),
  };
  const openItem = selected ? (items.find((i) => i.id === selected.id) ?? selected) : null;

  function openNew(d: string, chantierId?: string, kind?: "creneau") {
    if (!editable) return;
    setEditor({
      mode: "create",
      date: d,
      chantierId,
      kind,
      startMinutes: firstFreeStart({ date: d, hours, absences, items, now: new Date() }),
    });
  }
  const newDay = days.includes(today) || date < today ? today : date;
  // « Bloquer un créneau » du bouton « + » (F-454).
  useArrival("ajouter", () => openNew(newDay, undefined, "creneau"));

  /** Enregistre des jours bloqués ou libérés, avec « Annuler ». */
  async function changeDays(change: DaysOffChange, text: string) {
    if (savingDays || isEmptyChange(change)) return;
    setError(null);
    setSavingDays(true);
    const result = await saveDaysOff(change).catch(() => ({
      error: fr.errors.generic,
      undo: null,
    }));
    setSavingDays(false);
    onChanged?.();
    if (result.error) {
      setError(result.error);
      return;
    }
    setPicked(null);
    const { undo } = result;
    setToast({
      text,
      undo: undo
        ? async () => {
            const back = await saveDaysOff(undo).catch(() => ({ error: fr.errors.generic }));
            onChanged?.();
            if (back.error) setError(back.error);
            else setToast({ text: tb.daysOff.undone });
          }
        : undefined,
    });
  }
  const freeDaysOff = (chosenDays: readonly string[]) => {
    const absent = chosenDays.filter((d) => absenceOn(absences, d));
    void changeDays(freeUpDays({ days: absent, absences, today }), tb.daysOff.freed(absent.length));
  };
  const blockDaysOff = (part: DayPart, label: string) => {
    const free = (picked ?? []).filter((d) => !absenceOn(absences, d));
    void changeDays(
      blockDays({ days: free, part, label, absences, hours }),
      tb.daysOff.blocked[part](free.length),
    );
  };
  const daysOffBar = picked && (
    <DaysOffBar
      days={picked}
      absences={absences}
      items={items}
      busy={savingDays}
      onBlock={blockDaysOff}
      onFree={() => freeDaysOff(picked)}
      onClose={() => setPicked(null)}
    />
  );

  // Clavier : T (aujourd'hui), N (ajouter), ← → (période).
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (editor || confirm || selected || searching) return;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)))
        return;
      const key = event.key.toLowerCase();
      if (key === "escape" && picked) setPicked(null);
      else if (key === "t") go(view, today);
      else if (key === "n") openNew(newDay);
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
    const result = await reachServer(moveAgendaItem(move, notify));
    if (result.error) {
      place(item.id, null);
      setError(result.error);
      return;
    }
    onChanged?.();
    setToast({
      text: "unnotified" in result && result.unnotified ? tb.editor.savedUnnotified : tb.move.moved,
      undo: undo
        ? async () => {
            place(item.id, { start: item.start, durationMinutes: item.durationMinutes });
            const back = await reachServer(moveAgendaItem(undo, notify));
            setToast(back.error ? null : { text: tb.move.undone });
            if (back.error) {
              place(item.id, to);
              setError(back.error);
            } else onChanged?.();
          }
        : undefined,
    });
  }

  /** Carte glissée sur un autre jour : même heure, même durée. */
  function onMoveDay(item: AgendaItem, day: string) {
    const at = parisDateTime(new Date(item.start));
    const same = { startMinutes: at.minutes, durationMinutes: item.durationMinutes };
    const move = movedItem(item, { date: day, ...same });
    if (!move || !editable) return;
    const undo = movedItem(item, { date: at.date, ...same });
    const to = {
      start: parisLocalToDate(day, minutesToTime(at.minutes)).toISOString(),
      durationMinutes: item.durationMinutes,
    };
    if (item.kind === "visite" || item.kind === "chantier") {
      setConfirm({ item, move, undo, to, notify: true });
      return;
    }
    startTransition(() => save({ item, move, undo, to }, false));
  }

  const monthTitle = `${formatMonthName(date.slice(0, 7))} ${date.slice(0, 4)}`;
  const period =
    view === "semaine" ? periodText(days[0] ?? date, days[days.length - 1] ?? date) : monthTitle;
  const away = view === "mois" ? !date.startsWith(today.slice(0, 7)) : !days.includes(today);
  const assigned = chosen && team ? works.filter((w) => chosen.has(asItem(w))) : works;
  const availabilityHref = (example ? "#" : "/pro/agenda/disponibilites") as AnyRoute;
  const withdrawn = availability.kind !== "disponible";
  const listOnly = view !== "mois";

  const row = {
    today,
    looks: chantierLooks,
    detailOf,
    nextId: nextItem?.id ?? null,
    next,
    canEdit: editable,
    onOpen: setSelected,
    onAdd: openNew,
  };

  return (
    <main className="relative flex-1" aria-busy={busy || undefined}>
      {busy && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-0.5 animate-pulse bg-primary/70"
        />
      )}
      <div
        className={`mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 sm:px-6 lg:py-8 xl:max-w-app xl:px-10`}
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-4">
          {/* Téléphone (F-456) : le titre seul, puis les vues, la recherche et les disponibilités. */}
          <h1 className="text-[2rem] leading-[1.05] max-lg:w-full sm:text-[2.5rem]">{t.title}</h1>
          <div className="ml-auto flex items-center gap-2 max-lg:order-2">
            <button
              type="button"
              onClick={() => {
                onSearch?.();
                setSearching(true);
              }}
              aria-label={tb.searchLabel}
              title={tb.searchLabel}
              className={iconButton}
            >
              <Search aria-hidden="true" className="size-5" />
            </button>
            {canEdit && (
              <Link
                href={availabilityHref}
                title={availabilityLabel(availability)}
                className={`${iconButton} relative xl:w-auto xl:gap-2 xl:px-4`}
              >
                <SlidersHorizontal aria-hidden="true" className="size-5" />
                <span className="text-[0.9375rem] font-semibold max-xl:sr-only">
                  {tb.availability}
                </span>
                {withdrawn && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 right-0 size-3 rounded-full border-2 border-surface bg-warning"
                  />
                )}
              </Link>
            )}
            {view === "mois" && editable && (
              <button
                type="button"
                aria-pressed={picked !== null}
                onClick={() => setPicked(picked ? null : [])}
                className={`${iconButton.replace("size-11", "h-11")} gap-2 px-4 text-[0.9375rem] font-semibold aria-pressed:border-primary aria-pressed:bg-primary-softer aria-pressed:text-primary-strong max-xl:hidden`}
              >
                <CalendarOff aria-hidden="true" className="size-5" />
                {tb.daysOff.start}
              </button>
            )}
            {editable && (
              <button
                type="button"
                onClick={() => openNew(newDay)}
                className={`${buttonClasses({ block: false })} min-h-11 px-4 max-lg:hidden`}
              >
                <Plus aria-hidden="true" className="size-5" />
                {tb.newItem}
              </button>
            )}
          </div>

          <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-3 max-lg:contents">
            <nav
              aria-label={tb.viewsLabel}
              className="grid grid-cols-3 gap-1 rounded-pill bg-border/45 p-1 max-lg:order-1 max-sm:flex-1 max-sm:grid-cols-[repeat(3,auto)] xl:order-last xl:ml-auto"
            >
              {AGENDA_VIEWS.map((v) => (
                <NavLink
                  key={v}
                  href={hrefFor(v, date)}
                  scroll={false}
                  aria-current={v === view ? "page" : undefined}
                  className={`inline-flex min-h-10 items-center justify-center rounded-pill px-4 text-[0.9375rem] font-semibold max-sm:px-2 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                    v === view
                      ? "bg-surface text-foreground shadow-card"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tb.views[v]}
                </NavLink>
              ))}
            </nav>
            {/* La liste défile : pas de période à changer sur téléphone et tablette. */}
            <div
              className={`flex min-w-0 items-center gap-1 max-lg:order-3 ${listOnly ? "max-xl:hidden" : "max-sm:w-full"}`}
            >
              <NavLink
                href={hrefFor(view, shiftAgendaDate(view, date, -1))}
                scroll={false}
                aria-label={tb.previous}
                className="-ml-2 inline-flex size-11 items-center justify-center rounded-full hover:bg-border/45 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
              >
                <ChevronLeft aria-hidden="true" className="size-5" />
              </NavLink>
              <h2 className="min-w-0 truncate text-lg first-letter:uppercase max-sm:flex-1 max-sm:text-center sm:text-xl">
                {period}
              </h2>
              <NavLink
                href={hrefFor(view, shiftAgendaDate(view, date, 1))}
                scroll={false}
                aria-label={tb.next}
                className="inline-flex size-11 items-center justify-center rounded-full hover:bg-border/45 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
              >
                <ChevronRight aria-hidden="true" className="size-5" />
              </NavLink>
              {/* Le mois n'a pas de jour où toucher « + », contrairement au planning. */}
              {editable && (
                <button
                  type="button"
                  onClick={() => openNew(newDay)}
                  aria-label={tb.newItem}
                  className={`${iconButton} lg:hidden`}
                >
                  <Plus aria-hidden="true" className="size-5" />
                </button>
              )}
            </div>
            {away && (
              <NavLink
                href={hrefFor(view, today)}
                scroll={false}
                className={`inline-flex min-h-11 items-center rounded-pill border border-border bg-surface px-4 text-[0.9375rem] font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none max-lg:order-3 ${view === "chantiers" ? "max-xl:hidden" : ""}`}
              >
                {tb.today}
              </NavLink>
            )}
            {view === "mois" && nextFree && (
              <p className="text-[0.9375rem] text-muted-foreground max-lg:order-3">
                {tb.nextFree}{" "}
                <NavLink
                  href={hrefFor("semaine", nextFree)}
                  scroll={false}
                  className="font-semibold text-primary-strong underline-offset-2 hover:underline"
                >
                  {formatWeekdayDayMonth(nextFree).toLowerCase()}
                </NavLink>
              </p>
            )}
            {people && (
              <label className="flex items-center gap-2 text-[0.9375rem] font-medium max-lg:order-3">
                <span className="sr-only">{tb.team.label}</span>
                <select
                  value={person ?? ""}
                  onChange={(e) => setPerson(e.target.value || null)}
                  className="min-h-11 rounded-pill border border-border bg-surface px-4 text-base font-semibold sm:text-[0.9375rem]"
                >
                  <option value="">{tb.team.all}</option>
                  {people.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>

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

        {view === "chantiers" && (
          <WorksView
            sources={assigned}
            date={date}
            today={today}
            looks={chantierLooks}
            base={base}
            canEdit={editable}
            plannable={new Set(chantiers.map((c) => c.id))}
            onPlan={(id) => openNew(today, id)}
            hrefFor={(d) => hrefFor("chantiers", d)}
          />
        )}
        {view !== "chantiers" && wide !== false && (
          <div className={wide === null ? "max-xl:hidden" : ""}>
            {view === "semaine" ? (
              <WeekColumns
                {...row}
                days={days}
                now={now}
                items={visible}
                hours={hours}
                absences={absences}
                canMove={(i) =>
                  canMoveItem(i, i.chantierId && chantierInfo[i.chantierId]?.status, now)
                }
                onMoveDay={onMoveDay}
              />
            ) : (
              <>
                <MonthGrid
                  date={date}
                  today={today}
                  items={visible}
                  absences={absences}
                  hrefFor={(d) => hrefFor("semaine", d)}
                  picked={picked}
                  onPick={editable ? setPicked : null}
                />
                {wide && daysOffBar && (
                  <div className="sticky bottom-4 z-10 mt-4">{daysOffBar}</div>
                )}
              </>
            )}
          </div>
        )}
        {view !== "chantiers" && wide !== true && (
          <div className={wide === null ? "xl:hidden" : ""}>
            {view === "semaine" ? (
              <PlanningList
                {...row}
                {...feed}
                now={now}
                items={visible}
                hours={hours}
                absences={absences}
              />
            ) : (
              <MonthPicker
                {...row}
                date={date}
                now={now}
                items={visible}
                hours={hours}
                absences={absences}
                picked={picked}
                onPick={editable ? setPicked : null}
                onFree={freeDaysOff}
                bar={daysOffBar}
              />
            )}
          </div>
        )}
        {view === "semaine" && <WeatherSource />}
      </div>

      {searching && (
        <SearchDrawer
          items={searchItems}
          clientOf={(item) => clientOf(item, chantierInfo)}
          detailOf={detailOf}
          onClose={() => setSearching(false)}
          onOpen={(item) => {
            setSearching(false);
            go("semaine", parisDateTime(new Date(item.start)).date);
            setSelected(item);
          }}
        />
      )}

      {openItem && (
        <Drawer
          open
          onClose={() => setSelected(null)}
          title={titleOf(openItem)}
          backLabel={tb.panel.close}
          side
        >
          <ItemPanel
            key={openItem.id}
            item={openItem}
            info={openItem.chantierId ? (chantierInfo[openItem.chantierId] ?? null) : null}
            base={base}
            canEdit={editable}
            onEdit={(item) => {
              setSelected(null);
              setEditor({ mode: "edit", item, repeatUntil: item.repeatUntil ?? null });
            }}
            onDeleted={(text, undo) => {
              onChanged?.();
              setSelected(null);
              setToast({
                text,
                undo: undo
                  ? async () => {
                      const back = await reachServer(undo());
                      onChanged?.();
                      if (back.error) setError(back.error);
                      else setToast({ text: tb.panel.restored });
                    }
                  : undefined,
              });
            }}
            travel={routes.get(openItem.id) ?? null}
            canNotify={!example && parisDateTime(new Date(openItem.start)).date === today}
            example={example}
            onNotified={(text) => {
              setSelected(null);
              setToast({ text });
            }}
            now={now}
            onVisitAnswered={onChanged}
            onVisitCancelled={(text, proposeFor) => {
              onChanged?.();
              setSelected(null);
              if (text) setToast({ text });
              setSlotsFor(proposeFor);
            }}
          />
        </Drawer>
      )}

      {editor && (
        <ItemEditor
          open={editor}
          onClose={() => setEditor(null)}
          onSaved={(text) => {
            onChanged?.();
            setEditor(null);
            setToast({ text });
          }}
          requests={requests}
          chantiers={chantiers}
          hours={hours}
          absences={absences}
          items={items}
          checked={checked}
          onCheck={onCheck}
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

/** Chantier vu comme un élément, pour savoir à qui il est attribué. */
const asItem = (w: WorksSource): AgendaItem => ({
  id: w.chantier_id,
  kind: "chantier",
  title: w.title,
  place: w.ville_nom,
  start: w.start_at ?? "",
  durationMinutes: 0,
  chantierId: w.chantier_id,
});

/** Où aller : l'adresse du chantier avec sa ville, sinon le lieu du créneau. */
function whereOf(item: AgendaItem, info: Record<string, AgendaChantierInfo>): string | null {
  const adresse = item.chantierId ? info[item.chantierId]?.adresse : null;
  // Adresse retirée de la mémoire de l'appareil (F-506) : pas d'itinéraire vers la ville seule.
  if (adresse === "") return null;
  return adresse ? addressWithPlace(adresse, item.place) : placeOf(item);
}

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
