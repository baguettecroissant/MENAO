"use client";

import {
  addDays,
  layoutDay,
  mondayOf,
  parisDayMinutes,
  parisToday,
  PLANNING_END,
  PLANNING_START,
  PLANNING_STEP,
  skyMoment,
  slotToIso,
  snapMinutes,
  weekdayOf,
  weekDates,
} from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Map as MapIcon, Navigation, Plus } from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { facadeOf } from "@/components/commercial/street/facades";
import { DayStreet } from "@/components/commercial/street/street";
import { PageLoading } from "@/components/page-loading";
import { fr } from "@/i18n/fr";
import { facadeTrade, type AgendaEntry } from "@/lib/commercial/agenda-data";
import { commercialQuery } from "@/lib/commercial/queries";
import { formatDayMonth, formatWeekdayDayMonth } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { useActs } from "../acts";
import { useAgenda, useTodo } from "../changes";
import { EntryRow, entrySub } from "../entry-row";
import { H2, Head, Page } from "../kit";
import { capital, dayName, entryName, hourOf, hourText, type Person } from "../people";
import { toPlace, useSheets, type Opened } from "../sheets";
import { Closed } from "./home-screen";

const t = fr.advisor.planning;
const noon = (day: string) => new Date(`${day}T12:00:00Z`);
const letters = new Intl.DateTimeFormat("fr-FR", { weekday: "short", timeZone: "UTC" });
const short = (day: string) => capital(letters.format(noon(day)).replace(".", ""));
const dayOf = (e: AgendaEntry) => parisDayMinutes(e.starts_at).day;
const DRAG_FROM = 7;

/** L'instant présent, relu chaque minute. */
function useNow(first: string) {
  const [now, setNow] = useState(first);
  useEffect(() => {
    const read = () => setNow(new Date().toISOString());
    read();
    const timer = setInterval(read, 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** « Ma semaine » (F-514) : la rue du jour au téléphone, la semaine à glisser à l'ordinateur. */
export function PlanningScreen() {
  const { data: view } = useQuery(commercialQuery("planning"));
  const entries = useAgenda(view?.entries);
  const todo = useTodo(view?.todo);
  const { sheet, open } = useSheets();
  const now = useNow(view?.now ?? "");
  const today = now ? parisToday(new Date(now)) : (view?.today ?? "");
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked ?? today;
  const byDay = useMemo(() => {
    const map = new Map<string, AgendaEntry[]>();
    for (const e of entries) {
      const key = dayOf(e);
      map.set(key, [...(map.get(key) ?? []), e]);
    }
    return map;
  }, [entries]);
  const people = useMemo(
    () =>
      toPlace(
        todo.filter((x) => !x.done),
        entries,
        now,
      ).slice(0, 8),
    [todo, entries, now],
  );
  if (!view || !day) return <PageLoading />;
  if (!view.active) return <Closed commercial={view.commercial} />;

  const week = weekDates(day);
  const monday = week[0] as string;
  const first = mondayOf(view.from);
  const thisWeek = monday === mondayOf(today);
  const shift = (n: number) => {
    const to = addDays(monday, n * 7);
    setPicked(to === mondayOf(today) ? today : to);
  };
  const of = (d: string) => byDay.get(d) ?? [];
  const list = of(day);
  const visits = list.filter((e) => e.kind === "rdv");
  const openEntry = (entry: AgendaEntry) => open({ kind: "entry", entry });
  const canRide = today === day && list.some((e) => ["rdv", "tournee"].includes(e.kind));
  const last = addDays(monday, 7) > view.to;

  const arrows = (
    <span className="wnav">
      <button
        type="button"
        className="rnd"
        aria-label={t.previous}
        disabled={monday <= first}
        onClick={() => shift(-1)}
      >
        <ChevronLeft aria-hidden="true" className="i" />
      </button>
      <button
        type="button"
        className="rnd"
        aria-label={t.next}
        disabled={last}
        onClick={() => shift(1)}
      >
        <ChevronRight aria-hidden="true" className="i" />
      </button>
    </span>
  );
  const ride = canRide ? (
    <Link href={"/commercial/en-tournee" as AnyRoute} className="btn p big full">
      <Navigation aria-hidden="true" className="i" />
      {t.ride}
    </Link>
  ) : null;
  const prepare = (
    <button
      type="button"
      className="btn big full"
      onClick={() => open({ kind: "tour", day: day >= today ? day : undefined })}
    >
      <MapIcon aria-hidden="true" className="i" />
      {t.prepare}
    </button>
  );

  return (
    <Page>
      <Head
        title={t.title}
        small={t.range(formatDayMonth(monday), formatDayMonth(week[6] as string))}
        right={
          <>
            {!thisWeek && (
              <button type="button" className="chip only-d" onClick={() => setPicked(null)}>
                {t.now}
              </button>
            )}
            <span className="only-d">{arrows}</span>
            <button
              type="button"
              className="rnd add"
              aria-label={t.add}
              onClick={() => open({ kind: "meeting", draft: { day: day >= today ? day : today } })}
            >
              <Plus aria-hidden="true" className="i" />
            </button>
          </>
        }
      />

      <div className="only-p grp wide-g">
        <div className="week">
          {week.map((d) => (
            <button
              key={d}
              type="button"
              className={d === today ? "now" : ""}
              aria-pressed={d === day}
              aria-label={formatWeekdayDayMonth(d)}
              onClick={() => setPicked(d)}
            >
              {short(d)}
              <b>{Number(d.slice(8))}</b>
              <i>
                {of(d)
                  .slice(0, 5)
                  .map((e) => (
                    <u key={e.id} />
                  ))}
              </i>
            </button>
          ))}
        </div>
        <H2 right={arrows}>{day === today ? t.today : formatWeekdayDayMonth(day)}</H2>
        {visits.length > 0 && (
          <DayStreet
            key={day}
            moment={skyMoment(new Date(now || view.now))}
            at={(() => {
              const next = visits.findIndex((e) => e.status !== "fait");
              return next < 0 ? visits.length - 0.55 : next;
            })()}
            shops={visits.map((e) => ({
              id: e.id,
              facade: facadeOf(facadeTrade(e)),
              lift: e.outcome === "inscrit" ? 1 : 0,
              name: entryName(e),
              hour: hourOf(e.starts_at),
              note: e.outcome ? fr.advisor.ride.outcomes[e.outcome] : null,
            }))}
            label={(shop) => `${shop.hour}, ${shop.name}`}
            onPick={(id) => {
              const entry = visits.find((e) => e.id === id);
              if (entry) openEntry(entry);
            }}
          />
        )}
        <div className="card">
          {list.map((e) => (
            <EntryRow key={e.id} entry={e} onOpen={openEntry} />
          ))}
          {list.length === 0 && (
            <div className="pad grp">
              <p className="muted">{t.empty}</p>
              {day >= today && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => open({ kind: "meeting", draft: { day } })}
                >
                  <Plus aria-hidden="true" className="i" />
                  {t.add}
                </button>
              )}
            </div>
          )}
        </div>
        {ride ?? (day >= today && prepare)}
        <H2>{t.wholeWeek}</H2>
        <div className="card">
          {week
            .filter((d) => weekdayOf(d) < 6 || of(d).length > 0)
            .map((d) => (
              <button
                key={d}
                type="button"
                className={`dayrow ${d === today ? "now" : ""}`}
                onClick={() => {
                  setPicked(d);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                <span className="dd">
                  {short(d)}
                  <b>{Number(d.slice(8))}</b>
                </span>
                <span className="mini">
                  {of(d).map((e) => (
                    <span key={e.id} className={`k-${e.kind}`}>
                      <b>{hourOf(e.starts_at)}</b>
                      {entryName(e)}
                    </span>
                  ))}
                  {of(d).length === 0 && <span className="muted">{t.nothing}</span>}
                </span>
              </button>
            ))}
        </div>
      </div>

      <div className="only-d cols cal-c">
        <WeekGrid
          week={week}
          today={today}
          now={now || view.now}
          of={of}
          people={people}
          open={open}
          aside={
            <>
              {ride}
              {prepare}
            </>
          }
        />
      </div>
      {sheet}
    </Page>
  );
}

type Drag = {
  x: number;
  y: number;
  moved: boolean;
  entry: AgendaEntry | null;
  person: Person | null;
  label: string;
};

/** La semaine à l'ordinateur : glisser un rendez-vous, ou quelqu'un de « À placer ». */
function WeekGrid({
  week,
  today,
  now,
  of,
  people,
  open,
  aside,
}: {
  week: string[];
  today: string;
  now: string;
  of: (day: string) => AgendaEntry[];
  people: Person[];
  open: (next: Opened) => void;
  aside: React.ReactNode;
}) {
  const acts = useActs();
  const grid = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number; label: string } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [held, setHeld] = useState<string | null>(null);
  // Vrai juste après un glisser : le clic qui suit n'ouvre rien.
  const justDragged = useRef(false);

  // Un rendez-vous très tôt ou très tard agrandit la journée affichée.
  const all = week.flatMap(of).map((e) => {
    const { minutes } = parisDayMinutes(e.starts_at);
    return { start: minutes, end: minutes + e.minutes };
  });
  const from = Math.min(PLANNING_START, ...all.map((e) => Math.floor(e.start / 60) * 60));
  const to = Math.min(
    24 * 60,
    Math.max(PLANNING_END, ...all.map((e) => Math.ceil(e.end / 60) * 60)),
  );
  const hours = (to - from) / 60;
  const clock = parisDayMinutes(now);

  const place = (clientX: number, clientY: number) => {
    const cols = grid.current?.querySelectorAll<HTMLElement>("[data-day]") ?? [];
    for (const col of cols) {
      const box = col.getBoundingClientRect();
      if (
        clientX >= box.left &&
        clientX < box.right &&
        clientY >= box.top &&
        clientY <= box.bottom
      ) {
        return {
          day: col.dataset.day as string,
          minutes: from + ((clientY - box.top) / box.height) * (to - from),
        };
      }
    }
    return null;
  };

  function start(event: ReactPointerEvent, item: Pick<Drag, "entry" | "person" | "label">) {
    if (event.button !== 0) return;
    drag.current = { ...item, x: event.clientX, y: event.clientY, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: ReactPointerEvent) {
    const d = drag.current;
    if (!d) return;
    if (!d.moved) {
      if (Math.hypot(event.clientX - d.x, event.clientY - d.y) < DRAG_FROM) return;
      d.moved = true;
      setHeld(d.entry?.id ?? d.person?.prospectId ?? d.person?.artisanId ?? null);
    }
    const spot = place(event.clientX, event.clientY);
    setOver(spot?.day ?? null);
    const length = d.entry?.minutes ?? 60;
    const at = spot ? hourText(snapMinutes(spot.minutes - 15, length, from, to)) : null;
    setGhost({
      x: event.clientX,
      y: event.clientY,
      label: at ? `${d.label}, ${at}` : d.label,
    });
  }
  function end(event: ReactPointerEvent, dropped: boolean) {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    justDragged.current = true;
    setTimeout(() => (justDragged.current = false), 60);
    setGhost(null);
    setOver(null);
    setHeld(null);
    const spot = dropped ? place(event.clientX, event.clientY) : null;
    if (!spot) return;
    const length = d.entry?.minutes ?? 60;
    const iso = slotToIso(spot.day, snapMinutes(spot.minutes - 15, length, from, to));
    if (spot.day < today) return acts.say(t.pastDay);
    if (d.entry) {
      if (iso !== d.entry.starts_at) acts.move(d.entry, iso);
    } else if (d.person) {
      acts.addEntry({
        kind: "rdv",
        startsAt: iso,
        minutes: 60,
        person: d.person,
        title: "",
        place: "",
        note: "",
      });
    }
  }
  const handlers = {
    onPointerMove: move,
    onPointerUp: (event: ReactPointerEvent) => end(event, true),
    onPointerCancel: (event: ReactPointerEvent) => end(event, false),
  };
  const top = (minutes: number) => `calc(var(--hh) * ${(minutes - from) / 60} + 1px)`;

  return (
    <>
      <div className="card cal">
        <div ref={grid} className="calg" style={{ "--hours": String(hours) } as CSSProperties}>
          <span className="hd" />
          {week.map((d) => (
            <span key={d} className={`hd ${d === today ? "now" : ""}`}>
              {short(d)}
              <br />
              <b>{Number(d.slice(8))}</b>
            </span>
          ))}
          <div className="hrs" aria-hidden="true">
            {Array.from({ length: hours - 1 }, (_, i) => (
              <span key={i} style={{ top: `calc(var(--hh) * ${i + 1})` }}>
                {t.hour(from / 60 + i + 1)}
              </span>
            ))}
          </div>
          {week.map((d) => (
            <div
              key={d}
              data-day={d}
              className={`col ${d === today ? "now" : ""} ${weekdayOf(d) > 5 ? "we" : ""} ${over === d ? "over" : ""}`}
              onClick={(event) => {
                if (justDragged.current || d < today) return;
                if ((event.target as HTMLElement).closest(".ce")) return;
                const spot = place(event.clientX, event.clientY);
                if (!spot) return;
                const minutes = Math.floor(spot.minutes / 30) * 30;
                open({
                  kind: "meeting",
                  draft: slotToIso(d, minutes) < now ? { day: d } : { day: d, minutes },
                });
              }}
            >
              {d === today && clock.minutes >= from && clock.minutes <= to && (
                <span className="nowl" style={{ top: top(clock.minutes) }} />
              )}
              {layoutDay(of(d)).map(({ entry: e, col, cols }) => {
                const { minutes } = parisDayMinutes(e.starts_at);
                const h = Math.max(e.minutes, PLANNING_STEP * 2) / 60;
                const sub = entrySub(e);
                const fixed = e.status !== "prevu";
                return (
                  <button
                    key={e.id}
                    type="button"
                    className={`ce k-${e.kind} ${h < 2 ? "s" : ""} ${h === 1 ? "h1" : ""} ${
                      fixed || e.starts_at < now ? "past" : ""
                    } ${held === e.id ? "drag" : ""}`}
                    aria-label={`${entryName(e)}, ${dayName(d, today)}, ${hourOf(e.starts_at)}`}
                    style={{
                      top: top(minutes),
                      height: `calc(var(--hh) * ${h} - 3px)`,
                      ...(cols > 1
                        ? {
                            left: `calc(${(col / cols) * 100}% + 0.15rem)`,
                            right: `calc(${((cols - col - 1) / cols) * 100}% + 0.15rem)`,
                          }
                        : {}),
                    }}
                    onPointerDown={(event) =>
                      !fixed && start(event, { entry: e, person: null, label: entryName(e) })
                    }
                    {...handlers}
                    onClick={() => {
                      if (!justDragged.current) open({ kind: "entry", entry: e });
                    }}
                  >
                    <b>{entryName(e)}</b>
                    {h >= 1 && (
                      <span>
                        {hourOf(e.starts_at)}
                        {h >= 2 && sub && `, ${sub}`}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <div>
        {aside}
        <section className="grp">
          <H2>{t.tray}</H2>
          {people.length > 0 && <p className="muted">{t.trayHint}</p>}
          <div className="tray">
            {people.map((p) => {
              const id = p.prospectId ?? p.artisanId;
              return (
                <button
                  key={id}
                  type="button"
                  className={`ce ${held === id ? "drag" : ""}`}
                  style={{ "--c": p.artisanId ? "#f0961f" : "#2f9e6b" } as CSSProperties}
                  onPointerDown={(event) => start(event, { entry: null, person: p, label: p.name })}
                  {...handlers}
                  onClick={() => {
                    if (!justDragged.current) open({ kind: "meeting", draft: { person: p } });
                  }}
                >
                  <b>{p.name}</b>
                  {p.note && <span>{p.note}</span>}
                </button>
              );
            })}
            {people.length === 0 && <p className="muted">{t.trayEmpty}</p>}
          </div>
        </section>
      </div>
      {ghost && (
        <div className="ghost" style={{ left: ghost.x, top: ghost.y }} aria-hidden="true">
          {ghost.label}
        </div>
      )}
    </>
  );
}
