"use client";

import {
  callAppointment,
  callOutcome,
  callReason,
  isSecretaryTodoOutcome,
  maskCallerPhone,
  secretaryCallPrimary,
  type SecretaryCallRow,
} from "@menao/core";
import { CalendarDays, MessageSquareText, Phone } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { ExampleLock } from "@/components/pro/examples";
import { SecretaryCallToggle } from "@/components/pro/secretary-call-forms";
import {
  OUTCOME_TONES,
  agendaWeekHref,
  callRequestSms,
  callWhen,
} from "@/components/pro/secretary-calls";
import { SheetChip } from "@/components/pro/sheet";
import { fr } from "@/i18n/fr";
import { firstOfMonth, formatTime } from "@/lib/format";

const c = fr.pro.secretaryCalls;
/** Appels montrés à la fois ; « Voir les 20 suivants » en montre 20 de plus. */
export const SECRETARY_PAGE_SIZE = 20;
const parisDay = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" });
const longDay = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "Europe/Paris",
});

export type SecretaryInboxView = "a-traiter" | "traites" | "tous";

/** « Aujourd'hui », « Hier », puis « lundi 7 décembre ». */
export function callDayLabel(iso: string, now: Date = new Date()): string {
  const day = parisDay.format(new Date(iso));
  if (day === parisDay.format(now)) return c.groupToday;
  if (day === parisDay.format(new Date(now.getTime() - 86_400_000))) return c.groupYesterday;
  const label = firstOfMonth(longDay.format(new Date(iso)));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Appels regroupés par jour, dans l'ordre reçu (le plus récent d'abord). */
export function groupCallsByDay<T extends { started_at: string }>(
  rows: T[],
  now: Date = new Date(),
): { day: string; items: T[] }[] {
  const groups: { day: string; items: T[] }[] = [];
  for (const row of rows) {
    const day = callDayLabel(row.started_at, now);
    const last = groups.at(-1);
    if (last?.day === day) last.items.push(row);
    else groups.push({ day, items: [row] });
  }
  return groups;
}

const pill =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-pill px-4 text-sm font-semibold focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";
const primaryPill = `${pill} bg-primary text-primary-foreground hover:bg-primary-hover`;
const outlinePill = `${pill} border border-border-strong bg-surface hover:bg-background`;
const donePill = `${pill} bg-success-soft text-success hover:opacity-90 disabled:opacity-60`;

/**
 * Boîte de réception de la secrétaire (V2, F-280) : « À traiter », « Traités » ou « Tous », les
 * appels groupés par jour en lignes compactes, 20 à la fois, et le détail de l'appel choisi à
 * droite sur grand écran. Sur téléphone, toucher un appel ouvre sa fiche.
 */
export function SecretaryInbox({
  view,
  todo,
  all,
  artisanId,
  company,
  base,
  example,
}: {
  view: SecretaryInboxView;
  todo: SecretaryCallRow[];
  all: SecretaryCallRow[];
  artisanId: string;
  company: string;
  base: string;
  example: boolean;
}) {
  const router = useRouter();
  const rows =
    view === "tous" ? all : view === "traites" ? all.filter((call) => call.done_at) : todo;
  const [shown, setShown] = useState(SECRETARY_PAGE_SIZE);
  const [picked, setPicked] = useState<string | null>(null);
  const visible = rows.slice(0, shown);
  const selected = rows.find((call) => call.id === picked) ?? rows[0] ?? null;
  const rest = rows.length - visible.length;

  function open(call: SecretaryCallRow) {
    setPicked(call.id);
    // Sous le grand écran, le détail n'a pas de place à droite : la fiche de l'appel s'ouvre.
    if (!example && !window.matchMedia("(min-width: 64rem)").matches) {
      router.push(`${base}/secretaire/appels/${call.id}` as Route);
    }
  }

  const tab = (active: boolean) =>
    `inline-flex h-9 items-center rounded-pill px-3.5 text-[0.8125rem] font-semibold focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
      active ? "bg-foreground text-background" : "bg-background text-label hover:text-foreground"
    }`;
  const tabs: [SecretaryInboxView, string, string][] = [
    ["a-traiter", c.todoCount(todo.length), `${base}/secretaire`],
    ["traites", c.done, `${base}/secretaire?vue=traites`],
    ["tous", c.allShort, `${base}/secretaire?vue=tous`],
  ];

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <section
        aria-labelledby="secretaire-appels"
        className="flex min-w-0 flex-col rounded-[1.5rem] bg-surface pb-3 shadow-card"
      >
        <h2 id="secretaire-appels" className="sr-only">
          {view === "tous" ? c.all : view === "traites" ? c.done : c.todo}
        </h2>
        <nav
          aria-label={c.filtersLabel}
          className="flex flex-wrap gap-1.5 border-b border-border px-4 pt-3.5 pb-3"
        >
          {tabs.map(([id, label, href]) => (
            <Link
              key={id}
              href={href as Route}
              aria-current={view === id ? "page" : undefined}
              className={tab(view === id)}
            >
              {label}
            </Link>
          ))}
        </nav>
        {rows.length === 0 ? (
          <div className="px-4 py-6">
            <EmptyState illustration="messages">
              {view === "tous" ? c.allEmpty : view === "traites" ? c.doneEmpty : c.todoEmpty}
            </EmptyState>
          </div>
        ) : (
          <>
            {groupCallsByDay(visible).map((group) => (
              <div key={group.day} className="flex flex-col">
                <h3 className="px-5 pt-3.5 pb-1.5 font-sans text-xs font-semibold tracking-wide text-label uppercase">
                  {group.day}
                </h3>
                <ul className="flex flex-col">
                  {group.items.map((call) => (
                    <CallRow
                      key={call.id}
                      call={call}
                      active={selected?.id === call.id}
                      onOpen={() => open(call)}
                    />
                  ))}
                </ul>
              </div>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-3">
              <span className="text-[0.8125rem] text-label">
                {c.shown(visible.length, rows.length)}
              </span>
              {rest > 0 && (
                <button
                  type="button"
                  onClick={() => setShown((n) => n + SECRETARY_PAGE_SIZE)}
                  className="inline-flex h-9 items-center rounded-pill border border-border-strong bg-surface px-3.5 text-[0.8125rem] font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                >
                  {c.more(Math.min(rest, SECRETARY_PAGE_SIZE))}
                </button>
              )}
            </div>
          </>
        )}
      </section>
      <aside
        aria-label={c.detailLabel}
        className="hidden flex-col gap-3.5 rounded-[1.5rem] bg-surface p-[1.375rem] shadow-card lg:sticky lg:top-24 lg:flex"
      >
        {selected ? (
          <CallDetail
            call={selected}
            artisanId={artisanId}
            company={company}
            base={base}
            example={example}
          />
        ) : (
          <p className="text-sm text-label">{c.pickHint}</p>
        )}
      </aside>
    </div>
  );
}

/** Une ligne compacte : pastille, nom, étiquette, heure, puis le résumé sur une ligne. */
function CallRow({
  call,
  active,
  onOpen,
}: {
  call: SecretaryCallRow;
  active: boolean;
  onOpen: () => void;
}) {
  const outcome = callOutcome(call);
  const name = call.caller_name ?? c.anonymous;
  const reason = callReason(call);
  const tone = OUTCOME_TONES[outcome];
  const dot =
    tone === "danger"
      ? "bg-danger"
      : tone === "primary"
        ? "bg-primary"
        : tone === "warning"
          ? "bg-warning"
          : "bg-border-strong";
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-current={active ? "true" : undefined}
        aria-label={c.open(name)}
        className={`flex w-full items-start gap-3 border-l-[3px] px-5 py-3 text-left focus-visible:bg-primary-softer focus-visible:outline-none ${
          active ? "border-primary bg-primary-softer" : "border-transparent hover:bg-background"
        } ${call.done_at ? "opacity-70" : ""}`}
      >
        <span aria-hidden="true" className={`mt-2 size-2 shrink-0 rounded-full ${dot}`} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-center gap-2">
            <strong className="truncate text-[0.9375rem]">{name}</strong>
            <SheetChip tone={tone}>{c.tags[outcome]}</SheetChip>
            <span className="ml-auto shrink-0 text-[0.8125rem] text-label tabular-nums">
              {formatTime(call.started_at)}
            </span>
          </span>
          <span className="truncate text-sm text-label">
            {call.summary ?? (reason ? `« ${reason} »` : c.noSummary)}
          </span>
        </span>
      </button>
    </li>
  );
}

/** Détail de l'appel choisi (grand écran) : résumé, actions, et la fiche complète. */
function CallDetail({
  call,
  artisanId,
  company,
  base,
  example,
}: {
  call: SecretaryCallRow;
  artisanId: string;
  company: string;
  base: string;
  example: boolean;
}) {
  const outcome = callOutcome(call);
  const appointment = callAppointment(call);
  const primary = secretaryCallPrimary(outcome, appointment, call.caller_phone);
  const name = call.caller_name ?? c.anonymous;
  const reason = callReason(call);
  const request = isSecretaryTodoOutcome(outcome) ? callRequestSms(call, artisanId, company) : null;
  const meta = [
    call.city,
    call.caller_phone ? maskCallerPhone(call.caller_phone) : c.hiddenNumber,
    call.channel === "essai" ? c.trial : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <div className="flex items-center gap-2">
        <SheetChip tone={OUTCOME_TONES[outcome]}>{c.tags[outcome]}</SheetChip>
        <span className="ml-auto text-[0.8125rem] text-label">{callWhen(call.started_at)}</span>
      </div>
      <div className="flex flex-col gap-1">
        <h2 className="text-[1.375rem] font-extrabold">{name}</h2>
        <span className="text-sm text-label">{meta}</span>
      </div>
      <p className="text-[0.9375rem] leading-relaxed">
        {call.summary ?? (reason ? `« ${reason} »` : c.noSummary)}
      </p>
      <ExampleLock locked={example}>
        <div className="flex flex-wrap items-center gap-2">
          {primary === "rdv" && appointment ? (
            <Link href={agendaWeekHref(base, appointment)} className={primaryPill}>
              <CalendarDays aria-hidden="true" className="size-4" />
              {c.seeAppointment}
            </Link>
          ) : primary === "rappeler" && call.caller_phone ? (
            <a href={`tel:${call.caller_phone}`} className={primaryPill}>
              <Phone aria-hidden="true" className="size-4" />
              {c.callBack}
            </a>
          ) : null}
          {request && (
            <a href={request} title={c.createRequestHint} className={outlinePill}>
              <MessageSquareText aria-hidden="true" className="size-4" />
              {c.createRequest}
            </a>
          )}
          {(isSecretaryTodoOutcome(outcome) || call.done_at) && (
            <span className="ml-auto">
              <SecretaryCallToggle
                id={call.id}
                done={Boolean(call.done_at)}
                labels={{ done: c.markDone, todo: c.markTodo }}
                className={donePill}
              />
            </span>
          )}
        </div>
      </ExampleLock>
      {!example && (
        <Link
          href={`${base}/secretaire/appels/${call.id}` as Route}
          className="border-t border-border pt-3 text-sm font-semibold text-primary-strong hover:underline focus-visible:underline focus-visible:outline-none"
        >
          {c.openSheet}
        </Link>
      )}
    </>
  );
}
