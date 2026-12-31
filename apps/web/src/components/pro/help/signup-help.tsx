"use client";

import {
  clockLabel,
  helpDay,
  helpDelay,
  helpExpired,
  visioCountdown,
  type HelpCalendar,
  type HelpRequest,
} from "@menao/core";
import type { HelpState } from "@menao/validation";
import { Check, Phone, Video } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Alert, Button, ButtonLink, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { guideKeyFromPath } from "@/lib/artisan/guide-path";
import { loadHelp } from "@/lib/artisan/signup-help";
import { formatPhone } from "@/lib/format";
import { HelpForm } from "./help-form";
import { HelpWindow } from "./help-window";

const t = fr.pro.signupHelp;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Pilule du haut de l'écran : bleue pour demander, verte une fois l'appel ou la visio prévu. */
export function HelpPill({
  label,
  icon,
  planned = false,
  onClick,
}: {
  label: string;
  icon: "phone" | "video" | "check";
  planned?: boolean;
  onClick: () => void;
}) {
  const Icon = icon === "video" ? Video : icon === "check" ? Check : Phone;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      className={`ml-auto inline-flex h-10 shrink-0 items-center gap-1.5 rounded-pill px-[0.9375rem] text-sm font-semibold whitespace-nowrap ${
        planned
          ? "bg-success-soft text-success hover:bg-success-soft/70"
          : "bg-primary text-primary-foreground hover:bg-primary-hover"
      } ${focusRing}`}
    >
      <Icon aria-hidden="true" className="size-4" />
      <span suppressHydrationWarning>{label}</span>
    </button>
  );
}

function pill(request: HelpRequest | null, now: Date) {
  if (!request) return { label: t.button, icon: "phone" as const, planned: false };
  if (request.missed || helpExpired(request, now))
    return { label: t.retry, icon: "phone" as const, planned: false };
  if (!request.at) return { label: t.planned, icon: "check" as const, planned: true };
  const visio = request.channel === "visio";
  return {
    label: t.short(visio ? t.visio : t.call, helpDay(request.at, now), clockLabel(request.at)),
    icon: visio ? ("video" as const) : ("check" as const),
    planned: true,
  };
}

/** « Aujourd'hui avant 18 h, au 06 12 34 56 78. » */
function whenText(request: HelpRequest, calendar: HelpCalendar, now: Date): string {
  const delay = helpDelay(calendar, now);
  const when = request.at
    ? t.done.at(capital(helpDay(request.at, now)), clockLabel(request.at))
    : delay?.kind === "today"
      ? t.done.before(delay.until)
      : delay
        ? t.done.from(capital(delay.tomorrow ? "demain" : delay.weekday), delay.from)
        : t.done.soon;
  return `${when}${request.channel === "telephone" && request.phone ? t.done.phone(formatPhone(request.phone)) : ""}.`;
}

const OPEN_EVENT = "menao:aide";
/** Ouvre « Besoin d'aide ? » depuis un écran de l'inscription (« En parler avec un conseiller »). */
export const openSignupHelp = () => window.dispatchEvent(new Event(OPEN_EVENT));

/**
 * « Besoin d'aide ? » (F-338, ADR 0521), dans la barre du haut de l'inscription : l'artisan est
 * appelé, ou aidé en visio, à l'étape où il en est. Sa demande reste affichée tant qu'elle est
 * ouverte ; à l'heure de la visio, le lien l'attend sous la barre.
 */
export function SignupHelp({
  initial,
  demo = false,
}: {
  initial?: HelpState | null;
  /** Inscription de démonstration (ADR 0522) : la demande s'affiche, elle n'est pas envoyée. */
  demo?: boolean;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const step = guideKeyFromPath(pathname, params.get("type"));
  const [state, setState] = useState<HelpState | null>(initial ?? null);
  const [now, setNow] = useState(() => new Date());
  // Ouverte depuis une notification ou un e-mail (`?aide=ouvrir`).
  const [view, setView] = useState<"closed" | "form" | "done">(
    params.get("aide") === "ouvrir" ? "form" : "closed",
  );
  const [failed, setFailed] = useState(false);
  const first = useRef(initial != null);

  // Relue à chaque écran et au retour sur l'onglet : l'étape passée, la demande est réglée.
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const next = await loadHelp();
      if (!active) return;
      setNow(new Date());
      setFailed(next === null);
      if (next) setState(next);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    if (demo) return () => window.clearInterval(timer);
    if (first.current) first.current = false;
    else void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [pathname, demo]);

  const request = state?.request ?? null;
  const open = useEffectEvent(() => {
    setNow(new Date());
    setView(request && !request.missed && !helpExpired(request, new Date()) ? "done" : "form");
  });
  useEffect(() => {
    const onOpen = () => open();
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);
  const countdown = visioCountdown(request, now);
  const { label, icon, planned } = pill(request, now);
  const close = () => setView("closed");
  const delay = state ? helpDelay(state.calendar, now) : null;
  const lead = request?.missed
    ? t.leadMissed
    : delay?.kind === "next"
      ? t.leadClosed(delay.tomorrow ? "demain" : delay.weekday)
      : step
        ? t.lead
        : t.leadGeneral;

  return (
    <>
      <HelpPill label={label} icon={icon} planned={planned} onClick={openSignupHelp} />
      {countdown !== null && request?.at && request.meetUrl && view === "closed" && (
        <section
          data-visio
          aria-label={t.live.title(clockLabel(request.at))}
          className="absolute inset-x-3 top-[calc(100%+0.5rem)] z-20 flex flex-col gap-3 rounded-[1.25rem] border border-border bg-surface p-4 shadow-raised sm:right-6 sm:left-auto sm:w-[25rem]"
        >
          <div className="flex items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-[0.875rem] bg-success-soft text-success">
              <Video aria-hidden="true" className="size-5" />
            </span>
            <span className="flex flex-col leading-snug">
              <span className="font-bold">{t.live.title(clockLabel(request.at))}</span>
              <span className="text-sm text-label">
                {countdown > 0 ? t.live.soon(countdown) : t.live.now}
              </span>
            </span>
          </div>
          <a
            href={request.meetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-button bg-primary px-7 font-semibold text-primary-foreground hover:bg-primary-hover ${focusRing}`}
          >
            <Video aria-hidden="true" className="size-[1.125rem]" />
            {t.live.join}
          </a>
          <button
            type="button"
            onClick={() => setView("form")}
            className={`self-center rounded-sm text-sm font-semibold text-primary-strong hover:underline ${focusRing}`}
          >
            {t.done.change}
          </button>
        </section>
      )}
      {view === "form" && (
        <HelpWindow title={t.title} lead={lead} onClose={close}>
          {state ? (
            <HelpForm
              state={state}
              step={step}
              now={now}
              demo={demo}
              onDone={(next) => {
                setState(next);
                setNow(new Date());
                setView(next.request ? "done" : "closed");
              }}
            />
          ) : (
            failed && (
              <>
                <Alert tone="info">{t.unavailable}</Alert>
                <ButtonLink href="/contact" size="lg">
                  {t.write}
                </ButtonLink>
              </>
            )
          )}
        </HelpWindow>
      )}
      {view === "done" && state && request && (
        <HelpWindow
          key="done"
          centered
          title={request.channel === "visio" ? t.done.visio : t.done.call}
          onClose={close}
        >
          <HelpDone
            title={request.channel === "visio" ? t.done.visio : t.done.call}
            text={`${whenText(request, state.calendar, now)} ${
              demo
                ? fr.pro.signupDemo.help
                : request.channel === "visio"
                  ? t.done.visioRest
                  : t.done.rest
            }`}
          />
          <Button size="lg" onClick={close}>
            {t.done.continue}
          </Button>
          <button
            type="button"
            onClick={() => setView("form")}
            className={`self-center rounded-sm text-[0.90625rem] font-semibold text-primary-strong hover:underline ${focusRing}`}
          >
            {t.done.change}
          </button>
        </HelpWindow>
      )}
    </>
  );
}

export function HelpDone({ title, text }: { title: string; text: string }) {
  return (
    <div role="status" className="flex flex-col items-center gap-3 px-1.5 pt-2.5 pb-1 text-center">
      <span className="flex size-[3.75rem] items-center justify-center rounded-full bg-success-soft text-success">
        <Check aria-hidden="true" strokeWidth={3} className="size-[1.875rem]" />
      </span>
      <p className="font-display text-[1.625rem] leading-[1.1] font-bold tracking-tight">{title}</p>
      <p className="text-[0.9375rem] leading-relaxed text-label">{text}</p>
    </div>
  );
}
