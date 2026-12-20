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
import { Drawer } from "@/components/drawer";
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
import { LOOKS, titleOf } from "./look";

const t = fr.pro.agenda;
const te = t.board.editor;
const DURATIONS = [30, 60, 90, 120, 240, 480] as const;
type Kind = "visite" | "chantier" | "creneau";

/** Ouverture de la fenêtre : création (jour et heures choisis) ou modification d'un élément. */
export type EditorOpen =
  | { mode: "create"; date: string; startMinutes: number; endMinutes: number }
  | { mode: "edit"; item: AgendaItem; repeatUntil?: string | null };

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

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
      return { date: open.date, start: open.startMinutes, end: open.endMinutes };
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
      : "visite",
  );
  const [quick, setQuick] = useState("");
  const [date, setDate] = useState(initial.date);
  const [until, setUntil] = useState(initial.date);
  const [start, setStart] = useState(minutesToTime(initial.start));
  const [end, setEnd] = useState(minutesToTime(initial.end));
  const [requestId, setRequestId] = useState("");
  const [chantierId, setChantierId] = useState(editing?.chantierId ?? "");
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
    if (s && q.durationMinutes) {
      setEnd(minutesToTime(Math.min(timeToMinutes(s) + q.durationMinutes, 23 * 60 + 59)));
    }
    const k = q.kind ?? kind;
    if (k === "creneau") setLabel(q.title);
    if (k === "visite") setRequestId((id) => guess(requests, q.title) ?? id);
    if (k === "chantier") setChantierId((id) => guess(chantiers, q.title) ?? id);
  }

  function setDuration(d: number) {
    setEnd(minutesToTime(Math.min(timeToMinutes(start) + d, 23 * 60 + 59)));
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

  const pill = (k: Kind) => {
    const look = LOOKS[k];
    const Icon = look.icon;
    const on = kind === k;
    return (
      <button
        key={k}
        type="button"
        aria-pressed={on}
        onClick={() => setKind(k)}
        className={`inline-flex h-9 items-center gap-1.5 rounded-pill px-3.5 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:outline-none ${
          on ? "shadow-raised" : "border border-border text-label hover:bg-background"
        }`}
        style={on ? look.block : undefined}
      >
        <Icon aria-hidden="true" className="size-4" />
        {te.types[k]}
      </button>
    );
  };

  return (
    <Drawer
      open
      onClose={onClose}
      title={editing ? te.titleEdit : te.titleNew}
      backLabel={te.close}
    >
      <div className="flex flex-col gap-4">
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
            <span className="text-[0.8125rem] text-muted-foreground">{te.quickHint}</span>
          </label>
        )}

        {!editing && (
          <div role="group" aria-label={te.typeLabel} className="flex flex-wrap gap-2">
            {(["visite", "chantier", "creneau"] as const).map(pill)}
          </div>
        )}

        <div className="flex flex-col gap-3 rounded-card bg-background p-3.5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-sm font-medium">
              {te.date}
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={inputClasses}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              {te.start}
              <input
                type="time"
                step={900}
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className={inputClasses}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              {te.end}
              <input
                type="time"
                step={900}
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                className={inputClasses}
              />
            </label>
          </div>
          <div role="group" aria-label={te.duration} className="flex flex-wrap gap-1.5">
            {DURATIONS.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={minutes === d}
                onClick={() => setDuration(d)}
                className={`h-8 rounded-pill px-3 text-[0.8125rem] font-semibold focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
                  minutes === d
                    ? "bg-foreground text-surface"
                    : "border border-border bg-surface hover:bg-background"
                }`}
              >
                {te.durations[d]}
              </button>
            ))}
          </div>

          {kind === "visite" && !editing && (
            <label className="flex flex-col gap-1 text-sm font-medium">
              {te.request}
              {requests.length === 0 ? (
                <span className="text-sm font-normal text-muted-foreground">{te.requestNone}</span>
              ) : (
                <select
                  value={requestId}
                  onChange={(e) => setRequestId(e.target.value)}
                  className={inputClasses}
                >
                  <option value="">{te.requestPick}</option>
                  {requests.map((r) => (
                    <option key={r.id} value={r.id}>
                      {[r.label, r.place].filter(Boolean).join(" · ")}
                    </option>
                  ))}
                </select>
              )}
            </label>
          )}

          {kind === "chantier" && !editing && (
            <>
              <label className="flex flex-col gap-1 text-sm font-medium">
                {te.chantier}
                {chantiers.length === 0 ? (
                  <span className="text-sm font-normal text-muted-foreground">
                    {te.chantierNone}
                  </span>
                ) : (
                  <select
                    value={chantierId}
                    onChange={(e) => setChantierId(e.target.value)}
                    className={inputClasses}
                  >
                    <option value="">{te.chantierPick}</option>
                    {chantiers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {[c.label, c.place].filter(Boolean).join(" · ")}
                      </option>
                    ))}
                  </select>
                )}
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                {te.until}
                <input
                  type="date"
                  min={date}
                  value={until}
                  onChange={(e) => setUntil(e.target.value)}
                  className={inputClasses}
                />
                <span className="text-[0.8125rem] font-normal text-muted-foreground">
                  {te.days(workDays.length)}
                </span>
              </label>
            </>
          )}

          {kind === "creneau" && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-sm font-medium">
                  {te.label}
                  <input
                    value={label}
                    maxLength={80}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder={te.labelPlaceholder}
                    className={inputClasses}
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm font-medium">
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
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={repeat}
                    onChange={(e) => setRepeat(e.target.checked)}
                    className="size-4 accent-primary"
                  />
                  {te.repeat}
                </label>
                {repeat && (
                  <label className="flex items-center gap-2 text-sm">
                    {te.repeatUntil}
                    <input
                      type="date"
                      min={date}
                      max={addDays(date, 365)}
                      value={repeatUntil}
                      onChange={(e) => setRepeatUntil(e.target.value)}
                      className={`${inputClasses} min-h-10 w-auto`}
                    />
                  </label>
                )}
              </div>
            </>
          )}

          {warnings.length === 0 && validTime ? (
            <p className="flex items-center gap-2 text-sm font-semibold text-success">
              <Check aria-hidden="true" className="size-4" />
              {te.free}
            </p>
          ) : (
            warnings.map((w) => (
              <p key={w} className="flex items-start gap-2 text-sm font-medium text-warning">
                <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                {w}
              </p>
            ))
          )}
        </div>

        {kind === "chantier" && (
          <label className="flex items-center gap-2.5 text-sm font-medium">
            <input
              type="checkbox"
              checked={notify}
              onChange={(e) => setNotify(e.target.checked)}
              className="size-4 accent-primary"
            />
            {te.notifyChantier}
          </label>
        )}
        {kind === "visite" && editing && (
          <p className="text-sm text-muted-foreground">{te.notifyVisit}</p>
        )}

        {error && <Alert tone="error">{error}</Alert>}

        <div className="flex justify-end">
          <Button type="button" onClick={submit} disabled={pending}>
            {pending ? te.saving : te.save}
          </Button>
        </div>
      </div>
    </Drawer>
  );
}
