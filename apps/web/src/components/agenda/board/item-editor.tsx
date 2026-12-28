"use client";

import {
  CLIENT_VISIT_PREFIX,
  addDays,
  daysBetween,
  minutesToTime,
  parisDateTime,
  parisLocalToDate,
  parseQuickEntry,
  rangesOn,
  slotConflicts,
  slotWarnings,
  timeToMinutes,
  weekdayOf,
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
import { formatTime } from "@/lib/format";
import { titleOf } from "./look";

const t = fr.pro.agenda;
const te = t.board.editor;
const DURATIONS = [30, 60, 90, 120, 240, 480] as const;
type Kind = "visite" | "chantier" | "creneau";

/** Ouverture de la fenêtre : création (jour et heures choisis) ou modification d'un élément. */
export type EditorOpen =
  | { mode: "create"; date: string; startMinutes: number; chantierId?: string }
  | { mode: "edit"; item: AgendaItem; repeatUntil?: string | null };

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
    on ? "bg-foreground text-surface" : "border border-border bg-surface hover:bg-background"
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

export function ItemEditor({
  open,
  onClose,
  onSaved,
  requests,
  chantiers,
  hours,
  absences,
  items,
}: {
  open: EditorOpen;
  onClose: () => void;
  onSaved: (message: string) => void;
  requests: readonly AgendaChoice[];
  chantiers: readonly AgendaChoice[];
  hours: readonly HoursRange[];
  absences: readonly AgendaAbsence[];
  items: readonly AgendaItem[];
}) {
  const editing = open.mode === "edit" ? open.item : null;
  const initial = (() => {
    if (open.mode === "create") {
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
        : "visite",
  );
  const [quick, setQuick] = useState("");
  const [date, setDate] = useState(initial.date);
  const [until, setUntil] = useState(initial.date);
  const [start, setStart] = useState(minutesToTime(initial.start));
  const [end, setEnd] = useState(minutesToTime(initial.end));
  // L'heure de fin ne s'affiche que pour une durée hors des choix.
  const [customEnd, setCustomEnd] = useState(!isPreset(initial.end - initial.start));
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
  const [notify, setNotify] = useState(true);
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

  function applyQuick(text: string) {
    setQuick(text);
    const q = parseQuickEntry(text, new Date());
    if (q.kind && !editing) setKind(q.kind);
    if (q.date) setDate(q.date);
    if (q.endDate) setUntil(q.endDate);
    const s = q.start ?? (q.durationMinutes ? start : null);
    if (q.start) setStart(q.start);
    if (s) {
      const length = q.durationMinutes ?? minutes;
      setEnd(endAfter(s, length));
      if (!isPreset(length)) setCustomEnd(true);
    }
    const k = q.kind ?? kind;
    if (k === "creneau") setLabel(q.title);
    if (k === "visite") setRequestId((id) => guess(requests, q.title) ?? id);
    if (k === "chantier") setChantierId((id) => guess(chantiers, q.title) ?? id);
  }

  function setDuration(d: number) {
    setEnd(endAfter(start, d));
    setCustomEnd(false);
  }

  /** Nouvelle heure de début : la durée suit, sauf quand la fin est choisie à la main. */
  function changeStart(value: string) {
    setStart(value);
    if (!customEnd && /^\d{2}:\d{2}$/.test(value)) setEnd(endAfter(value, minutes || 60));
  }

  // Jours de travaux : du premier jour au dernier, jours travaillés seulement (s'ils sont connus).
  const workDays =
    kind === "chantier" && !editing && until >= date && daysBetween(date, until) <= 60
      ? Array.from({ length: daysBetween(date, until) + 1 }, (_, i) => addDays(date, i)).filter(
          (d) => hours.length === 0 || rangesOn(hours, weekdayOf(d)).length > 0 || d === date,
        )
      : [date];

  const others = items.filter((i) => i.id !== editing?.id);
  const warnings = (() => {
    if (!validTime) return [];
    const list: string[] = [];
    for (const d of workDays.slice(0, 7)) {
      const at = parisLocalToDate(d, start);
      for (const w of slotWarnings({
        start: at,
        durationMinutes: minutes,
        hours,
        absences,
        busy: others,
      })) {
        if (w !== "conflit") list.push(fr.pro.appointment.warnings[w]);
        else {
          const what = slotConflicts(at, minutes, others)
            .map((b) => `${titleOf(b)} · ${formatTime(b.start)}`)
            .join(", ");
          list.push(fr.pro.appointment.warnings.conflit(what));
        }
      }
    }
    return [...new Set(list)];
  })();

  function submit() {
    setError(null);
    if (!validTime) return setError(te.errors.time);
    if (kind === "visite" && !editing && !requestId) return setError(te.errors.request);
    if (kind === "chantier" && !editing && !chantierId) return setError(te.errors.chantier);
    if (kind === "chantier" && !editing && until < date) return setError(te.errors.until);
    startTransition(async () => {
      let result: BoardResult;
      if (editing) {
        if (editing.kind === "visite" && editing.chantierId) {
          result = await moveAgendaItem(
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
          result = await moveAgendaItem(
            {
              kind: "chantier",
              id: editing.id.slice("chantier-".length),
              chantierId: editing.chantierId,
              date,
              start,
              end,
            },
            notify,
          );
        } else {
          result = await savePersonalSlot({
            id: editing.seriesId ?? editing.id,
            date,
            start,
            end,
            label,
            place,
            repeatUntil: repeat ? repeatUntil : null,
          });
        }
      } else if (kind === "visite") {
        result = requestId.startsWith(CLIENT_VISIT_PREFIX)
          ? await createClientVisit({
              chantierId: requestId.slice(CLIENT_VISIT_PREFIX.length),
              date,
              time: start,
              durationMinutes: minutes,
            })
          : await createVisit({ requestId, date, time: start, durationMinutes: minutes });
      } else if (kind === "chantier") {
        result = await planWorkDays({ chantierId, days: workDays, start, end, notify });
      } else {
        result = await savePersonalSlot({
          date,
          start,
          end,
          label,
          place,
          repeatUntil: repeat ? repeatUntil : null,
        });
      }
      if (result.error) setError(result.error);
      else onSaved(te.saved);
    });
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
                onClick={() => setKind(k)}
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
                onChange={(e) => setEnd(e.target.value)}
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
        {kind === "chantier" && (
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
          <p className="flex items-center gap-2 text-sm font-semibold text-success">
            <Check aria-hidden="true" className="size-4" />
            {kind === "chantier" && !editing
              ? `${te.days(workDays.length)} · ${te.free.toLowerCase()}`
              : te.free}
          </p>
        ) : (
          warnings.map((w) => (
            <p key={w} className="flex items-start gap-2 text-sm font-medium text-warning">
              <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {w}
            </p>
          ))
        )}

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
