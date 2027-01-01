"use client";

import {
  addDays,
  daySlots,
  isValidDate,
  parisDayMinutes,
  parisToday,
  routeMeters,
  sireneDisplayName,
  slotConflict,
  slotToIso,
  suggestedDay,
  TOUR_DURATION_KEYS,
  TOUR_TRADES,
  tourMinutes,
  type GeoPoint,
  type TourDuration,
  type TourOutcome,
} from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarPlus,
  Clock,
  LoaderCircle,
  LocateFixed,
  Mail,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  Search,
  X,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { TourMap } from "@/components/commercial/field/tour-map";
import { fr } from "@/i18n/fr";
import { planTour } from "@/lib/commercial/agenda-actions";
import type { AgendaEntry, TodoItem } from "@/lib/commercial/agenda-data";
import { COMMERCIAL_KEY, commercialQuery } from "@/lib/commercial/queries";
import { searchCommercial } from "@/lib/commercial/search-actions";
import type { SearchResults } from "@/lib/commercial/search-data";
import { proposeTour, type TourCandidateView } from "@/lib/commercial/tour-actions";
import { formatPhone } from "@/lib/format";
import { reachServer } from "@/lib/reach-server";
import { useActs } from "./acts";
import { useAdvisor } from "./advisor";
import { useAgenda, useTodo } from "./changes";
import { Chip, Obj, Sheet, toast } from "./kit";
import {
  capital,
  dayName,
  entryName,
  fileOf,
  hourText,
  personOfEntry,
  personOfTodo,
  samePerson,
  sentence,
  useApple,
  wayTo,
  type Person,
} from "./people";
import { useOpen } from "./use-open";

const t = fr.advisor;

export type Draft = {
  person?: Person | null;
  kind?: "rdv" | "appel" | "perso";
  day?: string;
  minutes?: number;
};

export type Opened =
  | { kind: "call"; person: Person; from?: TodoItem }
  | { kind: "message"; person: Person; body: string }
  | { kind: "task" }
  | { kind: "meeting"; draft: Draft }
  | { kind: "move"; entry: AgendaEntry }
  | { kind: "entry"; entry: AgendaEntry }
  | { kind: "outcome"; person: Person; entry: AgendaEntry | null }
  | { kind: "tour"; day?: string };

/** Adresse de la présentation, avec la personne déjà choisie. */
export const bookletOf = (p: { prospectId: string | null; artisanId: string | null }) =>
  `/commercial/presentation${
    p.artisanId ? `?artisan=${p.artisanId}` : p.prospectId ? `?prospect=${p.prospectId}` : ""
  }`;

/** La feuille ouverte d'un écran, et de quoi en ouvrir une autre à sa place. */
export function useSheets() {
  const [opened, setOpened] = useState<Opened | null>(null);
  const close = () => setOpened(null);
  let sheet: ReactNode = null;
  if (opened?.kind === "call") {
    sheet = (
      <CallSheet
        person={opened.person}
        from={opened.from ?? null}
        open={setOpened}
        onClose={close}
      />
    );
  } else if (opened?.kind === "message") {
    sheet = (
      <MessageSheet
        person={opened.person}
        body={opened.body}
        onClose={close}
        onCall={() => setOpened({ kind: "call", person: opened.person })}
      />
    );
  } else if (opened?.kind === "task") sheet = <TaskSheet onClose={close} />;
  else if (opened?.kind === "meeting") {
    sheet = <MeetingSheet draft={opened.draft} move={null} onClose={close} />;
  } else if (opened?.kind === "move") {
    sheet = <MeetingSheet draft={{}} move={opened.entry} onClose={close} />;
  } else if (opened?.kind === "entry") {
    sheet = <EntrySheet entry={opened.entry} open={setOpened} onClose={close} />;
  } else if (opened?.kind === "outcome") {
    sheet = <OutcomeSheet person={opened.person} entry={opened.entry} onClose={close} />;
  } else if (opened?.kind === "tour") sheet = <TourSheet day={opened.day} onClose={close} />;
  return { sheet, open: setOpened, close };
}

// -----------------------------------------------------------------------------------------------
// Appeler, écrire
// -----------------------------------------------------------------------------------------------

/** Le numéro en grand, ce qu'il faut savoir, puis la suite de l'appel en un geste. */
function CallSheet({
  person,
  from,
  open,
  onClose,
}: {
  person: Person;
  from: TodoItem | null;
  open: (next: Opened) => void;
  onClose: () => void;
}) {
  const acts = useActs();
  const go = useOpen();
  const file = fileOf(person);
  const known = person.prospectId !== null || person.artisanId !== null;
  const { data: view } = useQuery(commercialQuery("planning"));
  const agenda = useAgenda(view?.entries);
  const [now] = useState(() => new Date().toISOString());
  const meeting =
    agenda.find(
      (e) =>
        e.source === "agenda" &&
        e.kind === "rdv" &&
        e.status === "prevu" &&
        e.starts_at > now &&
        samePerson(e, person),
    ) ?? null;
  return (
    <Sheet title={person.contact ?? person.name} onClose={onClose}>
      {(person.contact || person.about) && (
        <p className="muted">{sentence(person.contact ? person.name : null, person.about)}</p>
      )}
      {person.phone ? (
        <p className="big-n tel">{formatPhone(person.phone)}</p>
      ) : (
        <p className="muted">{t.call.noPhone}</p>
      )}
      {person.note && <p>{person.note}</p>}
      {person.phone ? (
        <a href={`tel:${person.phone}`} className="btn p big">
          <Phone aria-hidden="true" className="i" />
          {t.call.call}
        </a>
      ) : (
        file && (
          <Link href={file as Route} className="btn p big" onClick={onClose}>
            {t.call.addPhone}
          </Link>
        )
      )}
      {known && (
        <>
          <p className="strong">{t.call.after}</p>
          <div className="g2">
            <button
              type="button"
              className="btn w"
              onClick={() => {
                onClose();
                acts.afterCall(person, "interested", from, meeting);
              }}
            >
              {t.call.outcomes.interested}
            </button>
            <button
              type="button"
              className="btn w"
              onClick={() => {
                onClose();
                acts.afterCall(person, "noAnswer", from, meeting);
              }}
            >
              {t.call.outcomes.noAnswer}
            </button>
            <button
              type="button"
              className="btn w"
              onClick={() => open({ kind: "meeting", draft: { person } })}
            >
              {t.call.outcomes.meet}
            </button>
            <button
              type="button"
              className="btn w"
              onClick={() => {
                onClose();
                go(bookletOf(person));
              }}
            >
              {t.call.outcomes.booklet}
            </button>
          </div>
        </>
      )}
      {file && person.phone && (
        <Link href={file as Route} className="lnk" onClick={onClose}>
          {t.todo.actions.fiche}
        </Link>
      )}
    </Sheet>
  );
}

const smsHref = (phone: string, body: string) => `sms:${phone}?&body=${encodeURIComponent(body)}`;
const waHref = (phone: string, body: string) =>
  `https://wa.me/${phone.replace(/^\+/, "")}?text=${encodeURIComponent(body)}`;

/** Message déjà écrit, modifiable, envoyé depuis le téléphone du conseiller. */
function MessageSheet({
  person,
  body: first,
  onClose,
  onCall,
}: {
  person: Person;
  body: string;
  onClose: () => void;
  onCall: () => void;
}) {
  const [body, setBody] = useState(first);
  return (
    <Sheet title={person.contact ?? person.name} onClose={onClose}>
      {person.contact && <p className="muted">{person.name}</p>}
      <label className="field area">
        <textarea
          rows={6}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          aria-label={t.booklet.message}
        />
      </label>
      {person.phone ? (
        <>
          <a href={smsHref(person.phone, body)} className="btn p big" onClick={onClose}>
            <MessageSquare aria-hidden="true" className="i" />
            {t.booklet.sms}
          </a>
          <div className="g2">
            <a
              href={waHref(person.phone, body)}
              target="_blank"
              rel="noreferrer"
              className="btn w"
              onClick={onClose}
            >
              {t.booklet.whatsapp}
            </a>
            <button type="button" className="btn w" onClick={onCall}>
              <Phone aria-hidden="true" className="i" />
              {t.call.call}
            </button>
          </div>
        </>
      ) : (
        <p className="muted">{t.call.noPhone}</p>
      )}
    </Sheet>
  );
}

function TaskSheet({ onClose }: { onClose: () => void }) {
  const acts = useActs();
  const input = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [other, setOther] = useState(false);
  const today = parisToday();
  const n = t.todo.new;
  function add(day: string) {
    if (title.trim().length < 2) return input.current?.focus();
    acts.addTask(title.trim(), day);
    onClose();
  }
  return (
    <Sheet title={n.title} onClose={onClose}>
      <label className="field">
        <input
          ref={input}
           
          autoFocus
          value={title}
          maxLength={140}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={n.placeholder}
          aria-label={n.label}
        />
      </label>
      <div className="grp">
        <b>{n.when}</b>
        <div className="g2">
          <button type="button" className="btn p" onClick={() => add(today)}>
            {n.today}
          </button>
          <button type="button" className="btn w" onClick={() => add(addDays(today, 1))}>
            {n.tomorrow}
          </button>
        </div>
        {other ? (
          <label className="field">
            <input
              type="date"
              min={today}
              max={addDays(today, 365)}
              aria-label={n.other}
              onChange={(e) => {
                if (isValidDate(e.target.value) && e.target.value >= today) add(e.target.value);
              }}
            />
          </label>
        ) : (
          <button type="button" className="lnk" onClick={() => setOther(true)}>
            {n.other}
          </button>
        )}
      </div>
    </Sheet>
  );
}

// -----------------------------------------------------------------------------------------------
// Rendez-vous
// -----------------------------------------------------------------------------------------------

/** Personnes à voir : à relancer ou à suivre, sans rendez-vous à venir. */
export function toPlace(todo: readonly TodoItem[], agenda: readonly AgendaEntry[], now: string) {
  const seen = new Set<string>();
  const out: Person[] = [];
  for (const item of todo) {
    const key = item.prospect_id ?? item.artisan_id;
    if (!key || seen.has(key) || item.kind === "fin_essai") continue;
    seen.add(key);
    const person = personOfTodo(item);
    const planned = agenda.some(
      (e) => e.starts_at > now && e.status !== "fait" && samePerson(e, person),
    );
    if (!planned && item.name) out.push(person);
  }
  return out;
}

const searchPeople = (r: SearchResults): Person[] => [
  ...r.artisans.map((a) => ({
    prospectId: null,
    artisanId: a.id,
    name: sireneDisplayName(a.nom),
    contact: null,
    about: sireneDisplayName(a.commune) || null,
    phone: null,
  })),
  ...[...r.prospects, ...r.base.filter((b) => !b.taken)].map((p) => ({
    prospectId: p.id,
    artisanId: null,
    name: sireneDisplayName(p.nom),
    contact: null,
    about: sireneDisplayName(p.commune) || null,
    phone: null,
  })),
];

/** Chercher quelqu'un : ses artisans, ses prospects, puis tout le registre. */
export function PersonSearch({
  onPick,
  placeholder = t.meeting.search,
}: {
  onPick: (person: Person) => void;
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; people: Person[] } | null>(null);
  const q = query.trim();
  useEffect(() => {
    if (q.length < 2) return;
    let live = true;
    const timer = setTimeout(async () => {
      const results = await searchCommercial(q).catch(() => null);
      if (live) setFound({ query: q, people: results ? searchPeople(results).slice(0, 8) : [] });
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q]);
  const shown = q.length >= 2 ? found : null;
  return (
    <div className="grp">
      <label className="field">
        <Search aria-hidden="true" className="i" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
        />
      </label>
      {shown && (
        <div className="card" aria-live="polite">
          {shown.people.map((p) => (
            <button
              key={p.artisanId ?? p.prospectId}
              type="button"
              className="row"
              onClick={() => {
                onPick(p);
                setQuery("");
              }}
            >
              <span className="t">
                <b>{p.name}</b>
                {p.about && <span>{p.about}</span>}
              </span>
            </button>
          ))}
          {shown.people.length === 0 && shown.query === q && (
            <p className="pad muted">{t.meeting.noResult}</p>
          )}
        </div>
      )}
    </div>
  );
}

const shortDay = (day: string) =>
  capital(
    new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", timeZone: "UTC" }).format(
      new Date(`${day}T12:00:00Z`),
    ),
  );

/** Jours à toucher, aujourd'hui compris, et un autre jour au calendrier. */
function DayChips({
  today,
  day,
  count = 7,
  onPick,
}: {
  today: string;
  day: string;
  count?: number;
  onPick: (day: string) => void;
}) {
  const days = Array.from({ length: count }, (_, i) => addDays(today, i));
  return (
    <div className="chips wrap">
      {days.map((d) => (
        <Chip key={d} on={d === day} onClick={() => onPick(d)}>
          {shortDay(d)}
        </Chip>
      ))}
      <label className="chip date" data-on={days.includes(day) ? undefined : ""}>
        {days.includes(day) ? t.todo.new.other : shortDay(day)}
        <input
          type="date"
          min={today}
          max={addDays(today, 365)}
          value={day}
          aria-label={t.todo.new.other}
          onChange={(e) => {
            if (isValidDate(e.target.value) && e.target.value >= today) onPick(e.target.value);
          }}
        />
      </label>
    </div>
  );
}

const LENGTHS = { rdv: 60, appel: 30, perso: 60 } as const;

/** Nouveau rendez-vous, ou changement d'heure : quatre questions, tout se touche du doigt. */
function MeetingSheet({
  draft,
  move,
  onClose,
}: {
  draft: Draft;
  move: AgendaEntry | null;
  onClose: () => void;
}) {
  const acts = useActs();
  const { data: view } = useQuery(commercialQuery("planning"));
  const agenda = useAgenda(view?.entries);
  const todo = useTodo(view?.todo);
  const [now] = useState(() => new Date());
  const today = parisToday(now);
  const people = useMemo(
    () => toPlace(todo, agenda, now.toISOString()).slice(0, 6),
    [todo, agenda, now],
  );

  const from = move ? parisDayMinutes(move.starts_at) : null;
  const [person, setPerson] = useState<Person | null>(draft.person ?? null);
  const [title, setTitle] = useState("");
  const [free, setFree] = useState(false);
  const [kind, setKind] = useState<"rdv" | "appel" | "perso">(draft.kind ?? "rdv");
  const [day, setDay] = useState(
    draft.day ?? from?.day ?? suggestedDay(today, parisDayMinutes(now.toISOString()).minutes),
  );
  const [chosen, setChosen] = useState<number | null>(draft.minutes ?? from?.minutes ?? null);
  const [length, setLength] = useState<number>(move?.minutes ?? LENGTHS[draft.kind ?? "rdv"]);
  const [exact, setExact] = useState(false);
  const [more, setMore] = useState(false);
  const [place, setPlace] = useState("");
  const [note, setNote] = useState("");
  const [missing, setMissing] = useState(false);

  const slots = daySlots(agenda, day, length, now, move?.id, 60);
  const minutes = chosen ?? slots.find((s) => s.free)?.minutes ?? null;
  const offHour = minutes !== null && !slots.some((s) => s.minutes === minutes);
  const startsAt = minutes === null ? null : slotToIso(day, minutes);
  const clash = startsAt ? slotConflict(agenda, startsAt, length, move?.id) : null;
  const replaces =
    !move &&
    person?.prospectId &&
    agenda.some(
      (e) =>
        e.source === "agenda" &&
        e.prospect_id === person.prospectId &&
        e.status === "prevu" &&
        e.starts_at > now.toISOString(),
    );

  function save() {
    if (!startsAt) return;
    if (move) {
      onClose();
      acts.move(move, startsAt);
      return;
    }
    if (!person && title.trim().length < 2) return setMissing(true);
    onClose();
    acts.addEntry({
      kind: person ? kind : "perso",
      startsAt,
      minutes: length,
      person,
      title: title.trim(),
      place: place.trim(),
      note: note.trim(),
    });
  }

  return (
    <Sheet title={move ? t.meeting.moveTitle : t.meeting.title} onClose={onClose}>
      {move ? (
        <p className="muted">{entryName(move)}</p>
      ) : (
        <div className="grp">
          <b>{t.meeting.who}</b>
          {person && !people.some((p) => samePersonAs(p, person)) && (
            <div className="chips wrap">
              <Chip on onClick={() => setPerson(null)}>
                {person.name}
                <X aria-hidden="true" className="i" />
              </Chip>
            </div>
          )}
          {!free && (
            <div className="chips wrap">
              {people.map((p) => {
                const on = person !== null && samePersonAs(p, person);
                return (
                  <Chip
                    key={p.prospectId ?? p.artisanId}
                    on={on}
                    onClick={() => setPerson(on ? null : p)}
                  >
                    {p.name}
                  </Chip>
                );
              })}
            </div>
          )}
          {free ? (
            <label className="field">
              <input
                 
                autoFocus
                value={title}
                maxLength={120}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t.meeting.otherPlaceholder}
                aria-label={t.meeting.other}
              />
            </label>
          ) : (
            <PersonSearch
              onPick={(p) => {
                setPerson(p);
                setMissing(false);
              }}
            />
          )}
          <button
            type="button"
            className="lnk"
            onClick={() => {
              setFree(!free);
              setPerson(null);
              setTitle("");
            }}
          >
            {free ? t.meeting.search : t.meeting.other}
          </button>
        </div>
      )}
      {!move && !free && (
        <div className="grp">
          <b>{t.meeting.how}</b>
          <div className="chips wrap">
            {(["rdv", "appel"] as const).map((k) => (
              <Chip
                key={k}
                on={kind === k}
                onClick={() => {
                  setKind(k);
                  setLength(LENGTHS[k]);
                }}
              >
                {t.planning.kinds[k]}
              </Chip>
            ))}
          </div>
        </div>
      )}
      <div className="grp" role="group" aria-label={t.meeting.day}>
        <b>{t.meeting.day}</b>
        <DayChips
          today={today}
          day={day}
          onPick={(d) => {
            setDay(d);
            // Une heure déjà passée ne se garde pas en revenant à aujourd'hui.
            if (chosen !== null && slotToIso(d, chosen) < now.toISOString()) setChosen(null);
          }}
        />
      </div>
      <div className="grp" role="group" aria-label={t.meeting.time}>
        <b>{t.meeting.time}</b>
        {slots.length === 0 ? (
          <p className="muted">{t.meeting.dayOver}</p>
        ) : (
          <div className="chips wrap">
            {slots.map((s) => (
              <button
                key={s.minutes}
                type="button"
                className="chip"
                data-taken={s.free ? undefined : ""}
                aria-pressed={minutes === s.minutes}
                onClick={() => setChosen(s.minutes)}
              >
                {hourText(s.minutes)}
                {!s.free && `, ${t.meeting.taken}`}
              </button>
            ))}
            {exact || offHour ? (
              <label className="chip date" data-on={offHour ? "" : undefined}>
                {minutes === null ? "" : hourText(minutes)}
                <input
                  type="time"
                  step={900}
                  aria-label={t.meeting.time}
                  value={
                    minutes === null
                      ? ""
                      : `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`
                  }
                  onChange={(e) => {
                    const [h, m] = e.target.value.split(":").map(Number);
                    if (Number.isInteger(h) && Number.isInteger(m)) {
                      setChosen((h as number) * 60 + (m as number));
                    }
                  }}
                />
              </label>
            ) : (
              <Chip on={false} onClick={() => setExact(true)} aria-label={t.meeting.time}>
                <Clock aria-hidden="true" className="i" />
              </Chip>
            )}
          </div>
        )}
        {clash && <p className="muted">{t.planning.overlap(entryName(clash as AgendaEntry))}</p>}
      </div>
      {!move &&
        (more ? (
          <>
            <div className="grp">
              <b>{t.meeting.length}</b>
              <div className="chips wrap">
                {Object.entries(t.meeting.lengths).map(([m, label]) => (
                  <Chip key={m} on={length === Number(m)} onClick={() => setLength(Number(m))}>
                    {label}
                  </Chip>
                ))}
              </div>
            </div>
            {kind === "rdv" && (
              <label className="field">
                <MapPin aria-hidden="true" className="i" />
                <input
                  value={place}
                  maxLength={200}
                  onChange={(e) => setPlace(e.target.value)}
                  placeholder={t.meeting.place}
                  aria-label={t.meeting.place}
                />
              </label>
            )}
            <label className="field area">
              <textarea
                rows={2}
                value={note}
                maxLength={1000}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t.meeting.note}
                aria-label={t.meeting.note}
              />
            </label>
          </>
        ) : (
          <button type="button" className="lnk" onClick={() => setMore(true)}>
            {t.meeting.more}
          </button>
        ))}
      {replaces && <p className="muted">{t.meeting.replaces}</p>}
      {missing && !person && title.trim().length < 2 && (
        <p role="alert" className="err">
          {t.meeting.missing}
        </p>
      )}
      <button type="button" className="btn p big" disabled={startsAt === null} onClick={save}>
        {move ? t.meeting.move : t.meeting.add}
      </button>
    </Sheet>
  );
}

const samePersonAs = (a: Person, b: Person) =>
  (a.prospectId !== null && a.prospectId === b.prospectId) ||
  (a.artisanId !== null && a.artisanId === b.artisanId);

/** Détail d'un rendez-vous : tout ce qu'il faut pour y aller, et de quoi le changer. */
function EntrySheet({
  entry,
  open,
  onClose,
}: {
  entry: AgendaEntry;
  open: (next: Opened) => void;
  onClose: () => void;
}) {
  const acts = useActs();
  const apple = useApple();
  const go = useOpen();
  const [now] = useState(() => new Date().toISOString());
  const d = t.planning.detail;
  const person = personOfEntry(entry);
  const { day, minutes } = parisDayMinutes(entry.starts_at);
  const today = parisToday();
  const file = fileOf(person);
  const way = entry.kind === "rdv" ? wayTo(entry, apple) : null;
  const done = entry.status === "fait";
  const started = entry.starts_at <= now;
  const later = minutes + 60;
  return (
    <Sheet title={entryName(entry)} onClose={onClose}>
      <p className="muted">
        {t.planning.when(
          capital(dayName(day, today)),
          hourText(minutes),
          hourText(minutes + entry.minutes),
        )}
        {person.about && `, ${person.about}`}
        {entry.kind === "tournee" && entry.stops ? `, ${t.planning.stops(entry.stops)}` : ""}
      </p>
      {entry.source === "manon" && <p className="muted">{t.planning.byManon}</p>}
      {entry.address && entry.kind === "rdv" && (
        <p>{sentence(entry.address, entry.source === "manon" ? entry.city : null)}</p>
      )}
      {entry.note && <p>{entry.note}</p>}
      {entry.phone && (
        <button
          type="button"
          className="btn p big tel"
          onClick={() => open({ kind: "call", person })}
        >
          <Phone aria-hidden="true" className="i" />
          {formatPhone(entry.phone)}
        </button>
      )}
      {entry.kind === "tournee" && !done && day === today && (
        <button
          type="button"
          className="btn p big"
          onClick={() => {
            onClose();
            go("/commercial/en-tournee");
          }}
        >
          <Navigation aria-hidden="true" className="i" />
          {d.launch}
        </button>
      )}
      {entry.kind === "tournee" && done && (
        <Link
          href={`/commercial/tournee/${entry.id}` as Route}
          className="btn p big"
          onClick={onClose}
        >
          {d.see}
        </Link>
      )}
      {(way || file || entry.email) && (
        <div className="g2">
          {way && (
            <a href={way} target="_blank" rel="noreferrer" className="btn w">
              <Navigation aria-hidden="true" className="i" />
              {d.go}
            </a>
          )}
          {file && (
            <Link href={file as Route} className="btn w" onClick={onClose}>
              {d.file}
            </Link>
          )}
          {entry.email && (
            <a href={`mailto:${entry.email}`} className="btn w">
              <Mail aria-hidden="true" className="i" />
              {d.email}
            </a>
          )}
        </div>
      )}
      {!done && started && (entry.kind === "rdv" || entry.kind === "appel") && (
        <button
          type="button"
          className="btn big"
          onClick={() => open({ kind: "outcome", person, entry })}
        >
          {d.outcome}
        </button>
      )}
      {!done && entry.status !== "en_cours" && (
        <div className="g2">
          {later <= 20 * 60 && (
            <button
              type="button"
              className="btn w"
              onClick={() => {
                onClose();
                acts.move(entry, slotToIso(day, later));
              }}
            >
              {d.later}
            </button>
          )}
          <button type="button" className="btn w" onClick={() => open({ kind: "move", entry })}>
            {d.move}
          </button>
          <button
            type="button"
            className="btn w"
            onClick={() => {
              onClose();
              acts.cancel(entry);
            }}
          >
            {entry.kind === "tournee" ? d.cancelTour : d.cancel}
          </button>
        </div>
      )}
    </Sheet>
  );
}

const OUTCOME_OBJECTS = {
  inscrit: "cocarde",
  interesse: "tablette",
  a_rappeler: "reveil",
  absent: "cles",
  pas_interesse: "corbeille",
} as const;

/** « Comment ça s'est passé ? » : les mêmes cinq réponses partout. */
export function OutcomeChoices({ onPick }: { onPick: (outcome: TourOutcome) => void }) {
  return (
    <div className="ans">
      {(Object.keys(OUTCOME_OBJECTS) as TourOutcome[]).map((key) => (
        <button key={key} type="button" data-outcome={key} onClick={() => onPick(key)}>
          <Obj name={OUTCOME_OBJECTS[key]} className="" />
          {t.ride.outcomes[key]}
        </button>
      ))}
    </div>
  );
}

function OutcomeSheet({
  person,
  entry,
  onClose,
}: {
  person: Person;
  entry: AgendaEntry | null;
  onClose: () => void;
}) {
  const acts = useActs();
  return (
    <Sheet title={t.ride.how} onClose={onClose}>
      <p className="muted">{person.name}</p>
      <OutcomeChoices
        onPick={(outcome) => {
          onClose();
          void acts.outcome(
            entry && {
              key: `${entry.source}:${entry.id}`,
              source: entry.source === "manon" ? "manon" : "agenda",
              id: entry.id,
              tourId: null,
            },
            person,
            outcome,
            null,
          );
          acts.say(`${person.name} : ${t.ride.outcomes[outcome].toLowerCase()}`);
        }}
      />
    </Sheet>
  );
}

// -----------------------------------------------------------------------------------------------
// Préparer une tournée
// -----------------------------------------------------------------------------------------------

const TOUR_LENGTH: Record<TourDuration, number> = { court: 120, matinee: 180, journee: 420 };
const DEFAULT_TRADES = ["plombiers", "electriciens", "macons"];

/** Où, combien de temps : MENAO propose les arrêts dans le bon ordre, et la range dans la semaine. */
function TourSheet({ day: first, onClose }: { day?: string; onClose: () => void }) {
  const { demo } = useAdvisor();
  const acts = useActs();
  const go = useOpen();
  const queryClient = useQueryClient();
  const { data: starts } = useQuery(commercialQuery("departs"));
  const { data: week } = useQuery(commercialQuery("planning"));
  const agenda = useAgenda(week?.entries);
  const [now] = useState(() => new Date());
  const today = parisToday(now);
  const [geo, setGeo] = useState<GeoPoint | null>(null);
  const [locating, setLocating] = useState(false);
  const [denied, setDenied] = useState(false);
  const [town, setTown] = useState<string | null>(null);
  const [duration, setDuration] = useState<TourDuration>("matinee");
  const [trades, setTrades] = useState<string[]>(DEFAULT_TRADES);
  const [day, setDay] = useState(
    first ?? suggestedDay(today, parisDayMinutes(now.toISOString()).minutes),
  );
  const [found, setFound] = useState<{
    key: string;
    stops: TourCandidateView[];
    empty: boolean;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const top = (starts ?? []).slice(0, 3);
  const city = town ?? (geo || locating ? null : (top[0]?.commune ?? null));
  const from: GeoPoint | null = city
    ? ((starts ?? []).find((s) => s.commune === city) ?? null)
    : geo;
  const key = from ? [from.lat, from.lng, duration, ...trades].join("|") : "";
  useEffect(() => {
    if (!from || trades.length === 0) return;
    let live = true;
    const timer = setTimeout(async () => {
      const r = await reachServer(proposeTour({ lat: from.lat, lng: from.lng, trades, duration }));
      if (!live) return;
      const ok = "status" in r && r.status === "ok";
      setFound({ key, stops: ok ? r.stops : [], empty: !ok });
    }, 200);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // `key` réunit le départ, la durée et les métiers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const ready = found?.key === key ? found : null;
  const stops = ready?.stops ?? [];
  const meters = from ? routeMeters(from, stops).total : 0;

  const length = TOUR_LENGTH[duration];
  const slots = daySlots(agenda, day, length, now, undefined, 60);
  const slot =
    slots.find((s) => s.free && s.minutes >= (duration === "court" ? 14 * 60 : 9 * 60)) ??
    slots.find((s) => s.free) ??
    slots.find((s) => s.minutes >= 9 * 60) ??
    slots[0];

  function plan() {
    if (!slot) return;
    onClose();
    acts.planTour({
      stops,
      trades,
      duration,
      minutes: length,
      meters,
      startsAt: slotToIso(day, slot.minutes),
      place: city ?? stops[0]?.commune ?? null,
    });
    if (!window.location.pathname.startsWith("/commercial/planning")) go("/commercial/planning");
  }

  async function leave() {
    if (!demo) {
      setSaving(true);
      const done = await reachServer(
        planTour({ ids: stops.map((s) => s.id), trades, duration, meters, startsAt: null }),
      );
      setSaving(false);
      if (!done.ok) return toast(done.error, { error: true });
      await queryClient.invalidateQueries({ queryKey: COMMERCIAL_KEY });
    }
    onClose();
    go("/commercial/en-tournee");
  }

  return (
    <Sheet title={t.tour.title} wide onClose={onClose}>
      <div className="grp">
        <b>{t.tour.where}</b>
        <div className="chips wrap">
          <Chip
            on={city === null && geo !== null}
            onClick={() => {
              setDenied(false);
              setTown(null);
              if (geo) return;
              setLocating(true);
              const no = () => {
                setLocating(false);
                setDenied(true);
              };
              if (!("geolocation" in navigator)) return no();
              navigator.geolocation.getCurrentPosition(
                ({ coords }) => {
                  setLocating(false);
                  setGeo({ lat: coords.latitude, lng: coords.longitude });
                },
                no,
                { timeout: 10_000, maximumAge: 120_000 },
              );
            }}
          >
            {locating ? (
              <LoaderCircle aria-hidden="true" className="i animate-spin" />
            ) : (
              <LocateFixed aria-hidden="true" className="i" />
            )}
            {t.tour.aroundMe}
          </Chip>
          {top.map((s) => (
            <Chip key={s.commune} on={city === s.commune} onClick={() => setTown(s.commune)}>
              {sireneDisplayName(s.commune)}
            </Chip>
          ))}
          {(starts ?? []).length > 3 && (
            <label
              className="chip date"
              data-on={city && !top.some((s) => s.commune === city) ? "" : undefined}
            >
              {city && !top.some((s) => s.commune === city)
                ? sireneDisplayName(city)
                : t.tour.allTowns}
              <select
                aria-label={t.tour.allTowns}
                value={city ?? ""}
                onChange={(e) => setTown(e.target.value || null)}
              >
                <option value="">{t.tour.allTowns}</option>
                {(starts ?? [])
                  .slice()
                  .sort((a, b) => a.commune.localeCompare(b.commune, "fr"))
                  .map((s) => (
                    <option key={s.commune} value={s.commune}>
                      {sireneDisplayName(s.commune)}
                    </option>
                  ))}
              </select>
            </label>
          )}
        </div>
        {denied && <p className="muted">{fr.commercialField.tour.locationDenied}</p>}
      </div>
      <div className="cols even">
        <div className="grp">
          <b>{t.tour.long}</b>
          <div className="chips wrap">
            {TOUR_DURATION_KEYS.map((d) => (
              <Chip key={d} on={duration === d} onClick={() => setDuration(d)}>
                {t.tour.durations[d]}
              </Chip>
            ))}
          </div>
        </div>
        <div className="grp">
          <b>{t.tour.when}</b>
          <DayChips today={today} day={day} count={5} onPick={setDay} />
        </div>
      </div>
      <div className="grp">
        <b>{t.tour.trades}</b>
        <div className="chips">
          {TOUR_TRADES.map((trade) => {
            const on = trades.includes(trade.code);
            return (
              <Chip
                key={trade.code}
                on={on}
                onClick={() =>
                  setTrades(on ? trades.filter((x) => x !== trade.code) : [...trades, trade.code])
                }
              >
                {trade.label}
              </Chip>
            );
          })}
        </div>
      </div>
      {!from ? (
        <p className="muted">{locating ? fr.commercialField.tour.locating : t.tour.pick}</p>
      ) : trades.length === 0 || ready?.empty ? (
        <p className="muted">{fr.commercialField.tour.empty}</p>
      ) : !ready ? (
        <p className="muted wait" aria-live="polite">
          <LoaderCircle aria-hidden="true" className="i animate-spin" />
          {t.tour.searching}
        </p>
      ) : (
        <div className="cols even">
          <div>
            <TourMap stops={stops} start={from} height="h-64 lg:h-80" />
            <p className="muted">
              {fr.commercialField.tour.summary(
                stops.length,
                (meters / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 }),
                hoursAbout(tourMinutes(meters, stops.length)),
              )}
            </p>
          </div>
          <ol className="card stops">
            {stops.map((s, n) => (
              <li key={s.id} className="row">
                <b className="n">{n + 1}</b>
                <span className="t">
                  <b>{sireneDisplayName(s.nom)}</b>
                  <span>
                    {sentence(
                      s.mine ? fr.commercialField.tour.mine : null,
                      sireneDisplayName(s.commune),
                    )}
                  </span>
                </span>
                <button
                  type="button"
                  className="round"
                  aria-label={fr.commercialField.tour.remove(sireneDisplayName(s.nom))}
                  onClick={() =>
                    setFound({ key, stops: stops.filter((x) => x.id !== s.id), empty: false })
                  }
                >
                  <X aria-hidden="true" className="i" />
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
      <p className="muted">{t.tour.hint}</p>
      <button
        type="button"
        className="btn p big"
        disabled={saving || stops.length === 0 || !slot}
        onClick={plan}
      >
        <CalendarPlus aria-hidden="true" className="i" />
        {t.tour.save}
        {slot && `, ${dayName(day, today)} à ${hourText(slot.minutes)}`}
      </button>
      <button
        type="button"
        className="btn w"
        disabled={saving || stops.length === 0}
        onClick={() => void leave()}
      >
        {saving ? (
          <LoaderCircle aria-hidden="true" className="i animate-spin" />
        ) : (
          <Navigation aria-hidden="true" className="i" />
        )}
        {t.tour.startNow}
      </button>
    </Sheet>
  );
}

const hoursAbout = (minutes: number) =>
  minutes < 60 ? `${minutes} min` : hourText(Math.round(minutes / 15) * 15);
