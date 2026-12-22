"use client";

import { helpDelay, helpSlotDays, type GuideStepKey, type HelpChannel } from "@menao/core";
import { messages, normalizePhone, type HelpState } from "@menao/validation";
import { Phone, Video } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Alert, Button, FieldError, focusRing, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { dropHelp, sendHelp } from "@/lib/artisan/signup-help";
import { formatPhone } from "@/lib/format";

const t = fr.pro.signupHelp;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Choix invisible posé sur toute la carte : atteint au doigt, au clavier et au lecteur d'écran. */
const radioInput = "peer absolute inset-0 z-10 m-0 size-full cursor-pointer opacity-0";

function Label({ children }: { children: ReactNode }) {
  return <legend className="mb-2 text-[0.90625rem] font-bold">{children}</legend>;
}

/** Jours et heures : la puce choisie est noire (maquette du lot 126). */
function Chips({
  legend,
  options,
  value,
  onChange,
}: {
  legend: string;
  options: { value: string; label: string }[];
  value: string | null;
  onChange: (value: string) => void;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <Label>{legend}</Label>
      <div className="grid grid-cols-3 gap-2">
        {options.map((option) => (
          <label key={option.value} className="relative">
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className={radioInput}
            />
            <span className="flex h-11 items-center justify-center rounded-[0.875rem] border border-border bg-surface px-1 text-sm font-semibold whitespace-nowrap peer-checked:border-foreground peer-checked:bg-foreground peer-checked:text-surface peer-focus-visible:ring-4 peer-focus-visible:ring-primary/20">
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** La demande : téléphone ou visio, dès que possible ou à une heure libre, numéro déjà rempli. */
export function HelpForm({
  state,
  step,
  now,
  demo = false,
  onDone,
}: {
  state: HelpState;
  step: GuideStepKey | null;
  now: Date;
  /** Inscription de démonstration (ADR 0522) : rien n'est envoyé à l'équipe. */
  demo?: boolean;
  onDone: (state: HelpState) => void;
}) {
  const current = state.request;
  const id = useId();
  const [channel, setChannel] = useState<HelpChannel>(
    current?.channel === "visio" && state.visio ? "visio" : "telephone",
  );
  // Appel manqué : l'artisan choisit une heure, « dès que possible » vient d'échouer.
  const [timed, setTimed] = useState(current ? current.missed || current.at !== null : false);
  const [day, setDay] = useState<string | null>(null);
  const [at, setAt] = useState<string | null>(current?.missed ? null : (current?.at ?? null));
  const knownPhone = current?.phone ?? state.phone;
  const [editing, setEditing] = useState(knownPhone === null);
  const [phone, setPhone] = useState(knownPhone ? formatPhone(knownPhone) : "");
  const [errors, setErrors] = useState<{ phone?: string; time?: string; form?: string }>({});
  const [pending, setPending] = useState(false);

  const visio = channel === "visio";
  const delay = helpDelay(state.calendar, now);
  const days = helpSlotDays(visio ? state.calendar.visioSlots : state.calendar.slots, now);
  const chosenDay =
    days.find((d) => d.day === day) ??
    days.find((d) => d.slots.some((s) => s.at === at)) ??
    days[0] ??
    null;
  const pick = visio || timed;
  const chosen = pick ? (chosenDay?.slots.find((s) => s.at === at)?.at ?? null) : null;

  const next = delay?.kind === "next" ? delay : null;
  const asapTitle = !next
    ? t.asap
    : next.tomorrow
      ? t.nextTomorrow[next.morning ? "morning" : "afternoon"]
      : capital(next.weekday);
  const asapHint =
    delay?.kind === "today"
      ? t.asapToday(delay.until)
      : next
        ? t.nextFrom(capital(next.weekday), next.from)
        : null;
  const submitLabel = visio
    ? t.submitVisio
    : next && !timed
      ? t.submitDay(next.tomorrow ? "demain" : next.weekday)
      : t.submit;

  async function submit() {
    const e164 = normalizePhone(phone);
    const found: typeof errors = {};
    if (!visio && !e164) found.phone = messages.callbackPhone;
    if (pick && !chosen) found.time = t.missingTime;
    setErrors(found);
    if (found.phone) setEditing(true);
    if (found.phone || found.time) return;
    if (demo) {
      const request = { channel, step, phone: e164, at: chosen, dueAt: now.toISOString() };
      return onDone({ ...state, request: { ...request, missed: false, meetUrl: null } });
    }
    setPending(true);
    const result = await sendHelp({ channel, step, phone: e164, at: chosen });
    setPending(false);
    if ("error" in result) setErrors({ form: result.error });
    else onDone(result.state);
  }

  async function cancel() {
    if (demo) return onDone({ ...state, request: null });
    setPending(true);
    const result = await dropHelp();
    setPending(false);
    if ("error" in result) setErrors({ form: result.error });
    else onDone(result.state);
  }

  const slots = pick && (
    <>
      {days.length > 0 && (
        <Chips
          legend={t.day}
          options={days.map((d) => ({ value: d.day, label: d.label }))}
          value={chosenDay?.day ?? null}
          onChange={(value) => {
            setDay(value);
            setAt(null);
          }}
        />
      )}
      {chosenDay && (
        <div className="flex flex-col gap-1.5">
          <Chips
            legend={t.time}
            options={chosenDay.slots.map((s) => ({ value: s.at, label: s.label }))}
            value={at}
            onChange={(value) => {
              setAt(value);
              setErrors((e) => ({ ...e, time: undefined }));
            }}
          />
          {errors.time && <FieldError>{errors.time}</FieldError>}
        </div>
      )}
      {visio && days.length === 0 && <Alert tone="info">{t.noVisioSlot}</Alert>}
    </>
  );

  return (
    <form
      data-signup-demo="free"
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {state.visio && (
        <fieldset className="grid min-w-0 grid-cols-2 gap-2.5">
          <legend className="sr-only">{t.channel}</legend>
          {(["telephone", "visio"] as const).map((value) => {
            const Icon = value === "visio" ? Video : Phone;
            return (
              <label key={value} className="relative">
                <input
                  type="radio"
                  name={`${id}-channel`}
                  value={value}
                  checked={channel === value}
                  onChange={() => {
                    setChannel(value);
                    setDay(null);
                    setAt(null);
                    setErrors({});
                  }}
                  className={radioInput}
                />
                <span className="flex h-[4.875rem] flex-col items-center justify-center gap-1.5 rounded-[1.125rem] border border-border bg-surface text-[0.90625rem] font-bold peer-checked:border-[2.5px] peer-checked:border-primary peer-checked:bg-primary-softer peer-checked:text-primary-strong peer-focus-visible:ring-4 peer-focus-visible:ring-primary/20">
                  <Icon aria-hidden="true" className="size-[1.375rem]" />
                  {t.channels[value]}
                </span>
              </label>
            );
          })}
        </fieldset>
      )}

      {visio ? (
        slots
      ) : (
        <>
          <fieldset className="min-w-0">
            <Label>{t.when}</Label>
            <div className="flex flex-col gap-2">
              {[
                { timed: false, title: asapTitle, hint: asapHint },
                { timed: true, title: t.pickTime, hint: null },
              ].map((option) => (
                <label key={option.title} className="relative">
                  <input
                    type="radio"
                    name={`${id}-when`}
                    checked={timed === option.timed}
                    onChange={() => {
                      setTimed(option.timed);
                      setErrors({});
                    }}
                    className={radioInput}
                  />
                  <span className="group flex min-h-[3.375rem] items-center gap-3 rounded-[1rem] border border-border px-3.5 py-2.5 peer-checked:border-2 peer-checked:border-primary peer-checked:bg-primary-softer peer-focus-visible:ring-4 peer-focus-visible:ring-primary/20">
                    <span
                      aria-hidden="true"
                      className={`size-[1.375rem] shrink-0 rounded-full bg-surface ${
                        timed === option.timed
                          ? "border-[7px] border-primary"
                          : "border-2 border-border-strong"
                      }`}
                    />
                    <span className="flex flex-col leading-snug">
                      <span className="text-[0.9375rem] font-bold">{option.title}</span>
                      {option.hint && (
                        <span className="text-[0.84375rem] text-label">{option.hint}</span>
                      )}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {slots}
          <div className="flex flex-col gap-2">
            <label htmlFor={`${id}-phone`} className="text-[0.90625rem] font-bold">
              {t.phone}
            </label>
            {editing ? (
              <input
                id={`${id}-phone`}
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                aria-invalid={errors.phone ? true : undefined}
                aria-describedby={errors.phone ? `${id}-phone-error` : undefined}
                className={inputClasses}
              />
            ) : (
              <div className="flex items-center gap-2.5 rounded-[1rem] bg-background px-3.5 py-3">
                <Phone aria-hidden="true" className="size-[1.125rem] text-label" />
                <output id={`${id}-phone`} className="flex-1 text-[0.96875rem] font-bold">
                  {phone}
                </output>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className={`rounded-sm text-sm font-semibold text-primary-strong hover:underline ${focusRing}`}
                >
                  {t.phoneChange}
                </button>
              </div>
            )}
            {errors.phone && <FieldError id={`${id}-phone-error`}>{errors.phone}</FieldError>}
          </div>
        </>
      )}
      {visio && days.length > 0 && <p className="text-sm leading-snug text-label">{t.visioHint}</p>}
      {errors.form && <Alert tone="error">{errors.form}</Alert>}
      <Button type="submit" size="lg" disabled={pending || (visio && days.length === 0)}>
        {visio ? (
          <Video aria-hidden="true" className="size-[1.125rem]" />
        ) : (
          <Phone aria-hidden="true" className="size-[1.125rem]" />
        )}
        {submitLabel}
      </Button>
      {current && (
        <button
          type="button"
          disabled={pending}
          onClick={() => void cancel()}
          className={`self-center rounded-sm text-[0.90625rem] font-semibold text-danger hover:underline ${focusRing}`}
        >
          {t.cancelRequest}
        </button>
      )}
    </form>
  );
}
