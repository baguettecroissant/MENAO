import {
  callAppointment,
  callOutcome,
  callReason,
  callRequestPath,
  callRequestText,
  isSecretaryTodoOutcome,
  maskCallerPhone,
  secretaryCallPrimary,
  smsHref,
  type SecretaryCallOutcome,
  type SecretaryCallRow,
  type VoiceGauge,
} from "@menao/core";
import { CalendarDays, MessageSquareText, Phone } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { ExampleLock } from "@/components/pro/examples";
import { SecretaryCallToggle } from "@/components/pro/secretary-call-forms";
import { SheetChip } from "@/components/pro/sheet";
import { TextLink } from "@/components/ui";
import { env } from "@/env";
import { fr } from "@/i18n/fr";
import { formatDayTimeInline, formatTime, formatTimeAgo } from "@/lib/format";

const c = fr.pro.secretaryCalls;
const parisDay = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" });

/** Couleur de l'étiquette d'un appel (maquette « Ma secrétaire »). */
export const OUTCOME_TONES: Record<
  SecretaryCallOutcome,
  "danger" | "primary" | "neutral" | "warning"
> = {
  urgent: "danger",
  rendez_vous: "primary",
  message: "neutral",
  demarchage: "warning",
  sans_suite: "neutral",
};

/** « il y a 12 min », « aujourd'hui, 09h40 », « hier, 18h05 », puis la date. */
export function callWhen(iso: string, now: Date = new Date()): string {
  const minutes = (now.getTime() - new Date(iso).getTime()) / 60_000;
  if (minutes < 60) return formatTimeAgo(iso, now);
  const day = parisDay.format(new Date(iso));
  if (day === parisDay.format(now)) return c.today(formatTime(iso));
  if (day === parisDay.format(new Date(now.getTime() - 86_400_000))) {
    return c.yesterday(formatTime(iso));
  }
  return formatDayTimeInline(iso);
}

/** Lien de l'agenda sur la semaine d'un rendez-vous. */
export const agendaWeekHref = (base: string, at: string) =>
  `${base}/agenda?semaine=${parisDay.format(new Date(at))}` as Route;

/**
 * « Créer la demande » (F-276) : aucune création de demande par l'artisan n'existe ; le client
 * reçoit par SMS (envoyé par l'artisan depuis son téléphone) le lien de sa demande directe déjà
 * décrite, qu'il vérifie et envoie lui-même (ADR 0472). Null sans numéro ni description.
 */
export function callRequestSms(
  call: SecretaryCallRow,
  artisanId: string,
  company: string,
): string | null {
  const description = callRequestText({
    summary: call.summary,
    reason: callReason(call),
    city: call.city,
  });
  if (!call.caller_phone || !description || !artisanId) return null;
  const url = `${env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}${callRequestPath(artisanId, company, description)}`;
  return smsHref(call.caller_phone, c.requestSms(company, url));
}

const pill =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-pill px-4 text-sm font-semibold focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";
const primaryPill = `${pill} bg-primary text-primary-foreground hover:bg-primary-hover`;
const outlinePill = `${pill} border border-border-strong bg-surface hover:bg-background`;
const ghostPill = `${pill} text-label hover:bg-background disabled:opacity-60`;

/**
 * Les quatre chiffres de la semaine (maquette « Ma secrétaire ») : appels pris, rendez-vous posés,
 * démarchages écartés (vrais appels, depuis lundi), puis les minutes du mois.
 */
export function SecretaryWeek({
  week,
  gauge,
  recharge,
}: {
  week: { appels: number; rendez_vous: number; demarchages: number };
  gauge: VoiceGauge;
  /** Lien « Recharger » (patron, recharges incluses). */
  recharge: boolean;
}) {
  const total = gauge.includedMinutes + gauge.topUpMinutes;
  const share = total > 0 ? Math.min(1, gauge.usedMinutes / total) : 0;
  const bar =
    gauge.level === "epuise" ? "bg-danger" : gauge.level === "alerte" ? "bg-warning" : "bg-primary";
  const tile = "flex flex-col gap-1 rounded-[1.25rem] bg-surface px-5 py-[1.125rem] shadow-card";
  const value = "font-display text-[2rem] leading-tight font-extrabold tabular-nums";
  const label = "text-[0.8125rem] font-medium text-label";
  const hint = "text-[0.8125rem] text-label";
  return (
    <section aria-label={c.weekLabel} className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {(
        [
          [c.week.calls, week.appels, c.week.callsHint],
          [c.week.appointments, week.rendez_vous, c.week.appointmentsHint],
          [c.week.prospecting, week.demarchages, c.week.prospectingHint],
        ] as const
      ).map(([title, n, sub]) => (
        <div key={title} className={tile}>
          <span className={label}>{title}</span>
          <span className={value}>{n}</span>
          <span className={hint}>{sub}</span>
        </div>
      ))}
      <div className={`${tile} gap-2`}>
        <span className={label}>{c.week.minutes}</span>
        <span className={value}>
          {gauge.usedMinutes}
          {total > 0 && (
            <span className="text-base font-semibold text-label"> {c.week.minutesOf(total)}</span>
          )}
        </span>
        <span aria-hidden="true" className="block h-1.5 rounded-full bg-primary-soft">
          <span
            className={`block h-1.5 rounded-full ${bar}`}
            style={{ width: `${Math.round(share * 100)}%` }}
          />
        </span>
        {recharge && (
          <TextLink href="/pro/onboarding/formule" className="text-[0.8125rem]">
            {fr.pro.secretaryPage.recharge}
          </TextLink>
        )}
      </div>
    </section>
  );
}

/**
 * Liste des appels (maquette « Ma secrétaire ») : « À traiter » ou « Tous les appels », chaque
 * appel en carte (étiquette, nom, commune, numéro masqué, quand, résumé, actions).
 */
export function SecretaryCallList({
  view,
  todo,
  all,
  artisanId,
  company,
  base,
  example,
}: {
  view: "a-traiter" | "tous" | "reglages";
  todo: SecretaryCallRow[];
  all: SecretaryCallRow[];
  artisanId: string;
  company: string;
  base: string;
  example: boolean;
}) {
  const rows = view === "tous" ? all : todo;
  const tab = (active: boolean) =>
    `inline-flex h-9 items-center rounded-pill px-3.5 text-[0.8125rem] font-semibold focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
      active ? "bg-foreground text-background" : "border border-border bg-surface text-label"
    }`;
  return (
    <section aria-labelledby="secretaire-appels" className="flex min-w-0 flex-col gap-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="secretaire-appels" className="flex-1 text-[1.375rem] font-extrabold">
          {view === "tous" ? c.all : c.todo}
        </h2>
        <nav aria-label={c.filtersLabel} className="flex gap-2">
          <Link
            href={`${base}/secretaire` as Route}
            aria-current={view === "a-traiter" ? "page" : undefined}
            className={tab(view === "a-traiter")}
          >
            {c.todoCount(todo.length)}
          </Link>
          <Link
            href={`${base}/secretaire?vue=tous` as Route}
            aria-current={view === "tous" ? "page" : undefined}
            className={tab(view === "tous")}
          >
            {c.all}
          </Link>
        </nav>
      </div>
      {view === "reglages" ? null : rows.length === 0 ? (
        <EmptyState illustration="messages">
          {view === "tous" ? c.allEmpty : c.todoEmpty}
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-3.5">
          {rows.map((call) => (
            <SecretaryCallCard
              key={call.id}
              call={call}
              artisanId={artisanId}
              company={company}
              base={base}
              example={example}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function SecretaryCallCard({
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
    <li
      className={`flex flex-col gap-2.5 rounded-[1.375rem] bg-surface px-5 py-[1.125rem] shadow-card ${call.done_at ? "opacity-75" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <SheetChip tone={OUTCOME_TONES[outcome]}>{c.tags[outcome]}</SheetChip>
        {example ? (
          <strong className="text-base">{name}</strong>
        ) : (
          <Link
            href={`${base}/secretaire/appels/${call.id}` as Route}
            aria-label={c.open(name)}
            className="text-base font-bold hover:underline focus-visible:underline focus-visible:outline-none"
          >
            {name}
          </Link>
        )}
        <span className="text-sm text-label">{meta}</span>
        <span className="ml-auto text-[0.8125rem] text-label">{callWhen(call.started_at)}</span>
      </div>
      <p className="text-[0.9375rem] leading-normal">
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
                className={ghostPill}
              />
            </span>
          )}
        </div>
      </ExampleLock>
    </li>
  );
}

/**
 * « Ce qu'elle fait pour vous » (maquette « Ma secrétaire », F-277, ADR 0473) : les cinq règles de
 * la secrétaire avec leur pastille de couleur, d'après ses réglages réels ; une règle coupée passe
 * en gris avec sa variante (« Pas de rendez-vous »…). Puis ses consignes et « Tout régler ».
 */
export function SecretaryDuties({
  il,
  Il,
  settings,
  hours,
  visit,
  screened,
  instructions,
  settingsHref,
}: {
  /** « elle » ou « il », « Elle » ou « Il » : accordés à la voix choisie. */
  il: string;
  Il: string;
  settings: {
    canBook: boolean;
    transferUrgent: boolean;
    smsCaller: boolean;
    screenSpam: boolean;
    announceClosed: boolean;
  };
  hours: boolean;
  visit: string;
  /** Démarchages écartés cette semaine. */
  screened: number;
  instructions: string | null;
  settingsHref: string;
}) {
  const d = c.duties;
  const rules: { on: boolean; color: string; title: string; text: string }[] = [
    {
      on: settings.canBook,
      color: "#4869f6",
      ...(!settings.canBook ? d.rdvOff : !hours ? d.rdvNoHours(il) : d.rdv(visit)),
    },
    {
      on: settings.transferUrgent,
      color: "#ef4444",
      ...(settings.transferUrgent ? d.urgence(il) : d.urgenceOff(Il)),
    },
    { on: settings.smsCaller, color: "#22c55e", ...(settings.smsCaller ? d.sms : d.smsOff) },
    {
      on: settings.screenSpam,
      color: "#f59e0b",
      ...(settings.screenSpam ? d.demarchage(screened) : d.demarchageOff),
    },
    {
      on: settings.announceClosed,
      color: "#8b93a1",
      ...(settings.announceClosed ? d.horaires(il) : d.horairesOff(Il)),
    },
  ];
  if (instructions?.trim()) {
    rules.push({
      on: true,
      color: "#2f4ad8",
      title: d.instructions,
      text: `« ${instructions.trim()} »`,
    });
  }
  return (
    <section
      aria-labelledby="secretaire-fait"
      className="flex flex-col gap-3.5 rounded-[1.5rem] bg-surface p-[1.375rem] shadow-card"
    >
      <h2 id="secretaire-fait" className="text-lg font-extrabold">
        {d.title(il)}
      </h2>
      <ul className="flex flex-col gap-3.5">
        {rules.map((rule) => (
          <li key={rule.title + rule.color} className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className={`mt-1.5 size-2.5 shrink-0 rounded-full ${rule.on ? "" : "bg-border-strong"}`}
              style={rule.on ? { backgroundColor: rule.color } : undefined}
            />
            <span className="flex flex-col gap-0.5">
              <strong className={`text-sm ${rule.on ? "" : "text-muted-foreground"}`}>
                {rule.title}
              </strong>
              <span className="text-[0.8125rem] leading-snug text-label">
                {rule.text}
                {!rule.on && <span className="sr-only"> ({d.off})</span>}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <Link
        href={settingsHref as Route}
        className="text-sm font-semibold text-primary-strong hover:underline focus-visible:underline focus-visible:outline-none"
      >
        {d.settings}
      </Link>
    </section>
  );
}
