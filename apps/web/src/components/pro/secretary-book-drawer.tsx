"use client";

import { parisDateTime, minutesToTime, smsHref } from "@menao/core";
import { Check, MessageSquareText } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useState, useTransition, type FormEvent } from "react";
import { Drawer, DrawerFooter } from "@/components/drawer";
import { Alert, Button, Field, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { bookSecretaryCall, callSlots } from "@/lib/artisan/secretary-call-actions";
import { formatDayTimeInline } from "@/lib/format";
import { reachServer } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.secretaryCalls.book;
const visits = fr.pro.onboarding.plans.secretary.visitChoices;
// Au quart d'heure, au format 24 h : un champ « time » suit la langue du système.
const TIMES = Array.from({ length: 65 }, (_, i) => minutesToTime(6 * 60 + i * 15));

/**
 * Rendez-vous posé depuis la fiche d'un appel, après avoir rappelé (F-424, ADR 0592) : les
 * prochains créneaux libres en un toucher, ou un autre jour ; puis la confirmation par SMS, déjà
 * écrite, que l'artisan envoie de son téléphone.
 */
export function SecretaryBookDrawer({
  call,
  company,
  base,
  onClose,
}: {
  call: { id: string; phone: string; place: string; minutes: number };
  company: string;
  base: string;
  /** `booked` : un rendez-vous a été posé. */
  onClose: (booked: boolean) => void;
}) {
  const [slots, setSlots] = useState<string[] | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [minutes, setMinutes] = useState(call.minutes);
  const [place, setPlace] = useState(call.place);
  const [error, setError] = useState<string | null>(null);
  const [booked, setBooked] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = useId();

  useEffect(() => {
    let alive = true;
    // Sans réponse, il reste le choix à la main.
    callSlots().then(
      (found) => alive && setSlots(found),
      () => alive && setSlots([]),
    );
    return () => {
      alive = false;
    };
  }, []);

  function pick(iso: string) {
    const at = parisDateTime(new Date(iso));
    setDate(at.date);
    setTime(minutesToTime(at.minutes));
    setError(null);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!date || !time) return setError(t.invalid);
    setError(null);
    start(async () => {
      const result = await reachServer(
        bookSecretaryCall({ callId: call.id, date, time, minutes, place }),
      );
      if (!result.ok) return setError(result.error);
      setBooked(result.at);
    });
  }

  if (booked) {
    const when = formatDayTimeInline(booked);
    return (
      <Drawer open onClose={() => onClose(true)} title={t.doneTitle} backLabel={t.close} side>
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <span
            aria-hidden="true"
            className="flex size-16 items-center justify-center rounded-full bg-success-soft"
          >
            <Check strokeWidth={2.6} className="size-8 text-success" />
          </span>
          <p className="text-lg font-semibold">{when}</p>
          {place && <p className="text-sm text-label">{place}</p>}
          <p className="max-w-xs text-sm text-label">{t.doneText}</p>
        </div>
        <DrawerFooter>
          <div className="flex flex-col gap-2">
            <a
              href={smsHref(call.phone, t.smsText(company, when, place.trim()))}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-pill bg-primary px-5 text-[0.9375rem] font-semibold text-primary-foreground hover:bg-primary-hover focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none"
            >
              <MessageSquareText aria-hidden="true" className="size-4" />
              {t.sms}
            </a>
            <Link
              href={`${base}/agenda?semaine=${date}` as AnyRoute}
              onClick={() => onClose(true)}
              className="inline-flex min-h-11 items-center justify-center rounded-pill text-sm font-semibold text-label hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
            >
              {t.agenda}
            </Link>
          </div>
        </DrawerFooter>
      </Drawer>
    );
  }

  return (
    <Drawer open onClose={() => onClose(false)} title={t.title} backLabel={t.close} side>
      <form onSubmit={submit} noValidate className="flex flex-1 flex-col gap-4">
        {(slots === null || slots.length > 0) && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-sm font-semibold">{t.free}</legend>
            {slots === null ? (
              <p className="text-sm text-label">{t.freeLoading}</p>
            ) : (
              <div className="grid grid-cols-1 gap-2 min-[26rem]:grid-cols-2">
                {slots.map((iso) => {
                  const at = parisDateTime(new Date(iso));
                  const on = at.date === date && minutesToTime(at.minutes) === time;
                  return (
                    <button
                      key={iso}
                      type="button"
                      aria-pressed={on}
                      onClick={() => pick(iso)}
                      className={`min-h-12 rounded-input border px-3 text-left text-sm font-medium focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
                        on
                          ? "border-primary bg-primary-softer"
                          : "border-border bg-surface hover:bg-background"
                      }`}
                    >
                      {formatDayTimeInline(iso)}
                    </button>
                  );
                })}
              </div>
            )}
          </fieldset>
        )}
        <div className="grid grid-cols-2 gap-4">
          <Field
            label={t.date}
            name="date"
            type="date"
            min={parisDateTime(new Date()).date}
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-heure`} className="text-sm font-medium text-foreground">
              {t.time}
            </label>
            <select
              id={`${id}-heure`}
              value={time}
              onChange={(event) => setTime(event.target.value)}
              className={inputClasses}
            >
              <option value="" />
              {(TIMES.includes(time) || !time ? TIMES : [...TIMES, time].sort()).map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-duree`} className="text-sm font-medium text-foreground">
            {t.minutes}
          </label>
          <select
            id={`${id}-duree`}
            value={minutes}
            onChange={(event) => setMinutes(Number(event.target.value))}
            className={inputClasses}
          >
            {[30, 60, 90, 120].map((value) => (
              <option key={value} value={value}>
                {visits[value]}
              </option>
            ))}
          </select>
        </div>
        <Field
          label={t.place}
          name="place"
          autoComplete="off"
          maxLength={120}
          value={place}
          onChange={(event) => setPlace(event.target.value)}
        />
        <DrawerFooter>
          <div className="flex flex-col gap-3">
            {error && <Alert tone="error">{error}</Alert>}
            <Button type="submit" size="lg" disabled={pending}>
              {pending ? t.saving : t.save}
            </Button>
          </div>
        </DrawerFooter>
      </form>
    </Drawer>
  );
}
