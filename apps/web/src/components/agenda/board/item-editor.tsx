"use client";

import {
  CLIENT_VISIT_PREFIX,
  WORK_DAYS_MAX,
  addDays,
  checkDays,
  dayHours,
  minutesToTime,
  mondayOf,
  parisDateTime,
  parseQuickEntry,
  timeToMinutes,
  workDaysPlan,
  type HoursRange,
} from "@menao/core";
import { Check, Sparkles, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { Drawer, DrawerFooter } from "@/components/drawer";
import { Alert, Button, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AgendaAbsence, AgendaChoice, AgendaItem } from "@/lib/artisan/agenda";
import {
  createClientVisit,
  createVisit,
  moveAgendaItem,
  planWorkDays,
  savePersonalSlot,
  type BoardResult,
} from "@/lib/artisan/agenda-board-actions";
import { formatDayLong, formatTime } from "@/lib/format";
import { reachServer } from "@/lib/reach-server";
import { titleOf } from "./look";

const t = fr.pro.agenda;
const te = t.board.editor;
const DURATIONS = [30, 60, 90, 120, 240, 480] as const;
type Kind = "visite" | "chantier" | "creneau";

/** Ouverture de la fenêtre : création (jour et heures choisis) ou modification d'un élément. */
export type EditorOpen =
  | { mode: "create"; date: string; startMinutes: number; chantierId?: string; kind?: "creneau" }
  | { mode: "edit"; item: AgendaItem; repeatUntil?: string | null };

/** Éléments et absences des jours choisis, lus à part de la période affichée (F-451). */
export type CheckedDays = {
  first: string;
  last: string;
  items: readonly AgendaItem[];
  absences: readonly AgendaAbsence[];
};

/** Jours déjà pris nommés un par un ; les suivants sont comptés. */
const NAMED_DAYS = 3;

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

const isPreset = (minutes: number) => (DURATIONS as readonly number[]).includes(minutes);

const endAfter = (start: string, minutes: number) =>
  minutesToTime(Math.min(timeToMinutes(start) + minutes, 23 * 60 + 59));

const chip = (on: boolean) =>
  `min-h-11 rounded-pill px-3.5 text-sm font-semibold focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
    on ? "bg-ink text-surface" : "border border-border bg-surface hover:bg-background"
  }`;
const field = "flex min-w-0 flex-col gap-1.5 text-sm font-medium";
const check = "flex min-h-11 cursor-pointer items-center gap-2.5 text-[0.9375rem] font-medium";

/** La demande ou le chantier dont le libellé contient un mot du titre saisi. */
function guess(choices: readonly AgendaChoice[], title: string): string | null {
  const words = fold(title)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4);
  const found = choices.find((c) => words.some((w) => fold(c.label).includes(w)));
  return found?.id ?? null;
}

/** Heures d'une journée de travaux, en minutes. */
function workTimes(hours: readonly HoursRange[], date: string) {
  const day = dayHours(hours, date);
  return { start: timeToMinutes(day.start), end: timeToMinutes(day.end) };
}

export function ItemEditor({
  open,
  onClose,
  onSaved,
  requests,
  chantiers,
  hours,
  absences: shownAbsences,
  items: shownItems,
  checked = null,
  onCheck,
  canHide = false,
}: {
  open: EditorOpen;
  onClose: () => void;
  onSaved: (message: string) => void;
  requests: readonly AgendaChoice[];
  chantiers: readonly AgendaChoice[];
  hours: readonly HoursRange[];
  absences: readonly AgendaAbsence[];
  items: readonly AgendaItem[];
  checked?: CheckedDays | null;
  onCheck?: (first: string, last: string) => void;
  /** Patron avec une équipe : il peut garder un créneau pour lui (F-493). */
  canHide?: boolean;
}) {
  const editing = open.mode === "edit" ? open.item : null;
  const initial = (() => {
    if (open.mode === "create") {
      // Jours de travaux : la journée entière, dans les horaires de l'artisan.
      if (open.chantierId) return { date: open.date, ...workTimes(hours, open.date) };
      return {
        date: open.date,
        start: open.startMinutes,
        end: Math.min(open.startMinutes + 60, 24 * 60 - 1),
      };
    }
    const at = parisDateTime(new Date(open.item.start));
    return {
      date: at.date,
      start: at.minutes,
      end: Math.min(at.minutes + open.item.durationMinutes, 24 * 60 - 1),
    };
  })();
  const [kind, setKind] = useState<Kind>(
    editing
      ? editing.kind === "visite"
        ? "visite"
        : editing.kind === "chantier"
          ? "chantier"
          : "creneau"
      : open.mode === "create" && open.chantierId
        ? "chantier"
        : (open.mode === "create" && open.kind) || "visite",
  );
  const [quick, setQuick] = useState("");
  const [date, setDate] = useState(initial.date);
  const [until, setUntil] = useState(initial.date);
  const [start, setStart] = useState(minutesToTime(initial.start));
  const [end, setEnd] = useState(minutesToTime(initial.end));
  // L'heure de fin ne s'affiche que pour une durée hors des choix.
  const [customEnd, setCustomEnd] = useState(!isPreset(initial.end - initial.start));
  // Tant que l'heure n'est pas choisie, le type propose la sienne : une heure, ou la journée.
  const [timed, setTimed] = useState(Boolean(editing));
  const [requestId, setRequestId] = useState("");
  const [chantierId, setChantierId] = useState(
    editing?.chantierId ?? (open.mode === "create" ? open.chantierId : null) ?? "",
  );
  const [label, setLabel] = useState(editing?.kind === "creneau" ? (editing.title ?? "") : "");
  const [place, setPlace] = useState(editing?.kind === "creneau" ? (editing.place ?? "") : "");
  const [repeat, setRepeat] = useState(Boolean(open.mode === "edit" && open.repeatUntil));
  const [repeatUntil, setRepeatUntil] = useState(
    (open.mode === "edit" && open.repeatUntil) || addDays(initial.date, 28),
  );
  // Gardé pour lui d'emblée : c'est à lui de le montrer à l'équipe.
  const [mine, setMine] = useState(editing ? editing.prive === true : true);
  const [notify, setNotify] = useState(true);
  const offMenao = Boolean(chantiers.find((c) => c.id === chantierId)?.offMenao);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const quickRef = useRef<HTMLInputElement>(null);
  // La fenêtre s'ouvre en modal : on place le curseur dans la saisie rapide une fois affichée.
  useEffect(() => {
    const id = window.requestAnimationFrame(() => quickRef.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, []);

  const minutes = Math.max(0, timeToMinutes(end) - timeToMinutes(start));
  const validTime =
    /^\d{2}:\d{2}$/.test(start) && /^\d{2}:\d{2}$/.test(end) && minutes >= 15 && Boolean(date);

  function pickKind(next: Kind) {
    setKind(next);
    if (timed || next === kind) return;
    const own =
      next === "chantier"
        ? workTimes(hours, date)
        : open.mode === "create"
          ? { start: open.startMinutes, end: Math.min(open.startMinutes + 60, 24 * 60 - 1) }
          : initial;
    setStart(minutesToTime(own.start));
    setEnd(minutesToTime(own.end));
    setCustomEnd(!isPreset(own.end - own.start));
  }

  function applyQuick(text: string) {
    setQuick(text);
    const q = parseQuickEntry(text, new Date());
    if (q.kind && !editing) pickKind(q.kind);
    if (q.date) setDate(q.date);
    if (q.endDate) setUntil(q.endDate);
    const s = q.start ?? (q.durationMinutes ? start : null);
    if (q.start) setStart(q.start);
    if (s) {
      // « Terrasse Leroy du 8 au 10 déc 8h » : la journée de travaux, à partir de 8 h.
      const work = !timed && (q.kind ?? kind) === "chantier";
      const day = work ? workTimes(hours, q.date ?? date).end - timeToMinutes(s) : 0;
      const length = q.durationMinutes ?? (day >= 60 ? day : minutes);
      setEnd(endAfter(s, length));
      if (!isPreset(length)) setCustomEnd(true);
    }
    const k = q.kind ?? kind;
    if (k === "creneau") setLabel(q.title);
    if (k === "visite") setRequestId((id) => guess(requests, q.title) ?? id);
    if (k === "chantier") setChantierId((id) => guess(chantiers, q.title) ?? id);
  }

  function setDuration(d: number) {
    setTimed(true);
    setEnd(endAfter(start, d));
    setCustomEnd(false);
  }

  /** Nouvelle heure de début : la durée suit, sauf quand la fin est choisie à la main. */
  function changeStart(value: string) {
    setTimed(true);
    setStart(value);
    if (!customEnd && /^\d{2}:\d{2}$/.test(value)) setEnd(endAfter(value, minutes || 60));
  }

  // Les semaines des jours choisis se lisent à part : la période affichée n'en sait rien. Un an au
  // plus, la limite de la base.
  const spread = kind === "chantier" && !editing && Boolean(date) && until > date;
  const end365 = date ? addDays(date, 365) : "";
  const lastDay = spread ? (until > end365 ? end365 : until) : date;
  const first = date ? mondayOf(date) : "";
  const last = date ? addDays(mondayOf(lastDay), 6) : "";
  useEffect(() => {
    if (first && last) onCheck?.(first, last);
  }, [first, last, onCheck]);
  const read = checked && checked.first === first && checked.last === last ? checked : null;
  const known = onCheck ? read : { items: shownItems, absences: shownAbsences };

  const others = (known?.items ?? []).filter((i) => i.id !== editing?.id);
  const absences = known?.absences ?? shownAbsences;
  // Jours de travaux : du premier au dernier, jours travaillés, sans les fériés ni les congés.
  const plan = spread
    ? workDaysPlan({ from: date, to: lastDay, hours, absences })
    : { days: [date], holidays: [], absent: [] };
  const workDays = plan.days;
  const warnings = (() => {
    if (!validTime) return [];
    const found = checkDays({
      days: workDays,
      start,
      durationMinutes: minutes,
      hours,
      absences,
      busy: others,
      workDay: kind === "chantier",
    });
    const texts = fr.pro.appointment.warnings;
    const what = (busy: readonly AgendaItem[]) =>
      busy.map((b) => `${titleOf(b)} · ${formatTime(b.start)}`).join(", ");
    const more = found.conflicts.length - NAMED_DAYS;
    return [
      ...(found.absence ? [texts.absence] : []),
      ...(found.outside ? [texts.hors_horaires] : []),
      ...found.conflicts
        .slice(0, NAMED_DAYS)
        .map((c) =>
          workDays.length === 1
            ? texts.conflit(what(c.busy))
            : te.busyDay(formatDayLong(c.date), what(c.busy)),
        ),
      ...(more > 0 ? [te.moreBusyDays(more)] : []),
    ];
  })();
  const leftOut = plan.holidays.length + plan.absent.length > 0;
  const series = editing?.seriesId ? parisDateTime(new Date(editing.start)).date : null;

  // « 4 jours de travaux · libre, dans vos horaires » ; le nombre de jours seul le temps de lire.
  const count = kind === "chantier" && !editing ? te.days(workDays.length) : null;
  const summary = known
    ? count
      ? `${count} · ${te.free.toLowerCase()}`
      : te.free
    : (count ?? "\u00a0");

  function submit() {
    setError(null);
    if (!validTime) return setError(te.errors.time);
    if (kind === "visite" && !editing && !requestId) return setError(te.errors.request);
    if (kind === "chantier" && !editing && !chantierId) return setError(te.errors.chantier);
    if (kind === "chantier" && !editing && until < date) return setError(te.errors.until);
    if (workDays.length > WORK_DAYS_MAX) return setError(te.tooManyDays);
    startTransition(async () => {
      const result = await reachServer(send());
      if (result.error) setError(result.error);
      else onSaved("unnotified" in result && result.unnotified ? te.savedUnnotified : te.saved);
    });
  }

  function send(): Promise<BoardResult> {
    if (editing) {
      if (editing.kind === "visite" && editing.chantierId) {
        return moveAgendaItem(
          {
            kind: "visite",
            chantierId: editing.chantierId,
            date,
            time: start,
            durationMinutes: minutes,
          },
          false,
        );
      } else if (editing.kind === "chantier" && editing.chantierId) {
        return moveAgendaItem(
          {
            kind: "chantier",
            id: editing.id.slice("chantier-".length),
            chantierId: editing.chantierId,
            date,
            start,
            end,
          },
          notify && !offMenao,
        );
      } else {
        return savePersonalSlot({
          id: editing.seriesId ?? editing.id,
          ...(series ? { occurrence: series } : {}),
          date,
          start,
          end,
          label,
          place,
          repeatUntil: repeat ? repeatUntil : null,
          prive: canHide ? mine : undefined,
        });
      }
    } else if (kind === "visite") {
      return requestId.startsWith(CLIENT_VISIT_PREFIX)
        ? createClientVisit({
            chantierId: requestId.slice(CLIENT_VISIT_PREFIX.length),
            date,
            time: start,
            durationMinutes: minutes,
          })
        : createVisit({ requestId, date, time: start, durationMinutes: minutes });
    } else if (kind === "chantier") {
      return planWorkDays({ chantierId, days: workDays, start, end, notify: notify && !offMenao });
    } else {
      return savePersonalSlot({
        date,
        start,
        end,
        label,
        place,
        repeatUntil: repeat ? repeatUntil : null,
        prive: canHide ? mine : undefined,
      });
    }
  }

  const choice = (
    options: readonly AgendaChoice[],
    value: string,
    set: (id: string) => void,
    texts: { label: string; pick: string; none: string },
  ) => (
    <label className={field}>
      {texts.label}
      {options.length === 0 ? (
        <span className="text-sm font-normal text-muted-foreground">{texts.none}</span>
      ) : (
        <select value={value} onChange={(e) => set(e.target.value)} className={inputClasses}>
          <option value="">{texts.pick}</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {[o.label, o.place].filter(Boolean).join(" · ")}
            </option>
          ))}
        </select>
      )}
    </label>
  );

  return (
    <Drawer
      open
      onClose={onClose}
      title={editing ? te.titleEdit : te.titleNew}
      backLabel={te.close}
      side
    >
      <div className="flex flex-1 flex-col gap-5">
        {!editing && (
          <label className="flex flex-col gap-1.5">
            <span className="sr-only">{te.quickLabel}</span>
            <span className="flex h-12 items-center gap-2.5 rounded-input border-2 border-primary bg-input px-3.5">
              <Sparkles aria-hidden="true" className="size-[1.125rem] shrink-0 text-primary" />
              <input
                ref={quickRef}
                value={quick}
                onChange={(e) => applyQuick(e.target.value)}
                placeholder={te.quickPlaceholder}
                className="min-w-0 flex-1 bg-transparent text-base outline-none"
              />
            </span>
            <span className="text-sm text-muted-foreground">{te.quickHint}</span>
          </label>
        )}

        {!editing && (
          <div
            role="group"
            aria-label={te.typeLabel}
            className="grid grid-cols-3 gap-1 rounded-pill bg-background p-1"
          >
            {(["visite", "chantier", "creneau"] as const).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => pickKind(k)}
                className={`min-h-11 rounded-pill px-2 text-[0.9375rem] font-semibold focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none ${
                  kind === k ? "bg-surface text-foreground shadow-card" : "text-muted-foreground"
                }`}
              >
                {te.types[k]}
              </button>
            ))}
          </div>
        )}

        {kind === "visite" &&
          !editing &&
          choice(requests, requestId, setRequestId, {
            label: te.request,
            pick: te.requestPick,
            none: te.requestNone,
          })}
        {kind === "chantier" &&
          !editing &&
          choice(chantiers, chantierId, setChantierId, {
            label: te.chantier,
            pick: te.chantierPick,
            none: te.chantierNone,
          })}
        {kind === "creneau" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={field}>
              {te.label}
              <input
                value={label}
                maxLength={80}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={te.labelPlaceholder}
                className={inputClasses}
              />
            </label>
            <label className={field}>
              {te.place}
              <input
                value={place}
                maxLength={120}
                onChange={(e) => setPlace(e.target.value)}
                placeholder={te.placePlaceholder}
                className={inputClasses}
              />
            </label>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className={field}>
            {te.date}
            <input
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                if (until < e.target.value) setUntil(e.target.value);
              }}
              className={inputClasses}
            />
          </label>
          {kind === "chantier" && !editing && (
            <label className={field}>
              {te.until}
              <input
                type="date"
                min={date}
                value={until}
                onChange={(e) => setUntil(e.target.value)}
                className={inputClasses}
              />
            </label>
          )}
          <label className={field}>
            {te.start}
            <input
              type="time"
              step={900}
              value={start}
              onChange={(e) => changeStart(e.target.value)}
              className={inputClasses}
            />
          </label>
          {customEnd && (
            <label className={field}>
              {te.end}
              <input
                type="time"
                step={900}
                value={end}
                onChange={(e) => {
                  setTimed(true);
                  setEnd(e.target.value);
                }}
                className={inputClasses}
              />
            </label>
          )}
        </div>

        <div role="group" aria-label={te.duration} className="flex flex-wrap gap-2">
          {DURATIONS.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={!customEnd && minutes === d}
              onClick={() => setDuration(d)}
              className={chip(!customEnd && minutes === d)}
            >
              {te.durations[d]}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={customEnd}
            onClick={() => setCustomEnd(true)}
            className={chip(customEnd)}
          >
            {te.otherDuration}
          </button>
        </div>

        {kind === "creneau" && canHide && (
          <label className={check}>
            <input
              type="checkbox"
              checked={mine}
              onChange={(e) => setMine(e.target.checked)}
              className="size-5 accent-primary"
            />
            {te.mine}
          </label>
        )}
        {kind === "creneau" && (
          <div className="flex flex-wrap items-center gap-x-4">
            <label className={check}>
              <input
                type="checkbox"
                checked={repeat}
                onChange={(e) => setRepeat(e.target.checked)}
                className="size-5 accent-primary"
              />
              {te.repeat}
            </label>
            {repeat && (
              <label className="flex items-center gap-2 text-sm font-medium">
                {te.repeatUntil}
                <input
                  type="date"
                  min={date}
                  max={addDays(date, 365)}
                  value={repeatUntil}
                  onChange={(e) => setRepeatUntil(e.target.value)}
                  className={`${inputClasses} w-auto`}
                />
              </label>
            )}
          </div>
        )}
        {kind === "chantier" && offMenao && (
          <p className="text-sm text-label">{te.clientOffMenao}</p>
        )}
        {kind === "chantier" && !offMenao && (
          <label className={check}>
            <input
              type="checkbox"
              checked={notify}
              onChange={(e) => setNotify(e.target.checked)}
              className="size-5 accent-primary"
            />
            {te.notifyChantier}
          </label>
        )}
        {kind === "visite" && editing && (
          <p className="text-sm text-muted-foreground">{te.notifyVisit}</p>
        )}

        {warnings.length === 0 && validTime ? (
          // Rien n'est dit « libre » avant d'avoir lu ces jours-là.
          <p
            className={`flex items-center gap-2 text-sm font-semibold ${known ? "text-success" : "text-muted-foreground"}`}
          >
            {known && <Check aria-hidden="true" className="size-4" />}
            {summary}
          </p>
        ) : (
          warnings.map((w) => (
            <p key={w} className="flex items-start gap-2 text-sm font-medium text-warning">
              <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {w}
            </p>
          ))
        )}

        {leftOut && (
          <p className="text-sm text-muted-foreground">
            {te.leftOut(plan.holidays.length, plan.absent.length)}
          </p>
        )}
        {series && repeat && <p className="text-sm text-muted-foreground">{te.wholeSeries}</p>}

        {error && <Alert tone="error">{error}</Alert>}

        <DrawerFooter>
          <Button type="button" onClick={submit} disabled={pending}>
            {pending ? te.saving : te.save}
          </Button>
        </DrawerFooter>
      </div>
    </Drawer>
  );
}
