"use client";

import {
  DEFAULT_DAY_RANGES,
  HOURS_PRESETS,
  MAX_RANGES_PER_DAY,
  WEEKDAYS,
  copyMondayToWeekdays,
  hoursErrors,
  hoursOfWeek,
  minutesToTime,
  nextDayRange,
  weekHours,
  weeklyMinutes,
  type DayRange,
  type HoursPreset,
  type HoursRange,
  type WeekHours,
  type Weekday,
} from "@menao/core";
import { ChevronDown, Clock, Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { useActionState, useMemo, useState } from "react";
import { Alert, Button, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { saveHours } from "@/lib/artisan/agenda-actions";
import { initialFormState, type FormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { WeekGlance, weekText, weekTotal } from "./week-glance";

const agendaTexts = fr.pro.agenda.availability.hours;
type HoursAction = (prev: FormState, formData: FormData) => Promise<FormState>;
// Heures au quart d'heure, toujours au format 24 h (un champ « time » natif suit la langue du
// système et peut afficher AM/PM).
const QUARTERS = Array.from({ length: 96 }, (_, i) => minutesToTime(i * 15));

function TimeSelect({
  value,
  label,
  onChange,
}: {
  value: string;
  label: string;
  onChange: (value: string) => void;
}) {
  const options = QUARTERS.includes(value) ? QUARTERS : [...QUARTERS, value].sort();
  return (
    <div className="relative">
      <select
        value={value}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        className={`h-10 w-[5.75rem] appearance-none rounded-input border border-border bg-surface pr-7 pl-3 text-[0.9375rem] text-foreground tabular-nums transition-colors hover:border-border-strong ${focusRing}`}
      >
        {options.map((time) => (
          <option key={time} value={time}>
            {time}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  );
}
const days = fr.pro.agenda.weekdays;
/** Modèles d'horaires courants (`@menao/core`, communs avec l'application). */
const PRESET_KEYS = Object.keys(HOURS_PRESETS) as HoursPreset[];

/**
 * Horaires de travail de la semaine (F-44) : jusqu'à trois plages par jour, modèles courants,
 * recopie du lundi. Enregistrés en une fois ; contrôles de @menao/core avant l'envoi.
 */
/**
 * Horaires de la semaine. Par défaut ceux de l'agenda de l'artisan (F-44) ; les horaires d'accueil
 * de l'équipe (ADR 0230) passent leur propre action et leurs textes.
 */
export function HoursEditor({
  initial,
  action: saveAction = saveHours,
  texts,
  glance = false,
}: {
  initial: HoursRange[];
  /** La semaine d'un coup d'œil d'abord ; « Modifier » ouvre le détail (F-454). */
  glance?: boolean;
  action?: HoursAction;
  texts?: Partial<Record<"title" | "text" | "save" | "none", string>>;
}) {
  const t = { ...agendaTexts, ...texts };
  const [week, setWeek] = useState<WeekHours>(() => weekHours(initial));
  // Sans horaires, il n'y a rien à montrer : le choix est déjà ouvert.
  const [editing, setEditing] = useState(!glance || initial.length === 0);
  const [saved, setSaved] = useState(() => JSON.stringify(hoursOfWeek(weekHours(initial))));
  const [state, action, pending] = useActionState(
    async (prev: typeof initialFormState, formData: FormData) => {
      const result = await reachAction(saveAction)(prev, formData);
      if (result.success) {
        setSaved(String(formData.get("hours")));
        if (glance && formData.get("hours") !== "[]") setEditing(false);
      }
      return result;
    },
    initialFormState,
  );
  const hours = useMemo(() => hoursOfWeek(week), [week]);
  const json = JSON.stringify(hours);
  const dirty = json !== saved;
  const issue = hoursErrors(hours);
  const total = weeklyMinutes(hours);

  const update = (weekday: Weekday, ranges: DayRange[]) =>
    setWeek((current) => ({ ...current, [weekday]: ranges }));
  const setRange = (weekday: Weekday, index: number, patch: Partial<DayRange>) =>
    update(
      weekday,
      week[weekday].map((r, i) => (i === index ? { ...r, ...patch } : r)),
    );
  // Nouvelle plage après la dernière : une heure plus tard, pour deux heures.
  const addRange = (weekday: Weekday) =>
    update(weekday, [...week[weekday], nextDayRange(week[weekday])]);
  const copyMonday = () => setWeek(copyMondayToWeekdays);

  return (
    <section
      id="horaires"
      aria-labelledby="horaires-titre"
      className="scroll-mt-24 rounded-card border border-border bg-surface p-4 shadow-card sm:p-6"
    >
      {glance ? (
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id="horaires-titre" className="text-[1.375rem] leading-tight max-sm:pt-1">
              {t.title}
            </h2>
            <p
              className={`text-[0.9375rem] text-pretty text-muted-foreground ${editing ? "" : "max-sm:hidden"}`}
            >
              {editing ? t.text : `${weekText(week)}${t.perWeek(weekTotal(week))}`}
            </p>
          </div>
          {!editing && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              block={false}
              onClick={() => setEditing(true)}
              className="shrink-0"
            >
              <Pencil aria-hidden="true" className="size-4" />
              {t.edit}
            </Button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <h2 id="horaires-titre" className="flex items-center gap-2.5 text-lg">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[0.625rem] bg-background text-label">
              <Clock aria-hidden="true" className="size-[1.125rem]" />
            </span>
            {t.title}
          </h2>
          <p className="text-sm text-muted-foreground">{t.text}</p>
        </div>
      )}
      {!editing && (
        <div className="mt-4 flex flex-col gap-4 sm:mt-6">
          <WeekGlance week={week} />
          <p className="text-sm text-muted-foreground sm:hidden">
            {weekText(week)}
            {t.perWeek(weekTotal(week))}
          </p>
          {state.success && <Alert tone="success">{state.success}</Alert>}
        </div>
      )}
      {editing && (
        <>
          <div role="group" aria-label={t.presetsLabel} className="mt-4 flex flex-wrap gap-2">
            {PRESET_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setWeek(weekHours(HOURS_PRESETS[key]))}
                className="inline-flex min-h-9 items-center rounded-pill border border-border bg-background px-3.5 text-sm hover:border-primary/50 hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              >
                {t.presets[key]}
              </button>
            ))}
          </div>

          <ul className="mt-5 flex flex-col divide-y divide-border">
            {WEEKDAYS.map((weekday, i) => {
              const day = days[i] ?? "";
              const ranges = week[weekday];
              const open = ranges.length > 0;
              const dayIssue = open ? hoursErrors(ranges.map((r) => ({ weekday, ...r }))) : null;
              return (
                <li key={weekday} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-start">
                  <div className="flex items-center justify-between gap-3 sm:w-44 sm:shrink-0 sm:pt-1.5">
                    <span className="font-medium">{day}</span>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
                      <input
                        type="checkbox"
                        role="switch"
                        checked={open}
                        aria-label={t.open(day.toLowerCase())}
                        onChange={(e) =>
                          update(weekday, e.target.checked ? [...DEFAULT_DAY_RANGES] : [])
                        }
                        className="peer sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className="relative h-6 w-10 rounded-full bg-border-strong transition-colors peer-checked:bg-primary peer-focus-visible:ring-4 peer-focus-visible:ring-primary/20 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-4"
                      />
                      <span className="w-12">{open ? t.openShort : t.closed}</span>
                    </label>
                  </div>
                  {open && (
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2">
                      {ranges.map((range, index) => (
                        <div key={index} className="flex items-center gap-1.5">
                          <TimeSelect
                            value={range.start}
                            label={t.from(day.toLowerCase(), index + 1)}
                            onChange={(start) => setRange(weekday, index, { start })}
                          />
                          <span aria-hidden="true" className="text-muted-foreground">
                            –
                          </span>
                          <TimeSelect
                            value={range.end}
                            label={t.to(day.toLowerCase(), index + 1)}
                            onChange={(end) => setRange(weekday, index, { end })}
                          />
                          <button
                            type="button"
                            aria-label={t.removeRange(day.toLowerCase(), index + 1)}
                            onClick={() =>
                              update(
                                weekday,
                                ranges.filter((_, j) => j !== index),
                              )
                            }
                            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-danger-soft hover:text-danger focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                          >
                            <Trash2 aria-hidden="true" className="size-4" />
                          </button>
                        </div>
                      ))}
                      {ranges.length < MAX_RANGES_PER_DAY && (
                        <button
                          type="button"
                          aria-label={t.addRangeTo(day.toLowerCase())}
                          onClick={() => addRange(weekday)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-pill px-2 text-sm font-medium text-primary-strong hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                        >
                          <Plus aria-hidden="true" className="size-4" />
                          {t.addRange}
                        </button>
                      )}
                      {dayIssue && (
                        <p className="w-full text-xs text-danger" role="alert">
                          {t.errors[dayIssue]}
                        </p>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <button
            type="button"
            onClick={copyMonday}
            disabled={week[1].length === 0}
            aria-label={t.copyMonday}
            className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-pill px-2 text-sm font-medium text-primary-strong hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:cursor-not-allowed disabled:text-subtle-foreground disabled:hover:bg-transparent"
          >
            <Copy aria-hidden="true" className="size-4" />
            {t.copyMondayShort}
          </button>

          <form
            action={action}
            className="mt-5 flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between"
          >
            <input type="hidden" name="hours" value={json} />
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {total > 0 ? t.total(Math.floor(total / 60), total % 60) : t.none}
              {dirty && (
                <span className="ml-2 inline-flex items-center gap-1 rounded-chip bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning">
                  {t.unsaved}
                </span>
              )}
            </p>
            <div className="flex gap-2 max-sm:[&>button]:flex-1">
              {glance && saved !== "[]" && (
                <Button
                  type="button"
                  variant="secondary"
                  block={false}
                  onClick={() => {
                    setWeek(weekHours(JSON.parse(saved) as HoursRange[]));
                    setEditing(false);
                  }}
                >
                  {t.cancel}
                </Button>
              )}
              <Button
                type="submit"
                block={false}
                disabled={pending || issue !== null || !dirty}
                className="whitespace-nowrap"
              >
                {t.save}
              </Button>
            </div>
          </form>
          {state.error && (
            <div className="mt-3">
              <Alert tone="error">{state.error}</Alert>
            </div>
          )}
          {state.success && !dirty && (
            <div className="mt-3">
              <Alert tone="success">{state.success}</Alert>
            </div>
          )}
        </>
      )}
    </section>
  );
}
